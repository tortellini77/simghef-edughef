import { QUALIOPI_INDICATORS } from '../data/qualiopi';
import { countActiveRegistrationParticipants } from './registrationParticipants';
import {
  AdminTemplates,
  CheckInRecord,
  DocumentDeliveryLog,
  DocumentTemplate,
  QualiopiEvidenceItem,
  QualiopiQualityActionSuggestion,
  QualiopiEvidenceSuggestion,
  RegistrationRecord,
  SessionGeneratedDocument,
  TrainingProgram,
} from '../types';
import { filterApplicableQualiopiIndicators, getActiveQualiopiScopes } from './qualiopiScope';

interface BuildQualiopiEvidenceSuggestionsInput {
  programs: TrainingProgram[];
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
  templates: AdminTemplates;
  documentDeliveryLogs: DocumentDeliveryLog[];
  sessionGeneratedDocuments: SessionGeneratedDocument[];
  existingItems: QualiopiEvidenceItem[];
}

const DEFAULT_OWNER = 'Référent qualité';
const QUALIOPI_INDICATOR_ORDER = new Map(QUALIOPI_INDICATORS.map((indicator) => [indicator.id, indicator.number]));

function hasText(value: string | undefined | null) {
  return typeof value === 'string' && value.trim().length > 0;
}

function countRegistrationParticipants(registration: RegistrationRecord) {
  return countActiveRegistrationParticipants(registration);
}

function hasFilledAnswers(answers: Record<string, string>) {
  return Object.values(answers).some((value) => String(value ?? '').trim().length > 0);
}

function buildSourceLabels(values: Array<string | null | undefined>) {
  return values.filter((value): value is string => Boolean(value && value.trim())).slice(0, 4);
}

