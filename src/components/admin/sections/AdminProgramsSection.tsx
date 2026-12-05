import { ChangeEvent, Dispatch, FormEvent, ReactNode, SetStateAction, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, Eye, Pencil, Plus, Save, Search, Sparkles, Trash2, X } from 'lucide-react';
import ProgramTags from '../../../components/ProgramTags';
import { QUALIOPI_INDICATORS_BY_CRITERION, QUALIOPI_SCOPE_OPTIONS } from '../../../data/qualiopi';
import { ActivityActorInput, generateServerProgramQuestionnaire, uploadServerAdminDocumentSource } from '../../../lib/api';
import { createClientId } from '../../../lib/id';
import { openQuestionnairePreviewWindow } from '../../../lib/printDocuments';
import { MAX_GENERATED_QUESTION_COUNT, parseImportedProgramQuestionnaire } from '../../../lib/questionnaires';
import { getSiteVariantConfig } from '../../../lib/siteVariant';
import {
  AdminSectionTabs,
  AdminEditorSection,
  Field,
  ImageAssetField,
  MultiEntryField,
  SeatFields,
  SelectField,
  TextareaField,
  ToggleChip } from '../AdminShared';
import { buildProgramFromForm } from '../adminPageUtils';
import { ProgramFormState, SessionFormState, FeedbackState, AdminView } from '../adminTypes';
import {
  AdminTemplates,
  CandidateQuestionnaireDefinition,
  CandidateQuestionnaireEvaluationMode,
  CandidateQuestionnaireQuestionKind,
  DocumentDeliveryTiming,
  DocumentLifecycleStage,
  DocumentSubcategory,
  DocumentTemplate,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_DELIVERY_LABELS,
  DOCUMENT_STAGE_LABELS,
  ProgramDocumentAssignment,
  ProgramQuestionnaireSourceMode,
  ProgramScenarioSource,
  QUALIOPI_SCOPE_LABELS,
  QualiopiScope,
  QUESTIONNAIRE_STAGE_LABELS,
  TrainingCategory,
  SessionCapacityMode,
  TrainingProgram,
  TrainingSubcategory,
  TRAINING_CATEGORY_LABELS,
  VisitorDiscipline,
  UserAccountDetails,
} from '../../../types';
import {
  TRAINING_CATEGORY_OPTIONS,
  TRAINING_SUBCATEGORY_OPTIONS,
  getSubcategoryStyle } from '../../../lib/themeStyles';

const AI_BUTTON_GRADIENT =
  'linear-gradient(135deg, rgba(99, 102, 241, 0.96), rgba(6, 182, 212, 0.94), rgba(236, 72, 153, 0.92))';

function isQualiopiScope(value: string): value is QualiopiScope {
  return QUALIOPI_SCOPE_OPTIONS.some((option) => option.value === value);
}

interface AdminProgramsSectionProps {
  canManagePrograms: boolean;
  trainerAccounts: UserAccountDetails[];
  questionnaireGenerationActor?: ActivityActorInput;
  adminView: AdminView;
  feedback: FeedbackState | null;
  setFeedback: (feedback: FeedbackState | null) => void;
  programSearch: string;
  setProgramSearch: (value: string) => void;
  onRefreshCatalog: () => Promise<void> | void;
  resetProgramEditor: () => void;
  setAdminView: Dispatch<SetStateAction<AdminView>>;
  filteredPrograms: TrainingProgram[];
  beginEditProgram: (program: TrainingProgram) => void;
  handleProgramDeleteClick: (program: TrainingProgram) => void;
  formatDateLabel: (date: string | Date) => string;
  handleProgramSubmit: (event: FormEvent<HTMLFormElement>) => void;
  programForm: ProgramFormState;
  createInitialProgramForm: () => ProgramFormState;
  setProgramForm: Dispatch<SetStateAction<ProgramFormState>>;
  setProgramDocumentSelections: Dispatch<
    SetStateAction<Record<DocumentLifecycleStage, string>>
  >;
  updateProgramForm: <Key extends keyof ProgramFormState>(field: Key, value: ProgramFormState[Key]) => void;
  toggleSubcategory: (subcategory: TrainingSubcategory) => void;
  updateProgramHeroImage: (file: File | null) => Promise<void>;
  templatesDraft: AdminTemplates;
  documentMap: Map<string, DocumentTemplate>;
  qualiopiProgramCoverageByProgramId: Map<
    string,
    {
      indicatorNumbers: number[];
      evidenceCount: number;
      suggestionCount: number;
      evidenceTitles: string[];
      suggestionTitles: string[];
    }
  >;
  programDocumentSelections: Record<DocumentLifecycleStage, string>;
  updateProgramDocumentSelection: (stage: DocumentLifecycleStage, value: string) => void;
  addProgramDocument: (stage: DocumentLifecycleStage) => void;
  removeProgramDocument: (stage: DocumentLifecycleStage, documentId: string) => void;
  toggleProgramDocumentAction: (
    stage: DocumentLifecycleStage,
    documentId: string,
    action: 'generatePdf' | 'sendByEmail' | 'displayOnTablet'
  ) => void;
  allowedTimingsForStage: (stage: DocumentLifecycleStage) => DocumentDeliveryTiming[];
  toggleDeliveryTiming: (stage: DocumentLifecycleStage, documentId: string, timing: DocumentDeliveryTiming) => void;
  isLegacyFiapSubcategory: (subcategory: DocumentSubcategory) => boolean;
  canConfigureAdditionalCheckInStep: (
    document: DocumentTemplate,
    assignment: ProgramDocumentAssignment
  ) => boolean;
  updateProgramDocumentAssignment: (
    stage: DocumentLifecycleStage,
    documentId: string,
    updater: (assignment: ProgramDocumentAssignment) => ProgramDocumentAssignment
  ) => void;
  addSessionForm: () => void;
  removeSessionForm: (sessionId: string) => void;
  updateSessionForm: <Key extends keyof SessionFormState>(sessionId: string, field: Key, value: SessionFormState[Key]) => void;
  openConferenceFlyerCreator: () => void;
  openConferenceFlyerEditor: (document: DocumentTemplate) => void;
}

const DOCUMENT_STAGE_ORDER: DocumentLifecycleStage[] = [
  'before_training',
  'day_of_training',
  'after_training',
];

const CATEGORY_BADGE_CLASSES: Record<TrainingCategory, string> = {
  crisis: 'border-red-500/20 bg-[var(--badge-err-bg)] text-red-300',
  human_factors: 'border-sky-500/20 bg-sky-500/10 text-sky-300',
  procedures: 'border-emerald-500/20 bg-[var(--badge-ok-bg)] text-emerald-300',
  regulatory: 'border-amber-500/20 bg-[var(--badge-warn-bg)] text-amber-300' };

