import { getEffectiveSessionDocumentAssignments } from './storage';
import {
  AdminTemplates,
  CheckInJourneyFixedStep,
  CHECK_IN_FIXED_STEP_LABELS,
  DocumentTemplate,
  ProgramDocumentAssignment,
  TrainingProgram,
  TrainingProgramJourneyStep,
  TrainingSession,
} from '../types';

export type FixedJourneyStep = CheckInJourneyFixedStep;

export interface JourneyStepDescriptor {
  key: string;
  kind: 'fixed' | 'custom';
  label: string;
  routePath: string;
  fixedStep?: FixedJourneyStep;
  document?: DocumentTemplate;
  assignment?: ProgramDocumentAssignment;
  adminFunction?: string;
}

export const FIXED_JOURNEY_STEP_ORDER: FixedJourneyStep[] = [
  'emargement',
  'fiap-debut',
  'pre-test',
  'post-test',
  'fiap-fin',
  'competences-non-tech',
  'satisfaction',
];

export const CHECK_IN_FIXED_STEP_FUNCTIONS: Record<FixedJourneyStep, string> = {
  emargement: "Recueille l'identité du candidat, sa signature et l'émargement d'entrée.",
  'fiap-debut':
    'Affiche automatiquement les objectifs pédagogiques de la fiche et permet d’ajouter des objectifs personnels.',
  'pre-test': 'Présente le pré-test ou le questionnaire de positionnement en début de session.',
  'post-test': 'Présente le post-test ou le questionnaire de sortie de session.',
  'fiap-fin':
    "Consolide le bilan des objectifs pédagogiques et des objectifs personnels avec leur niveau d'atteinte.",
  'competences-non-tech': 'Recueille l’évaluation des compétences non techniques prévues pour le parcours.',
  satisfaction: 'Affiche le questionnaire de satisfaction de fin de journée.',
};

const FIAP_DOCUMENT_PATTERN =
  /fiap|fiche individuelle d['’]aide a la progression|fiche individuelle d['’]aide à la progression|fiche de progression|progression/i;

function clampLegacyJourneyRank(value: number | undefined) {
  if (!Number.isFinite(value) || !value) {
    return FIXED_JOURNEY_STEP_ORDER.length + 1;
  }

  return Math.max(1, Math.round(value));
}

export function createDefaultCheckInJourneySteps(): TrainingProgramJourneyStep[] {
  return FIXED_JOURNEY_STEP_ORDER.map((step) => ({
    id: `fixed-${step}`,
    kind: 'fixed',
    fixedStep: step,
  }));
}

export function getFixedJourneyStepLabel(step: FixedJourneyStep) {
  return CHECK_IN_FIXED_STEP_LABELS[step] ?? step;
}

export function getFixedJourneyStepFunction(step: FixedJourneyStep) {
  return CHECK_IN_FIXED_STEP_FUNCTIONS[step] ?? '';
}

export function getJourneyRoutePath(step: JourneyStepDescriptor) {
  return step.routePath;
}

export function isFiapJourneyDocument(document: DocumentTemplate) {
  if (document.subcategory === 'fiap_start' || document.subcategory === 'fiap_end') {
    return true;
  }

  return FIAP_DOCUMENT_PATTERN.test(`${document.title} ${document.description} ${document.content}`);
}

function isBuiltInJourneyDocument(document: DocumentTemplate) {
  return (
    document.questionnaireStage === 'pre_test' ||
    document.questionnaireStage === 'post_test' ||
    document.questionnaireStage === 'satisfaction' ||
    isFiapJourneyDocument(document)
  );
}

function canBeAdditionalJourneyStep(document: DocumentTemplate, assignment: ProgramDocumentAssignment) {
  if (assignment.stage !== 'day_of_training' || assignment.displayOnTablet !== true) {
    return false;
  }

  if (typeof assignment.tabletStepOrder !== 'number' || assignment.tabletStepOrder <= 0) {
    return false;
  }

  if (document.systemKind === 'attendance_certificate' || document.systemKind === 'attendance_sheet') {
    return false;
  }

  return !isBuiltInJourneyDocument(document);
}

function isProgramFixedStepActive(
  program: Pick<TrainingProgram, 'questionnaireOverrides'> | undefined,
  step: FixedJourneyStep
) {
  if (step === 'pre-test') {
    return program?.questionnaireOverrides?.pre_test?.isActive !== false;
  }

  if (step === 'post-test') {
    return program?.questionnaireOverrides?.post_test?.isActive !== false;
  }

  return true;
}

function normalizeConfiguredJourneySteps(
  steps: TrainingProgramJourneyStep[] | undefined
): TrainingProgramJourneyStep[] {
  if (!Array.isArray(steps) || steps.length === 0) {
    return [];
  }

  const normalized: TrainingProgramJourneyStep[] = [];
  const seenFixedSteps = new Set<FixedJourneyStep>();
  const seenCustomDocumentIds = new Set<string>();

  steps.forEach((step) => {
    if (step.kind === 'fixed' && step.fixedStep && FIXED_JOURNEY_STEP_ORDER.includes(step.fixedStep)) {
      if (seenFixedSteps.has(step.fixedStep)) {
        return;
      }

      seenFixedSteps.add(step.fixedStep);
      normalized.push({
        id: step.id || `fixed-${step.fixedStep}`,
        kind: 'fixed',
        fixedStep: step.fixedStep,
      });
      return;
    }

    if (step.kind === 'custom' && step.documentId?.trim()) {
      const documentId = step.documentId.trim();
      if (seenCustomDocumentIds.has(documentId)) {
        return;
      }

      seenCustomDocumentIds.add(documentId);
      normalized.push({
        id: step.id || `custom-${documentId}`,
        kind: 'custom',
        documentId,
        adminFunction: step.adminFunction?.trim() || undefined,
      });
    }
  });

  return normalized;
}