function buildIsoDueDate(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getDefaultExpectedRenewalMonths(
  suggestion: Partial<Pick<QualiopiEvidenceSuggestion, 'indicatorId' | 'proposalKey' | 'title' | 'relatedDocumentTitle'>>
) {
  const haystack = [
    suggestion.proposalKey,
    suggestion.title,
    suggestion.relatedDocumentTitle,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('fr');

  if (haystack.includes('reglement')) {
    return 36;
  }

  return 12;
}

function getSingleRelatedProgramId(programs: TrainingProgram[]) {
  const uniqueProgramIds = Array.from(new Set(programs.map((program) => program.id).filter((value) => value.trim().length > 0)));
  return uniqueProgramIds.length === 1 ? uniqueProgramIds[0] : undefined;
}

function createSuggestion(
  suggestion: Omit<QualiopiEvidenceSuggestion, 'owner' | 'dueDate'> & Partial<Pick<QualiopiEvidenceSuggestion, 'owner' | 'dueDate'>>
): QualiopiEvidenceSuggestion {
  return {
    owner: DEFAULT_OWNER,
    dueDate: '',
    expectedRenewalMonths: getDefaultExpectedRenewalMonths(suggestion),
    ...suggestion,
  };
}

function createQualityActionSuggestion(
  suggestion: Omit<QualiopiQualityActionSuggestion, 'owner' | 'dueDate'> &
    Partial<Pick<QualiopiQualityActionSuggestion, 'owner' | 'dueDate'>>
): QualiopiQualityActionSuggestion {
  const defaultDueDateByPriority = (() => {
    switch (suggestion.priority) {
      case 'critical':
        return buildIsoDueDate(7);
      case 'high':
        return buildIsoDueDate(15);
      case 'low':
        return buildIsoDueDate(45);
      case 'medium':
      default:
        return buildIsoDueDate(30);
    }
  })();

  return {
    owner: DEFAULT_OWNER,
    dueDate: defaultDueDateByPriority,
    ...suggestion,
  };
}

export function buildQualiopiEvidenceItemFromSuggestion(
  suggestion: QualiopiEvidenceSuggestion
): QualiopiEvidenceItem {
  const now = new Date().toISOString();

  return {
    id: `qualiopi-auto-${suggestion.proposalKey}`,
    criterionId: suggestion.criterionId,
    indicatorId: suggestion.indicatorId,
    title: suggestion.title,
    expectedEvidence: suggestion.expectedEvidence,
    owner: suggestion.owner,
    ownerEmail: '',
    dueDate: suggestion.dueDate,
    status: 'ready',
    auditWorkflowStatus: 'to_verify',
    relatedProgramId: suggestion.relatedProgramId,
    relatedDocumentTitle: suggestion.relatedDocumentTitle,
    reminderNote: suggestion.reminderNote,
    expectedRenewalMonths: suggestion.expectedRenewalMonths,
    sourceKind: 'automatic',
    proposalKey: suggestion.proposalKey,
    attachmentAssetId: undefined,
    attachmentUrl: undefined,
    attachmentFileName: undefined,
    attachmentMimeType: undefined,
    attachmentSizeBytes: undefined,
    externalLinkUrl: undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildQualiopiEvidenceItemFromQualityActionSuggestion(
  suggestion: QualiopiQualityActionSuggestion
): QualiopiEvidenceItem {
  const now = new Date().toISOString();

  return {
    id: `qualiopi-action-${suggestion.proposalKey}`,
    criterionId: suggestion.criterionId,
    indicatorId: suggestion.indicatorId,
    title: suggestion.title,
    expectedEvidence: `${suggestion.issueSummary}\n\nAction proposée : ${suggestion.proposedAction}\n\nRésultat attendu : ${suggestion.expectedOutcome}`,
    owner: suggestion.owner,
    ownerEmail: '',
    dueDate: suggestion.dueDate,
    status: 'in_progress',
    auditWorkflowStatus: 'draft',
    relatedProgramId: suggestion.relatedProgramId,
    relatedDocumentTitle: 'Plan d’actions qualité',
    reminderNote: suggestion.rationale,
    sourceKind: 'automatic',
    proposalKey: suggestion.proposalKey,
    attachmentAssetId: undefined,
    attachmentUrl: undefined,
    attachmentFileName: undefined,
    attachmentMimeType: undefined,
    attachmentSizeBytes: undefined,
    externalLinkUrl: undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildQualiopiEvidenceSuggestions({
  programs,
  registrations,
  checkIns,
  templates,
  documentDeliveryLogs,
  sessionGeneratedDocuments,
  existingItems,
}: BuildQualiopiEvidenceSuggestionsInput) {
  const inScopePrograms = programs.filter((program) => program.qualiopiScope !== 'out_of_scope');
  const activeQualiopiScopes = getActiveQualiopiScopes(inScopePrograms);
  const applicableIndicatorIds = new Set(
    filterApplicableQualiopiIndicators(QUALIOPI_INDICATORS, activeQualiopiScopes).map((indicator) => indicator.id)
  );
  const inScopeProgramIds = new Set(inScopePrograms.map((program) => program.id));
  const relevantRegistrations = registrations.filter((registration) => inScopeProgramIds.has(registration.programId));
  const relevantCheckIns = checkIns.filter((record) => inScopeProgramIds.has(record.programId));
  const relevantLogs = documentDeliveryLogs.filter((log) => inScopeProgramIds.has(log.programId));
  const relevantGeneratedDocuments = sessionGeneratedDocuments.filter((document) => inScopeProgramIds.has(document.programId));
  const documentById = new Map(templates.documents.map((document) => [document.id, document]));
  const assignmentRows = inScopePrograms.flatMap((program) =>
    program.documentAssignments
      .map((assignment) => ({
        program,
        assignment,
        document: documentById.get(assignment.documentId),
      }))
      .filter(
        (
          row
        ): row is {
          program: TrainingProgram;
          assignment: TrainingProgram['documentAssignments'][number];
          document: DocumentTemplate;
        } => Boolean(row.document)
      )
  );

  const uniqueDocumentCount = (predicate: (document: DocumentTemplate) => boolean) =>
    new Set(assignmentRows.filter((row) => predicate(row.document)).map((row) => row.document.id)).size;

  const firstDocumentTitle = (predicate: (document: DocumentTemplate) => boolean) =>
    assignmentRows.find((row) => predicate(row.document))?.document.title;

  const publishedPrograms = inScopePrograms.filter(
    (program) =>
      hasText(program.shortDescription) &&
      program.publicTarget.length > 0 &&
      program.objectives.length > 0 &&
      hasText(program.duration) &&
      program.sessions.length > 0 &&
      (hasText(program.pricingNote) || hasText(program.price) || hasText(program.inSituPricing)) &&
      (hasText(program.accessibility) || hasText(program.handicapContact))
  );
  const publishedProgramCount = publishedPrograms.length;
  const targetAndPrerequisitesPrograms = inScopePrograms.filter(
    (program) => program.publicTarget.length > 0 && program.prerequisites.length > 0
  );
  const targetAndPrerequisitesCount = targetAndPrerequisitesPrograms.length;
  const objectivePrograms = inScopePrograms.filter(
    (program) => program.objectives.length > 0 && program.evaluationMethods.length > 0
  );
  const programsWithObjectives = objectivePrograms.length;
  const resourcePrograms = inScopePrograms.filter(
    (program) =>
      program.methodsAndTools.length > 0 &&
      (program.trainers?.length ?? 0) + (program.pedagogicalManagers?.length ?? 0) > 0
  );
  const programsWithResources = resourcePrograms.length;
  const accessibilityPrograms = inScopePrograms.filter(
    (program) => hasText(program.accessibility) && hasText(program.handicapContact)
  );
  const programsWithAccessibility = accessibilityPrograms.length;
  const scheduledSessionCount = inScopePrograms.reduce((total, program) => total + program.sessions.length, 0);
  const confirmedParticipantCount = relevantRegistrations
    .filter((registration) => registration.workflowStatus === 'confirmed')
    .reduce((total, registration) => total + countRegistrationParticipants(registration), 0);
  const preTestResponseCount = relevantCheckIns.filter((record) => hasFilledAnswers(record.preTestAnswers)).length;
  const postTestResponseCount = relevantCheckIns.filter((record) => hasFilledAnswers(record.postTestAnswers)).length;
  const satisfactionResponseCount = relevantCheckIns.filter((record) => hasFilledAnswers(record.satisfactionAnswers)).length;
  const cancellationRequestCount = relevantRegistrations.filter(
    (registration) => registration.cancellationStatus === 'requested'
  ).length;
  const failedDeliveryCount = relevantLogs.filter((log) => log.status === 'failed').length;
  const questionnaireDeliveryCount = relevantLogs.filter((log) => {
    const document = documentById.get(log.documentId);
    return (
      document?.questionnaireStage === 'pre_test' ||
      document?.questionnaireStage === 'post_test' ||
      document?.questionnaireStage === 'satisfaction' ||
      document?.questionnaireStage === 'follow_up'
    );
  }).length;
  const generatedCandidateBundleCount = relevantGeneratedDocuments.filter(
    (document) => document.documentKind === 'candidate_bundle' && (document.status === 'generated' || document.status === 'queued' || document.status === 'sent')
  ).length;
  const generatedAttendanceSheetCount = relevantGeneratedDocuments.filter(
    (document) => document.documentKind === 'session_attendance_sheet' && (document.status === 'generated' || document.status === 'archived')
  ).length;
  const generatedAttendanceCertificateCount = relevantGeneratedDocuments.filter(
    (document) => document.documentKind === 'attendance_certificate' && (document.status === 'generated' || document.status === 'queued' || document.status === 'sent')
  ).length;

  const participantInfoDocumentCount = uniqueDocumentCount(
    (document) =>
      document.subcategory === 'participant_convocation' || document.category === 'participant_information'
  );
  const preTestDocumentCount = uniqueDocumentCount(
    (document) => document.subcategory === 'pre_test' || document.questionnaireStage === 'pre_test'
  );
  const postTestDocumentCount = uniqueDocumentCount(
    (document) => document.subcategory === 'post_test' || document.questionnaireStage === 'post_test'
  );
  const pedagogicalDocumentCount = uniqueDocumentCount((document) => document.family === 'pedagogical');
  const satisfactionDocumentCount = uniqueDocumentCount((document) => document.questionnaireStage === 'satisfaction');
  const followUpDocumentCount = uniqueDocumentCount(
    (document) => document.subcategory === 'remote_evaluation' || document.questionnaireStage === 'follow_up'
  );
  const certifyingPrograms = inScopePrograms.filter(
    (program) => program.qualiopiScope === 'certifying_training' || program.qualiopiScope === 'apprenticeship_cfa'
  );
  const programsWithNamedTrainers = inScopePrograms.filter(
    (program) => (program.trainers?.length ?? 0) + (program.pedagogicalManagers?.length ?? 0) > 0
  );
  const programsWithRegistrationInstructions = inScopePrograms.filter(
    (program) => Array.isArray(program.registrationInstructions) && program.registrationInstructions.length > 0
  );
  const registrationsWithStructuredProfile = relevantRegistrations.filter((registration) => registration.profile);
  const programsWithCheckInJourney = inScopePrograms.filter(
    (program) => Array.isArray(program.checkInJourneySteps) && program.checkInJourneySteps.length > 0
  );
  const programsWithIntervenants = inScopePrograms.filter(
    (program) => (program.trainers?.length ?? 0) > 0 || (program.pedagogicalManagers?.length ?? 0) > 0
  );
  const programsWithCapacityTracking = inScopePrograms.filter(
    (program) => typeof program.participantMax === 'number' && program.participantMax > 0
  );
  const capacityReferenceCount = programsWithCapacityTracking.reduce((total, program) => {
    return total + program.sessions.filter((session) => session.seats && Object.keys(session.seats).length > 0).length;
  }, 0);

  const existingProposalKeys = new Set(
    existingItems
      .map((item) => item.proposalKey)
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
  );
  const existingTitleKeys = new Set(
    existingItems.map((item) => `${item.indicatorId}:${item.title.trim().toLowerCase()}`)
  );
  const suggestions: QualiopiEvidenceSuggestion[] = [];

  const pushSuggestion = (suggestion: QualiopiEvidenceSuggestion) => {
    if (!applicableIndicatorIds.has(suggestion.indicatorId)) {
      return;
    }

    const titleKey = `${suggestion.indicatorId}:${suggestion.title.trim().toLowerCase()}`;

    if (existingProposalKeys.has(suggestion.proposalKey) || existingTitleKeys.has(titleKey)) {
      return;
    }

    suggestions.push(suggestion);
  };

  if (publishedProgramCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'catalogue-public',
        criterionId: 'criterion_1',
        indicatorId: 'indicator_1',
        title: 'Catalogue public du site et fiches formation detaillees',
        expectedEvidence: `Le site publie ${publishedProgramCount} fiche(s) de formation Qualiopi avec description, objectifs, public cible, prerequis, duree, tarifs ou prise en charge, accessibilite et contacts. ${scheduledSessionCount} session(s) planifiee(s) disposent d une date, d horaires et d un lieu affiches.`,
        relatedProgramId: getSingleRelatedProgramId(publishedPrograms),
        relatedDocumentTitle: 'Site internet SIMGHEF et fiches formation detaillees',
        reminderNote:
          'Archiver avant audit un export PDF ou des captures datees du catalogue public et de plusieurs fiches detaillees.',
        confidence: 'high',
        rationale:
          'La proposition se fonde sur les informations structurees deja publiees dans le catalogue et les fiches detaillees du site.',
        sourceLabels: buildSourceLabels([
          `${publishedProgramCount} fiche(s) publiee(s)`,
          `${scheduledSessionCount} session(s) affichee(s)`,
        ]),
      })
    );
  }

  if (confirmedParticipantCount > 0 || relevantCheckIns.length > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'resultats-obtenus',
        criterionId: 'criterion_1',
        indicatorId: 'indicator_2',
        title: 'Tableau des resultats issus des inscriptions, presences et questionnaires',
        expectedEvidence: `Le back-office consolide actuellement ${confirmedParticipantCount} participant(s) confirme(s), ${relevantCheckIns.length} check-in(s) completes et ${satisfactionResponseCount} questionnaire(s) de satisfaction renseignes. Ces donnees peuvent servir de base aux indicateurs de resultats publies par le centre.`,
        relatedDocumentTitle: 'Tableau de bord admin et exports CSV',
        reminderNote:
          'Choisir les indicateurs a publier (volume forme, taux de presence, retours a chaud) puis archiver l export retenu.',
        confidence: 'medium',
        rationale:
          'Les donnees d inscriptions, de presence et de satisfaction sont deja centralisees dans l application et exportables.',
        sourceLabels: buildSourceLabels([
          `${confirmedParticipantCount} participant(s) confirme(s)`,
          `${relevantCheckIns.length} check-in(s)`,
          `${satisfactionResponseCount} satisfaction(s)`,
        ]),
      })
    );
  }

  if (targetAndPrerequisitesCount > 0 || relevantRegistrations.length > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'analyse-besoin-inscription',
        criterionId: 'criterion_2',
        indicatorId: 'indicator_4',
        title: 'Analyse du besoin via fiches formation et formulaire d inscription',
        expectedEvidence: `${targetAndPrerequisitesCount} fiche(s) de formation precisent public cible et prerequis. Le formulaire d inscription collecte le profil professionnel, la fonction, le site ou lieu d exercice, le service et, selon les cas, les validations hierarchiques attendues pour ${relevantRegistrations.length} demande(s) deja enregistree(s).`,
        relatedProgramId: getSingleRelatedProgramId(targetAndPrerequisitesPrograms),
        relatedDocumentTitle: 'Formulaire d inscription et fiches formation',
        reminderNote:
          'Conserver une capture du formulaire et un export anonymise d un dossier d inscription montrant les informations recueillies.',
        confidence: 'high',
        rationale:
          'L application documente deja la cible, les prerequis et le profil du demandeur au moment de l inscription.',
        sourceLabels: buildSourceLabels([
          `${targetAndPrerequisitesCount} fiche(s) cible/prerequis`,
          `${relevantRegistrations.length} inscription(s)`,
        ]),
      })
    );
  }

  if (programsWithObjectives > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'objectifs-operationnels',
        criterionId: 'criterion_2',
        indicatorId: 'indicator_5',
        title: 'Objectifs operationnels et modalites d evaluation des fiches formation',
        expectedEvidence: `${programsWithObjectives} fiche(s) Qualiopi comportent des objectifs explicites et des modalites d evaluation decrites dans le referentiel de formation du site.`,
        relatedProgramId: getSingleRelatedProgramId(objectivePrograms),
        relatedDocumentTitle: 'Fiches formation et rubrique evaluation',
        reminderNote:
          'Exporter plusieurs fiches representatives pour montrer l alignement entre objectifs, contenus et evaluation.',
        confidence: 'high',
        rationale:
          'Les fiches formation structurent deja les objectifs et les evaluations attendues par programme.',
        sourceLabels: buildSourceLabels([`${programsWithObjectives} fiche(s) avec objectifs et evaluation`]),
      })
    );
  }

  if (programsWithRegistrationInstructions.length > 0 || registrationsWithStructuredProfile.length > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'adaptation-publics-beneficiaires',
        criterionId: 'criterion_2',
        indicatorId: 'indicator_6',
        title: 'Adaptation des contenus et modalités selon le profil des bénéficiaires',
        expectedEvidence: `${programsWithRegistrationInstructions.length} fiche(s) de formation détaillent des consignes ou modalités d inscription spécifiques, et ${registrationsWithStructuredProfile.length} inscription(s) tracent déjà le profil du bénéficiaire (discipline, organisation, statut encadrant ou interne).`,
        relatedProgramId: getSingleRelatedProgramId(programsWithRegistrationInstructions),
        relatedDocumentTitle: 'Instructions d inscription et profils collectés',
        reminderNote:
          'Conserver un exemple d adaptation réelle entre publics médicaux et paramédicaux, avec la trace d inscription et la fiche formation correspondante.',
        confidence: 'medium',
        rationale:
          'Les données déjà collectées permettent de documenter une adaptation des contenus, des groupes ou des modalités selon le profil du bénéficiaire.',
        sourceLabels: buildSourceLabels([
          `${programsWithRegistrationInstructions.length} fiche(s) avec consignes`,
          `${registrationsWithStructuredProfile.length} profil(s) tracé(s)`,
        ]),
      })
    );
  }

  if (preTestDocumentCount > 0 || preTestResponseCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'positionnement-entree',
        criterionId: 'criterion_2',
        indicatorId: 'indicator_8',
        title: 'Positionnement a l entree par pre-test et recueil initial',
        expectedEvidence: `${preTestDocumentCount} support(s) de pre-test ou de positionnement sont deja relies aux formations, et ${preTestResponseCount} parcours Jour J comportent un pre-test rempli.`,
        relatedDocumentTitle: firstDocumentTitle(
          (document) => document.subcategory === 'pre_test' || document.questionnaireStage === 'pre_test'
        ) ?? 'Pre-test et positionnement',
        reminderNote:
          'Archiver un exemple de pre-test et un export anonymise des reponses recueillies en debut de parcours.',
        confidence: 'high',
        rationale:
          'Le module Jour J et la base documentaire montrent deja un dispositif de positionnement a l entree.',
        sourceLabels: buildSourceLabels([
          `${preTestDocumentCount} support(s) pre-test`,
          `${preTestResponseCount} reponse(s) pre-test`,
        ]),
      })
    );
  }

  if (participantInfoDocumentCount > 0 || scheduledSessionCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'information-deroulement',
        criterionId: 'criterion_3',
        indicatorId: 'indicator_9',
        title: 'Information sur les conditions de deroulement des sessions',
        expectedEvidence: `${participantInfoDocumentCount} document(s) d information ou convocation sont prevus dans la base documentaire, et ${scheduledSessionCount} session(s) renseignent date, horaires, site et salle.`,
        relatedDocumentTitle: firstDocumentTitle(
          (document) =>
            document.subcategory === 'participant_convocation' || document.category === 'participant_information'
        ) ?? 'Informations pratiques et convocations',
        reminderNote:
          'Joindre un exemple de convocation et une capture d une session avec lieu, horaires et acces participant.',
        confidence: 'high',
        rationale:
          'Les conditions pratiques de deroulement sont deja structurees dans les sessions et les documents envoyes avant formation.',
        sourceLabels: buildSourceLabels([
          `${participantInfoDocumentCount} convocation(s)`,
          `${scheduledSessionCount} session(s) detaillee(s)`,
        ]),
      })
    );
  }

  if (programsWithCheckInJourney.length > 0 || relevantCheckIns.length > 0 || followUpDocumentCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'accompagnement-suivi-beneficiaires',
        criterionId: 'criterion_3',
        indicatorId: 'indicator_10',
        title: 'Accompagnement et suivi du bénéficiaire du Jour J au retour à distance',
        expectedEvidence: `${programsWithCheckInJourney.length} programme(s) décrivent un parcours Jour J structuré, ${relevantCheckIns.length} check-in(s) tracent déjà l accompagnement effectif des participants, et ${followUpDocumentCount} support(s) d évaluation ou de suivi à distance sont configurés.`,
        relatedProgramId: getSingleRelatedProgramId(programsWithCheckInJourney),
        relatedDocumentTitle: 'Parcours Jour J, check-in et suivi J+90',
        reminderNote:
          'Prévoir une capture du parcours Jour J et un exemple de dossier anonymisé montrant les étapes d accompagnement, d évaluation et de suivi.',
        confidence: 'medium',
        rationale:
          'Le parcours participant, les check-ins et les dispositifs de suivi à distance offrent déjà une base concrète pour documenter l accompagnement.',
        sourceLabels: buildSourceLabels([
          `${programsWithCheckInJourney.length} parcours Jour J`,
          `${relevantCheckIns.length} check-in(s)`,
          `${followUpDocumentCount} support(s) de suivi`,
        ]),
      })
    );
  }

  if (postTestResponseCount > 0 || satisfactionResponseCount > 0 || postTestDocumentCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'evaluation-atteinte-objectifs',
        criterionId: 'criterion_3',
        indicatorId: 'indicator_11',
        title: 'Evaluation de l atteinte des objectifs via tests et satisfaction',
        expectedEvidence: `${postTestDocumentCount} support(s) de post-test sont configures. ${postTestResponseCount} participant(s) ont deja complete un post-test et ${satisfactionResponseCount} un questionnaire de satisfaction a chaud.`,
        relatedDocumentTitle:
          firstDocumentTitle(
            (document) => document.subcategory === 'post_test' || document.questionnaireStage === 'post_test'
          ) ?? 'Pre-test / post-test / satisfaction',
        reminderNote:
          'Completer avec un export anonymise des reponses et une synthese montrant comment l atteinte des objectifs est relue.',
        confidence: 'high',
        rationale:
          'Les evaluations a chaud et les tests de fin de session existent deja dans le parcours Jour J et la base documentaire.',
        sourceLabels: buildSourceLabels([
          `${postTestResponseCount} reponse(s) post-test`,
          `${satisfactionResponseCount} satisfaction(s)`,
        ]),
      })
    );
  }

  if (generatedCandidateBundleCount > 0 || generatedAttendanceSheetCount > 0 || generatedAttendanceCertificateCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'trace-cloture-jour-j',
        criterionId: 'criterion_3',
        indicatorId: 'indicator_11',
        title: 'Traçabilité de la clôture Jour J et des documents de fin de session',
        expectedEvidence: `${generatedAttendanceSheetCount} feuille(s) d émargement, ${generatedCandidateBundleCount} dossier(s) candidat et ${generatedAttendanceCertificateCount} attestation(s) ont déjà été générés via la clôture de session. Cette chaîne documentaire constitue une preuve datée de suivi, d évaluation et de fin de parcours.`,
        relatedDocumentTitle: 'Feuilles d émargement, dossiers candidats et attestations générés',
        reminderNote:
          'Conserver un exemple de session clôturée avec ses documents générés pour démontrer la continuité entre présence, évaluation et sortie de formation.',
        confidence: 'high',
        rationale:
          'Les documents de clôture générés automatiquement montrent une exploitation concrète des parcours Jour J, de l émargement et des évaluations de fin de session.',
        sourceLabels: buildSourceLabels([
          `${generatedAttendanceSheetCount} émargement(s)`,
          `${generatedCandidateBundleCount} dossier(s) candidat`,
          `${generatedAttendanceCertificateCount} attestation(s)`,
        ]),
      })
    );
  }

  if (programsWithResources > 0 || scheduledSessionCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'moyens-humains-techniques',
        criterionId: 'criterion_4',
        indicatorId: 'indicator_17',
        title: 'Moyens humains, techniques et organisation des sessions',
        expectedEvidence: `${programsWithResources} fiche(s) precisent moyens pedagogiques et equipe d intervention. ${scheduledSessionCount} session(s) disposent d un site, d une salle et d un capacitaire definis.`,
        relatedProgramId: getSingleRelatedProgramId(resourcePrograms),
        relatedDocumentTitle: 'Fiches formation, planning et organisation des sessions',
        reminderNote:
          'Joindre une ou deux fiches formation, le planning des sessions et un exemple de configuration de salle ou de materiel.',
        confidence: 'high',
        rationale:
          'Les donnees deja saisies montrent les ressources mobilisees, l encadrement et les conditions de mise en oeuvre.',
        sourceLabels: buildSourceLabels([
          `${programsWithResources} fiche(s) avec moyens`,
          `${scheduledSessionCount} session(s) organisee(s)`,
        ]),
      })
    );
  }

  if (programsWithIntervenants.length > 0 || programsWithCapacityTracking.length > 0 || capacityReferenceCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'coordination-intervenants-capacites',
        criterionId: 'criterion_4',
        indicatorId: 'indicator_18',
        title: 'Coordination des intervenants et adéquation des capacités de session',
        expectedEvidence: `${programsWithIntervenants.length} fiche(s) identifient déjà formateurs et responsables pédagogiques. ${programsWithCapacityTracking.length} programme(s) déclarent un capacitaire, et ${capacityReferenceCount} session(s) disposent d une répartition de places exploitable pour piloter l accueil des bénéficiaires.`,
        relatedProgramId: getSingleRelatedProgramId(programsWithIntervenants),
        relatedDocumentTitle: 'Fiches formation, intervenants et capacités de session',
        reminderNote:
          'Compléter avec un exemple de coordination réelle entre intervenants ou de gestion de capacité pour une session donnée.',
        confidence: 'medium',
        rationale:
          'Le catalogue et les sessions structurent déjà les intervenants mobilisés ainsi que la capacité d accueil opérationnelle.',
        sourceLabels: buildSourceLabels([
          `${programsWithIntervenants.length} fiche(s) avec intervenants`,
          `${programsWithCapacityTracking.length} programme(s) avec capacité`,
          `${capacityReferenceCount} session(s) instrumentées`,
        ]),
      })
    );
  }

  if (pedagogicalDocumentCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'ressources-pedagogiques',
        criterionId: 'criterion_4',
        indicatorId: 'indicator_19',
        title: 'Ressources pedagogiques mises a disposition des participants',
        expectedEvidence: `${pedagogicalDocumentCount} document(s) pedagogiques sont relies au catalogue de formation, avec jalons d envoi avant, pendant ou apres la session.`,
        relatedDocumentTitle:
          firstDocumentTitle((document) => document.family === 'pedagogical') ?? 'Base documentaire pedagogique',
        reminderNote:
          'Garder un export de la base documentaire ou des affectations de documents par formation pour montrer la mise a disposition effective.',
        confidence: 'high',
        rationale:
          'La base documentaire et les affectations par formation constituent deja une preuve exploitable des ressources remises.',
        sourceLabels: buildSourceLabels([`${pedagogicalDocumentCount} document(s) pedagogiques`]),
      })
    );
  }

  if (programsWithNamedTrainers.length > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'competences-intervenants-continu',
        criterionId: 'criterion_5',
        indicatorId: 'indicator_22',
        title: 'Compétences et développement professionnel des formateurs',
        expectedEvidence: `${programsWithNamedTrainers.length} fiche(s) identifient déjà des formateurs et/ou responsables pédagogiques nommés. Ces éléments peuvent servir de base à un dossier de compétences ou à un plan de développement des intervenants.`,
        relatedProgramId: getSingleRelatedProgramId(programsWithNamedTrainers),
        relatedDocumentTitle: 'Dossier de compétences formateurs',
        reminderNote:
          'Constituer un fichier ou tableau des formateurs avec CV, titres, expériences et formations suivies. Joindre un exemple de plan de développement ou d entretien annuel.',
        confidence: 'medium',
        rationale:
          'Les formateurs sont déjà nommés dans les fiches, mais leurs compétences et leur développement ne sont pas encore formalisés dans l application.',
        sourceLabels: buildSourceLabels([`${programsWithNamedTrainers.length} fiche(s) avec intervenants nommés`]),
      })
    );
  }

  if (certifyingPrograms.length > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'certification-information-complements',
        criterionId: 'criterion_1',
        indicatorId: 'indicator_3',
        title: 'Informations certification, passerelles et débouchés à compléter pour les parcours certifiants',
        expectedEvidence: `${certifyingPrograms.length} programme(s) sont actuellement en périmètre certifiant ou CFA. L application centralise déjà les fiches, références et contenus, mais les informations de certification, passerelles et débouchés restent à formaliser dans une preuve dédiée.`,
        relatedDocumentTitle: 'Notice certifications, passerelles et débouchés',
        reminderNote:
          'Préparer une annexe ou une page dédiée décrivant certification visée, suites de parcours et débouchés, avec la version publiée ou transmise aux bénéficiaires.',
        confidence: 'medium',
        rationale:
          'Le périmètre certifiant est identifié, mais les informations réglementaires associées ne sont pas encore structurées dans l application.',
        sourceLabels: buildSourceLabels([
          `${certifyingPrograms.length} programme(s) certifiant(s) / CFA`,
          ...certifyingPrograms.slice(0, 2).map((program) => program.title),
        ]),
      })
    );

    pushSuggestion(
      createSuggestion({
        proposalKey: 'certification-adequation-contenu',
        criterionId: 'criterion_2',
        indicatorId: 'indicator_7',
        title: 'Adéquation du contenu aux exigences de la certification visée',
        expectedEvidence: `${certifyingPrograms.length} programme(s) certifiants ou CFA disposent déjà d objectifs, de contenus et de méthodes documentés dans l application. Cette base peut être rapprochée du référentiel de certification visé dans une preuve dédiée.`,
        relatedDocumentTitle: 'Correspondance programme / référentiel de certification',
        reminderNote:
          'Joindre un tableau simple liant objectifs, contenus et compétences attendues par la certification visée.',
        confidence: 'medium',
        rationale:
          'Les contenus sont disponibles dans le catalogue, mais le lien explicite avec le référentiel de certification reste à formaliser.',
        sourceLabels: buildSourceLabels([
          `${certifyingPrograms.length} programme(s) certifiant(s) / CFA`,
          ...certifyingPrograms.slice(0, 2).map((program) => program.reference || program.slug),
        ]),
      })
    );

    pushSuggestion(
      createSuggestion({
        proposalKey: 'certification-presentation-beneficiaires',
        criterionId: 'criterion_3',
        indicatorId: 'indicator_16',
        title: 'Présentation des bénéficiaires à la certification visée',
        expectedEvidence: `Le périmètre comprend ${certifyingPrograms.length} programme(s) certifiants ou CFA, mais aucune donnée de présentation des bénéficiaires à une certification n est encore structurée dans l application.`,
        relatedDocumentTitle: 'Dossier de présentation à la certification',
        reminderNote:
          'Prévoir une procédure et une trace de présentation à la certification, ou documenter explicitement pourquoi cette étape ne s applique pas encore.',
        confidence: 'medium',
        rationale:
          'L application ne centralise pas encore la phase aval de présentation à la certification, ce qui mérite une preuve manuelle dédiée.',
        sourceLabels: buildSourceLabels([`${certifyingPrograms.length} programme(s) certifiant(s) / CFA`]),
      })
    );

    pushSuggestion(
      createSuggestion({
        proposalKey: 'competences-intervenants-certifiants',
        criterionId: 'criterion_5',
        indicatorId: 'indicator_21',
        title: 'Compétences des intervenants mobilisés sur les parcours certifiants',
        expectedEvidence: `${programsWithIntervenants.length} programme(s) listent déjà formateurs ou responsables pédagogiques. Pour le périmètre certifiant, cette base peut être complétée par CV, habilitations, expériences et rôles sur la certification visée.`,
        relatedDocumentTitle: 'Dossier intervenants et habilitations',
        reminderNote:
          'Constituer un dossier synthétique par intervenant avec compétences, expérience, habilitations et rattachement aux parcours concernés.',
        confidence: 'medium',
        rationale:
          'Les intervenants sont identifiés dans l application, mais les preuves de compétences doivent être consolidées dans un dossier dédié.',
        sourceLabels: buildSourceLabels([
          `${programsWithIntervenants.length} programme(s) avec intervenants`,
          `${certifyingPrograms.length} programme(s) certifiant(s) / CFA`,
        ]),
      })
    );

    pushSuggestion(
      createSuggestion({
        proposalKey: 'developpement-competences-equipe',
        criterionId: 'criterion_5',
        indicatorId: 'indicator_22',
        title: 'Développement des compétences de l équipe intervenante',
        expectedEvidence: `Aucun suivi structuré du développement des compétences internes n est encore centralisé dans l application pour le périmètre certifiant (${certifyingPrograms.length} programme(s) concernés).`,
        relatedDocumentTitle: 'Plan de développement des compétences',
        reminderNote:
          'Préparer un tableau annuel des formations suivies, actualisations pédagogiques et actions de professionnalisation des intervenants.',
        confidence: 'medium',
        rationale:
          'Le dossier Qualiopi gagnera en robustesse avec une preuve distincte sur l entretien et le développement des compétences de l équipe.',
        sourceLabels: buildSourceLabels([`${certifyingPrograms.length} programme(s) certifiant(s) / CFA`]),
      })
    );

    pushSuggestion(
      createSuggestion({
        proposalKey: 'veille-legale-reglementaire',
        criterionId: 'criterion_6',
        indicatorId: 'indicator_23',
        title: 'Veille légale et réglementaire à formaliser',
        expectedEvidence: `Aucune preuve de veille légale et réglementaire n est actuellement structurée dans l application pour le périmètre certifiant (${certifyingPrograms.length} programme(s)).`,
        relatedDocumentTitle: 'Registre de veille légale et réglementaire',
        reminderNote:
          'Constituer un registre simple listant sources, fréquence, responsable et impacts éventuels sur les formations ou procédures.',
        confidence: 'medium',
        rationale:
          'L absence de donnée centralisée mérite une preuve dédiée plutôt qu un silence du moteur de suggestions.',
        sourceLabels: buildSourceLabels([`${certifyingPrograms.length} programme(s) certifiant(s) / CFA`]),
      })
    );

    pushSuggestion(
      createSuggestion({
        proposalKey: 'veille-competences-metiers',
        criterionId: 'criterion_6',
        indicatorId: 'indicator_24',
        title: 'Veille sur les compétences, métiers et emplois à documenter',
        expectedEvidence: `Aucune source de veille métiers / compétences n est actuellement tracée dans l application pour le périmètre certifiant (${certifyingPrograms.length} programme(s)).`,
        relatedDocumentTitle: 'Synthèse de veille métiers et compétences',
        reminderNote:
          'Préparer une note ou un tableau de veille reliant besoins terrain, évolution des métiers et ajustements éventuels du catalogue.',
        confidence: 'medium',
        rationale:
          'Cette preuve est pertinente pour les parcours certifiants, même si elle n est pas encore outillée dans l application.',
        sourceLabels: buildSourceLabels([`${certifyingPrograms.length} programme(s) certifiant(s) / CFA`]),
      })
    );

    pushSuggestion(
      createSuggestion({
        proposalKey: 'veille-innovations-pedagogiques',
        criterionId: 'criterion_6',
        indicatorId: 'indicator_25',
        title: 'Veille sur les innovations pédagogiques et technologiques',
        expectedEvidence: `Aucune preuve transverse de veille sur les innovations pédagogiques ou technologiques n est encore centralisée dans l application pour le périmètre certifiant (${certifyingPrograms.length} programme(s)).`,
        relatedDocumentTitle: 'Veille innovations pédagogiques et technologiques',
        reminderNote:
          'Prévoir une note annuelle ou trimestrielle recensant les évolutions pédagogiques, simulation, outils numériques et leurs usages envisagés.',
        confidence: 'medium',
        rationale:
          'Le sujet reste pertinent pour l audit même sans donnée structurée native dans l application.',
        sourceLabels: buildSourceLabels([`${certifyingPrograms.length} programme(s) certifiant(s) / CFA`]),
      })
    );

    pushSuggestion(
      createSuggestion({
        proposalKey: 'pilotage-sous-traitance-portage',
        criterionId: 'criterion_6',
        indicatorId: 'indicator_27',
        title: 'Sous-traitance ou portage salarial à clarifier dans le périmètre certifiant',
        expectedEvidence: `Aucune donnée de sous-traitance ou de portage salarial n est actuellement centralisée dans l application pour le périmètre certifiant (${certifyingPrograms.length} programme(s)).`,
        relatedDocumentTitle: 'Procédure ou attestation relative à la sous-traitance',
        reminderNote:
          'Si la sous-traitance ne s applique pas, préparer une note explicite. Sinon, archiver contrats, critères de sélection et modalités de pilotage.',
        confidence: 'medium',
        rationale:
          'Mieux vaut signaler explicitement l absence de donnée et la transformer en preuve maîtrisée que laisser l indicateur silencieux.',
        sourceLabels: buildSourceLabels([`${certifyingPrograms.length} programme(s) certifiant(s) / CFA`]),
      })
    );
  }

  if (programsWithAccessibility > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'handicap-accessibilite',
        criterionId: 'criterion_6',
        indicatorId: 'indicator_26',
        title: 'Accessibilite et contact handicap visibles dans les fiches formation',
        expectedEvidence: `${programsWithAccessibility} fiche(s) de formation affichent une mention d accessibilite et un contact handicap ou adaptation.`,
        relatedProgramId: getSingleRelatedProgramId(accessibilityPrograms),
        relatedDocumentTitle: 'Mentions accessibilite et contact handicap des fiches formation',
        reminderNote:
          'Prevoir aussi une procedure courte sur la prise en compte d un besoin d adaptation quand la demande arrive.',
        confidence: 'high',
        rationale:
          'Le site documente deja une partie des modalites d accueil des personnes en situation de handicap.',
        sourceLabels: buildSourceLabels([`${programsWithAccessibility} fiche(s) avec accessibilite`]),
      })
    );
  }

  if (satisfactionResponseCount > 0 || questionnaireDeliveryCount > 0 || satisfactionDocumentCount > 0 || followUpDocumentCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'recueil-appreciations',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_30',
        title: 'Recueil des appreciations via satisfaction a chaud et evaluation a distance',
        expectedEvidence: `${satisfactionResponseCount} questionnaire(s) de satisfaction a chaud ont ete renseignes, ${questionnaireDeliveryCount} jalon(s) de questionnaires ont deja ete traces, et ${followUpDocumentCount + satisfactionDocumentCount} support(s) de satisfaction ou d evaluation a distance sont configures.`,
        relatedDocumentTitle:
          firstDocumentTitle(
            (document) =>
              document.questionnaireStage === 'satisfaction' || document.questionnaireStage === 'follow_up'
          ) ?? 'Questionnaires de satisfaction et evaluation a distance',
        reminderNote:
          'Ajouter a la preuve un export CSV ou PDF des reponses et un rappel des parties prenantes interrogees.',
        confidence: 'high',
        rationale:
          'L application sait deja diffuser et recueillir des questionnaires a chaud ou a distance.',
        sourceLabels: buildSourceLabels([
          `${satisfactionResponseCount} satisfaction(s)`,
          `${questionnaireDeliveryCount} jalon(s) questionnaires`,
        ]),
      })
    );
  }

  if (failedDeliveryCount > 0 || cancellationRequestCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'traitement-difficultes',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_31',
        title: 'Journal des difficultes, annulations et incidents de diffusion',
        expectedEvidence: `Le systeme conserve ${cancellationRequestCount} demande(s) d annulation en cours ou tracee(s) et ${failedDeliveryCount} evenement(s) documentaires en echec. Cela peut servir de base au suivi des difficultes et incidents a traiter.`,
        relatedDocumentTitle: 'Journal des annulations et incidents documentaires',
        reminderNote:
          'Completer par une courte fiche de traitement montrant la reponse apportee et la date de cloture.',
        confidence: 'medium',
        rationale:
          'Les traces techniques et demandes d annulation sont deja capitalisees, mais necessitent un commentaire humain pour devenir une preuve solide.',
        sourceLabels: buildSourceLabels([
          `${cancellationRequestCount} annulation(s)`,
          `${failedDeliveryCount} incident(s)`,
        ]),
      })
    );
  }

  if (satisfactionResponseCount > 0 || failedDeliveryCount > 0 || cancellationRequestCount > 0) {
    pushSuggestion(
      createSuggestion({
        proposalKey: 'amelioration-continue',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_32',
        title: 'Base de travail pour le plan d amelioration continue',
        expectedEvidence: `Les donnees disponibles regroupent ${satisfactionResponseCount} retour(s) satisfaction, ${cancellationRequestCount} demande(s) d annulation et ${failedDeliveryCount} incident(s) documentaire(s). Elles peuvent alimenter un compte rendu d analyse et un plan d actions d amelioration.`,
        relatedDocumentTitle: 'Synthèse satisfaction et plan d’actions',
        reminderNote:
          'Valider en admin les actions retenues, dater la decision et archiver la version exportee du plan d amelioration.',
        confidence: 'medium',
        rationale:
          'Les matieres premieres de l amelioration continue sont deja dans l outil, mais leur interpretation et la decision associee restent a valider par l administrateur.',
        sourceLabels: buildSourceLabels([
          `${satisfactionResponseCount} retour(s)`,
          `${cancellationRequestCount} annulation(s)`,
          `${failedDeliveryCount} incident(s)`,
        ]),
      })
    );
  }

  return suggestions.sort((left, right) => {
    const leftOrder = QUALIOPI_INDICATOR_ORDER.get(left.indicatorId) ?? Number.MAX_SAFE_INTEGER;
    const rightOrder = QUALIOPI_INDICATOR_ORDER.get(right.indicatorId) ?? Number.MAX_SAFE_INTEGER;

    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }

    return left.title.localeCompare(right.title);
  });
}