function splitProgramListValue(value: string) {
  return value
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

const QUALIOPI_INDICATOR_LOOKUP = new Map(
  Object.values(QUALIOPI_INDICATORS_BY_CRITERION)
    .flat()
    .map((indicator) => [indicator.id, indicator] as const)
);

const PROGRAM_QUESTIONNAIRE_STAGE_ORDER = ['pre_test', 'post_test', 'follow_up'] as const;
const PROGRAM_QUESTIONNAIRE_STAGE_THEME: Record<
  (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
  {
    shellClassName: string;
    markerClassName: string;
    badgeClassName: string;
    panelClassName: string;
    previewBadgeClassName: string;
  }
> = {
  pre_test: {
    shellClassName: 'border-sky-400/25 bg-sky-500/5',
    markerClassName: 'bg-sky-400',
    badgeClassName: 'border-sky-400/25 bg-sky-500/10',
    panelClassName: 'border-sky-400/20 bg-sky-500/5',
    previewBadgeClassName: 'border-sky-400/20 bg-sky-500/10',
  },
  post_test: {
    shellClassName: 'border-emerald-400/25 bg-emerald-500/5',
    markerClassName: 'bg-emerald-400',
    badgeClassName: 'border-emerald-400/25 bg-emerald-500/10',
    panelClassName: 'border-emerald-400/20 bg-emerald-500/5',
    previewBadgeClassName: 'border-emerald-400/20 bg-emerald-500/10',
  },
  follow_up: {
    shellClassName: 'border-amber-400/25 bg-amber-500/5',
    markerClassName: 'bg-amber-400',
    badgeClassName: 'border-amber-400/25 bg-amber-500/10',
    panelClassName: 'border-amber-400/20 bg-amber-500/5',
    previewBadgeClassName: 'border-amber-400/20 bg-amber-500/10',
  },
};
const PROGRAM_QUESTIONNAIRE_SOURCE_MODE_OPTIONS: Array<{
  value: ProgramQuestionnaireSourceMode;
  label: string;
  shortLabel: string;
  helper: string;
}> = [
  {
    value: 'url',
    label: 'URL',
    shortLabel: 'URL',
    helper: 'Pour afficher un Forms Microsoft ou un formulaire externe en plein écran.',
  },
  {
    value: 'json_import',
    label: 'Importer un JSON externe',
    shortLabel: 'JSON externe',
    helper: 'Pour coller un JSON généré ailleurs puis le normaliser dans la fiche.',
  },
  {
    value: 'ai_generated',
    label: 'Générer par IA sur la base des scénarii',
    shortLabel: 'IA',
    helper: 'Pour produire un brouillon spécifique à partir des objectifs et scénarios de la fiche.',
  },
];

const QUESTIONNAIRE_KIND_OPTIONS: Array<{ value: CandidateQuestionnaireQuestionKind; label: string }> = [
  { value: 'single_choice', label: 'Choix unique' },
  { value: 'multiple_choice', label: 'Choix multiples' },
  { value: 'text', label: 'Texte libre' },
];

const QUESTIONNAIRE_EVALUATION_MODE_OPTIONS: Array<{
  value: CandidateQuestionnaireEvaluationMode;
  label: string;
}> = [
  { value: 'self_assessment', label: 'Auto-positionnement' },
  { value: 'knowledge_check', label: 'Question de connaissance' },
];

const QUESTIONNAIRE_AUDIENCE_OPTIONS: Array<{
  value: 'all' | VisitorDiscipline;
  label: string;
}> = [
  { value: 'all', label: 'Tous les publics' },
  { value: 'medical', label: 'Médical' },
  { value: 'paramedical', label: 'Paramédical' },
];

const DEFAULT_KNOWLEDGE_AUDIENCES: VisitorDiscipline[] = ['paramedical', 'medical'];

function getStageKnowledgeLabel(stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) {
  if (stage === 'post_test') {
    return 'Questions corrigées';
  }
  if (stage === 'follow_up') {
    return 'Questions de transfert';
  }
  return 'Questions de connaissance';
}

function normalizeProgramKnowledgeAudiences(
  value: Array<VisitorDiscipline> | undefined
): Array<VisitorDiscipline> {
  const normalized = Array.isArray(value)
    ? Array.from(
        new Set(
          value.filter(
            (item): item is VisitorDiscipline => item === 'medical' || item === 'paramedical'
          )
        )
      )
    : [];

  return normalized.length > 0 ? normalized : [...DEFAULT_KNOWLEDGE_AUDIENCES];
}

function getKnowledgeAudienceLabel(audience: 'all' | VisitorDiscipline) {
  if (audience === 'medical') {
    return 'Médical';
  }
  if (audience === 'paramedical') {
    return 'Paramédical';
  }

  return 'Tous les publics';
}

function getProgramQuestionTypeLabel(
  stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
  question: Pick<CandidateQuestionnaireDefinition['questions'][number], 'kind' | 'evaluationMode'>
) {
  if (question.kind === 'text') {
    return 'Réponse libre';
  }

  if (question.evaluationMode !== 'knowledge_check') {
    return question.kind === 'multiple_choice' ? 'Choix multiples' : 'Auto-positionnement';
  }

  if (stage === 'post_test') {
    return question.kind === 'multiple_choice' ? 'Choix multiples corrigé' : 'Choix simple corrigé';
  }

  if (stage === 'follow_up') {
    return question.kind === 'multiple_choice' ? 'Choix multiples de transfert' : 'QCM de transfert';
  }

  return question.kind === 'multiple_choice' ? 'Choix multiples' : 'Choix simple';
}

function AiActionButton({
  label,
  icon,
  onClick,
  disabled = false,
  fullWidth = false,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  fullWidth?: boolean;
}) {
  return (
    <span
      className={`inline-flex rounded-[1rem] p-[1px] shadow-[0_16px_38px_rgba(79,70,229,0.2)] ${
        fullWidth ? 'w-full' : ''
      } ${disabled ? 'opacity-55' : ''}`}
      style={{ background: AI_BUTTON_GRADIENT }}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`inline-flex items-center justify-center gap-2 rounded-[calc(1rem-1px)] bg-[var(--card-bg)]/95 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[linear-gradient(135deg,rgba(99,102,241,0.18),rgba(236,72,153,0.2))] text-[var(--tx-1)]">
          {icon}
        </span>
        {label}
      </button>
    </span>
  );
}

function createProgramQuestionId(stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) {
  return `${stage}-question-${createClientId()}`;
}

function createProgramOptionId() {
  return `option-${createClientId()}`;
}

function createProgramQuestionnaireOption() {
  return {
    id: createProgramOptionId(),
    label: 'Nouvelle option',
    value: createProgramOptionId(),
    score: 0,
  };
}

function createProgramQuestionnaireQuestion(stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) {
  return {
    id: createProgramQuestionId(stage),
    prompt: 'Nouvelle question',
    description: '',
    kind: 'single_choice' as CandidateQuestionnaireQuestionKind,
    evaluationMode: 'self_assessment' as CandidateQuestionnaireEvaluationMode,
    audience: 'all' as const,
    required: true,
    placeholder: '',
    options: [
      { id: createProgramOptionId(), label: 'Option 1', value: 'option_1', score: 0 },
      { id: createProgramOptionId(), label: 'Option 2', value: 'option_2', score: 1 },
    ],
    correctOptionValue: '',
    correctOptionValues: [],
    correctionExplanation: '',
  };
}

function cloneProgramQuestionnaireDefinition(definition: CandidateQuestionnaireDefinition): CandidateQuestionnaireDefinition {
  return {
    ...definition,
    questions: definition.questions.map((question) => ({
      ...question,
      options: question.options.map((option) => ({ ...option })),
      correctOptionValues: Array.isArray(question.correctOptionValues) ? [...question.correctOptionValues] : [],
    })),
  };
}

function buildScenarioSourceTitle(fileName: string) {
  const compact = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return compact || 'Scenario source';
}

function getProgramQuestionnaireActivationLabel(
  stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
  isActive: boolean
) {
  if (stage === 'follow_up') {
    return isActive ? 'Actif pour le suivi J+90' : 'Inactif pour le suivi J+90';
  }

  return isActive ? 'Actif dans le parcours Jour J' : 'Inactif dans le parcours Jour J';
}

function getProgramQuestionnaireActivationHelper(stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) {
  if (stage === 'follow_up') {
    return "Quand il est inactif, aucune campagne ni page publique J+90 n'est déclenchée pour cette fiche.";
  }

  return 'Quand il est inactif, cette étape est retirée du parcours candidat sur tablette ou smartphone.';
}

function getProgramQuestionnaireSourceModeHelper(
  stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
  sourceMode: ProgramQuestionnaireSourceMode
) {
  const selectedOption = PROGRAM_QUESTIONNAIRE_SOURCE_MODE_OPTIONS.find((option) => option.value === sourceMode);
  const stageNote =
    stage === 'pre_test'
      ? 'Ce choix pilote uniquement cette étape de pré-test.'
      : stage === 'post_test'
        ? "Ce choix est propre au post-test et n'est pas recopié automatiquement depuis le pré-test."
        : "Ce choix est propre au questionnaire J+90 et n'est pas recopié automatiquement depuis le pré-test.";

  return `${selectedOption?.helper || ''} ${stageNote}`.trim();
}

function buildProgramQuestionnairePreviewHeading(stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) {
  if (stage === 'pre_test') {
    return 'Questionnaire de pré-test';
  }

  if (stage === 'post_test') {
    return 'Questionnaire de post-test';
  }

  return 'Questionnaire J+90';
}

type ProgramQuestionnaireGenerationCompositionState = {
  selfAssessmentCount: string;
  knowledgeQuestionCount: string;
  freeTextCount: string;
};

function clampProgramGeneratedQuestionCount(rawQuestionCount: string) {
  return Math.max(4, Math.min(MAX_GENERATED_QUESTION_COUNT, Math.round(Number(rawQuestionCount) || 12)));
}

function getIdealProgramQuestionnaireComposition(stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number], rawQuestionCount: string) {
  const total = clampProgramGeneratedQuestionCount(rawQuestionCount);
  const freeTextCount = 1;
  const closedQuestionCount = Math.max(3, total - freeTextCount);

  let selfAssessmentRatio = 0.5;
  if (stage === 'post_test') {
    selfAssessmentRatio = 0.35;
  } else if (stage === 'follow_up') {
    selfAssessmentRatio = 0.55;
  }

  let selfAssessmentCount = Math.round(closedQuestionCount * selfAssessmentRatio);
  selfAssessmentCount = Math.max(2, Math.min(closedQuestionCount - 2, selfAssessmentCount));
  const knowledgeQuestionCount = Math.max(2, closedQuestionCount - selfAssessmentCount);

  return {
    total,
    selfAssessmentCount,
    knowledgeQuestionCount,
    freeTextCount,
  };
}

function buildProgramQuestionnaireCompositionState(
  composition: ReturnType<typeof getIdealProgramQuestionnaireComposition>
): ProgramQuestionnaireGenerationCompositionState {
  return {
    selfAssessmentCount: String(composition.selfAssessmentCount),
    knowledgeQuestionCount: String(composition.knowledgeQuestionCount),
    freeTextCount: String(composition.freeTextCount),
  };
}

function parseProgramQuestionnaireComposition(
  rawQuestionCount: string,
  compositionState: ProgramQuestionnaireGenerationCompositionState
) {
  const total = clampProgramGeneratedQuestionCount(rawQuestionCount);
  const selfAssessmentCount = Math.max(0, Math.round(Number(compositionState.selfAssessmentCount) || 0));
  const knowledgeQuestionCount = Math.max(0, Math.round(Number(compositionState.knowledgeQuestionCount) || 0));
  const freeTextCount = Math.max(0, Math.round(Number(compositionState.freeTextCount) || 0));
  const sum = selfAssessmentCount + knowledgeQuestionCount + freeTextCount;

  if (sum !== total) {
    return {
      ok: false as const,
      message: `La répartition doit totaliser exactement ${total} questions. Valeur actuelle : ${sum}.`,
    };
  }

  if (selfAssessmentCount < 2) {
    return {
      ok: false as const,
      message: "La génération hybride demande au moins 2 questions d'auto-positionnement.",
    };
  }

  if (knowledgeQuestionCount < 2) {
    return {
      ok: false as const,
      message: 'La génération hybride demande au moins 2 questions corrigées.',
    };
  }

  return {
    ok: true as const,
    composition: {
      selfAssessmentCount,
      knowledgeQuestionCount,
      freeTextCount,
    },
    total,
  };
}

interface ProgramQuestionnairesWorkspaceProps {
  questionnaireGenerationActor?: ActivityActorInput;
  programForm: ProgramFormState;
  setProgramForm: Dispatch<SetStateAction<ProgramFormState>>;
  setFeedback: (feedback: FeedbackState | null) => void;
  templatesDraft: AdminTemplates;
  documentMap: Map<string, DocumentTemplate>;
  showGenericSatisfactionSummary?: boolean;
  collapsedPreviewMode?: 'full' | 'minimal';
  saveAction?: {
    label: string;
    onSave: () => Promise<void> | void;
  };
}

export function ProgramQuestionnairesWorkspace({
  questionnaireGenerationActor,
  programForm,
  setProgramForm,
  setFeedback,
  templatesDraft,
  documentMap,
  showGenericSatisfactionSummary = true,
  collapsedPreviewMode = 'full',
  saveAction,
}: ProgramQuestionnairesWorkspaceProps) {
  const questionnaireSupportDocumentsByStage = useMemo(
    () =>
      ({
        pre_test: programForm.documentAssignments
          .map((assignment) => ({
            assignment,
            document: documentMap.get(assignment.documentId) ?? null,
          }))
          .filter(
            (
              item
            ): item is {
              assignment: ProgramDocumentAssignment;
              document: DocumentTemplate;
            } => item.document?.questionnaireStage === 'pre_test'
          ),
        post_test: programForm.documentAssignments
          .map((assignment) => ({
            assignment,
            document: documentMap.get(assignment.documentId) ?? null,
          }))
          .filter(
            (
              item
            ): item is {
              assignment: ProgramDocumentAssignment;
              document: DocumentTemplate;
            } => item.document?.questionnaireStage === 'post_test'
          ),
        follow_up: programForm.documentAssignments
          .map((assignment) => ({
            assignment,
            document: documentMap.get(assignment.documentId) ?? null,
          }))
          .filter(
            (
              item
            ): item is {
              assignment: ProgramDocumentAssignment;
              document: DocumentTemplate;
            } => item.document?.questionnaireStage === 'follow_up'
          ),
      }) satisfies Record<
        (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
        Array<{ assignment: ProgramDocumentAssignment; document: DocumentTemplate }>
      >,
    [documentMap, programForm.documentAssignments]
  );
  const [generatorQuestionCountByStage, setGeneratorQuestionCountByStage] = useState<
    Record<(typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number], string>
  >({
    pre_test: '12',
    post_test: '12',
    follow_up: '12',
  });
  const [generatorCompositionByStage, setGeneratorCompositionByStage] = useState<
    Record<(typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number], ProgramQuestionnaireGenerationCompositionState>
  >({
    pre_test: buildProgramQuestionnaireCompositionState(getIdealProgramQuestionnaireComposition('pre_test', '12')),
    post_test: buildProgramQuestionnaireCompositionState(getIdealProgramQuestionnaireComposition('post_test', '12')),
    follow_up: buildProgramQuestionnaireCompositionState(getIdealProgramQuestionnaireComposition('follow_up', '12')),
  });
  const [questionnaireAiFeedback, setQuestionnaireAiFeedback] = useState('');
  const [generatingQuestionnaireStage, setGeneratingQuestionnaireStage] = useState<
    (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number] | null
  >(null);
  const [isUploadingScenarios, setIsUploadingScenarios] = useState(false);
  const scenarioFileInputRef = useRef<HTMLInputElement | null>(null);
  const scenarioPickerScrollYRef = useRef(0);
  const [questionnaireImportJsonByStage, setQuestionnaireImportJsonByStage] = useState<
    Record<(typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number], string>
  >({
    pre_test: '',
    post_test: '',
    follow_up: '',
  });
  const [expandedQuestionnaireCards, setExpandedQuestionnaireCards] = useState<
    Record<(typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number], boolean>
  >({
    pre_test: false,
    post_test: false,
    follow_up: false,
  });
  const [isScenarioSourcesExpanded, setIsScenarioSourcesExpanded] = useState(false);
  const [isSavingWorkspace, setIsSavingWorkspace] = useState(false);
  const selectedScenarioSourceCount = useMemo(
    () =>
      programForm.scenarioSources.filter((source) => source.useForQuestionnaireGeneration !== false).length,
    [programForm.scenarioSources]
  );

  const ensureProgramQuestionnaireOverride = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    questionnaire: ProgramFormState['questionnaireOverrides']
  ) => {
    const currentConfig = questionnaire[stage];
    if (currentConfig) {
      return {
        ...currentConfig,
        isActive: currentConfig.isActive !== false,
        knowledgeAudiences: normalizeProgramKnowledgeAudiences(currentConfig.knowledgeAudiences),
        definition: currentConfig.definition
          ? cloneProgramQuestionnaireDefinition(currentConfig.definition)
          : currentConfig.definition,
      };
    }

    return {
      stage,
      isActive: true,
      sourceMode: 'json_import' as const,
      knowledgeAudiences: [...DEFAULT_KNOWLEDGE_AUDIENCES],
      definition: cloneProgramQuestionnaireDefinition(templatesDraft.candidateQuestionnaires[stage]),
    };
  };

  const updateProgramQuestionnaireOverride = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    updater: (
      current: NonNullable<ProgramFormState['questionnaireOverrides'][typeof stage]>
    ) => NonNullable<ProgramFormState['questionnaireOverrides'][typeof stage]>
  ) => {
    setProgramForm((current) => ({
      ...current,
      questionnaireOverrides: {
        ...current.questionnaireOverrides,
        [stage]: updater(ensureProgramQuestionnaireOverride(stage, current.questionnaireOverrides)),
      },
    }));
  };

  const clearProgramQuestionnaireOverride = (stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) => {
    setProgramForm((current) => {
      const nextOverrides = { ...current.questionnaireOverrides };
      delete nextOverrides[stage];
      return {
        ...current,
        questionnaireOverrides: nextOverrides,
      };
    });
  };

  const handleWorkspaceSave = async () => {
    if (!saveAction || isSavingWorkspace) {
      return;
    }

    try {
      setIsSavingWorkspace(true);
      await saveAction.onSave();
    } finally {
      setIsSavingWorkspace(false);
    }
  };

  const setProgramQuestionnaireSourceMode = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    sourceMode: ProgramQuestionnaireSourceMode
  ) => {
    updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
      ...currentConfig,
      sourceMode,
      definition:
        sourceMode === 'url'
          ? currentConfig.definition
          : currentConfig.definition ?? cloneProgramQuestionnaireDefinition(templatesDraft.candidateQuestionnaires[stage]),
    }));
  };

  const updateProgramQuestionnaireExternalUrl = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    externalUrl: string
  ) => {
    updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
      ...currentConfig,
      sourceMode: 'url',
      externalUrl,
    }));
  };

  const toggleProgramQuestionnaireKnowledgeAudience = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    audience: VisitorDiscipline
  ) => {
    updateProgramQuestionnaireOverride(stage, (currentConfig) => {
      const currentAudiences = normalizeProgramKnowledgeAudiences(currentConfig.knowledgeAudiences);
      const isAlreadySelected = currentAudiences.includes(audience);
      const nextAudiences = isAlreadySelected
        ? currentAudiences.filter((value) => value !== audience)
        : [...currentAudiences, audience];

      return {
        ...currentConfig,
        knowledgeAudiences:
          nextAudiences.length > 0 ? normalizeProgramKnowledgeAudiences(nextAudiences) : currentAudiences,
      };
    });
  };

  const updateProgramQuestionnaireQuestion = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    questionId: string,
    updater: (question: CandidateQuestionnaireDefinition['questions'][number]) => CandidateQuestionnaireDefinition['questions'][number]
  ) => {
    updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
      ...currentConfig,
      definition: {
        ...(currentConfig.definition ?? cloneProgramQuestionnaireDefinition(templatesDraft.candidateQuestionnaires[stage])),
        questions: (currentConfig.definition ?? templatesDraft.candidateQuestionnaires[stage]).questions.map((question) =>
          question.id === questionId ? updater(question) : question
        ),
      },
    }));
  };

  const addProgramQuestionnaireQuestion = (stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) => {
    updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
      ...currentConfig,
      definition: {
        ...(currentConfig.definition ?? cloneProgramQuestionnaireDefinition(templatesDraft.candidateQuestionnaires[stage])),
        questions: [
          ...(currentConfig.definition ?? templatesDraft.candidateQuestionnaires[stage]).questions,
          createProgramQuestionnaireQuestion(stage),
        ],
      },
    }));
  };

  const removeProgramQuestionnaireQuestion = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    questionId: string
  ) => {
    updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
      ...currentConfig,
      definition: {
        ...(currentConfig.definition ?? cloneProgramQuestionnaireDefinition(templatesDraft.candidateQuestionnaires[stage])),
        questions: (currentConfig.definition ?? templatesDraft.candidateQuestionnaires[stage]).questions.filter(
          (question) => question.id !== questionId
        ),
      },
    }));
  };

  const addProgramQuestionnaireOption = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    questionId: string
  ) => {
    updateProgramQuestionnaireQuestion(stage, questionId, (question) => ({
      ...question,
      options: [...question.options, createProgramQuestionnaireOption()],
    }));
  };

  const removeProgramQuestionnaireOption = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    questionId: string,
    optionId: string
  ) => {
    updateProgramQuestionnaireQuestion(stage, questionId, (question) => {
      const removedOption = question.options.find((option) => option.id === optionId);
      const nextOptions = question.options.filter((option) => option.id !== optionId);
      return {
        ...question,
        options: nextOptions,
        correctOptionValue:
          question.correctOptionValue === removedOption?.value
            ? nextOptions[0]?.value ?? ''
            : question.correctOptionValue,
        correctOptionValues: (question.correctOptionValues ?? []).filter((value) => value !== removedOption?.value),
      };
    });
  };

  const updateScenarioSource = (sourceId: string, updater: (source: ProgramScenarioSource) => ProgramScenarioSource) => {
    setProgramForm((current) => ({
      ...current,
      scenarioSources: current.scenarioSources.map((source) => (source.id === sourceId ? updater(source) : source)),
    }));
  };

  const removeScenarioSource = (sourceId: string) => {
    setProgramForm((current) => ({
      ...current,
      scenarioSources: current.scenarioSources.filter((source) => source.id !== sourceId),
    }));
  };

  const setAllScenarioSourcesQuestionnaireUsage = (enabled: boolean) => {
    setProgramForm((current) => ({
      ...current,
      scenarioSources: current.scenarioSources.map((source) => ({
        ...source,
        useForQuestionnaireGeneration: enabled,
      })),
    }));
  };

  const restoreScenarioPickerScrollPosition = () => {
    if (typeof window === 'undefined') {
      return;
    }

    const targetScrollY = scenarioPickerScrollYRef.current;
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement) {
      activeElement.blur();
    }

    const restore = () => {
      window.scrollTo({ top: targetScrollY, behavior: 'auto' });
    };

    restore();
    requestAnimationFrame(() => {
      restore();
      requestAnimationFrame(restore);
    });
    window.setTimeout(restore, 0);
    window.setTimeout(restore, 120);
  };

  const openScenarioPicker = () => {
    if (typeof window !== 'undefined') {
      scenarioPickerScrollYRef.current = window.scrollY;
    }

    scenarioFileInputRef.current?.click();
  };

  const handleScenarioUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) {
      restoreScenarioPickerScrollPosition();
      return;
    }

    setIsUploadingScenarios(true);
    setQuestionnaireAiFeedback('');

    const nextSources: ProgramScenarioSource[] = [];
    for (const file of files) {
      const uploadResult = await uploadServerAdminDocumentSource(file);
      if (!uploadResult.ok) {
        setFeedback({
          tone: 'error',
          message: uploadResult.message,
        });
        setIsUploadingScenarios(false);
        restoreScenarioPickerScrollPosition();
        return;
      }

      nextSources.push({
        id: createClientId(),
        title: buildScenarioSourceTitle(file.name),
        summary: '',
        useForQuestionnaireGeneration: true,
        sourceFile: {
          assetId: uploadResult.asset.assetId,
          kind: 'static_pdf',
          url: uploadResult.asset.url,
          fileName: uploadResult.asset.fileName,
          mimeType: uploadResult.asset.mimeType,
          size: uploadResult.asset.size,
        },
      });
    }

    setProgramForm((current) => ({
      ...current,
      scenarioSources: [...current.scenarioSources, ...nextSources],
    }));
    setFeedback({
      tone: 'success',
      message:
        nextSources.length === 1
          ? 'Le scénario source a été ajouté à la fiche.'
          : `${nextSources.length} scénarios source ont été ajoutés à la fiche.`,
    });
    setIsUploadingScenarios(false);
    restoreScenarioPickerScrollPosition();
  };

  const handleGenerateProgramQuestionnaire = async (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]
  ) => {
    const parsedComposition = parseProgramQuestionnaireComposition(
      generatorQuestionCountByStage[stage],
      generatorCompositionByStage[stage]
    );
    if (!parsedComposition.ok) {
      setFeedback({
        tone: 'error',
        message: parsedComposition.message,
      });
      return;
    }

    const questionCount = parsedComposition.total;
    setGeneratingQuestionnaireStage(stage);
    setQuestionnaireAiFeedback('');

    const result = await generateServerProgramQuestionnaire(
      buildProgramFromForm(programForm),
      stage,
      questionCount,
      parsedComposition.composition,
      normalizeProgramKnowledgeAudiences(programForm.questionnaireOverrides[stage]?.knowledgeAudiences),
      questionnaireGenerationActor
    );

    if (!result.ok) {
      setFeedback({
        tone: 'error',
        message: result.message,
      });
      setGeneratingQuestionnaireStage(null);
      return;
    }

    setProgramForm((current) => ({
      ...current,
      questionnaireOverrides: {
        ...current.questionnaireOverrides,
        [stage]: {
          stage,
          isActive: current.questionnaireOverrides[stage]?.isActive !== false,
          sourceMode: 'ai_generated',
          knowledgeAudiences: normalizeProgramKnowledgeAudiences(current.questionnaireOverrides[stage]?.knowledgeAudiences),
          definition: cloneProgramQuestionnaireDefinition(result.questionnaire),
        },
      },
    }));
    setQuestionnaireAiFeedback(
      `${result.message}${result.generator !== 'fallback' && result.model ? ` Modèle : ${result.model}.` : ''}`
    );
    setFeedback({
      tone: 'success',
      message:
        result.generator !== 'fallback'
          ? `Le ${QUESTIONNAIRE_STAGE_LABELS[stage].toLowerCase()} a été généré par IA pour cette fiche.`
          : `Le ${QUESTIONNAIRE_STAGE_LABELS[stage].toLowerCase()} a été généré en mode local de secours.`,
    });
    setGeneratingQuestionnaireStage(null);
  };

  const applySuggestedGeneratorComposition = (stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) => {
    const suggestedComposition = getIdealProgramQuestionnaireComposition(stage, generatorQuestionCountByStage[stage]);
    setGeneratorCompositionByStage((current) => ({
      ...current,
      [stage]: buildProgramQuestionnaireCompositionState(suggestedComposition),
    }));
  };

  const handleImportProgramQuestionnaire = (stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number]) => {
    try {
      const fallbackDefinition = cloneProgramQuestionnaireDefinition(
        templatesDraft.candidateQuestionnaires[stage]
      );
      const importedDefinition = parseImportedProgramQuestionnaire(
        stage,
        questionnaireImportJsonByStage[stage],
        fallbackDefinition
      );
      setProgramForm((current) => ({
        ...current,
        questionnaireOverrides: {
          ...current.questionnaireOverrides,
        [stage]: {
          stage,
          isActive: current.questionnaireOverrides[stage]?.isActive !== false,
          sourceMode: 'json_import',
          knowledgeAudiences: normalizeProgramKnowledgeAudiences(current.questionnaireOverrides[stage]?.knowledgeAudiences),
          definition: importedDefinition,
        },
      },
    }));
      setQuestionnaireAiFeedback(
        `Le ${QUESTIONNAIRE_STAGE_LABELS[stage].toLowerCase()} a été importé depuis un brouillon IA collé.`
      );
      setFeedback({
        tone: 'success',
        message: `Le ${QUESTIONNAIRE_STAGE_LABELS[stage].toLowerCase()} a été rempli à partir du JSON collé.`,
      });
      setQuestionnaireImportJsonByStage((current) => ({
        ...current,
        [stage]: '',
      }));
    } catch (error) {
      setFeedback({
        tone: 'error',
        message:
          error instanceof Error && error.message.trim()
            ? error.message
            : "Le JSON collé n'a pas pu être interprété pour ce questionnaire.",
      });
    }
  };

  const handleOpenProgramQuestionnairePreview = (
    stage: (typeof PROGRAM_QUESTIONNAIRE_STAGE_ORDER)[number],
    questionnaire: CandidateQuestionnaireDefinition,
    options: {
      showCorrections?: boolean;
    } = {}
  ) => {
    const opened = openQuestionnairePreviewWindow(
      options.showCorrections === true
        ? `Corrigé candidat - ${QUESTIONNAIRE_STAGE_LABELS[stage]}`
        : `${QUESTIONNAIRE_STAGE_LABELS[stage]} - aperçu`,
      questionnaire,
      {
        heading:
          options.showCorrections === true
            ? `Corrigé candidat du ${buildProgramQuestionnairePreviewHeading(stage).toLowerCase()}`
            : buildProgramQuestionnairePreviewHeading(stage),
        helperText:
          options.showCorrections === true
            ? "Cette vue reprend les bonnes réponses et les explications qui seront utilisées pour le corrigé candidat envoyé par mail."
            : questionnaire.description,
        showCorrections: options.showCorrections,
      }
    );

    if (!opened) {
      setFeedback({
        tone: 'error',
        message: "Le navigateur a bloqué l’ouverture de la fenêtre d’aperçu. Autorise les pop-ups puis réessaie.",
      });
    }
  };

  return (
    <div className="grid gap-5">
      <section className="rounded-[1.4rem] border border-[var(--bd)] bg-white/[0.03] p-5 shadow-[0_16px_32px_rgba(2,6,23,0.16)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-4xl">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-lg font-semibold text-[var(--tx-1)]">Scénarios et références source</h3>
              <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-input)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                {programForm.scenarioSources.length} source{programForm.scenarioSources.length > 1 ? 's' : ''}
              </span>
              <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                {selectedScenarioSourceCount} retenue{selectedScenarioSourceCount > 1 ? 's' : ''} pour l’IA
              </span>
            </div>
            <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
              Dépose ici un ou plusieurs scénarios de simulation, fiches de cas, supports texte ou documents
              de référence. L’IA s’appuiera ensuite sur les objectifs pédagogiques et le public cible de la fiche,
              ainsi que sur les sources que tu coches ci-dessous, pour proposer des questionnaires spécifiques à cette formation.
            </p>
            <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">
              Les fichiers texte, Word et PDF texte sont mieux exploités automatiquement. Pour un document plus
              visuel ou un ancien fichier moins lisible, ajoute de préférence un court résumé ci-dessous pour guider la génération.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsScenarioSourcesExpanded((current) => !current)}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:border-violet-300 hover:text-[var(--tx-1)]"
            >
              {isScenarioSourcesExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              {isScenarioSourcesExpanded ? 'Réduire les sources' : 'Dérouler les sources'}
            </button>
          </div>
        </div>

        {isScenarioSourcesExpanded ? (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm">
              <div className="max-w-3xl">
                <p className="text-sm font-semibold text-[var(--tx-1)]">Ajouter des sources pour l’IA</p>
                <p className="mt-1 text-sm leading-7 text-[var(--tx-3)]">
                  Tu peux mélanger scénarios, référentiels, procédures, fiches de cas ou supports Word/PDF texte.
                  Garde dans cette banque tout ce qui est utile, puis coche seulement les scénarios réellement retenus pour la génération des questionnaires.
                </p>
              </div>
              <div className="shrink-0">
                <input
                  ref={scenarioFileInputRef}
                  type="file"
                  multiple
                  onChange={(event) => void handleScenarioUpload(event)}
                  className="sr-only"
                  accept=".pdf,.txt,.md,.markdown,.json,.csv,.doc,.docx"
                />
                <button
                  type="button"
                  onClick={openScenarioPicker}
                  disabled={isUploadingScenarios}
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-500/10 px-4 py-2.5 text-sm font-semibold text-[var(--accent)] transition hover:bg-cyan-500/15 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <Plus className="h-4 w-4" />
                  {isUploadingScenarios ? 'Téléversement…' : 'Ajouter des sources'}
                </button>
              </div>
            </div>

            {programForm.scenarioSources.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--bd-hi)] bg-white/[0.03] px-4 py-4 text-sm leading-7 text-[var(--tx-4)]">
                Aucune source n’est encore rattachée à cette fiche. La génération IA peut fonctionner avec les
                objectifs pédagogiques et le public cible seuls, mais les scénarios et références rendent les
                questionnaires beaucoup plus pertinents.
              </div>
            ) : null}

            {programForm.scenarioSources.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.2rem] border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-3 text-sm">
                <div className="text-[var(--tx-2)]">
                  <span className="font-semibold text-[var(--tx-1)]">{selectedScenarioSourceCount}</span> source
                  {selectedScenarioSourceCount > 1 ? 's' : ''} participent actuellement à l’élaboration des questionnaires.
                  En pratique, garde surtout les scénarios réellement joués sur cette fiche, souvent autour de 4.
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setAllScenarioSourcesQuestionnaireUsage(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)]"
                  >
                    Tout inclure
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllScenarioSourcesQuestionnaireUsage(false)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg-hi)]"
                  >
                    Tout exclure
                  </button>
                </div>
              </div>
            ) : null}

            {programForm.scenarioSources.map((source, index) => (
              <div key={source.id} className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/85">
                      Source {index + 1}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--tx-3)]">
                      <span className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--tx-2)]">
                        {source.sourceFile.fileName}
                      </span>
                      {typeof source.sourceFile.size === 'number' ? (
                        <span>{Math.round(source.sourceFile.size / 1024)} Ko</span>
                      ) : null}
                      {source.sourceFile.url ? (
                        <a
                          href={source.sourceFile.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-[var(--accent)] underline-offset-4 hover:underline"
                        >
                          Ouvrir le fichier
                        </a>
                      ) : null}
                      <span
                        className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${
                          source.useForQuestionnaireGeneration !== false
                            ? 'bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)] ring-[var(--badge-ok-bd)]'
                            : 'bg-[var(--bg-input)] text-[var(--tx-3)] ring-[var(--bd)]'
                        }`}
                      >
                        {source.useForQuestionnaireGeneration !== false ? 'Retenue pour l’IA' : 'Conservée hors génération'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ToggleChip
                      label={
                        source.useForQuestionnaireGeneration !== false
                          ? 'Incluse dans les questionnaires'
                          : 'Exclue des questionnaires'
                      }
                      checked={source.useForQuestionnaireGeneration !== false}
                      onClick={() =>
                        updateScenarioSource(source.id, (currentSource) => ({
                          ...currentSource,
                          useForQuestionnaireGeneration: currentSource.useForQuestionnaireGeneration === false,
                        }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => removeScenarioSource(source.id)}
                      className="inline-flex items-center gap-2 rounded-xl border border-red-400/20 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-[var(--badge-err-tx)] transition hover:bg-red-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                      Retirer
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
                  <Field
                    label="Titre de la source"
                    value={source.title}
                    onChange={(value) =>
                      updateScenarioSource(source.id, (currentSource) => ({
                        ...currentSource,
                        title: value,
                      }))
                    }
                  />
                  <TextareaField
                    label="Résumé exploitable par l’IA"
                    value={source.summary}
                    onChange={(value) =>
                      updateScenarioSource(source.id, (currentSource) => ({
                        ...currentSource,
                        summary: value,
                      }))
                    }
                    rows={3}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-[1.2rem] border border-dashed border-[var(--bd-hi)] bg-[var(--bg-input)] px-4 py-4 text-sm leading-7 text-[var(--tx-3)]">
            {collapsedPreviewMode === 'minimal' ? (
              <span>
                {programForm.scenarioSources.length} source{programForm.scenarioSources.length > 1 ? 's' : ''} rattachée
                {programForm.scenarioSources.length > 1 ? 's' : ''}, dont {selectedScenarioSourceCount} retenue
                {selectedScenarioSourceCount > 1 ? 's' : ''} pour l’IA. Déroule si tu veux ajouter, éditer ou sélectionner les références.
              </span>
            ) : (
              <span>
                Tiroir réduit. Cette fiche contient actuellement {programForm.scenarioSources.length} source
                {programForm.scenarioSources.length > 1 ? 's' : ''}, dont {selectedScenarioSourceCount} utilisée
                {selectedScenarioSourceCount > 1 ? 's' : ''} pour la génération IA. Déroule la section pour ajouter,
                ouvrir, résumer ou sélectionner les documents.
              </span>
            )}
          </div>
        )}
      </section>

      <section className="rounded-[1.4rem] border border-[var(--bd)] bg-white/[0.03] p-5 shadow-[0_16px_32px_rgba(2,6,23,0.16)]">
        <div className="flex flex-col gap-4">
          <div className="max-w-4xl">
            <h3 className="text-lg font-semibold text-[var(--tx-1)]">Pré-test, post-test, satisfaction et J+90</h3>
            <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
              Pour le pré-test, le post-test et le questionnaire J+90, chaque fiche choisit maintenant
              explicitement son mode principal : URL externe, import JSON, ou génération IA sur la base des
              scénarios retenus dans la banque ci-dessus. Le questionnaire de satisfaction reste générique pour toutes les fiches.
            </p>
            <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">
              La génération IA tient compte du public cible de la fiche. Si aucune source n’est retenue, elle
              s’appuiera seulement sur les objectifs et le public cible. Pour un JSON externe, ce ciblage dépend
              du contenu que tu importes.
            </p>
          </div>
        </div>

        {questionnaireAiFeedback ? (
          <div className="mt-4 rounded-xl border border-violet-400/20 bg-violet-500/10 px-4 py-3 text-sm text-[var(--tx-1)]">
            {questionnaireAiFeedback}
          </div>
        ) : null}

        <div className="mt-5 grid gap-5">
          {PROGRAM_QUESTIONNAIRE_STAGE_ORDER.map((stage) => {
            const stageTheme = PROGRAM_QUESTIONNAIRE_STAGE_THEME[stage];
            const override = programForm.questionnaireOverrides[stage];
            const questionnaireConfig = ensureProgramQuestionnaireOverride(stage, programForm.questionnaireOverrides);
            const effectiveQuestionnaire = questionnaireConfig.definition ?? templatesDraft.candidateQuestionnaires[stage];
            const isUrlMode = questionnaireConfig.sourceMode === 'url';
            const isJsonMode = questionnaireConfig.sourceMode === 'json_import';
            const isAiMode = questionnaireConfig.sourceMode === 'ai_generated';
            const isExpanded = expandedQuestionnaireCards[stage];
            const isActive = questionnaireConfig.isActive !== false;
            const knowledgeAudiences = normalizeProgramKnowledgeAudiences(questionnaireConfig.knowledgeAudiences);
            const sourceModeLabel =
              questionnaireConfig.sourceMode === 'url'
                ? 'URL externe'
                : questionnaireConfig.sourceMode === 'ai_generated'
                  ? 'IA'
                  : 'JSON / intégré';
            const activationLabel = getProgramQuestionnaireActivationLabel(stage, isActive);
            const activationHelper = getProgramQuestionnaireActivationHelper(stage);
            const suggestedGenerationComposition = getIdealProgramQuestionnaireComposition(
              stage,
              generatorQuestionCountByStage[stage]
            );
            const configuredGenerationComposition = generatorCompositionByStage[stage];
            const configuredGenerationTotal =
              Math.max(0, Math.round(Number(configuredGenerationComposition.selfAssessmentCount) || 0)) +
              Math.max(0, Math.round(Number(configuredGenerationComposition.knowledgeQuestionCount) || 0)) +
              Math.max(0, Math.round(Number(configuredGenerationComposition.freeTextCount) || 0));
            const isSuggestedGenerationComposition =
              configuredGenerationComposition.selfAssessmentCount === String(suggestedGenerationComposition.selfAssessmentCount) &&
              configuredGenerationComposition.knowledgeQuestionCount === String(suggestedGenerationComposition.knowledgeQuestionCount) &&
              configuredGenerationComposition.freeTextCount === String(suggestedGenerationComposition.freeTextCount);
            const previewQuestions = effectiveQuestionnaire.questions.slice(0, 3);
            const hasKnowledgeCheckQuestions = effectiveQuestionnaire.questions.some(
              (question) =>
                (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
                question.evaluationMode === 'knowledge_check'
            );
            const supportsCorrectionMail = stage === 'pre_test' || stage === 'post_test';
            const correctionMailEnabled =
              stage === 'pre_test'
                ? programForm.questionnaireMailSettings.sendPreTestCorrectionEmail
                : programForm.questionnaireMailSettings.sendPostTestCorrectionEmail;
            const correctionDeliveryTiming =
              stage === 'pre_test'
                ? programForm.questionnaireMailSettings.preTestCorrectionDeliveryTiming
                : programForm.questionnaireMailSettings.postTestCorrectionDeliveryTiming;
            const showDetailedCollapsedPreview = isExpanded || collapsedPreviewMode === 'full';

            return (
              <section
                key={stage}
                className={`rounded-[1.3rem] border p-5 shadow-sm ${stageTheme.shellClassName}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-4xl">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className={`h-2.5 w-10 rounded-full ${stageTheme.markerClassName}`} />
                      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--tx-1)]">
                        {QUESTIONNAIRE_STAGE_LABELS[stage]}
                      </p>
                    </div>
                    <h3 className="mt-1 text-xl font-bold text-[var(--tx-1)]">
                      {isUrlMode ? `Lien externe ${QUESTIONNAIRE_STAGE_LABELS[stage].toLowerCase()}` : effectiveQuestionnaire.title}
                    </h3>
                    <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
                      {stage === 'pre_test'
                        ? 'Cette carte pilote l’étape de pré-test sur tablette pendant le parcours Jour J.'
                        : stage === 'post_test'
                          ? 'Cette carte pilote l’étape de post-test de fin de session, et peut déclencher le corrigé par mail.'
                          : 'Cette carte pilote le questionnaire à 3 mois envoyé via le lien public signé J+90.'}
                    </p>
                    {!isUrlMode ? (
                      <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">
                        Questions de connaissance ciblées :{' '}
                        <span className="font-semibold text-[var(--tx-2)]">
                          {knowledgeAudiences.map(getKnowledgeAudienceLabel).join(' · ')}
                        </span>
                      </p>
                    ) : null}
                    {questionnaireSupportDocumentsByStage[stage].length > 0 ? (
                      <div className="mt-3 rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-3 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                          Support complémentaire lié à cette étape
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {questionnaireSupportDocumentsByStage[stage].map(({ assignment, document }) => (
                            <span
                              key={`program-stage-support-${stage}-${assignment.documentId}`}
                              className={`rounded-full border px-3 py-1 text-xs font-semibold text-[var(--tx-1)] ${stageTheme.badgeClassName}`}
                            >
                              {document.title}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-3 py-1 text-xs font-semibold text-[var(--tx-1)] ${stageTheme.badgeClassName}`}>
                      {sourceModeLabel}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
                        isActive
                          ? 'border border-emerald-500/20 bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)] ring-emerald-500/20'
                          : 'border border-amber-500/20 bg-[var(--badge-warn-bg)] text-[var(--badge-warn-tx)] ring-amber-500/20'
                      }`}
                    >
                      {activationLabel}
                    </span>
                    {override ? (
                      <button
                        type="button"
                        onClick={() => clearProgramQuestionnaireOverride(stage)}
                        className="inline-flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-[var(--badge-warn-tx)] transition hover:bg-amber-500/15"
                      >
                        Réinitialiser cette carte
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedQuestionnaireCards((current) => ({
                          ...current,
                          [stage]: !current[stage],
                        }))
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--tx-1)] transition hover:border-violet-300 hover:text-[var(--tx-1)]"
                    >
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      {isExpanded ? 'Réduire' : 'Dérouler'}
                    </button>
                  </div>
                </div>

                {showDetailedCollapsedPreview ? (
                  <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
                    <div className={`rounded-[1.2rem] border bg-[var(--card-bg)] p-4 shadow-sm ${stageTheme.panelClassName}`}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-[var(--tx-1)]">Aperçu actuel</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full border bg-[var(--bg-input)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)] ${stageTheme.previewBadgeClassName}`}>
                            {isUrlMode
                              ? 'Lien externe'
                              : `${effectiveQuestionnaire.questions.length} question${
                                  effectiveQuestionnaire.questions.length > 1 ? 's' : ''
                                }`}
                          </span>
                          {!isUrlMode ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenProgramQuestionnairePreview(stage, effectiveQuestionnaire)
                              }
                              className="inline-flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/12 px-3 py-2 text-xs font-semibold text-[var(--tx-1)] transition hover:bg-violet-500/18"
                            >
                              <Eye className="h-4 w-4" />
                              Consulter le questionnaire généré
                            </button>
                          ) : null}
                          {supportsCorrectionMail && !isUrlMode && hasKnowledgeCheckQuestions ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenProgramQuestionnairePreview(stage, effectiveQuestionnaire, {
                                  showCorrections: true,
                                })
                              }
                              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/12 px-3 py-2 text-xs font-semibold text-[var(--badge-ok-tx)] transition hover:bg-emerald-500/18"
                            >
                              <Sparkles className="h-4 w-4" />
                              Consulter le corrigé candidat
                            </button>
                          ) : null}
                        </div>
                      </div>
                      {isUrlMode ? (
                        <div className="mt-3 space-y-2 text-sm leading-7 text-[var(--tx-2)]">
                          <p className="font-semibold break-all text-[var(--tx-1)]">
                            {questionnaireConfig.externalUrl || 'Aucune URL renseignée pour le moment'}
                          </p>
                          <p>
                            Ce lien externe sera affiché en plein écran
                            {stage === 'follow_up' ? ' sur la page publique J+90' : ' dans le parcours Jour J'}
                            {' '}lorsque cette carte est active.
                          </p>
                        </div>
                      ) : (
                        <div className="mt-3 space-y-3">
                          <div>
                            <p className="text-sm font-semibold text-[var(--tx-1)]">{effectiveQuestionnaire.title}</p>
                            <p className="mt-1 text-sm leading-7 text-[var(--tx-2)]">
                              {effectiveQuestionnaire.description || 'Aucun texte d’introduction n’est encore renseigné.'}
                            </p>
                          </div>
                          <div className="space-y-2">
                            {previewQuestions.map((question, previewIndex) => (
                              <div
                                key={`questionnaire-preview-${stage}-${question.id}`}
                                className={`rounded-xl border bg-[var(--bg-input)] px-3 py-3 ${stageTheme.previewBadgeClassName}`}
                              >
                                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--tx-2)]">
                                  Question {previewIndex + 1}
                                </p>
                                <p className="mt-1 text-sm font-medium text-[var(--tx-1)]">{question.prompt}</p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <p className="text-xs text-[var(--tx-3)]">
                                    {getProgramQuestionTypeLabel(stage, question)}
                                  </p>
                                  {(question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
                                  question.evaluationMode === 'knowledge_check' ? (
                                    <span className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--tx-2)]">
                                      {getKnowledgeAudienceLabel(
                                        question.audience === 'medical' || question.audience === 'paramedical'
                                          ? question.audience
                                          : 'all'
                                      )}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                            {effectiveQuestionnaire.questions.length > previewQuestions.length ? (
                              <p className="text-xs text-[var(--tx-3)]">
                                + {effectiveQuestionnaire.questions.length - previewQuestions.length} autre
                                {effectiveQuestionnaire.questions.length - previewQuestions.length > 1 ? 's questions' : ' question'}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-4">
                      <div className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm">
                        <p className="text-sm font-semibold text-[var(--tx-1)]">
                          {stage === 'follow_up' ? 'Activation du questionnaire J+90' : 'Activation dans le parcours Jour J'}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <ToggleChip
                            label={stage === 'follow_up' ? 'Actif' : 'Actif le Jour J'}
                            checked={isActive}
                            onClick={() =>
                              updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
                                ...currentConfig,
                                isActive: true,
                              }))
                            }
                          />
                          <ToggleChip
                            label={stage === 'follow_up' ? 'Inactif' : 'Non actif le Jour J'}
                            checked={!isActive}
                            onClick={() =>
                              updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
                                ...currentConfig,
                                isActive: false,
                              }))
                            }
                          />
                        </div>
                        <p className="mt-3 text-sm leading-7 text-[var(--tx-3)]">{activationHelper}</p>
                      </div>

                      <div className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm">
                        <p className="text-sm font-semibold text-[var(--tx-1)]">Mode principal de cette étape</p>
                        <p className="mt-2 text-sm leading-7 text-[var(--tx-3)]">
                          Ce réglage est propre à {QUESTIONNAIRE_STAGE_LABELS[stage].toLowerCase()}.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {PROGRAM_QUESTIONNAIRE_SOURCE_MODE_OPTIONS.map((option) => (
                            <ToggleChip
                              key={`program-questionnaire-mode-${stage}-${option.value}`}
                              label={option.shortLabel}
                              checked={questionnaireConfig.sourceMode === option.value}
                              onClick={() => setProgramQuestionnaireSourceMode(stage, option.value)}
                            />
                          ))}
                        </div>
                        <p className="mt-3 text-sm leading-7 text-[var(--tx-3)]">
                          {getProgramQuestionnaireSourceModeHelper(stage, questionnaireConfig.sourceMode)}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 rounded-[1.2rem] border border-dashed border-[var(--bd-hi)] bg-[var(--bg-input)] px-4 py-4 text-sm leading-7 text-[var(--tx-3)]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--tx-1)]">
                          {isUrlMode ? 'Lien externe configuré' : `${effectiveQuestionnaire.questions.length} question(s) prêtes`}
                        </p>
                        <p className="mt-1">
                          Carte réduite. Déroule pour éditer l’URL, importer un JSON, lancer l’IA ou modifier les questions en détail.
                        </p>
                      </div>
                      {!isUrlMode ? (
                        <button
                          type="button"
                          onClick={() => handleOpenProgramQuestionnairePreview(stage, effectiveQuestionnaire)}
                          className="inline-flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/12 px-3 py-2 text-xs font-semibold text-[var(--tx-1)] transition hover:bg-violet-500/18"
                        >
                          <Eye className="h-4 w-4" />
                          Consulter
                        </button>
                      ) : null}
                    </div>
                  </div>
                )}

                {isExpanded ? (
                  <>
                    {!isActive ? (
                      <div className="mt-5 rounded-[1.2rem] border border-amber-500/20 bg-[var(--badge-warn-bg)] px-4 py-4 text-sm leading-7 text-[var(--badge-warn-tx)]">
                        {stage === 'follow_up'
                          ? "Le questionnaire J+90 reste configuré, mais il est actuellement inactif. Aucune campagne automatique ne sera lancée tant que tu ne le réactives pas."
                          : "Ce questionnaire reste configuré, mais il est actuellement inactif. L’étape correspondante sera retirée du parcours Jour J tant que tu ne la réactives pas."}
                      </div>
                    ) : null}

                    {isUrlMode ? (
                      <div className="mt-5 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm">
                        <Field
                          label={stage === 'follow_up' ? 'URL du questionnaire J+90 externe' : 'URL du formulaire externe'}
                          value={questionnaireConfig.externalUrl ?? ''}
                          onChange={(value) => updateProgramQuestionnaireExternalUrl(stage, value)}
                          placeholder="https://forms.office.com/..."
                        />
                        <p className="mt-3 text-sm leading-7 text-[var(--tx-3)]">
                          {stage === 'follow_up'
                            ? 'Le mail J+90 ouvrira une page publique SIMGHEF, puis le formulaire externe sera affiché comme contenu principal.'
                            : 'Sur tablette, le lien sera affiché directement en plein écran dans le parcours Jour J.'}
                        </p>
                      </div>
                    ) : null}

                    {isJsonMode ? (
                      <div className="mt-5 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm">
                        <p className="text-sm font-semibold text-[var(--tx-1)]">Importer un JSON externe</p>
                        <p className="mt-1 text-sm leading-7 text-[var(--tx-3)]">
                          Colle ici le JSON généré par NotebookLM ou un autre assistant. Les blocs <code>```json</code> sont acceptés.
                        </p>
                        <p className="mt-1 text-sm leading-7 text-[var(--tx-3)]">
                          Si tu veux que ce brouillon reflète le public cible de la fiche, pense à l’indiquer au générateur externe avant import.
                        </p>
                        <p className="mt-1 text-sm leading-7 text-[var(--tx-3)]">
                          Tu peux aussi fournir un champ <code>audience</code> par question de connaissance :
                          <code>all</code>, <code>medical</code> ou <code>paramedical</code>.
                        </p>
                        <div className="mt-4">
                          <TextareaField
                            label="JSON à importer"
                            value={questionnaireImportJsonByStage[stage]}
                            onChange={(value) =>
                              setQuestionnaireImportJsonByStage((current) => ({
                                ...current,
                                [stage]: value,
                              }))
                            }
                            rows={10}
                          />
                        </div>
                        <div className="mt-4 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() => handleImportProgramQuestionnaire(stage)}
                            disabled={!questionnaireImportJsonByStage[stage].trim()}
                            className="inline-flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/12 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-violet-500/18 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Plus className="h-4 w-4" />
                            Créer le questionnaire depuis ce JSON
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setQuestionnaireImportJsonByStage((current) => ({
                                ...current,
                                [stage]: '',
                              }))
                            }
                            className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:border-violet-300 hover:text-[var(--tx-1)]"
                          >
                            Vider la zone
                          </button>
                        </div>
                        <p className="mt-3 text-sm text-[var(--tx-3)]">
                          Après import, le questionnaire normalisé s&apos;affiche juste en dessous comme version spécifique de cette fiche.
                        </p>
                      </div>
                    ) : null}

                    {isAiMode ? (
                      <div className="mt-5 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="max-w-3xl">
                            <p className="text-sm font-semibold text-[var(--tx-1)]">Génération par IA sur la base des scénarii</p>
                            <p className="mt-1 text-sm leading-7 text-[var(--tx-3)]">
                              {stage === 'pre_test'
                                ? 'L’IA s’appuie sur les objectifs pédagogiques et les scénarios déposés plus haut pour proposer un pré-test spécifique.'
                                : stage === 'post_test'
                                  ? 'Les mêmes scénarios source sont réutilisés automatiquement pour générer le post-test spécifique.'
                                  : 'Les mêmes scénarios source et objectifs sont réutilisés pour proposer le questionnaire J+90 spécifique.'}
                            </p>
                            <p className="mt-1 text-sm leading-7 text-[var(--tx-3)]">
                              Public cible pris en compte :{' '}
                              <span className="font-semibold text-[var(--tx-2)]">
                                {splitProgramListValue(programForm.publicTarget).length > 0
                                  ? splitProgramListValue(programForm.publicTarget).join(', ')
                                  : 'non précisé'}
                              </span>
                            </p>
                            <p className="mt-1 text-sm leading-7 text-[var(--tx-3)]">
                              Les auto-positionnements restent communs à tous. Les questions à choix peuvent être
                              réparties entre les publics cochés ci-dessous.
                            </p>
                          </div>
                          <div className="w-full max-w-2xl space-y-3">
                            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
                              <p className="text-sm font-semibold text-[var(--tx-1)]">
                                Destinataires des questions de connaissance
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <ToggleChip
                                  label="Médical"
                                  checked={knowledgeAudiences.includes('medical')}
                                  onClick={() => toggleProgramQuestionnaireKnowledgeAudience(stage, 'medical')}
                                />
                                <ToggleChip
                                  label="Paramédical"
                                  checked={knowledgeAudiences.includes('paramedical')}
                                  onClick={() => toggleProgramQuestionnaireKnowledgeAudience(stage, 'paramedical')}
                                />
                              </div>
                              <p className="mt-3 text-xs leading-6 text-[var(--tx-3)]">
                                La majorité des questions de connaissance reste commune aux deux profils. Seules
                                quelques questions réellement spécifiques sont réservées au public médical ou
                                paramédical. Chaque candidat ne verra ensuite que les questions correspondant à son
                                profil.
                              </p>
                            </div>
                            <Field
                              label="Nombre de questions visibles par profil"
                              type="number"
                              value={generatorQuestionCountByStage[stage]}
                              onChange={(value) =>
                                setGeneratorQuestionCountByStage((current) => ({
                                  ...current,
                                  [stage]: value,
                                }))
                              }
                            />
                            <p className="-mt-1 text-xs leading-6 text-[var(--tx-3)]">
                              L’IA peut générer jusqu’à {MAX_GENERATED_QUESTION_COUNT} questions visibles par profil.
                              Si plusieurs publics sont cochés, le questionnaire stocké peut contenir davantage de
                              questions au total pour que chaque profil voie bien ce volume. Tu pourras ensuite
                              supprimer celles que tu ne gardes pas, en ajouter d’autres, ou retoucher le contenu.
                            </p>
                            <div className="grid gap-3 md:grid-cols-3">
                              <Field
                                label="Auto-positionnement"
                                type="number"
                                value={configuredGenerationComposition.selfAssessmentCount}
                                onChange={(value) =>
                                  setGeneratorCompositionByStage((current) => ({
                                    ...current,
                                    [stage]: {
                                      ...current[stage],
                                      selfAssessmentCount: value,
                                    },
                                  }))
                                }
                              />
                              <Field
                                label={getStageKnowledgeLabel(stage)}
                                type="number"
                                value={configuredGenerationComposition.knowledgeQuestionCount}
                                onChange={(value) =>
                                  setGeneratorCompositionByStage((current) => ({
                                    ...current,
                                    [stage]: {
                                      ...current[stage],
                                      knowledgeQuestionCount: value,
                                    },
                                  }))
                                }
                              />
                              <Field
                                label="Questions libres"
                                type="number"
                                value={configuredGenerationComposition.freeTextCount}
                                onChange={(value) =>
                                  setGeneratorCompositionByStage((current) => ({
                                    ...current,
                                    [stage]: {
                                      ...current[stage],
                                      freeTextCount: value,
                                    },
                                  }))
                                }
                              />
                            </div>
                            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3 text-xs leading-6 text-[var(--tx-3)]">
                              <p>
                                Ratio conseillé : {suggestedGenerationComposition.selfAssessmentCount} auto-positionnement,{' '}
                                {suggestedGenerationComposition.knowledgeQuestionCount} {getStageKnowledgeLabel(stage).toLowerCase()},{' '}
                                {suggestedGenerationComposition.freeTextCount} libre finale.
                              </p>
                              <p className="mt-1">
                                Total configuré : {configuredGenerationTotal} /{' '}
                                {clampProgramGeneratedQuestionCount(generatorQuestionCountByStage[stage])}
                                {isSuggestedGenerationComposition ? ' · ratio conseillé appliqué' : ''}
                              </p>
                              <div className="mt-3">
                                <button
                                  type="button"
                                  onClick={() => applySuggestedGeneratorComposition(stage)}
                                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--tx-1)] transition hover:border-violet-300 hover:bg-violet-500/10"
                                >
                                  Appliquer le ratio idéal suggéré
                                </button>
                              </div>
                            </div>
                            <AiActionButton
                              label={
                                generatingQuestionnaireStage === stage
                                  ? 'Génération…'
                                  : 'Générer un brouillon de questionnaire'
                              }
                              icon={<Sparkles className="h-4 w-4" />}
                              onClick={() => void handleGenerateProgramQuestionnaire(stage)}
                              disabled={generatingQuestionnaireStage !== null}
                              fullWidth
                            />
                          </div>
                        </div>
                        <p className="mt-3 text-sm text-[var(--tx-3)]">
                          Le brouillon généré s&apos;affiche juste en dessous et devient la version spécifique de cette fiche.
                        </p>
                      </div>
                    ) : null}

                    {supportsCorrectionMail ? (
                      <div className="mt-5 rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <p className="text-sm font-semibold text-[var(--tx-1)]">
                              {stage === 'pre_test'
                                ? 'Envoi optionnel du corrigé pré-test'
                                : 'Envoi optionnel du corrigé post-test'}
                            </p>
                            <p className="mt-1 text-sm leading-7 text-[var(--tx-3)]">
                              {stage === 'pre_test'
                                ? 'Si le pré-test contient des questions de connaissance, l’application peut envoyer les bonnes réponses et une explication succincte par mail, soit juste après le pré-test, soit à la fin du parcours.'
                                : 'Si le post-test contient des questions corrigées, l’application peut envoyer les bonnes réponses et une explication succincte par mail.'}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <ToggleChip
                              label="Corrigé par mail activé"
                              checked={correctionMailEnabled}
                              onClick={() =>
                                setProgramForm((current) => ({
                                  ...current,
                                  questionnaireMailSettings: {
                                    ...current.questionnaireMailSettings,
                                    ...(stage === 'pre_test'
                                      ? { sendPreTestCorrectionEmail: true }
                                      : { sendPostTestCorrectionEmail: true }),
                                  },
                                }))
                              }
                            />
                            <ToggleChip
                              label="Corrigé par mail désactivé"
                              checked={!correctionMailEnabled}
                              onClick={() =>
                                setProgramForm((current) => ({
                                  ...current,
                                  questionnaireMailSettings: {
                                    ...current.questionnaireMailSettings,
                                    ...(stage === 'pre_test'
                                      ? { sendPreTestCorrectionEmail: false }
                                      : { sendPostTestCorrectionEmail: false }),
                                  },
                                }))
                              }
                            />
                          </div>
                        </div>
                        <div className="mt-4 max-w-sm">
                          <SelectField
                            label="Moment d’envoi du corrigé"
                            value={correctionDeliveryTiming}
                            onChange={(value) =>
                              setProgramForm((current) => ({
                                ...current,
                                questionnaireMailSettings: {
                                  ...current.questionnaireMailSettings,
                                  ...(stage === 'pre_test'
                                    ? {
                                        preTestCorrectionDeliveryTiming:
                                          value === 'after_pre_test' ? 'after_pre_test' : 'after_completion',
                                      }
                                    : {
                                        postTestCorrectionDeliveryTiming:
                                          value === 'after_post_test' ? 'after_post_test' : 'after_completion',
                                      }),
                                },
                              }))
                            }
                            options={
                              stage === 'pre_test'
                                ? [
                                    { value: 'after_pre_test', label: 'Dès le pré-test' },
                                    { value: 'after_completion', label: 'En fin de parcours Jour J' },
                                  ]
                                : [
                                    { value: 'after_post_test', label: 'Dès le post-test' },
                                    { value: 'after_completion', label: 'En fin de parcours Jour J' },
                                  ]
                            }
                          />
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          {hasKnowledgeCheckQuestions && !isUrlMode ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenProgramQuestionnairePreview(stage, effectiveQuestionnaire, {
                                  showCorrections: true,
                                })
                              }
                              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/12 px-4 py-2.5 text-sm font-semibold text-[var(--badge-ok-tx)] transition hover:bg-emerald-500/18"
                            >
                              <Eye className="h-4 w-4" />
                              Consulter le corrigé candidat
                            </button>
                          ) : null}
                          <p className="text-sm leading-7 text-[var(--tx-3)]">
                            {stage === 'pre_test'
                              ? 'Quand le pré-test vient d’un JSON externe ou d’une génération IA, le mail reprend les bonnes réponses et les explications du questionnaire courant.'
                              : 'Quand le post-test vient d’un JSON externe ou d’une génération IA, le mail reprend les bonnes réponses et les explications du questionnaire courant.'}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {!isUrlMode ? (
                      <div className="mt-5 space-y-4">
                        <div className="grid gap-4 lg:grid-cols-[1fr_14rem]">
                          <Field
                            label="Titre"
                            value={effectiveQuestionnaire.title}
                            onChange={(value) =>
                              updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
                                ...currentConfig,
                                definition: {
                                  ...effectiveQuestionnaire,
                                  title: value,
                                },
                              }))
                            }
                          />
                          <SelectField
                            label="Calcul du score"
                            value={effectiveQuestionnaire.scoringMode}
                            onChange={() =>
                              updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
                                ...currentConfig,
                                definition: {
                                  ...effectiveQuestionnaire,
                                  scoringMode: 'sum',
                                },
                              }))
                            }
                            options={[{ value: 'sum', label: 'Score cumulé' }]}
                          />
                        </div>

                        <TextareaField
                          label={stage === 'follow_up' ? 'Texte de description du questionnaire' : 'Texte d’introduction'}
                          value={effectiveQuestionnaire.description}
                          onChange={(value) =>
                            updateProgramQuestionnaireOverride(stage, (currentConfig) => ({
                              ...currentConfig,
                              definition: {
                                ...effectiveQuestionnaire,
                                description: value,
                              },
                            }))
                          }
                          rows={3}
                        />

                        {stage === 'follow_up' ? (
                          <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3 text-sm leading-7 text-[var(--tx-2)]">
                            Le texte d’accueil public du lien J+90 est généré automatiquement avec la thématique de la session. Le texte ci-dessus décrit seulement le questionnaire lui-même.
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-[var(--tx-1)]">Questions du questionnaire</p>
                            <p className="mt-1 text-sm text-[var(--tx-2)]">
                              Tu peux mélanger auto-positionnement, {getStageKnowledgeLabel(stage).toLowerCase()} et une réponse libre de fin.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => addProgramQuestionnaireQuestion(stage)}
                            className="inline-flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/12 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-violet-500/18"
                          >
                            <Plus className="h-4 w-4" />
                            Ajouter une question
                          </button>
                        </div>

                        <div className="space-y-4">
                          {effectiveQuestionnaire.questions.map((question, questionIndex) => (
                            <div
                              key={question.id}
                              className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-violet-300">
                                    Question {questionIndex + 1}
                                  </p>
                                  <p className="mt-1 text-sm text-[var(--tx-2)]">
                                    ID technique : <span className="font-semibold text-[var(--tx-1)]">{question.id}</span>
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeProgramQuestionnaireQuestion(stage, question.id)}
                                  disabled={effectiveQuestionnaire.questions.length <= 1}
                                  className="inline-flex items-center gap-2 rounded-xl border border-red-400/20 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-[var(--badge-err-tx)] transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Supprimer
                                </button>
                              </div>

                              <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_14rem_14rem_10rem]">
                                <TextareaField
                                  label="Question"
                                  value={question.prompt}
                                  onChange={(value) =>
                                    updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                      ...currentQuestion,
                                      prompt: value,
                                    }))
                                  }
                                  rows={2}
                                />
                                <SelectField
                                  label="Type de réponse"
                                  value={question.kind}
                                  onChange={(value) =>
                                    updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                      ...currentQuestion,
                                      kind:
                                        value === 'text'
                                          ? 'text'
                                          : value === 'multiple_choice'
                                            ? 'multiple_choice'
                                            : 'single_choice',
                                      evaluationMode:
                                        value === 'text'
                                          ? 'self_assessment'
                                          : currentQuestion.evaluationMode === 'knowledge_check'
                                            ? 'knowledge_check'
                                            : 'self_assessment',
                                      audience:
                                        value === 'text'
                                          ? 'all'
                                          : currentQuestion.evaluationMode === 'knowledge_check'
                                            ? currentQuestion.audience === 'medical' || currentQuestion.audience === 'paramedical'
                                              ? currentQuestion.audience
                                              : 'all'
                                            : 'all',
                                      options:
                                        value === 'text'
                                          ? []
                                          : currentQuestion.options.length > 0
                                            ? currentQuestion.options
                                            : [
                                                {
                                                  id: createProgramOptionId(),
                                                  label: 'Option 1',
                                                  value: 'option_1',
                                                  score: 0,
                                                },
                                                {
                                                  id: createProgramOptionId(),
                                                  label: 'Option 2',
                                                  value: 'option_2',
                                                  score: 1,
                                                },
                                              ],
                                      correctOptionValue:
                                        value === 'text' || value === 'multiple_choice'
                                          ? ''
                                          : currentQuestion.evaluationMode === 'knowledge_check'
                                            ? currentQuestion.correctOptionValue || currentQuestion.options[0]?.value || 'option_1'
                                            : '',
                                      correctOptionValues:
                                        value === 'multiple_choice'
                                          ? Array.isArray(currentQuestion.correctOptionValues)
                                            ? currentQuestion.correctOptionValues
                                            : []
                                          : [],
                                      correctionExplanation: value === 'text' ? '' : currentQuestion.correctionExplanation,
                                    }))
                                  }
                                  options={QUESTIONNAIRE_KIND_OPTIONS}
                                />
                                <SelectField
                                  label="Nature pédagogique"
                                  value={question.kind === 'text' ? 'self_assessment' : question.evaluationMode}
                                  onChange={(value) =>
                                    updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                      ...currentQuestion,
                                      evaluationMode:
                                        currentQuestion.kind !== 'text' && value === 'knowledge_check'
                                          ? 'knowledge_check'
                                          : 'self_assessment',
                                      audience:
                                        currentQuestion.kind !== 'text' && value === 'knowledge_check'
                                          ? currentQuestion.audience === 'medical' || currentQuestion.audience === 'paramedical'
                                            ? currentQuestion.audience
                                            : 'all'
                                          : 'all',
                                      correctOptionValue:
                                        currentQuestion.kind === 'single_choice' && value === 'knowledge_check'
                                          ? currentQuestion.correctOptionValue || currentQuestion.options[0]?.value || ''
                                          : '',
                                      correctOptionValues:
                                        currentQuestion.kind === 'multiple_choice' && value === 'knowledge_check'
                                          ? Array.isArray(currentQuestion.correctOptionValues)
                                            ? currentQuestion.correctOptionValues
                                            : []
                                          : [],
                                      correctionExplanation:
                                        currentQuestion.kind !== 'text' && value === 'knowledge_check'
                                          ? currentQuestion.correctionExplanation
                                          : '',
                                    }))
                                  }
                                  options={QUESTIONNAIRE_EVALUATION_MODE_OPTIONS}
                                  disabled={question.kind === 'text'}
                                />
                                <label className="label">
                                  Réponse obligatoire
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                        ...currentQuestion,
                                        required: !currentQuestion.required,
                                      }))
                                    }
                                    className={`mt-2 inline-flex w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                                      question.required
                                        ? 'bg-violet-600 text-white hover:bg-violet-500'
                                        : 'border border-[var(--bd)] bg-[var(--bg-input)] text-[var(--tx-2)] hover:border-violet-300 hover:text-[var(--tx-1)]'
                                    }`}
                                  >
                                    {question.required ? 'Oui' : 'Non'}
                                  </button>
                                </label>
                              </div>

                              <div className="mt-4 grid gap-4 lg:grid-cols-3">
                                <TextareaField
                                  label="Texte d’aide"
                                  value={question.description ?? ''}
                                  onChange={(value) =>
                                    updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                      ...currentQuestion,
                                      description: value,
                                    }))
                                  }
                                  rows={2}
                                />
                                <Field
                                  label="Texte indicatif / placeholder"
                                  value={question.placeholder ?? ''}
                                  onChange={(value) =>
                                    updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                      ...currentQuestion,
                                      placeholder: value,
                                    }))
                                  }
                                />
                                <SelectField
                                  label="Public visé"
                                  value={
                                    question.kind !== 'text' && question.evaluationMode === 'knowledge_check'
                                      ? question.audience === 'medical' || question.audience === 'paramedical'
                                        ? question.audience
                                        : 'all'
                                      : 'all'
                                  }
                                  onChange={(value) =>
                                    updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                      ...currentQuestion,
                                      audience:
                                        currentQuestion.kind !== 'text' && currentQuestion.evaluationMode === 'knowledge_check'
                                          ? value === 'medical' || value === 'paramedical'
                                            ? value
                                            : 'all'
                                          : 'all',
                                    }))
                                  }
                                  options={QUESTIONNAIRE_AUDIENCE_OPTIONS}
                                  disabled={question.kind === 'text' || question.evaluationMode !== 'knowledge_check'}
                                />
                              </div>

                              {question.kind === 'single_choice' || question.kind === 'multiple_choice' ? (
                                <div className="mt-4 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                      <p className="text-sm font-semibold text-[var(--tx-1)]">Options de réponse</p>
                                      <p className="mt-1 text-sm text-[var(--tx-3)]">
                                        Ajuste le libellé, la valeur technique et le score de chaque option.
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => addProgramQuestionnaireOption(stage, question.id)}
                                      className="inline-flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/12 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-violet-500/18"
                                    >
                                      <Plus className="h-4 w-4" />
                                      Ajouter une option
                                    </button>
                                  </div>

                                  <div className="mt-4 space-y-3">
                                    {question.options.map((option) => (
                                      <div
                                        key={option.id}
                                        className="grid gap-3 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-3 lg:grid-cols-[1fr_12rem_8rem_auto]"
                                      >
                                        <Field
                                          label="Libellé"
                                          value={option.label}
                                          onChange={(value) =>
                                            updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                              ...currentQuestion,
                                              options: currentQuestion.options.map((currentOption) =>
                                                currentOption.id === option.id
                                                  ? {
                                                      ...currentOption,
                                                      label: value,
                                                    }
                                                  : currentOption
                                              ),
                                            }))
                                          }
                                        />
                                        <Field
                                          label="Valeur technique"
                                          value={option.value}
                                          onChange={(value) =>
                                            updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                              ...currentQuestion,
                                              options: currentQuestion.options.map((currentOption) =>
                                                currentOption.id === option.id
                                                  ? {
                                                      ...currentOption,
                                                      value,
                                                    }
                                                  : currentOption
                                              ),
                                              correctOptionValue:
                                                currentQuestion.correctOptionValue === option.value
                                                  ? value
                                                  : currentQuestion.correctOptionValue,
                                              correctOptionValues: (currentQuestion.correctOptionValues ?? []).map((currentValue) =>
                                                currentValue === option.value ? value : currentValue
                                              ),
                                            }))
                                          }
                                        />
                                        <Field
                                          label="Score"
                                          type="number"
                                          value={String(option.score)}
                                          onChange={(value) =>
                                            updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                              ...currentQuestion,
                                              options: currentQuestion.options.map((currentOption) =>
                                                currentOption.id === option.id
                                                  ? {
                                                      ...currentOption,
                                                      score: Number(value) || 0,
                                                    }
                                                  : currentOption
                                              ),
                                            }))
                                          }
                                        />
                                        <div className="flex items-end">
                                          <div className="flex w-full gap-2">
                                            {question.evaluationMode === 'knowledge_check' && question.kind === 'multiple_choice' ? (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                                    ...currentQuestion,
                                                    correctOptionValues: (currentQuestion.correctOptionValues ?? []).includes(option.value)
                                                      ? (currentQuestion.correctOptionValues ?? []).filter((value) => value !== option.value)
                                                      : [...(currentQuestion.correctOptionValues ?? []), option.value],
                                                  }))
                                                }
                                                className={`inline-flex h-[46px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition ${
                                                  (question.correctOptionValues ?? []).includes(option.value)
                                                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                                    : 'border border-[var(--bd)] bg-[var(--bg-input)] text-[var(--tx-2)] hover:border-emerald-300 hover:text-[var(--tx-1)]'
                                                }`}
                                              >
                                                Réponse juste
                                              </button>
                                            ) : null}
                                            <button
                                              type="button"
                                              onClick={() => removeProgramQuestionnaireOption(stage, question.id, option.id)}
                                              disabled={question.options.length <= 2}
                                              className="inline-flex h-[46px] w-full items-center justify-center rounded-xl border border-red-400/20 bg-white/[0.04] px-3 text-sm font-semibold text-[var(--badge-err-tx)] transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                            >
                                              Retirer
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>

                                  {question.evaluationMode === 'knowledge_check' ? (
                                    <div className="mt-4 grid gap-4 lg:grid-cols-[20rem_1fr]">
                                      {question.kind === 'single_choice' ? (
                                        <SelectField
                                          label="Bonne réponse attendue"
                                          value={question.correctOptionValue ?? ''}
                                          onChange={(value) =>
                                            updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                              ...currentQuestion,
                                              correctOptionValue: value,
                                            }))
                                          }
                                          options={question.options.map((option) => ({
                                            value: option.value,
                                            label: option.label,
                                          }))}
                                        />
                                      ) : (
                                        <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3 text-sm leading-7 text-[var(--tx-2)]">
                                          Plusieurs réponses justes sont possibles. Active-les directement dans la liste des options ci-dessous.
                                        </div>
                                      )}
                                      <TextareaField
                                        label="Explication du corrigé"
                                        value={question.correctionExplanation ?? ''}
                                        onChange={(value) =>
                                          updateProgramQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                            ...currentQuestion,
                                            correctionExplanation: value,
                                          }))
                                        }
                                        rows={3}
                                      />
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-5 rounded-[1.2rem] border border-dashed border-[var(--bd-hi)] bg-[var(--bg-input)] px-4 py-4 text-sm leading-7 text-[var(--tx-3)]">
                        Cette étape utilisera uniquement le lien externe saisi ci-dessus. Aucun questionnaire intégré ne sera affiché dans l’application pour cette fiche.
                      </div>
                    )}
                  </>
                ) : null}
              </section>
            );
          })}
        </div>

        {showGenericSatisfactionSummary ? (
          <div className="mt-5 rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-300">
              Questionnaire de satisfaction générique
            </p>
            <h3 className="mt-1 text-xl font-bold text-[var(--tx-1)]">
              {templatesDraft.candidateQuestionnaires.satisfaction.title}
            </h3>
            <p className="mt-2 max-w-4xl text-sm leading-7 text-[var(--tx-2)]">
              Ce questionnaire reste commun à toutes les formations. Il mesure la qualité des sujets traités, leur adéquation aux besoins, la durée, les pauses, l’expertise des formateurs, le rythme d’apprentissage, puis recueille les suggestions d’amélioration et ce que les candidats ont le plus apprécié.
            </p>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {templatesDraft.candidateQuestionnaires.satisfaction.questions.map((question) => (
                <div
                  key={`generic-satisfaction-${question.id}`}
                  className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3"
                >
                  <p className="text-sm font-semibold text-[var(--tx-1)]">{question.prompt}</p>
                  <p className="mt-2 text-sm text-[var(--tx-3)]">
                    {question.kind === 'text'
                      ? 'Champ libre'
                      : `${question.options.length} choix proposés dans le questionnaire générique`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {saveAction ? (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => void handleWorkspaceSave()}
              disabled={isSavingWorkspace}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {isSavingWorkspace ? 'Enregistrement…' : saveAction.label}
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

export default function AdminProgramsSection({
  canManagePrograms,
  trainerAccounts,
  questionnaireGenerationActor,
  adminView,
  feedback,
  setFeedback,
  programSearch,
  setProgramSearch,
  onRefreshCatalog,
  resetProgramEditor,
  setAdminView,
  filteredPrograms,
  beginEditProgram,
  handleProgramDeleteClick,
  formatDateLabel,
  handleProgramSubmit,
  programForm,
  createInitialProgramForm,
  setProgramForm,
  setProgramDocumentSelections,
  updateProgramForm,
  toggleSubcategory,
  updateProgramHeroImage,
  templatesDraft,
  documentMap,
  qualiopiProgramCoverageByProgramId,
  programDocumentSelections,
  updateProgramDocumentSelection,
  addProgramDocument,
  removeProgramDocument,
  toggleProgramDocumentAction,
  allowedTimingsForStage,
  toggleDeliveryTiming,
  isLegacyFiapSubcategory,
  canConfigureAdditionalCheckInStep,
  updateProgramDocumentAssignment,
  addSessionForm,
  removeSessionForm,
  updateSessionForm,
  openConferenceFlyerCreator,
  openConferenceFlyerEditor,
}: AdminProgramsSectionProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const programLabelSingular = isSoireesSite ? 'conférence' : 'formation';
  const programStageBeforeLabel = isSoireesSite ? 'avant la conférence' : 'avant la formation';
  const programStageDayLabel = isSoireesSite ? 'pendant la conférence' : 'le jour J';
  const programStageAfterLabel = isSoireesSite ? 'après la conférence' : 'après la formation';
  const [selectedFlyerDocumentId, setSelectedFlyerDocumentId] = useState('');

  const applySessionCapacityMode = (sessionId: string, capacityMode: SessionCapacityMode) => {
    setProgramForm((current) => ({
      ...current,
      sessions: current.sessions.map((session) => {
        if (session.id !== sessionId) return session;
        if (capacityMode === 'by_profile') return { ...session, capacityMode };

        const medicalQuota = capacityMode === 'top_13_shared' ? '13' : '4';
        const paramedicalQuota = capacityMode === 'top_13_shared' ? '13' : '9';
        return {
          ...session,
          capacityMode,
          ghefMedicalTotal: medicalQuota,
          ghefMedicalAvailable: medicalQuota,
          externalMedicalTotal: medicalQuota,
          externalMedicalAvailable: medicalQuota,
          ghefParamedicalTotal: paramedicalQuota,
          ghefParamedicalAvailable: paramedicalQuota,
          externalParamedicalTotal: paramedicalQuota,
          externalParamedicalAvailable: paramedicalQuota,
        };
      }),
    }));
  };

  const updateSharedSeatQuota = (
    sessionId: string,
    discipline: 'medical' | 'paramedical' | 'all',
    availability: 'total' | 'available',
    value: string
  ) => {
    setProgramForm((current) => ({
      ...current,
      sessions: current.sessions.map((session) => {
        if (session.id !== sessionId) return session;
        const suffix = availability === 'total' ? 'Total' : 'Available';
        const updates: Partial<SessionFormState> =
          discipline === 'all'
            ? {
                [`ghefMedical${suffix}`]: value,
                [`ghefParamedical${suffix}`]: value,
                [`externalMedical${suffix}`]: value,
                [`externalParamedical${suffix}`]: value,
              }
            : discipline === 'medical'
              ? { [`ghefMedical${suffix}`]: value, [`externalMedical${suffix}`]: value }
              : { [`ghefParamedical${suffix}`]: value, [`externalParamedical${suffix}`]: value };
        return { ...session, ...updates };
      }),
    }));
  };
  const flyerDocuments = useMemo(
    () => templatesDraft.documents.filter((document) => document.subcategory === 'flyer'),
    [templatesDraft.documents]
  );
  const linkedFlyerAssignments = useMemo(
    () =>
      programForm.documentAssignments.filter((assignment) => {
        const document = documentMap.get(assignment.documentId);
        return document?.subcategory === 'flyer';
      }),
    [documentMap, programForm.documentAssignments]
  );
  const availableFlyerDocuments = useMemo(
    () =>
      flyerDocuments.filter(
        (document) => !linkedFlyerAssignments.some((assignment) => assignment.documentId === document.id)
      ),
    [flyerDocuments, linkedFlyerAssignments]
  );
  const qualiopiFieldSignals = useMemo(() => {
    const signals: Array<{ indicatorId: string; helper: string }> = [];

    if (
      programForm.title.trim() &&
      programForm.shortDescription.trim() &&
      programForm.duration.trim() &&
      (programForm.contactEmail.trim() || programForm.contactPhone.trim())
    ) {
      signals.push({
        indicatorId: 'indicator_1',
        helper: 'La fiche publie déjà les informations de base attendues : intitulé, description, durée et contact.',
      });
    }

    if (programForm.objectives.trim()) {
      signals.push({
        indicatorId: 'indicator_5',
        helper: 'Les objectifs pédagogiques renseignés alimentent les attendus Qualiopi sur des objectifs opérationnels et évaluables.',
      });
    }

    if (programForm.content.trim() || programForm.methodsAndTools.trim() || programForm.evaluationMethods.trim()) {
      signals.push({
        indicatorId: 'indicator_6',
        helper: 'Le contenu, les méthodes et les modalités d’évaluation montrent l’adaptation pédagogique de la prestation.',
      });
    }

    if (programForm.registrationInstructions.trim() || programForm.location.trim() || programForm.sessions.length > 0) {
      signals.push({
        indicatorId: 'indicator_9',
        helper: 'Les modalités d’inscription, le lieu et les sessions aident à documenter les conditions de déroulement.',
      });
    }

    if (programForm.evaluationMethods.trim()) {
      signals.push({
        indicatorId: 'indicator_11',
        helper: 'Les modalités d’évaluation présentes dans la fiche nourrissent directement la preuve d’atteinte des objectifs.',
      });
    }

    if (programForm.trainers.trim() || programForm.pedagogicalManagers.trim()) {
      signals.push({
        indicatorId: 'indicator_21',
        helper: 'L’équipe renseignée dans la fiche contribue au suivi des compétences et de l’encadrement mobilisé.',
      });
    }

    if (programForm.accessibility.trim() || programForm.handicapContact.trim()) {
      signals.push({
        indicatorId: 'indicator_26',
        helper: 'Les informations accessibilité et handicap participent au justificatif d’accueil des publics en situation de handicap.',
      });
    }

    if (programForm.documentAssignments.length > 0 || programForm.heroImageUrl.trim()) {
      signals.push({
        indicatorId: 'indicator_19',
        helper: 'Les supports et ressources reliés à la fiche donnent déjà de la matière pour les ressources pédagogiques mises à disposition.',
      });
    }

    return signals.map((signal) => ({
      ...signal,
      indicator: QUALIOPI_INDICATOR_LOOKUP.get(signal.indicatorId),
    }));
  }, [programForm]);

  const currentProgramQualiopiCoverage = programForm.id
    ? qualiopiProgramCoverageByProgramId.get(programForm.id) ?? null
    : null;
  const incompleteCoreFields = [
    programForm.title,
    programForm.shortDescription,
    programForm.duration,
    programForm.contactEmail || programForm.contactPhone,
    programForm.objectives,
  ].filter((value) => !value.trim()).length + (programForm.sessions.length === 0 ? 1 : 0);
  if (!canManagePrograms || !['browse', 'create'].includes(adminView)) {
    return null;
  }

  if (adminView === 'browse') {
    return (
      <section className="mt-6 space-y-6">
        <AdminSectionTabs
          items={[
            { value: 'browse', label: isSoireesSite ? 'Programme' : 'Catalogue' },
            { value: 'create', label: 'Nouvelle / édition' },
          ]}
          activeValue="browse"
          onChange={(value) => {
            if (value === 'browse') {
              setAdminView('browse');
              return;
            }

            resetProgramEditor();
            setAdminView('create');
            setFeedback(null);
          }}
        />

        <section className="zone-panel zone-panel-cyan">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-xl font-bold text-[var(--tx-1)]">
                {isSoireesSite ? 'Programme des conférences' : 'Formations'}
              </h2>
              <p className="mt-2 text-sm text-[var(--tx-3)]">
                {isSoireesSite
                  ? 'Retrouvez ici les fiches publiques, les sessions à venir, les flyers reliés et les contenus à diffuser.'
                  : 'Consultez le catalogue des formations, leurs sessions et leurs fiches publiques.'}
              </p>
            </div>

            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <label className="relative min-w-[260px] flex-1 lg:min-w-[320px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--tx-4)]" />
                <input
                  type="search"
                  value={programSearch}
                  onChange={(event) => setProgramSearch(event.target.value)}
                  placeholder="Rechercher..."
                  className="input w-full pl-10 pr-10"
                />
                {programSearch ? (
                  <button
                    type="button"
                    onClick={() => setProgramSearch('')}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--tx-3)] transition hover:bg-[var(--card-bg-hi)] hover:text-[var(--tx-1)]"
                    aria-label="Effacer la recherche"
                    title="Effacer la recherche"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </label>
              <button type="button" onClick={() => void onRefreshCatalog()} className="btn-secondary justify-center">
                Actualiser
              </button>
              <button
                type="button"
                onClick={() => {
                  resetProgramEditor();
                  setAdminView('create');
                  setFeedback(null);
                }}
                className="btn-primary justify-center"
              >
                <Plus className="h-4 w-4" />
                {isSoireesSite ? 'Nouvelle conférence' : 'Nouvelle formation'}
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-1.5 text-[var(--tx-2)]">
              {filteredPrograms.length} fiche{filteredPrograms.length > 1 ? 's' : ''} affichée{filteredPrograms.length > 1 ? 's' : ''}
            </span>
            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-emerald-300">
              {filteredPrograms.filter((program) => program.isActive !== false).length} publiées
            </span>
            {filteredPrograms.some((program) => program.isActive === false) ? (
              <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-amber-300">
                {filteredPrograms.filter((program) => program.isActive === false).length} masquée{filteredPrograms.filter((program) => program.isActive === false).length > 1 ? 's' : ''}
              </span>
            ) : null}
            {programSearch ? <span className="text-[var(--tx-3)]">Filtre actif</span> : null}
          </div>

          {feedback ? (
            <div
              aria-live="polite"
              className={`mt-4 rounded-xl px-4 py-3 text-sm ${
                feedback.tone === 'success'
                  ? 'border border-emerald-500/20 bg-[var(--badge-ok-bg)] text-emerald-200'
                  : 'border border-red-500/20 bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]'
              }`}
            >
              {feedback.message}
            </div>
          ) : null}

          <div className="card mt-6 overflow-x-auto">
            <table className="table-admin [&_td]:!px-3 [&_td]:!py-4 [&_th]:!px-3 [&_th]:!py-1.5">
              <thead>
                <tr>
                  <th>{isSoireesSite ? 'Conférence' : 'Formation'}</th>
                  {!isSoireesSite ? <th>Catégorie</th> : null}
                  <th>Prochaine session</th>
                  <th>Sessions</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPrograms.map((program) => {
                  const nextSession =
                    [...program.sessions]
                      .filter((session) => session.date >= format(new Date(), 'yyyy-MM-dd'))
                      .sort((left, right) => left.date.localeCompare(right.date))[0] ?? null;

                  return (
                    <tr key={program.id} className="align-middle">
                      <td className="min-w-[340px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold leading-[1.25] text-[var(--tx-1)]">{program.title}</p>
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                              program.isActive !== false
                                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                                : 'border-amber-500/20 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            {program.isActive !== false ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </td>
                      {!isSoireesSite ? (
                        <td className="whitespace-nowrap text-[var(--tx-2)]">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CATEGORY_BADGE_CLASSES[program.category]}`}
                          >
                            {TRAINING_CATEGORY_LABELS[program.category]}
                          </span>
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap text-xs text-[var(--tx-3)]">
                        {nextSession ? formatDateLabel(nextSession.date) : '—'}
                      </td>
                      <td className="whitespace-nowrap text-xs text-[var(--tx-4)]">{program.sessions.length}</td>
                      <td>
                        <div className="flex flex-wrap justify-end gap-1">
                          {program.isActive !== false ? (
                            <Link
                              to={isSoireesSite ? `/conference/${program.slug}` : `/formation/${program.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-ghost px-1.5 py-0 text-xs"
                            >
                              {isSoireesSite ? 'Voir la page' : 'Voir la fiche'}
                            </Link>
                          ) : (
                            <span
                              className="px-1.5 py-0 text-xs text-[var(--tx-4)]"
                              title="Cette fiche inactive n’est pas accessible sur le site public."
                            >
                              Masquée du public
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => beginEditProgram(program)}
                            className="btn-ghost gap-1 px-2 py-1 text-cyan-400 hover:bg-cyan-500/10"
                            aria-label={`Modifier ${program.title}`}
                            title={`Modifier ${program.title}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span className="hidden xl:inline">Modifier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProgramDeleteClick(program)}
                            className="btn-ghost px-1.5 py-0 text-red-400 hover:bg-[var(--badge-err-bg)]"
                            aria-label={`Supprimer ${program.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredPrograms.length === 0 ? (
                  <tr>
                    <td colSpan={isSoireesSite ? 4 : 5} className="px-4 py-12 text-center text-sm text-[var(--tx-4)]">
                      Aucune fiche ne correspond à votre recherche.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    );
  }

  return (
    <section className="mt-6 space-y-6">
      <AdminSectionTabs
        items={[
          { value: 'browse', label: 'Catalogue' },
          { value: 'create', label: 'Nouvelle / édition' },
        ]}
        activeValue="create"
        onChange={(value) => {
          if (value === 'browse') {
            setAdminView('browse');
            return;
          }

          setAdminView('create');
        }}
      />

      <form noValidate onSubmit={handleProgramSubmit} className="zone-panel zone-panel-cyan">
        <div className="program-editor-header card p-5 xl:sticky xl:top-4 xl:z-20">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-[var(--tx-1)]">
                {programForm.id
                  ? `Modifier une fiche de ${programLabelSingular}`
                  : `Créer une fiche de ${programLabelSingular}`}
              </h2>
              <div className="mt-4 flex flex-wrap gap-2">
                <div className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--tx-2)] shadow-sm">
                  Sessions : <span className="text-[var(--tx-1)]">{programForm.sessions.length}</span>
                </div>
                <div className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--tx-2)] shadow-sm">
                  Documents liés : <span className="text-[var(--tx-1)]">{programForm.documentAssignments.length}</span>
                </div>
              <div className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--tx-2)] shadow-sm">
                Mode : <span className="text-[var(--tx-1)]">{programForm.id ? 'Édition' : 'Création'}</span>
              </div>
              <div className="rounded-full border border-[var(--bd)] bg-[var(--card-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--tx-2)] shadow-sm">
                Visibilité : <span className="text-[var(--tx-1)]">{programForm.isActive ? 'Publiée' : 'Masquée'}</span>
              </div>
              <div className={`rounded-full border px-3.5 py-2 text-xs font-semibold shadow-sm ${incompleteCoreFields === 0 ? 'border-emerald-500/20 bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]' : 'border-amber-500/25 bg-[var(--badge-warn-bg)] text-[var(--badge-warn-tx)]'}`}>
                {incompleteCoreFields === 0 ? 'Informations essentielles complètes' : `${incompleteCoreFields} élément${incompleteCoreFields > 1 ? 's' : ''} essentiel${incompleteCoreFields > 1 ? 's' : ''} à compléter`}
              </div>
            </div>
            </div>

            <div className="flex flex-wrap gap-2 xl:justify-end">
              <button type="button" onClick={resetProgramEditor} className="btn-secondary">
                Retour à la liste
              </button>
              {!programForm.id ? (
                <button
                  type="button"
                  onClick={() => {
                    setProgramForm(createInitialProgramForm());
                    setProgramDocumentSelections({
                      before_training: '',
                      day_of_training: '',
                      after_training: '' });
                    setFeedback(null);
                  }}
                  className="btn-secondary"
                >
                  Réinitialiser
                </button>
              ) : null}
              <button
                type="submit"
                className="btn-primary"
              >
                <Save className="h-4 w-4" />
                {programForm.id ? 'Enregistrer les modifications' : 'Créer la fiche'}
              </button>
            </div>
          </div>
        </div>

        {feedback ? (
          <div
            aria-live="polite"
            className={`mt-4 rounded-lg px-4 py-3 text-sm ${
              feedback.tone === 'success'
                ? 'border border-emerald-500/20 bg-[var(--badge-ok-bg)] text-emerald-200'
                : 'border border-red-500/20 bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]'
            }`}
          >
            {feedback.message}
          </div>
        ) : null}

        <div className="mt-6 space-y-5">
          <AdminEditorSection
            title="Informations générales"
            defaultOpen
          >
            <div className="grid gap-4">
              <Field label="Intitulé" value={programForm.title} onChange={(value) => updateProgramForm('title', value)} />
              <div className="rounded-[1.3rem] border border-[var(--bd)] bg-white/[0.03] p-4 shadow-[0_12px_24px_rgba(2,6,23,0.16)]">
                <p className="text-sm font-medium text-[var(--tx-2)]">Visibilité de la fiche sur le site public</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ToggleChip
                    label="Fiche active"
                    checked={programForm.isActive}
                    onClick={() => updateProgramForm('isActive', true)}
                  />
                  <ToggleChip
                    label="Fiche inactive"
                    checked={!programForm.isActive}
                    onClick={() => updateProgramForm('isActive', false)}
                  />
                </div>
                <p className="mt-3 text-sm text-[var(--tx-4)]">
                  {isSoireesSite
                    ? 'Une fiche inactive reste modifiable dans le back-office, mais disparaît du programme public, de la page conférences et des pages de détail.'
                    : "Une fiche inactive reste modifiable dans le back-office, mais disparaît du catalogue public, de l'agenda et des pages de détail."}
                </p>
              </div>
              <TextareaField
                label={isSoireesSite ? 'Accroche / résumé public' : 'Description'}
                value={programForm.shortDescription}
                onChange={(value) => updateProgramForm('shortDescription', value)}
                rows={3}
              />
              {!isSoireesSite ? (
                <div className="grid gap-4 md:grid-cols-[0.8fr_1.2fr]">
                  <SelectField
                    label="Catégorie principale"
                    value={programForm.category}
                    onChange={(value) => updateProgramForm('category', value as TrainingCategory)}
                    options={TRAINING_CATEGORY_OPTIONS}
                  />
                  <fieldset className="rounded-[1.3rem] border border-[var(--bd)] bg-white/[0.03] p-4 shadow-[0_12px_24px_rgba(2,6,23,0.16)]">
                    <legend className="px-1 text-sm font-medium text-[var(--tx-2)]">Sous-catégories optionnelles</legend>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {TRAINING_SUBCATEGORY_OPTIONS.map((option) => {
                        const style = getSubcategoryStyle(option.value);
                        const checked = programForm.subcategories.includes(option.value);
                        return (
                          <label
                            key={option.value}
                            className={`inline-flex cursor-pointer items-center rounded-full px-3 py-2 text-xs font-semibold transition ${
                              checked
                                ? style.badgeClassName
                                : 'bg-white/[0.04] text-[var(--tx-2)] ring-1 ring-inset ring-white/12 hover:bg-white/[0.08]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSubcategory(option.value)}
                              className="sr-only"
                            />
                            {option.label}
                          </label>
                        );
                      })}
                    </div>
                    <p className="mt-3 text-sm text-[var(--tx-4)]">
                      Exemple : une formation d urgences vitales aux Urgences peut être codée Gestion de crises et Soins critiques.
                    </p>
                  </fieldset>
                </div>
              ) : null}

              <div className="grid gap-4 xl:grid-cols-[0.78fr_1.22fr]">
                <SelectField
                  label="Périmètre Qualiopi"
                  value={programForm.qualiopiScope}
                  onChange={(value) => {
                    if (isQualiopiScope(value)) {
                      updateProgramForm('qualiopiScope', value);
                    }
                  }}
                  options={QUALIOPI_SCOPE_OPTIONS}
                />

                <div className="rounded-[1.3rem] border border-[var(--bd)] bg-white/[0.03] p-4 shadow-[0_12px_24px_rgba(2,6,23,0.16)]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[var(--tx-2)]">Impact Qualiopi de cette fiche</p>
                      <p className="mt-1 text-sm text-[var(--tx-4)]">
                        Cette carte montre ce que la fiche nourrit déjà côté Qualiopi, puis les justificatifs déjà reliés si la fiche existe en base.
                      </p>
                    </div>
                    <span className="rounded-full border border-[var(--accent-border)] bg-[var(--badge-info-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                      {QUALIOPI_SCOPE_LABELS[programForm.qualiopiScope]}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {qualiopiFieldSignals.length > 0 ? (
                      qualiopiFieldSignals.map((signal) => (
                        <span
                          key={`qualiopi-signal-${signal.indicatorId}`}
                          className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300"
                        >
                          Ind. {signal.indicator?.number ?? '?'} · {signal.indicator?.title ?? signal.indicatorId}
                        </span>
                      ))
                    ) : (
                      <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
                        Peu de champs exploitables détectés pour l’instant
                      </span>
                    )}
                  </div>

                  <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    <div className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">Champs déjà utiles</p>
                      <div className="mt-3 space-y-2">
                        {qualiopiFieldSignals.slice(0, 4).map((signal) => (
                          <p key={`qualiopi-signal-helper-${signal.indicatorId}`} className="text-sm text-[var(--tx-2)]">
                            <span className="font-semibold text-[var(--tx-1)]">Ind. {signal.indicator?.number ?? '?'}</span> · {signal.helper}
                          </p>
                        ))}
                        {qualiopiFieldSignals.length === 0 ? (
                          <p className="text-sm text-[var(--tx-3)]">
                            Commencez par renseigner les objectifs, le contenu, les modalités d’évaluation, l’accessibilité et les contacts pour alimenter automatiquement le pilotage Qualiopi.
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">Justificatifs déjà reliés</p>
                      {currentProgramQualiopiCoverage ? (
                        <div className="mt-3 space-y-3">
                          <p className="text-sm text-[var(--tx-2)]">
                            {currentProgramQualiopiCoverage.evidenceCount} justificatif(s) relié(s) · {currentProgramQualiopiCoverage.suggestionCount} proposition(s) automatique(s)
                          </p>
                          {currentProgramQualiopiCoverage.evidenceTitles.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {currentProgramQualiopiCoverage.evidenceTitles.slice(0, 4).map((title) => (
                                <span
                                  key={`qualiopi-evidence-title-${title}`}
                                  className="rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300"
                                >
                                  {title}
                                </span>
                              ))}
                            </div>
                          ) : currentProgramQualiopiCoverage.suggestionTitles.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {currentProgramQualiopiCoverage.suggestionTitles.slice(0, 4).map((title) => (
                                <span
                                  key={`qualiopi-suggestion-title-${title}`}
                                  className="rounded-full border border-violet-500/20 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-300"
                                >
                                  {title}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-[var(--tx-3)]">
                              La fiche existe déjà, mais aucun justificatif Qualiopi n’est encore rattaché directement.
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-3 text-sm text-[var(--tx-3)]">
                          Après le premier enregistrement, cette zone affichera automatiquement les justificatifs et propositions reliés à cette fiche.
                        </p>
                      )}
                    </div>
                  </div>

                </div>
              </div>

              {!isSoireesSite ? (
                <div className="inset-card">
                  <p className="text-sm font-medium text-[var(--tx-2)]">Codage visuel de la fiche</p>
                  <ProgramTags category={programForm.category} subcategories={programForm.subcategories} className="mt-3" />
                </div>
              ) : null}

              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Référence" value={programForm.reference} onChange={(value) => updateProgramForm('reference', value)} />
                <Field label="Durée" value={programForm.duration} onChange={(value) => updateProgramForm('duration', value)} required />
              </div>

              <div className="max-w-xl">
                <ImageAssetField
                  label="Photo de couverture"
                  value={programForm.heroImageUrl}
                  onSelect={(file) => void updateProgramHeroImage(file)}
                  onClear={() => updateProgramForm('heroImageUrl', '')}
                />
              </div>

              {isSoireesSite ? (
                <div className="rounded-[1.35rem] border border-[var(--accent-border)] bg-[var(--accent-subtle)]/60 p-5 shadow-[0_14px_32px_rgba(36,22,10,0.18)]">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Canevas conférence scientifique</p>
                  <h3 className="mt-2 text-lg font-semibold text-[var(--tx-1)]">Éléments à préparer pour une nouvelle conférence</h3>
                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)]/80 p-4">
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Éditorial et vitrine</p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">
                        Intitulé court, promesse claire, visuel ou flyer principal, date, lieu, intervenant principal et angle métier.
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)]/80 p-4">
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Valeur certification périodique</p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">
                        Objectifs opérationnels, messages clés transférables dans la pratique et modalités de traçabilité ou d’évaluation.
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)]/80 p-4">
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Déroulé recommandé</p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">
                        Cadrage, apport expert, cas ou retour d’expérience, discussion, puis synthèse finale pour l’appropriation.
                      </p>
                    </div>
                    <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)]/80 p-4">
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Supports à rattacher</p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">
                        Flyer, support de présentation, messages clés, questionnaire éventuel et ressources complémentaires post-conférence.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </AdminEditorSection>

          <AdminEditorSection
            title="Contenu pédagogique"
            defaultOpen
          >
            <div className="grid gap-5">
              <MultiEntryField
                label={isSoireesSite ? 'Public concerné' : 'Public cible'}
                value={programForm.publicTarget}
                onChange={(value) => updateProgramForm('publicTarget', value)}
                placeholder={isSoireesSite ? 'Ajouter un type de participant concerné' : 'Ajouter un public concerné'}
                reorderable
              />
              <MultiEntryField
                label={isSoireesSite ? 'Objectifs de la conférence' : 'Objectifs pédagogiques'}
                value={programForm.objectives}
                onChange={(value) => updateProgramForm('objectives', value)}
                placeholder={isSoireesSite ? 'Ajouter un objectif ou message clé' : 'Ajouter un objectif pédagogique'}
                reorderable
              />
              <MultiEntryField
                label={isSoireesSite ? 'Temps forts et contenus' : 'Contenu'}
                value={programForm.content}
                onChange={(value) => updateProgramForm('content', value)}
                placeholder={isSoireesSite ? 'Ajouter un thème, un cas, une actualité ou un apport scientifique' : 'Ajouter un élément de contenu'}
                reorderable
              />
              <MultiEntryField
                label={isSoireesSite ? 'Format et modalités' : 'Méthodes et outils'}
                value={programForm.methodsAndTools}
                onChange={(value) => updateProgramForm('methodsAndTools', value)}
                placeholder={isSoireesSite ? 'Ajouter un format, une modalité ou un support' : 'Ajouter une méthode ou un outil'}
                reorderable
              />
              <MultiEntryField
                label={isSoireesSite ? "Modalités d'évaluation / traçabilité" : "Modalités d'évaluation"}
                value={programForm.evaluationMethods}
                onChange={(value) => updateProgramForm('evaluationMethods', value)}
                placeholder={isSoireesSite ? "Ajouter une modalité d'évaluation, de recueil ou de traçabilité" : "Ajouter une modalité d'évaluation"}
                reorderable
              />
              <MultiEntryField
                label={isSoireesSite ? 'Pré-requis éventuels' : 'Pré-requis'}
                value={programForm.prerequisites}
                onChange={(value) => updateProgramForm('prerequisites', value)}
                placeholder="Ajouter un pré-requis"
                reorderable
              />
            </div>
          </AdminEditorSection>

          <AdminEditorSection title="Scénarios source et questionnaires IA">
            <ProgramQuestionnairesWorkspace
              questionnaireGenerationActor={questionnaireGenerationActor}
              programForm={programForm}
              setProgramForm={setProgramForm}
              setFeedback={setFeedback}
              templatesDraft={templatesDraft}
              documentMap={documentMap}
              showGenericSatisfactionSummary
              collapsedPreviewMode="minimal"
            />
          </AdminEditorSection>

          <AdminEditorSection title="Organisation, contact et équipe">
            <div className="grid gap-5">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Tarif centre" value={programForm.price} onChange={(value) => updateProgramForm('price', value)} />
                <Field
                  label="Tarif / modalité in situ"
                  value={programForm.inSituPricing}
                  onChange={(value) => updateProgramForm('inSituPricing', value)}
                />
                <Field
                  label="Nombre minimum de participants"
                  type="number"
                  value={programForm.participantMin}
                  onChange={(value) => updateProgramForm('participantMin', value)}
                />
                <Field
                  label="Nombre maximum de participants"
                  type="number"
                  value={programForm.participantMax}
                  onChange={(value) => updateProgramForm('participantMax', value)}
                />
                <Field label="Lieu principal" value={programForm.location} onChange={(value) => updateProgramForm('location', value)} />
                <Field
                  label="Délai limite d'inscription"
                  value={programForm.registrationDeadline}
                  onChange={(value) => updateProgramForm('registrationDeadline', value)}
                />
                <Field
                  label="Téléphone contact"
                  value={programForm.contactPhone}
                  onChange={(value) => updateProgramForm('contactPhone', value)}
                />
                <Field
                  label="Email contact"
                  type="email"
                  value={programForm.contactEmail}
                  onChange={(value) => updateProgramForm('contactEmail', value)}
                />
              </div>

              <MultiEntryField
                label="Modalités d'inscription"
                value={programForm.registrationInstructions}
                onChange={(value) => updateProgramForm('registrationInstructions', value)}
                placeholder="Ajouter une modalité d'inscription"
              />

              <div className="grid gap-5 xl:grid-cols-2">
                <MultiEntryField
                  label="Intervenants"
                  value={programForm.trainers}
                  onChange={(value) => updateProgramForm('trainers', value)}
                  placeholder="Ajouter un intervenant"
                />
                <MultiEntryField
                  label="Responsables pédagogiques"
                  value={programForm.pedagogicalManagers}
                  onChange={(value) => updateProgramForm('pedagogicalManagers', value)}
                  placeholder="Ajouter un responsable pédagogique"
                />
              </div>

              <div className="grid gap-4 xl:grid-cols-2">
                <TextareaField
                  label="Accessibilité et handicap"
                  value={programForm.accessibility}
                  onChange={(value) => updateProgramForm('accessibility', value)}
                  rows={4}
                />
                <TextareaField
                  label="Notes complémentaires de prise en charge / tarif"
                  value={programForm.pricingNote}
                  onChange={(value) => updateProgramForm('pricingNote', value)}
                  rows={4}
                />
              </div>

              <Field
                label="Contact référent handicap"
                value={programForm.handicapContact}
                onChange={(value) => updateProgramForm('handicapContact', value)}
              />
            </div>
          </AdminEditorSection>

          <AdminEditorSection
            title={isSoireesSite ? 'Documents reliés à la conférence' : 'Documents reliés à la formation'}
          >
            <section id="documents-relies-formation" className="scroll-mt-24 rounded-[1.4rem] border border-[var(--bd)] bg-white/[0.03] p-5 shadow-[0_16px_32px_rgba(2,6,23,0.16)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-[var(--tx-1)]">
                    {isSoireesSite ? 'Documents relies a la conférence' : 'Documents relies a la formation'}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--tx-4)]">
                    {`Organisez les documents en trois temps : ${programStageBeforeLabel}, ${programStageDayLabel} et ${programStageAfterLabel}. Cette configuration s applique a toutes les dates de la meme fiche.`}
                  </p>
                  {isSoireesSite ? (
                    <p className="mt-2 text-sm text-[var(--accent)]/85">
                      Les flyers rattaches ici serviront de support d invitation et de communication pour chaque conférence.
                    </p>
                  ) : null}
                </div>
              </div>

              {isSoireesSite ? (
                <div className="mt-5 rounded-[1.35rem] border border-[var(--accent-border)] bg-[var(--accent-subtle)]/60 p-4 shadow-[0_14px_30px_rgba(29,8,38,0.18)]">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Flyer vitrine</p>
                      <h4 className="mt-2 text-lg font-semibold text-[var(--tx-1)]">Poster principal de la conférence</h4>
                      <p className="mt-1 max-w-3xl text-sm text-[var(--tx-2)]">
                        Le premier flyer lié ici est utilisé comme visuel principal sur le site public, dans la vitrine coverflow
                        et dans l’ouverture grand format.
                      </p>
                    </div>

                    <div className="flex w-full flex-col gap-3 md:max-w-xl md:flex-row">
                      <button
                        type="button"
                        onClick={openConferenceFlyerCreator}
                        className="inline-flex items-center justify-center gap-2 rounded-md border border-[var(--accent-border)] bg-white/[0.08] px-4 py-2 text-sm font-medium text-[var(--tx-1)] shadow-sm transition hover:bg-white/[0.12]"
                      >
                        <Plus className="h-4 w-4" />
                        Créer un flyer
                      </button>
                      <select
                        value={selectedFlyerDocumentId}
                        onChange={(event) => setSelectedFlyerDocumentId(event.target.value)}
                        className="select block w-full text-sm"
                      >
                        <option value="">Sélection d un flyer</option>
                        {availableFlyerDocuments.map((document) => (
                          <option key={document.id} value={document.id}>
                            {document.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedFlyerDocumentId) {
                            return;
                          }

                          setProgramForm((current) => {
                            if (current.documentAssignments.some((assignment) => assignment.documentId === selectedFlyerDocumentId)) {
                              return current;
                            }

                            return {
                              ...current,
                              documentAssignments: [
                                ...current.documentAssignments,
                                {
                                  documentId: selectedFlyerDocumentId,
                                  stage: 'before_training',
                                  deliveryTimings: ['j_minus_15'],
                                  generatePdf: false,
                                  sendByEmail: false,
                                  displayOnTablet: false,
                                },
                              ],
                            };
                          });
                          setSelectedFlyerDocumentId('');
                        }}
                        disabled={!selectedFlyerDocumentId}
                        className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium ${
                          selectedFlyerDocumentId
                            ? 'border border-[var(--accent-border)] bg-[var(--accent)] text-[var(--accent-text)] shadow-sm hover:bg-[var(--accent-hover)]'
                            : 'cursor-not-allowed border border-[var(--bd-hi)] bg-[var(--card-bg)] text-[var(--tx-4)]'
                        }`}
                      >
                        <Plus className="h-4 w-4" />
                        Ajouter le flyer
                      </button>
                    </div>
                  </div>

                  {linkedFlyerAssignments.length > 0 ? (
                    <div className="mt-4 grid gap-4 xl:grid-cols-2">
                      {linkedFlyerAssignments.map((assignment, index) => {
                        const document = documentMap.get(assignment.documentId);
                        if (!document) {
                          return null;
                        }

                        const previewUrl = document.sourceFile?.url ?? document.externalUrl;

                        return (
                          <div
                            key={`flyer-${document.id}`}
                            className="flex gap-4 rounded-[1.2rem] border border-white/10 bg-[rgba(13,10,24,0.28)] p-4 shadow-[0_14px_28px_rgba(8,6,18,0.2)]"
                          >
                            <div className="h-40 w-28 shrink-0 overflow-hidden rounded-[1rem] border border-white/10 bg-[var(--bg-surface)]">
                              {previewUrl ? (
                                <img src={previewUrl} alt={document.title} className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-[var(--card-bg)] px-3 text-center text-xs text-[var(--tx-4)]">
                                  Pas d aperçu
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold text-[var(--tx-1)]">{document.title}</p>
                                {index === 0 ? (
                                  <span className="rounded-full border border-[var(--accent-border)] bg-white/8 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
                                    Flyer principal
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-2 text-sm text-[var(--tx-3)]">{document.description || 'Flyer de communication rattaché à cette conférence.'}</p>
                              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                                <span className="rounded-full bg-white/[0.05] px-3 py-1 font-semibold text-[var(--tx-2)] ring-1 ring-inset ring-white/12">
                                  {DOCUMENT_STAGE_LABELS[assignment.stage]}
                                </span>
                                {previewUrl ? (
                                  <a
                                    href={previewUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 font-semibold text-[var(--tx-2)] transition-colors hover:text-[var(--tx-1)]"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    Aperçu
                                  </a>
                                ) : null}
                              </div>
                              <div className="mt-4 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => openConferenceFlyerEditor(document)}
                                  className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-white/[0.08] px-3 py-2 text-sm text-[var(--tx-1)] transition hover:bg-white/[0.12]"
                                >
                                  <Pencil className="h-4 w-4" />
                                  Modifier le flyer
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProgramForm((current) => ({
                                      ...current,
                                      documentAssignments: current.documentAssignments.filter(
                                        (currentAssignment) => currentAssignment.documentId !== document.id
                                      ),
                                    }))
                                  }
                                  className="inline-flex items-center gap-2 rounded-md border border-red-500/20 bg-[var(--badge-err-bg)] px-3 py-2 text-sm text-red-300 hover:bg-[var(--badge-err-bg)]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Retirer le flyer
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-dashed border-[var(--accent-border)] bg-white/[0.04] px-4 py-4 text-sm text-[var(--tx-3)]">
                      Aucun flyer n est encore lié à cette conférence. Ajoutez-en un ici pour alimenter directement la vitrine publique.
                    </div>
                  )}
                </div>
              ) : null}

              {templatesDraft.documents.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--tx-4)]">
                  Aucun document disponible dans la base documentaire. Creez d abord un document ci-dessous.
                </p>
              ) : (
                <div className="mt-5 space-y-6">
                  {DOCUMENT_STAGE_ORDER.map((stage) => {
                    const stageAssignments = programForm.documentAssignments.filter((assignment) => assignment.stage === stage);
                    const visibleStageAssignments = stageAssignments.filter((assignment) => {
                      const document = documentMap.get(assignment.documentId);
                      return document
                        ? !isLegacyFiapSubcategory(document.subcategory) && !(isSoireesSite && document.subcategory === 'flyer')
                        : true;
                    });
                    const hiddenLegacyFiapAssignments = stageAssignments.filter((assignment) => {
                      const document = documentMap.get(assignment.documentId);
                      return document ? isLegacyFiapSubcategory(document.subcategory) : false;
                    });
                    const availableDocuments = templatesDraft.documents.filter(
                      (document) =>
                        !isLegacyFiapSubcategory(document.subcategory) &&
                        !(isSoireesSite && document.subcategory === 'flyer') &&
                        !programForm.documentAssignments.some(
                          (assignment) => assignment.stage === stage && assignment.documentId === document.id
                        )
                    );
                    const allowedTimings = allowedTimingsForStage(stage);

                    return (
                      <div key={stage} className="rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-[0_14px_28px_rgba(2,6,23,0.18)]">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                          <div>
                            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]/85">
                              {DOCUMENT_STAGE_LABELS[stage]}
                            </p>
                          </div>

                          <div className="flex flex-col gap-3 md:flex-row">
                            <select
                              value={programDocumentSelections[stage]}
                              onChange={(event) => updateProgramDocumentSelection(stage, event.target.value)}
                              className="select block w-full text-sm"
                            >
                              <option value="">Selection d'un document</option>
                              {availableDocuments.map((document) => (
                                <option key={`${stage}-${document.id}`} value={document.id}>
                                  {document.title}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => addProgramDocument(stage)}
                              disabled={!programDocumentSelections[stage]}
                              className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium ${
                                programDocumentSelections[stage]
                                  ? 'border border-cyan-400/30 bg-cyan-500 text-[var(--tx-1)] shadow-sm hover:bg-cyan-400'
                                  : 'cursor-not-allowed border border-[var(--bd-hi)] bg-[var(--card-bg)] text-[var(--tx-4)]'
                              }`}
                            >
                              <Plus className="h-4 w-4" />
                              Ajouter
                            </button>
                          </div>
                        </div>

                        <div className="mt-4 space-y-3">
                          {visibleStageAssignments.length === 0 && hiddenLegacyFiapAssignments.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-[var(--bd-hi)] bg-white/[0.03] px-4 py-3 text-sm text-[var(--tx-4)]">
                              Aucun document dans cette rubrique pour le moment.
                            </p>
                          ) : null}

                          {hiddenLegacyFiapAssignments.length > 0 ? (
                            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 px-4 py-3 text-sm text-[var(--accent)]">
                              {hiddenLegacyFiapAssignments.length} ancien{hiddenLegacyFiapAssignments.length > 1 ? 's' : ''} document
                              {hiddenLegacyFiapAssignments.length > 1 ? 's FIAP restent' : ' FIAP reste'} rattaché
                              {hiddenLegacyFiapAssignments.length > 1 ? 's' : ''} à cette fiche, mais ne sont plus utilisés par le parcours candidat.
                            </div>
                          ) : null}

                          {visibleStageAssignments.map((assignment) => {
                            const document = documentMap.get(assignment.documentId);
                            if (!document) {
                              return null;
                            }

                            const isAttendanceCertificate = document.systemKind === 'attendance_certificate';
                            const canConfigureAdditionalStep = canConfigureAdditionalCheckInStep(document, assignment);

                            return (
                              <div key={`${stage}-${document.id}`} className="rounded-[1.3rem] border border-[var(--bd)] bg-white/[0.03] p-4 shadow-[0_12px_24px_rgba(2,6,23,0.16)]">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[var(--tx-1)]">{document.title}</p>
                                    <p className="mt-1 text-sm text-[var(--tx-3)]">{document.description}</p>
                                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                                      <span className="rounded-full bg-white/[0.05] px-3 py-1 font-semibold text-[var(--tx-2)] ring-1 ring-inset ring-white/12">
                                        {DOCUMENT_CATEGORY_LABELS[document.category]}
                                      </span>
                              {document.subcategory === 'flyer' ? (
                                        <span className="rounded-full bg-[var(--accent-subtle)] px-3 py-1 font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--accent-border)]">
                                          {isSoireesSite ? 'Flyer / poster de la conférence' : 'Flyer lié à la formation'}
                                        </span>
                                      ) : null}
                                      {document.questionnaireStage ? (
                                        <span className="rounded-full bg-violet-500/10 px-3 py-1 font-semibold text-[var(--tx-1)] ring-1 ring-inset ring-violet-500/20">
                                          {QUESTIONNAIRE_STAGE_LABELS[document.questionnaireStage]}
                                        </span>
                                      ) : null}
                                      {document.systemKind === 'attendance_certificate' ? (
                                        <span className="rounded-full bg-[var(--badge-ok-bg)] px-3 py-1 font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-500/20">
                                          Envoi fixe a 17h00
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() => removeProgramDocument(stage, document.id)}
                                      className="inline-flex items-center gap-2 rounded-md border border-red-500/20 bg-[var(--badge-err-bg)] px-3 py-2 text-sm text-red-300 hover:bg-[var(--badge-err-bg)]"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                      Retirer
                                    </button>
                                  </div>
                                </div>

                                <label className="mt-4 block text-sm font-medium">
                                  Destinataires du support
                                  <select className="ml-3 rounded-md border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2" value={assignment.audience || 'participant'}
                                    onChange={(event) => updateProgramDocumentAssignment(stage, document.id, (current) => ({ ...current, audience:event.target.value as ProgramDocumentAssignment['audience'] }))}>
                                    <option value="participant">Participants</option>
                                    <option value="trainer">Formateurs</option>
                                    <option value="both">Participants et formateurs</option>
                                  </select>
                                </label>
                                {assignment.audience === 'trainer' ? <p className="mt-2 text-sm text-[var(--tx-3)]">Fichier interne privé, accessible depuis les missions affectées. Les actions du parcours candidat sont ignorées.</p> : null}
                                <div className="mt-4 flex flex-wrap gap-2">
                                  <ToggleChip
                                    label="À générer"
                                    checked={assignment.generatePdf}
                                    onClick={() => toggleProgramDocumentAction(stage, document.id, 'generatePdf')}
                                  />
                                  <ToggleChip
                                    label="À envoyer"
                                    checked={assignment.sendByEmail}
                                    onClick={() => toggleProgramDocumentAction(stage, document.id, 'sendByEmail')}
                                  />
                                  <ToggleChip
                                    label="A afficher dans le parcours candidat"
                                    checked={assignment.displayOnTablet}
                                    onClick={() => toggleProgramDocumentAction(stage, document.id, 'displayOnTablet')}
                                  />
                                </div>

                                {assignment.sendByEmail && stage !== 'day_of_training' ? (
                                  <div className="mt-4 rounded-lg border border-amber-500/20 bg-[var(--badge-warn-bg)] p-4">
                                    <p className="text-sm font-medium text-amber-400">Jalon d envoi</p>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                      {allowedTimings.map((timing) => {
                                        const selected = assignment.deliveryTimings.includes(timing);
                                        return (
                                          <button
                                            key={`${document.id}-${timing}`}
                                            type="button"
                                            onClick={() => toggleDeliveryTiming(stage, document.id, timing)}
                                            className={`rounded-full px-3 py-2 text-xs font-semibold transition ${
                                              selected
                                                ? 'bg-amber-400 text-[var(--tx-1)]'
                                                : 'border border-amber-500/20 bg-[var(--card-bg)] text-amber-400 hover:bg-[var(--badge-warn-bg)]'
                                            }`}
                                          >
                                            {DOCUMENT_DELIVERY_LABELS[timing]}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ) : null}

                                {assignment.sendByEmail && stage === 'day_of_training' ? (
                                  <div className="mt-4 rounded-lg border border-emerald-500/20 bg-[var(--badge-ok-bg)] px-4 py-3 text-sm text-emerald-200">
                                    {isAttendanceCertificate
                                      ? isSoireesSite
                                        ? "L'attestation de participation sera envoyée automatiquement après la conférence au participant, puis au demandeur si l'inscription a été faite pour lui."
                                        : "L'attestation de formation sera envoyee automatiquement le jour J a 17h00 au candidat puis au demandeur / cadre si l'inscription a ete faite pour lui."
                                      : "Ce document est prevu pour un envoi le jour J. Le backend / serveur mail assurera ensuite l'automatisation effective."}
                                  </div>
                                ) : null}

                                {assignment.displayOnTablet ? (
                                  <>
                                    <div className="mt-4 rounded-lg border border-violet-500/20 bg-violet-500/10 px-4 py-3 text-sm text-[var(--tx-1)]">
                                      {`Ce document ou lien apparaitra dans le parcours candidat sur tablette ${isSoireesSite ? 'pendant la conférence' : 'le jour de la formation'}.`}
                                    </div>

                                    {canConfigureAdditionalStep ? (
                                      <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-4">
                                        <p className="text-sm font-semibold text-[var(--accent)]">
                                          Étape supplémentaire du parcours candidat
                                        </p>
                                        <p className="mt-1 text-sm leading-6 text-[var(--accent)]/80">
                                          Définissez ici le rang de cette étape complémentaire. Vous pouvez y
                                          afficher un PDF avec fusion, une image, un formulaire externe ou un
                                          document Word.
                                        </p>
                                        <div className="mt-4 grid gap-3 lg:grid-cols-[180px_minmax(0,1fr)]">
                                          <label className="text-sm font-medium text-[var(--accent)]">
                                            Rang dans le parcours
                                            <input
                                              type="number"
                                              min="1"
                                              value={assignment.tabletStepOrder ?? ''}
                                              onChange={(event) => {
                                                const nextValue = event.target.value.trim();
                                                updateProgramDocumentAssignment(stage, document.id, (currentAssignment) => ({
                                                  ...currentAssignment,
                                                  tabletStepOrder:
                                                    nextValue.length === 0
                                                      ? undefined
                                                      : Math.max(1, Math.round(Number(nextValue) || 1)) }));
                                              }}
                                              className="mt-2 block w-full rounded-xl border border-cyan-500/20 bg-[var(--bg-surface)] text-[var(--tx-1)] shadow-none focus:border-cyan-500 focus:ring-cyan-500/30"
                                              placeholder="Ex. 3"
                                            />
                                          </label>
                                          <div className="rounded-xl border border-cyan-500/20 bg-[var(--bg-surface)] px-4 py-3 text-xs leading-6 text-[var(--accent)]/80">
                                            1 place l&apos;étape avant l&apos;émargement, 2 juste après
                                            l&apos;émargement, 3 après la fiche de progression de début, puis ainsi
                                            de suite. Laissez le champ vide pour retirer cette étape supplémentaire du
                                            parcours guidé.
                                          </div>
                                        </div>
                                      </div>
                                    ) : null}
                                  </>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </AdminEditorSection>

          <AdminEditorSection
            title={isSoireesSite ? 'Sessions de conférence' : 'Sessions de formation'}
            defaultOpen={!programForm.id}
          >
            <section className="rounded-[1.4rem] border border-[var(--bd)] bg-white/[0.03] p-5 shadow-[0_16px_32px_rgba(2,6,23,0.16)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-[var(--tx-1)]">
                    {isSoireesSite ? 'Sessions de conférence' : 'Sessions de formation'}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--tx-4)]">
                    {`Ajoutez une ou plusieurs dates. Les horaires proposés sont préremplis pour chaque session et restent modifiables. Le même planning documentaire s appliquera ensuite à toutes les sessions de cette ${programLabelSingular}.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addSessionForm}
                  className="inline-flex items-center gap-2 rounded-md border border-cyan-500/20 bg-cyan-500/10 px-4 py-2 text-sm text-[var(--accent)] hover:bg-cyan-500/15"
                >
                  <Plus className="h-4 w-4" />
                  Ajouter une session
                </button>
              </div>

              <div className="mt-5 space-y-4">
                {programForm.sessions.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--bd-hi)] bg-white/[0.03] px-4 py-4 text-sm leading-7 text-[var(--tx-4)]">
                    Cette fiche n&apos;a encore aucune session programmée. Vous pouvez l&apos;enregistrer telle quelle, puis ajouter des dates plus tard si besoin.
                  </div>
                ) : null}

                {programForm.sessions.map((session, index) => (
                  <div key={session.id} className="rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="font-semibold text-[var(--tx-1)]">Session {index + 1}</p>
                      <button
                        type="button"
                        onClick={() => removeSessionForm(session.id)}
                        className="rounded-md bg-[var(--badge-err-bg)] px-3 py-2 text-sm text-red-300 hover:bg-[var(--badge-err-bg)]"
                      >
                        Supprimer la session
                      </button>
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <Field
                        label={isSoireesSite ? 'Lieu de la conférence' : 'Lieu de formation'}
                        value={session.site}
                        onChange={(value) => updateSessionForm(session.id, 'site', value)}
                      />
                      <Field
                        label="Salle"
                        value={session.room}
                        onChange={(value) => updateSessionForm(session.id, 'room', value)}
                      />
                    </div>
                    <p className="mt-2 text-sm text-[var(--tx-4)]">
                      {isSoireesSite
                        ? 'Renseignez ici le lieu exact de tenue de la conférence: auditorium, amphithéâtre, salle de réunion ou site partenaire.'
                        : 'Utilisez par defaut "Centre de simulation SIMGHEF". Pour une session en intra, remplacez ce libelle par le site concerne.'}
                    </p>

                    <div className="mt-4 grid gap-4 md:grid-cols-3">
                      <Field
                        label="Date"
                        type="date"
                        value={session.date}
                        onChange={(value) => updateSessionForm(session.id, 'date', value)}
                      />
                      <Field label="Date de fin (si différente)" type="date" value={session.endDate || ''} onChange={(value)=>updateSessionForm(session.id,'endDate',value)} />
                      <Field
                        label="Debut"
                        type="time"
                        value={session.startTime}
                        onChange={(value) => updateSessionForm(session.id, 'startTime', value)}
                      />
                      <Field
                        label="Fin"
                        type="time"
                        value={session.endTime}
                        onChange={(value) => updateSessionForm(session.id, 'endTime', value)}
                      />
                      <SelectField
                        label="Repas"
                        value={session.mealIncluded === true ? 'included' : session.mealIncluded === false ? 'not_included' : 'unknown'}
                        onChange={(value) =>
                          updateSessionForm(
                            session.id,
                            'mealIncluded',
                            value === 'included' ? true : value === 'not_included' ? false : null
                          )
                        }
                        options={[
                          { value: 'unknown', label: 'Information non renseignée' },
                          { value: 'included', label: 'Repas compris' },
                          { value: 'not_included', label: 'Repas non compris' },
                        ]}
                      />
                    </div>

                    <div className="mt-4">
                      <label className="block text-sm font-semibold text-[var(--tx-1)]" htmlFor={`session-trainers-${session.id}`}>
                        Formateurs prévus
                      </label>
                      <select
                        id={`session-trainers-${session.id}`}
                        multiple
                        value={session.trainerIds}
                        onChange={(event) =>
                          updateSessionForm(
                            session.id,
                            'trainerIds',
                            Array.from(event.currentTarget.selectedOptions, (option) => option.value)
                          )
                        }
                        className="mt-2 min-h-28 w-full rounded-lg border border-[var(--bd-hi)] bg-[var(--card-bg)] px-3 py-2 text-sm text-[var(--tx-1)]"
                      >
                        {trainerAccounts.map((trainer) => (
                          <option key={trainer.id} value={trainer.id}>{trainer.fullName} · {trainer.email}</option>
                        ))}
                      </select>
                      <p className="mt-2 text-xs text-[var(--tx-3)]">Maintenez Ctrl (ou Cmd) pour sélectionner plusieurs formateurs. Seuls les comptes ayant le rôle Formateur apparaissent ici.</p>
                    </div>

                    <div className="mt-5 rounded-[1.3rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4">
                      <SelectField
                        label="Modèle de capacité"
                        value={session.capacityMode}
                        onChange={(value) => applySessionCapacityMode(session.id, value as SessionCapacityMode)}
                        options={[
                          { value: 'standard_13_split', label: 'Standard · 13 places : 4 médicales + 9 paramédicales (GHEF et hors GHEF confondus)' },
                          { value: 'top_13_shared', label: 'TOP · 13 places tous professionnels confondus' },
                          { value: 'by_profile', label: 'Répartition personnalisée par profil' },
                        ]}
                      />
                      {session.capacityMode !== 'by_profile' && (
                        <p className="mt-3 text-sm leading-6 text-[var(--tx-3)]">
                          Le quota est commun : une inscription GHEF ou hors GHEF réduit la même disponibilité. Choisissez ce modèle avant les inscriptions ; son application réinitialise les disponibilités du modèle.
                        </p>
                      )}
                    </div>

                    {session.capacityMode === 'top_13_shared' ? (
                      <div className="mt-4 grid gap-4 xl:grid-cols-2">
                        <SeatFields
                          title="Quota commun à tous les professionnels"
                          total={session.ghefMedicalTotal}
                          available={session.ghefMedicalAvailable}
                          onTotalChange={(value) => updateSharedSeatQuota(session.id, 'all', 'total', value)}
                          onAvailableChange={(value) => updateSharedSeatQuota(session.id, 'all', 'available', value)}
                        />
                      </div>
                    ) : session.capacityMode === 'standard_13_split' ? (
                      <div className="mt-4 grid gap-4 xl:grid-cols-2">
                        <SeatFields
                          title="Quota médical partagé · GHEF + hors GHEF"
                          total={session.ghefMedicalTotal}
                          available={session.ghefMedicalAvailable}
                          onTotalChange={(value) => updateSharedSeatQuota(session.id, 'medical', 'total', value)}
                          onAvailableChange={(value) => updateSharedSeatQuota(session.id, 'medical', 'available', value)}
                        />
                        <SeatFields
                          title="Quota paramédical partagé · GHEF + hors GHEF"
                          total={session.ghefParamedicalTotal}
                          available={session.ghefParamedicalAvailable}
                          onTotalChange={(value) => updateSharedSeatQuota(session.id, 'paramedical', 'total', value)}
                          onAvailableChange={(value) => updateSharedSeatQuota(session.id, 'paramedical', 'available', value)}
                        />
                      </div>
                    ) : (
                      <div className="mt-4 grid gap-4 xl:grid-cols-2">
                        <SeatFields title="Places GHEF médical" total={session.ghefMedicalTotal} available={session.ghefMedicalAvailable} onTotalChange={(value) => updateSessionForm(session.id, 'ghefMedicalTotal', value)} onAvailableChange={(value) => updateSessionForm(session.id, 'ghefMedicalAvailable', value)} />
                        <SeatFields title="Places GHEF paramédical" total={session.ghefParamedicalTotal} available={session.ghefParamedicalAvailable} onTotalChange={(value) => updateSessionForm(session.id, 'ghefParamedicalTotal', value)} onAvailableChange={(value) => updateSessionForm(session.id, 'ghefParamedicalAvailable', value)} />
                        <SeatFields title="Places hors GHEF médical" total={session.externalMedicalTotal} available={session.externalMedicalAvailable} onTotalChange={(value) => updateSessionForm(session.id, 'externalMedicalTotal', value)} onAvailableChange={(value) => updateSessionForm(session.id, 'externalMedicalAvailable', value)} />
                        <SeatFields title="Places hors GHEF paramédical" total={session.externalParamedicalTotal} available={session.externalParamedicalAvailable} onTotalChange={(value) => updateSessionForm(session.id, 'externalParamedicalTotal', value)} onAvailableChange={(value) => updateSessionForm(session.id, 'externalParamedicalAvailable', value)} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </AdminEditorSection>
        </div>

      </form>
    </section>
  );
}