function buildLegacyJourneySteps(
  program: Pick<TrainingProgram, 'documentAssignments' | 'sessions'>,
  templates: Pick<AdminTemplates, 'documents'>
): TrainingProgramJourneyStep[] {
  const defaultSteps = createDefaultCheckInJourneySteps();
  const documentsById = new Map(templates.documents.map((document) => [document.id, document]));
  const fallbackSession = program.sessions[0];
  const customSteps = getEffectiveSessionDocumentAssignments(program, fallbackSession)
    .map((assignment) => ({
      assignment,
      document: documentsById.get(assignment.documentId),
    }))
    .filter((entry): entry is { assignment: ProgramDocumentAssignment; document: DocumentTemplate } => Boolean(entry.document))
    .filter(({ assignment, document }) => canBeAdditionalJourneyStep(document, assignment))
    .sort((left, right) => {
      const rankDelta =
        clampLegacyJourneyRank(left.assignment.tabletStepOrder) - clampLegacyJourneyRank(right.assignment.tabletStepOrder);
      if (rankDelta !== 0) {
        return rankDelta;
      }

      return left.document.title.localeCompare(right.document.title, 'fr');
    });

  if (customSteps.length === 0) {
    return defaultSteps;
  }

  const groupedCustomSteps = new Map<number, TrainingProgramJourneyStep[]>();
  customSteps.forEach(({ assignment, document }) => {
    const rank = clampLegacyJourneyRank(assignment.tabletStepOrder);
    const bucket = groupedCustomSteps.get(rank) ?? [];
    bucket.push({
      id: `custom-${document.id}`,
      kind: 'custom',
      documentId: document.id,
    });
    groupedCustomSteps.set(rank, bucket);
  });

  const orderedSteps: TrainingProgramJourneyStep[] = [];

  for (let rank = 1; rank <= FIXED_JOURNEY_STEP_ORDER.length; rank += 1) {
    const customGroup = groupedCustomSteps.get(rank);
    if (customGroup) {
      orderedSteps.push(...customGroup);
      groupedCustomSteps.delete(rank);
    }

    orderedSteps.push(defaultSteps[rank - 1]);
  }

  Array.from(groupedCustomSteps.entries())
    .sort((left, right) => left[0] - right[0])
    .forEach(([, steps]) => {
      orderedSteps.push(...steps);
    });

  return orderedSteps;
}

export function getProgramCheckInJourneySteps(
  program: Pick<TrainingProgram, 'checkInJourneySteps' | 'documentAssignments' | 'sessions' | 'questionnaireOverrides'> | undefined,
  templates: Pick<AdminTemplates, 'documents'> | undefined
): TrainingProgramJourneyStep[] {
  if (!program) {
    return createDefaultCheckInJourneySteps();
  }

  const configuredSteps = normalizeConfiguredJourneySteps(program.checkInJourneySteps);
  if (configuredSteps.length > 0) {
    return configuredSteps.filter((step) => step.kind !== 'custom' || !program.documentAssignments.some((assignment) => assignment.documentId === step.documentId && assignment.audience === 'trainer'));
  }

  if (!templates) {
    return createDefaultCheckInJourneySteps();
  }

  return buildLegacyJourneySteps(program, templates);
}

export function buildCheckInJourney(
  program: Pick<TrainingProgram, 'checkInJourneySteps' | 'documentAssignments' | 'sessions' | 'questionnaireOverrides'> | undefined,
  session: TrainingSession | undefined,
  templates: Pick<AdminTemplates, 'documents'> | undefined
) {
  const fixedSteps = FIXED_JOURNEY_STEP_ORDER.map<JourneyStepDescriptor>((step) => ({
    key: step,
    kind: 'fixed',
    label: getFixedJourneyStepLabel(step),
    routePath: `/jour-j/${step}`,
    fixedStep: step,
    adminFunction: getFixedJourneyStepFunction(step),
  }));

  if (!program || !templates) {
    return fixedSteps;
  }

  const documentsById = new Map(templates.documents.map((document) => [document.id, document]));
  const assignmentsByDocumentId = new Map(
    getEffectiveSessionDocumentAssignments(program, session).map((assignment) => [assignment.documentId, assignment])
  );
  const stepItems = getProgramCheckInJourneySteps(program, templates);
  const journey: JourneyStepDescriptor[] = [];

  stepItems.forEach((item) => {
    if (item.kind === 'fixed' && item.fixedStep) {
      if (!isProgramFixedStepActive(program, item.fixedStep)) {
        return;
      }

      journey.push({
        key: item.id,
        kind: 'fixed',
        label: getFixedJourneyStepLabel(item.fixedStep),
        routePath: `/jour-j/${item.fixedStep}`,
        fixedStep: item.fixedStep,
        adminFunction: getFixedJourneyStepFunction(item.fixedStep),
      });
      return;
    }

    if (item.kind === 'custom' && item.documentId) {
      const document = documentsById.get(item.documentId);
      const assignment = assignmentsByDocumentId.get(item.documentId);

      if (!document || !assignment || assignment.stage !== 'day_of_training' || assignment.displayOnTablet !== true) {
        return;
      }

      journey.push({
        key: item.id,
        kind: 'custom',
        label: document.title || 'Étape complémentaire',
        routePath: `/jour-j/etape/${encodeURIComponent(document.id)}`,
        document,
        assignment,
        adminFunction: item.adminFunction,
      });
    }
  });

  return journey.length > 0 ? journey : fixedSteps;
}