export function buildQualiopiQualityActionSuggestions({
  programs,
  registrations,
  checkIns,
  templates,
  documentDeliveryLogs,
  sessionGeneratedDocuments,
  existingItems,
}: BuildQualiopiEvidenceSuggestionsInput) {
  const inScopePrograms = programs.filter((program) => program.qualiopiScope !== 'out_of_scope');
  const inScopeProgramIds = new Set(inScopePrograms.map((program) => program.id));
  const relevantRegistrations = registrations.filter((registration) => inScopeProgramIds.has(registration.programId));
  const relevantCheckIns = checkIns.filter((record) => inScopeProgramIds.has(record.programId));
  const relevantLogs = documentDeliveryLogs.filter((log) => inScopeProgramIds.has(log.programId));
  const relevantGeneratedDocuments = sessionGeneratedDocuments.filter((document) => inScopeProgramIds.has(document.programId));
  const documentById = new Map(templates.documents.map((document) => [document.id, document]));
  const confirmedRegistrations = relevantRegistrations.filter((registration) => registration.workflowStatus === 'confirmed');
  const pendingRegistrations = relevantRegistrations.filter((registration) => registration.workflowStatus !== 'confirmed');
  const cancellationRequests = relevantRegistrations.filter((registration) => registration.cancellationStatus === 'requested');
  const failedLogs = relevantLogs.filter((log) => log.status === 'failed');
  const satisfactionResponses = relevantCheckIns.filter((record) => hasFilledAnswers(record.satisfactionAnswers)).length;
  const preTestResponses = relevantCheckIns.filter((record) => hasFilledAnswers(record.preTestAnswers)).length;
  const postTestResponses = relevantCheckIns.filter((record) => hasFilledAnswers(record.postTestAnswers)).length;
  const checkInCount = relevantCheckIns.length;
  const satisfactionCoverage = checkInCount > 0 ? satisfactionResponses / checkInCount : 0;
  const postTestCoverage = checkInCount > 0 ? postTestResponses / checkInCount : 0;
  const programsMissingAccessibility = inScopePrograms.filter(
    (program) => !hasText(program.accessibility) || !hasText(program.handicapContact)
  );
  const followUpAssignments = inScopePrograms.flatMap((program) =>
    program.documentAssignments
      .map((assignment) => ({
        program,
        assignment,
        document: documentById.get(assignment.documentId),
      }))
      .filter((row) => row.document?.questionnaireStage === 'follow_up')
  );
  const followUpEvents = relevantLogs.filter((log) => {
    const document = documentById.get(log.documentId);
    return document?.questionnaireStage === 'follow_up';
  }).length;
  const missingOrFailedGeneratedDocuments = relevantGeneratedDocuments.filter(
    (document) => document.status === 'missing' || document.status === 'failed'
  );

  const existingProposalKeys = new Set(
    existingItems
      .map((item) => item.proposalKey)
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
  );
  const existingTitleKeys = new Set(
    existingItems.map((item) => `${item.indicatorId}:${item.title.trim().toLowerCase()}`)
  );
  const suggestions: QualiopiQualityActionSuggestion[] = [];

  const pushAction = (suggestion: QualiopiQualityActionSuggestion) => {
    const titleKey = `${suggestion.indicatorId}:${suggestion.title.trim().toLowerCase()}`;
    if (existingProposalKeys.has(suggestion.proposalKey) || existingTitleKeys.has(titleKey)) {
      return;
    }
    suggestions.push(suggestion);
  };

  if (checkInCount > 0 && satisfactionCoverage < 0.7) {
    pushAction(
      createQualityActionSuggestion({
        proposalKey: 'quality-action-satisfaction-coverage',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_32',
        title: 'Augmenter le taux de reponse aux questionnaires de satisfaction',
        issueSummary: `${satisfactionResponses} questionnaire(s) de satisfaction ont ete renseignes pour ${checkInCount} check-in(s), soit un taux de retour d environ ${Math.round(satisfactionCoverage * 100)}%.`,
        proposedAction:
          'Rendre la passation satisfaction systematique en fin de journee, ajouter un point de controle admin et relancer automatiquement les non-repondants lorsque c est pertinent.',
        expectedOutcome:
          'Disposer d un taux de retour plus robuste et d une base d analyse plus fiable pour les decisions d amelioration continue.',
        priority: 'high',
        rationale:
          'Le faible taux de collecte limite la représentativité des retours bénéficiaires pour le pilotage qualité.',
        sourceLabels: buildSourceLabels([
          `${satisfactionResponses} satisfaction(s)`,
          `${checkInCount} check-in(s)`,
          `${Math.round(satisfactionCoverage * 100)}% de couverture`,
        ]),
      })
    );
  }

  if (checkInCount > 0 && postTestCoverage < 0.7 && preTestResponses > 0) {
    pushAction(
      createQualityActionSuggestion({
        proposalKey: 'quality-action-post-test-coverage',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_32',
        title: 'Fiabiliser la collecte des post-tests de fin de session',
        issueSummary: `${postTestResponses} post-test(s) ont ete recuperes pour ${preTestResponses} pre-test(s) et ${checkInCount} check-in(s), soit une couverture de fin de parcours d environ ${Math.round(postTestCoverage * 100)}%.`,
        proposedAction:
          'Ajouter une verification de cloture Jour J avant emission des attestations, puis suivre les sessions dont le post-test reste incomplet.',
        expectedOutcome:
          'Mieux objectiver l atteinte des objectifs et l evolution entre entree et sortie de formation.',
        priority: 'medium',
        rationale:
          'La comparaison debut/fin de parcours est plus robuste quand le post-test est collecte de facon reguliere.',
        sourceLabels: buildSourceLabels([
          `${preTestResponses} pre-test(s)`,
          `${postTestResponses} post-test(s)`,
          `${Math.round(postTestCoverage * 100)}% de couverture`,
        ]),
      })
    );
  }

  if (failedLogs.length > 0) {
    pushAction(
      createQualityActionSuggestion({
        proposalKey: 'quality-action-document-failures',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_31',
        title: 'Traiter et fiabiliser les echecs d envoi ou de generation documentaire',
        issueSummary: `${failedLogs.length} evenement(s) documentaire(s) sont traces en echec dans le journal documentaire.`,
        proposedAction:
          'Mettre en place une revue hebdomadaire des echecs, identifier la cause racine (piece jointe, adresse, generation PDF, pop-up navigateur, etc.) et tracer la correction apportee.',
        expectedOutcome:
          'Reduire les incidents de diffusion documentaire et fiabiliser les preuves de convocation, evaluation et post-formation.',
        priority: 'high',
        rationale:
          'Les échecs répétés dans la chaîne documentaire constituent des incidents qualité exploitables pour l’amélioration continue.',
        sourceLabels: buildSourceLabels([
          `${failedLogs.length} echec(s) documentaire(s)`,
          ...failedLogs.slice(0, 2).map((log) => `${log.channel} - ${log.status}`),
        ]),
      })
    );
  }

  if (missingOrFailedGeneratedDocuments.length > 0) {
    pushAction(
      createQualityActionSuggestion({
        proposalKey: 'quality-action-generated-documents-reliability',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_31',
        title: 'Fiabiliser les documents générés en clôture de session',
        issueSummary: `${missingOrFailedGeneratedDocuments.length} document(s) de clôture Jour J sont marqués manquants ou en échec.`,
        proposedAction:
          'Mettre en place une revue systématique avant clôture finale pour vérifier signatures, évaluations, adresses e-mail et présence des pièces nécessaires à la génération.',
        expectedOutcome:
          'Réduire les documents manquants en fin de session et renforcer la qualité de preuve disponible pour l audit.',
        priority: 'high',
        rationale:
          'Les échecs ou manques sur les documents générés signalent un point opérationnel concret sur la chaîne de clôture de session.',
        sourceLabels: buildSourceLabels([
          `${missingOrFailedGeneratedDocuments.length} document(s) manquant(s) ou en échec`,
          ...missingOrFailedGeneratedDocuments.slice(0, 2).map((document) => document.documentKind),
        ]),
      })
    );
  }

  if (cancellationRequests.length > 0) {
    pushAction(
      createQualityActionSuggestion({
        proposalKey: 'quality-action-cancellation-analysis',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_31',
        title: 'Analyser les demandes d annulation pour ajuster l offre et les convocations',
        issueSummary: `${cancellationRequests.length} demande(s) d annulation sont actuellement tracees dans l application.`,
        proposedAction:
          'Centraliser les motifs d annulation, identifier les tendances (delai, disponibilite, cible, logistique) et definir des actions correctives ou preventives.',
        expectedOutcome:
          'Mieux anticiper les freins a la participation et limiter les desistements evitables.',
        priority: 'medium',
        rationale:
          'Les annulations sont des signaux parties prenantes qui peuvent nourrir une decision d amelioration documentee.',
        sourceLabels: buildSourceLabels([
          `${cancellationRequests.length} annulation(s) demandee(s)`,
          ...cancellationRequests.slice(0, 2).map((registration) => registration.requesterName),
        ]),
      })
    );
  }

  if (pendingRegistrations.length >= 3) {
    pushAction(
      createQualityActionSuggestion({
        proposalKey: 'quality-action-validation-delays',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_32',
        title: 'Reduire les delais de validation des inscriptions en attente',
        issueSummary: `${pendingRegistrations.length} demande(s) d inscription restent en attente de validation cadre ou medicale.`,
        proposedAction:
          'Mettre en place un rituel de relance et un suivi par anciennete des demandes, avec priorisation des sessions proches.',
        expectedOutcome:
          'Raccourcir les delais de reponse aux candidats et mieux securiser le remplissage des sessions.',
        priority: 'medium',
        rationale:
          'Un stock important de demandes en attente peut degrader l experience beneficiaire et la lisibilite des places disponibles.',
        sourceLabels: buildSourceLabels([
          `${pendingRegistrations.length} inscription(s) en attente`,
          `${confirmedRegistrations.length} inscription(s) confirmee(s)`,
        ]),
      })
    );
  }

  if (programsMissingAccessibility.length > 0) {
    pushAction(
      createQualityActionSuggestion({
        proposalKey: 'quality-action-accessibility-gap',
        criterionId: 'criterion_6',
        indicatorId: 'indicator_26',
        title: 'Completer les informations accessibilite et handicap des fiches formation',
        issueSummary: `${programsMissingAccessibility.length} fiche(s) formation en perimetre Qualiopi restent sans mention complete accessibilite / contact handicap.`,
        proposedAction:
          'Revoir les fiches concernees, completer les mentions accessibilite et formaliser la procedure de prise en compte des besoins d adaptation.',
        expectedOutcome:
          'Disposer d une information homogene et exploitable pour l accueil des personnes en situation de handicap.',
        priority: 'high',
        rationale:
          'L ecart est directement visible dans les donnees de catalogue et peut etre corrige rapidement.',
        sourceLabels: buildSourceLabels([
          `${programsMissingAccessibility.length} fiche(s) a completer`,
          ...programsMissingAccessibility.slice(0, 2).map((program) => program.title),
        ]),
      })
    );
  }

  if (followUpAssignments.length > 0 && followUpEvents === 0) {
    pushAction(
      createQualityActionSuggestion({
        proposalKey: 'quality-action-follow-up-activation',
        criterionId: 'criterion_7',
        indicatorId: 'indicator_32',
        title: 'Activer le suivi a distance des formations quand il est prevu',
        issueSummary: `${followUpAssignments.length} affectation(s) de questionnaire d evaluation a distance existent, mais aucun envoi ou suivi n est encore trace dans le journal documentaire.`,
        proposedAction:
          'Programmer effectivement les jalons J+30 / J+90 et verifier que l envoi, l ouverture ou le retour sont bien suivis dans le back-office.',
        expectedOutcome:
          'Mesurer l appropriation a distance des acquis et renforcer la boucle d amelioration continue.',
        priority: 'medium',
        rationale:
          'Le dispositif est configure mais encore peu ou pas active dans la pratique.',
        sourceLabels: buildSourceLabels([
          `${followUpAssignments.length} evaluation(s) a distance configuree(s)`,
          `${followUpEvents} evenement(s) traces`,
        ]),
      })
    );
  }

  return suggestions.sort((left, right) => {
    if (left.priority !== right.priority) {
      return left.priority === 'high' ? -1 : 1;
    }

    const leftOrder = QUALIOPI_INDICATOR_ORDER.get(left.indicatorId) ?? Number.MAX_SAFE_INTEGER;
    const rightOrder = QUALIOPI_INDICATOR_ORDER.get(right.indicatorId) ?? Number.MAX_SAFE_INTEGER;

    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }

    return left.title.localeCompare(right.title);
  });
}
