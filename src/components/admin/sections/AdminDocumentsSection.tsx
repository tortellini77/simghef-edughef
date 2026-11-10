import TrainerMissionOrdersPanel from '../TrainerMissionOrdersPanel';
import { Dispatch, FormEvent, SetStateAction, useEffect, useMemo, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight, Copy, Download, FileText, Mail, Pencil, Plus, RefreshCw, Save, Search, Trash2, Upload } from 'lucide-react';
import ProgramTags from '../../../components/ProgramTags';
import { defaultAdminTemplates } from '../../../data/formations';
import { ActivityActorInput, fetchGeneratedDocumentPreviewPdf } from '../../../lib/api';
import { buildFlyerPosterDataUrl, FLYER_CANVAS_THEME_OPTIONS, FlyerCanvasThemeId } from '../../../lib/flyerCanvas';
import { countActiveRegistrationParticipants } from '../../../lib/registrationParticipants';
import { getSiteVariantConfig } from '../../../lib/siteVariant';
import {
  AdminTemplates,
  CheckInRecord,
  CandidateQuestionnaireEvaluationMode,
  CandidateQuestionnaireScaleStyle,
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_DELIVERY_LABELS,
  DOCUMENT_FAMILY_LABELS,
  DOCUMENT_OUTPUT_ACTION_LABELS,
  DOCUMENT_STAGE_LABELS,
  DOCUMENT_SUBCATEGORY_LABELS,
  QUESTIONNAIRE_STAGE_LABELS,
  CandidateQuestionnaireQuestionKind,
  DocumentTemplate,
  DocumentFamily,
  DocumentLifecycleStage,
  DocumentOutputAction,
  DocumentDeliveryTiming,
  DocumentSourceKind,
  DocumentSubcategory,
  GeneratedDocumentAppearanceKind,
  FollowUpQuestionnaireCampaign,
  ProgramDocumentAssignment,
  RegistrationRecord,
  TrainingProgram,
  TrainingSession } from '../../../types';
import { AdminSectionTabs, Field, ImageAssetField, MultiEntryField, SelectField, TextareaField, WorkspaceHeader } from '../AdminShared';
import { DocumentFormState, FeedbackState, ProgramFormState } from '../adminTypes';
import { ProgramQuestionnairesWorkspace } from './AdminProgramsSection';

interface DocumentOption<T extends string> {
  value: T;
  label: string;
}

interface DocumentSubcategoryGroup {
  value: DocumentSubcategory;
  label: string;
  documents: DocumentTemplate[];
}

interface DocumentFamilyGroup {
  value: DocumentFamily;
  label: string;
  documents: DocumentTemplate[];
  subcategories: DocumentSubcategoryGroup[];
}

interface UpcomingSessionRow {
  program: TrainingProgram;
  session: TrainingSession;
  totals: {
    total: number;
    available: number;
  };
}

function isImagePreviewAsset(url: string, mimeType?: string) {
  if (!url) {
    return false;
  }

  if (mimeType?.startsWith('image/')) {
    return true;
  }

  return /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i.test(url);
}

interface AdminDocumentsSectionProps {
  canManageTemplates: boolean;
  questionnaireGenerationActor?: ActivityActorInput;
  templatesDraft: AdminTemplates;
  programs: TrainingProgram[];
  programForm: ProgramFormState;
  setProgramForm: Dispatch<SetStateAction<ProgramFormState>>;
  saveProgramQuestionnaires: () => Promise<void> | void;
  documentMap: Map<string, DocumentTemplate>;
  setFeedback: (feedback: FeedbackState | null) => void;
  selectProgramQuestionnaireWorkspace: (program: TrainingProgram) => void;
  groupedDocuments: DocumentFamilyGroup[];
  openDocumentImportPicker: () => void;
  isDocumentImportPickerOpen: boolean;
  selectedDocumentFamily: DocumentFamily | '';
  setSelectedDocumentFamily: Dispatch<SetStateAction<DocumentFamily | ''>>;
  selectedDocumentSubcategory: DocumentSubcategory | '';
  setSelectedDocumentSubcategory: Dispatch<SetStateAction<DocumentSubcategory | ''>>;
  createInitialDocumentForm: () => DocumentFormState;
  setDocumentForm: Dispatch<SetStateAction<DocumentFormState>>;
  selectedDocumentFamilyGroup: DocumentFamilyGroup | null;
  selectDocumentFamily: (family: DocumentFamily) => void;
  selectDocumentSubcategory: (subcategory: DocumentSubcategory) => void;
  selectedDocumentSubcategoryGroup: DocumentSubcategoryGroup | null;
  setIsDocumentImportPickerOpen: Dispatch<SetStateAction<boolean>>;
  getDefaultDocumentSubcategory: (family: DocumentFamily) => DocumentSubcategory;
  documentForm: DocumentFormState;
  editedDocument: DocumentTemplate | null;
  getSourceFileKindLabel: (kind: DocumentSourceKind) => string;
  formatFileSize: (size: number | undefined) => string;
  documentUsage: Map<string, string[]>;
  beginEditDocument: (document: DocumentTemplate) => void;
  resetDocumentEditor: () => void;
  handleDocumentSubmit: (event: FormEvent<HTMLFormElement>) => void;
  updateDocumentFamily: (family: DocumentFamily) => void;
  updateDocumentSubcategory: (subcategory: DocumentSubcategory) => void;
  updateDocumentSourceKind: (sourceFileKind: DocumentSourceKind | '') => void;
  clearDocumentSourceFile: () => void;
  updateDocumentSourceFile: (file: File | null) => Promise<void>;
  toggleDocumentUsageStage: (stage: DocumentLifecycleStage) => void;
  toggleDocumentOutputAction: (action: DocumentOutputAction) => void;
  isQuestionnaireDocumentSubcategory: (subcategory: DocumentSubcategory) => boolean;
  setTemplatesDraft: Dispatch<SetStateAction<AdminTemplates>>;
  updateTemplateAsset: (
    field: 'centerSignatureDataUrl' | 'signatorySignatureDataUrl' | 'centerStampDataUrl',
    file: File | null
  ) => Promise<void>;
  clearTemplateAsset: (field: 'centerSignatureDataUrl' | 'signatorySignatureDataUrl' | 'centerStampDataUrl') => void;
  handleTemplatesSubmit: (event: FormEvent<HTMLFormElement>) => void;
  handleDocumentDelete: (document: DocumentTemplate) => void;
  downloadTextFile: (filename: string, content: string, mimeType: string) => void;
  slugify: (value: string) => string;
  getDefaultUsageStagesForSubcategory: (subcategory: DocumentSubcategory) => DocumentLifecycleStage[];
  TEMPLATE_TOKENS: string[];
  upcomingSessions: UpcomingSessionRow[];
  createPlanningSessionKey: (programId: string, sessionId: string) => string;
  selectedPlanningSessionId: string;
  setSelectedPlanningSessionId: Dispatch<SetStateAction<string>>;
  formatDateLabel: (value: string | Date) => string;
  selectedPlanningSession: UpcomingSessionRow | null;
  registrations: RegistrationRecord[];
  checkIns: CheckInRecord[];
  followUpCampaigns: FollowUpQuestionnaireCampaign[];
  getEffectiveSessionDocumentAssignments: (
    program: TrainingProgram,
    session: TrainingSession
  ) => ProgramDocumentAssignment[];
  collectRecipientInfo: (sessionRegistrations: RegistrationRecord[]) => {
    participantEmails: string[];
    requesterEmails: string[];
    allEmails: string[];
  };
  queueDocumentDeliveryMail: (input: {
    document: DocumentTemplate;
    program: TrainingProgram;
    session: TrainingSession;
    recipients: string[];
    stage: DocumentLifecycleStage;
    timing?: DocumentDeliveryTiming;
    recipientCount: number;
  }) => Promise<void>;
  buildMailtoLink: (
    document: DocumentTemplate,
    program: TrainingProgram,
    session: TrainingSession,
    recipientEmails: string[],
    templates?: AdminTemplates
  ) => string;
  replaceTemplateTokens: (
    document: DocumentTemplate,
    program: TrainingProgram,
    session: TrainingSession,
    templates?: AdminTemplates
  ) => string;
  getDeliveryDate: (timing: DocumentDeliveryTiming, sessionDate: string) => Date | null;
  formatDateInput: (value: string | Date) => string;
  openProgramDocumentPdf: (
    document: DocumentTemplate,
    program: TrainingProgram,
    session: TrainingSession
  ) => void;
  exportRegistrations: () => void;
  onFollowUpCampaignSendNow: (
    campaignId: string
  ) => Promise<{ ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string } | { ok: false; message: string }>;
  onFollowUpCampaignRemindNow: (
    campaignId: string
  ) => Promise<{ ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string } | { ok: false; message: string }>;
  onFollowUpCampaignPostpone: (
    campaignId: string,
    days?: number
  ) => Promise<{ ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string } | { ok: false; message: string }>;
  onFollowUpCampaignDisabled: (
    campaignId: string,
    disabled: boolean,
    reason?: string
  ) => Promise<{ ok: true; campaign: FollowUpQuestionnaireCampaign | null; message: string } | { ok: false; message: string }>;
  onRefreshCatalog: () => Promise<void> | void;
  DOCUMENT_FAMILY_OPTIONS: DocumentOption<DocumentFamily>[];
  DOCUMENT_SUBCATEGORY_OPTIONS: Record<DocumentFamily, DocumentOption<DocumentSubcategory>[]>;
  DOCUMENT_SOURCE_KIND_OPTIONS: DocumentOption<DocumentSourceKind>[];
  DOCUMENT_OUTPUT_ACTION_OPTIONS: DocumentOption<DocumentOutputAction>[];
  DOCUMENT_STAGE_ORDER: DocumentLifecycleStage[];
  openStandaloneConferenceFlyerCreator: () => void;
  flyerCreationContext: { programId: string | null; programTitle: string } | null;
  returnToConferenceEditor: () => void;
}

export default function AdminDocumentsSection({
  canManageTemplates,
  questionnaireGenerationActor,
  templatesDraft,
  programs,
  programForm,
  setProgramForm,
  saveProgramQuestionnaires,
  documentMap,
  setFeedback,
  selectProgramQuestionnaireWorkspace,
  groupedDocuments,
  openDocumentImportPicker,
  isDocumentImportPickerOpen,
  selectedDocumentFamily,
  setSelectedDocumentFamily,
  selectedDocumentSubcategory,
  setSelectedDocumentSubcategory,
  createInitialDocumentForm,
  setDocumentForm,
  selectedDocumentFamilyGroup,
  selectDocumentFamily,
  selectDocumentSubcategory,
  selectedDocumentSubcategoryGroup,
  setIsDocumentImportPickerOpen,
  getDefaultDocumentSubcategory,
  documentForm,
  editedDocument,
  getSourceFileKindLabel,
  formatFileSize,
  documentUsage,
  beginEditDocument,
  resetDocumentEditor,
  handleDocumentSubmit,
  updateDocumentFamily,
  updateDocumentSubcategory,
  updateDocumentSourceKind,
  clearDocumentSourceFile,
  updateDocumentSourceFile,
  toggleDocumentUsageStage,
  toggleDocumentOutputAction,
  isQuestionnaireDocumentSubcategory,
  setTemplatesDraft,
  updateTemplateAsset,
  clearTemplateAsset,
  handleTemplatesSubmit,
  handleDocumentDelete,
  downloadTextFile,
  slugify,
  getDefaultUsageStagesForSubcategory,
  TEMPLATE_TOKENS,
  upcomingSessions,
  createPlanningSessionKey,
  selectedPlanningSessionId,
  setSelectedPlanningSessionId,
  formatDateLabel,
  selectedPlanningSession,
  registrations,
  checkIns,
  followUpCampaigns,
  getEffectiveSessionDocumentAssignments,
  collectRecipientInfo,
  queueDocumentDeliveryMail,
  buildMailtoLink,
  replaceTemplateTokens,
  getDeliveryDate,
  formatDateInput,
  openProgramDocumentPdf,
  exportRegistrations,
  onFollowUpCampaignSendNow,
  onFollowUpCampaignRemindNow,
  onFollowUpCampaignPostpone,
  onFollowUpCampaignDisabled,
  onRefreshCatalog,
  DOCUMENT_FAMILY_OPTIONS,
  DOCUMENT_SUBCATEGORY_OPTIONS,
  DOCUMENT_SOURCE_KIND_OPTIONS,
  DOCUMENT_OUTPUT_ACTION_OPTIONS,
  DOCUMENT_STAGE_ORDER,
  openStandaloneConferenceFlyerCreator,
  flyerCreationContext,
  returnToConferenceEditor,
}: AdminDocumentsSectionProps) {
  const siteConfig = getSiteVariantConfig();
  const isSoireesSite = siteConfig.variant === 'conferences';
  const isFlyerDocument = isSoireesSite && documentForm.subcategory === 'flyer';
  const sessionLabel = isSoireesSite ? 'session de conférence' : 'session de formation';
  const attendanceCertificateLabel = isSoireesSite ? 'Attestation de participation' : 'Attestation de formation';
  const participantLabelPlural = isSoireesSite ? 'participants' : 'candidats';
  const participantLabelSingular = isSoireesSite ? 'participant' : 'candidat';
  const flyerIllustrationUrl = isImagePreviewAsset(documentForm.sourceFileUrl, documentForm.sourceFileMimeType)
    ? documentForm.sourceFileUrl
    : '';
  const [activeTab, setActiveTab] = useState<
    'library' | 'program_questionnaires' | 'satisfaction' | 'follow_up' | 'planning' | 'generated' | 'exports'
  >('library');
  const [documentSearchTerm, setDocumentSearchTerm] = useState('');
  const returnToDocumentRoot = () => {
    setSelectedDocumentFamily('');
    setSelectedDocumentSubcategory('');
    setDocumentForm(createInitialDocumentForm());
    setIsDocumentImportPickerOpen(false);
    setDocumentSearchTerm('');
  };
  const returnToDocumentFamily = () => {
    if (!selectedDocumentFamily) {
      returnToDocumentRoot();
      return;
    }
    const family = selectedDocumentFamily;
    const subcategory = getDefaultDocumentSubcategory(family);
    setSelectedDocumentSubcategory('');
    setDocumentForm({
      ...createInitialDocumentForm(),
      family,
      subcategory,
      usageStages: getDefaultUsageStagesForSubcategory(subcategory),
    });
    setIsDocumentImportPickerOpen(false);
  };
  const matchingDocuments = useMemo(() => {
    const query = documentSearchTerm.trim().toLocaleLowerCase('fr-FR');
    if (!query) return [];
    return templatesDraft.documents.filter((document) =>
      [document.title, document.description, document.sourceFile?.fileName, DOCUMENT_FAMILY_LABELS[document.family], DOCUMENT_SUBCATEGORY_LABELS[document.subcategory]]
        .filter((value): value is string => typeof value === 'string')
        .some((value) => value.toLocaleLowerCase('fr-FR').includes(query))
    ).slice(0, 8);
  }, [documentSearchTerm, templatesDraft.documents]);
  const documentTabGroup =
    activeTab === 'library'
      ? 'resources'
      : ['program_questionnaires', 'satisfaction', 'follow_up', 'planning'].includes(activeTab)
        ? 'journeys'
        : 'outputs';
  const documentTabItems =
    documentTabGroup === 'resources'
      ? [{ value: 'library' as const, label: 'Base documentaire' }]
      : documentTabGroup === 'journeys'
        ? [
            { value: 'program_questionnaires' as const, label: isSoireesSite ? 'Questionnaires conférence' : 'Questionnaires formation' },
            { value: 'satisfaction' as const, label: 'Satisfaction générique' },
            { value: 'follow_up' as const, label: 'Suivi J+90' },
            { value: 'planning' as const, label: 'Planning documentaire' },
          ]
        : [
            { value: 'generated' as const, label: 'Documents générés' },
            { value: 'exports' as const, label: 'Exports' },
          ];
  const [selectedGeneratedDocumentKind, setSelectedGeneratedDocumentKind] =
    useState<GeneratedDocumentAppearanceKind>('attendance_certificate');
  const [generatedPreviewKind, setGeneratedPreviewKind] = useState<GeneratedDocumentAppearanceKind | null>(null);
  const [generatedPreviewUrl, setGeneratedPreviewUrl] = useState('');
  const [generatedPreviewError, setGeneratedPreviewError] = useState('');
  const [isGeneratedPreviewLoading, setIsGeneratedPreviewLoading] = useState(false);
  const [followUpFeedback, setFollowUpFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [followUpPendingActionId, setFollowUpPendingActionId] = useState('');
  const questionnaireProgramOptions = useMemo(
    () =>
      [...programs]
        .sort((left, right) => left.title.localeCompare(right.title))
        .map((program) => ({
        value: program.id,
        label: program.title,
      })),
    [programs]
  );
  const conferenceFlyerOptions = useMemo(
    () =>
      [...programs]
        .sort((left, right) => left.title.localeCompare(right.title))
        .map((program) => ({
          value: program.id,
          label: program.title,
        })),
    [programs]
  );
  const selectedQuestionnaireProgram = useMemo(
    () => programs.find((program) => program.id === programForm.id) ?? null,
    [programForm.id, programs]
  );

  const generatedDocumentOptions: DocumentOption<GeneratedDocumentAppearanceKind>[] = [
    { value: 'attendance_certificate', label: attendanceCertificateLabel },
    { value: 'session_attendance_sheet', label: "Feuille d'émargement" },
    { value: 'fiap_end', label: 'Bilan des objectifs (FIAP fin)' },
    { value: 'image_rights', label: "Autorisation de droit à l'image" },
    { value: 'non_technical_competencies', label: 'Bilan CNT' },
  ];

  const generatedDocumentDescriptions: Record<
    GeneratedDocumentAppearanceKind,
    { title: string; description: string; usageNote: string }
  > = {
    attendance_certificate: {
      title: attendanceCertificateLabel,
      description: isSoireesSite
        ? 'PDF individuel généré automatiquement après la conférence pour chaque participant.'
        : 'PDF individuel généré automatiquement après le Jour J pour chaque candidat.',
      usageNote:
        isSoireesSite
          ? "Le texte ci-dessous sert de corps d'attestation. Les variables comme {{candidate_full_name}} ou {{formation_title}} y sont remplacées automatiquement."
          : "Le texte ci-dessous sert de corps d'attestation. Les variables comme {{candidate_full_name}} ou {{formation_title}} y sont remplacées automatiquement.",
    },
    session_attendance_sheet: {
      title: "Feuille d'émargement",
      description: "PDF de session généré après l'émargement et utilisé pour l'archivage Jour J.",
      usageNote:
        "Le texte ci-dessous sert d'introduction ou de note d'en-tête au-dessus du tableau d'émargement.",
    },
    fiap_end: {
      title: 'Bilan des objectifs (FIAP fin)',
      description:
        isSoireesSite
          ? 'Page du dossier participant générée automatiquement à partir des objectifs de la conférence et des réponses de fin de session.'
          : 'Page du dossier candidat générée automatiquement à partir des objectifs de la fiche formation et des réponses de fin de session.',
      usageNote:
        "Le contenu de cette page vient du parcours Jour J. Ici, on règle surtout l'habillage : titre, en-tête, logo, signataire, signature et tampon.",
    },
    image_rights: {
      title: "Autorisation de droit à l'image",
      description:
        'Page du dossier candidat générée automatiquement à partir du choix recueilli sur la tablette.',
      usageNote:
        isSoireesSite
          ? "Le texte de base vient du parcours participant et du document associé à la conférence. Ici, on règle l'habillage du PDF."
          : "Le texte de base vient du parcours Jour J et du document associé à la formation. Ici, on règle l'habillage du PDF.",
    },
    non_technical_competencies: {
      title: 'Bilan CNT',
      description:
        'Page du dossier candidat générée automatiquement à partir de la grille CNT configurée dans le back-office.',
      usageNote:
        "Le tableau CNT utilise les intitulés configurés dans l'onglet CNT et les réponses saisies sur tablette. Ici, on règle l'habillage du PDF.",
    },
  };

  const selectedGeneratedDocumentSettings =
    templatesDraft.generatedDocumentSettings[selectedGeneratedDocumentKind];
  const selectedGeneratedDocumentMeta = generatedDocumentDescriptions[selectedGeneratedDocumentKind];
  const generatedDocumentAppearanceOptions: Array<
    [keyof typeof selectedGeneratedDocumentSettings, string]
  > = [
    ['includeDocumentTitle', 'Intitulé du document'],
    ['includeCenterHeader', 'En-tête du centre'],
    ['includeCenterLogo', 'Logo du centre'],
    ['includeSignatory', 'Signataire'],
    ['includeSignatorySignature', 'Signature du signataire'],
    ['includeCenterStamp', 'Tampon du centre'],
  ];
  const selectedGeneratedDocumentEnabledFeatures = generatedDocumentAppearanceOptions
    .filter(([settingKey]) => selectedGeneratedDocumentSettings[settingKey])
    .map(([, label]) => label);
  const sortedFollowUpCampaigns = useMemo(
    () =>
      [...followUpCampaigns].sort((left, right) => {
        const statusPriority: Record<FollowUpQuestionnaireCampaign['status'], number> = {
          due_today: 0,
          reminder_due: 1,
          email_failed: 2,
          sent: 3,
          reminded: 4,
          planned: 5,
          responded: 6,
          disabled: 7,
          expired: 8,
        };
        const priorityDelta = statusPriority[left.status] - statusPriority[right.status];
        if (priorityDelta !== 0) {
          return priorityDelta;
        }

        return `${right.sessionDate}-${right.respondentName}`.localeCompare(
          `${left.sessionDate}-${left.respondentName}`,
          'fr'
        );
      }),
    [followUpCampaigns]
  );
  const followUpCounters = useMemo(
    () => ({
      dueToday: sortedFollowUpCampaigns.filter((campaign) => campaign.status === 'due_today').length,
      pendingAfterSend: sortedFollowUpCampaigns.filter(
        (campaign) => campaign.status === 'sent' || campaign.status === 'reminded'
      ).length,
      reminderDue: sortedFollowUpCampaigns.filter((campaign) => campaign.status === 'reminder_due').length,
      responded: sortedFollowUpCampaigns.filter((campaign) => campaign.status === 'responded').length,
      expiredOrInvalid: sortedFollowUpCampaigns.filter(
        (campaign) => campaign.status === 'expired' || campaign.status === 'email_failed'
      ).length,
    }),
    [sortedFollowUpCampaigns]
  );

  const formatFollowUpDate = (value?: string) => {
    if (!value) {
      return 'Non planifié';
    }

    return formatDateLabel(value);
  };

  const followUpStatusMeta: Record<
    FollowUpQuestionnaireCampaign['status'],
    { label: string; className: string }
  > = {
    planned: {
      label: 'Planifié',
      className: 'border-[var(--bd)] bg-white/[0.04] text-[var(--tx-2)]',
    },
    due_today: {
      label: "À envoyer aujourd'hui",
      className: 'border-amber-500/25 bg-amber-500/10 text-amber-100',
    },
    sent: {
      label: 'Envoyé',
      className: 'border-cyan-500/25 bg-cyan-500/10 text-cyan-100',
    },
    reminder_due: {
      label: 'À relancer',
      className: 'border-amber-500/25 bg-amber-500/10 text-amber-100',
    },
    reminded: {
      label: 'Relancé',
      className: 'border-violet-500/25 bg-violet-500/10 text-violet-100',
    },
    responded: {
      label: 'Répondu',
      className: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-100',
    },
    email_failed: {
      label: 'Adresse / envoi en erreur',
      className: 'border-rose-500/25 bg-rose-500/10 text-rose-100',
    },
    expired: {
      label: 'Expiré',
      className: 'border-rose-500/25 bg-rose-500/10 text-rose-100',
    },
    disabled: {
      label: 'Désactivé',
      className: 'border-[var(--bd)] bg-white/[0.04] text-[var(--tx-3)]',
    },
  };

  const handleFollowUpAction = async (
    campaignId: string,
    action: () => Promise<{ ok: true; message: string } | { ok: false; message: string }>
  ) => {
    setFollowUpPendingActionId(campaignId);
    setFollowUpFeedback(null);

    try {
      const result = await action();
      setFollowUpFeedback({
        tone: result.ok ? 'success' : 'error',
        message: result.message,
      });
    } finally {
      setFollowUpPendingActionId('');
    }
  };

  const updateGeneratedDocumentSetting = (
    key: keyof typeof selectedGeneratedDocumentSettings,
    value: boolean
  ) => {
    setTemplatesDraft((current) => ({
      ...current,
      generatedDocumentSettings: {
        ...current.generatedDocumentSettings,
        [selectedGeneratedDocumentKind]: {
          ...current.generatedDocumentSettings[selectedGeneratedDocumentKind],
          [key]: value,
        },
      },
    }));
  };

  useEffect(() => {
    return () => {
      if (generatedPreviewUrl) {
        URL.revokeObjectURL(generatedPreviewUrl);
      }
    };
  }, [generatedPreviewUrl]);

  useEffect(() => {
    if (!generatedPreviewUrl || !generatedPreviewKind || generatedPreviewKind === selectedGeneratedDocumentKind) {
      return;
    }

    URL.revokeObjectURL(generatedPreviewUrl);
    setGeneratedPreviewUrl('');
    setGeneratedPreviewKind(null);
  }, [generatedPreviewKind, generatedPreviewUrl, selectedGeneratedDocumentKind]);

  const handleOpenGeneratedDocumentPreview = async () => {
    setIsGeneratedPreviewLoading(true);
    setGeneratedPreviewError('');

    const result = await fetchGeneratedDocumentPreviewPdf(selectedGeneratedDocumentKind, templatesDraft);

    setIsGeneratedPreviewLoading(false);

    if (!result.ok) {
      setGeneratedPreviewError(result.message);
      return;
    }

    if (generatedPreviewUrl) {
      URL.revokeObjectURL(generatedPreviewUrl);
    }

    const nextPreviewUrl = URL.createObjectURL(result.blob);
    setGeneratedPreviewKind(selectedGeneratedDocumentKind);
    setGeneratedPreviewUrl(nextPreviewUrl);
  };

  const questionnaireKindOptions: Array<{ value: CandidateQuestionnaireQuestionKind; label: string }> = [
    { value: 'single_choice', label: 'Choix unique' },
    { value: 'multiple_choice', label: 'Choix multiples' },
    { value: 'text', label: 'Texte libre' },
  ];
  const questionnaireEvaluationModeOptions: Array<{
    value: CandidateQuestionnaireEvaluationMode;
    label: string;
  }> = [
    { value: 'self_assessment', label: 'Auto-positionnement' },
    { value: 'knowledge_check', label: 'Question de connaissance' },
  ];
  const satisfactionEvaluationModeOptions: Array<{
    value: CandidateQuestionnaireEvaluationMode;
    label: string;
  }> = [{ value: 'self_assessment', label: 'Évaluation de satisfaction' }];
  const questionnaireScaleStyleOptions: Array<{ value: CandidateQuestionnaireScaleStyle; label: string }> = [
    { value: 'hearts', label: 'Cœurs' },
    { value: 'numbers', label: 'Chiffres' },
    { value: 'stars', label: 'Étoiles' },
    { value: 'dots', label: 'Pastilles' },
  ];

  const questionnaireStageOrder = ['satisfaction'] as const;

  const createQuestionId = (stage: (typeof questionnaireStageOrder)[number]) =>
    `${stage}-question-${Math.random().toString(36).slice(2, 8)}`;

  const createOptionId = () => `option-${Math.random().toString(36).slice(2, 8)}`;

  const createFivePointSatisfactionOptions = () => [
    { id: createOptionId(), label: '1 - Très insuffisant', value: 'rating_1', score: 1 },
    { id: createOptionId(), label: '2 - Insuffisant', value: 'rating_2', score: 2 },
    { id: createOptionId(), label: '3 - Satisfaisant', value: 'rating_3', score: 3 },
    { id: createOptionId(), label: '4 - Très satisfaisant', value: 'rating_4', score: 4 },
    { id: createOptionId(), label: '5 - Excellent', value: 'rating_5', score: 5 },
  ];

  const createQuestionnaireOption = () => ({
    id: createOptionId(),
    label: 'Nouvelle option',
    value: createOptionId(),
    score: 0,
  });

  const createQuestionnaireQuestion = (stage: (typeof questionnaireStageOrder)[number]) => ({
    id: createQuestionId(stage),
    prompt: 'Nouvelle question',
    description: '',
    kind: 'single_choice' as CandidateQuestionnaireQuestionKind,
    evaluationMode: 'self_assessment' as CandidateQuestionnaireEvaluationMode,
    required: true,
    placeholder: '',
    options:
      stage === 'satisfaction'
        ? createFivePointSatisfactionOptions()
        : [
            { id: createOptionId(), label: 'Option 1', value: 'option_1', score: 0 },
            { id: createOptionId(), label: 'Option 2', value: 'option_2', score: 1 },
          ],
    correctOptionValue: '',
    correctOptionValues: [],
    correctionExplanation: '',
  });

  const cloneQuestionnaireDefinition = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

  const applyRecommendedSatisfactionQuestionnaire = () => {
    updateCandidateQuestionnaire('satisfaction', () =>
      cloneQuestionnaireDefinition(defaultAdminTemplates.candidateQuestionnaires.satisfaction)
    );
  };

  const updateCandidateQuestionnaire = (
    stage: (typeof questionnaireStageOrder)[number],
    updater: (
      current: AdminTemplates['candidateQuestionnaires'][typeof stage]
    ) => AdminTemplates['candidateQuestionnaires'][typeof stage]
  ) => {
    setTemplatesDraft((current) => ({
      ...current,
      candidateQuestionnaires: {
        ...current.candidateQuestionnaires,
        [stage]: updater(current.candidateQuestionnaires[stage]),
      },
    }));
  };

  const updateQuestionnaireQuestion = (
    stage: (typeof questionnaireStageOrder)[number],
    questionId: string,
    updater: (
      current: AdminTemplates['candidateQuestionnaires'][typeof stage]['questions'][number]
    ) => AdminTemplates['candidateQuestionnaires'][typeof stage]['questions'][number]
  ) => {
    updateCandidateQuestionnaire(stage, (currentQuestionnaire) => ({
      ...currentQuestionnaire,
      questions: currentQuestionnaire.questions.map((question) =>
        question.id === questionId ? updater(question) : question
      ),
    }));
  };

  const addQuestionnaireQuestion = (stage: (typeof questionnaireStageOrder)[number]) => {
    updateCandidateQuestionnaire(stage, (currentQuestionnaire) => ({
      ...currentQuestionnaire,
      questions: [...currentQuestionnaire.questions, createQuestionnaireQuestion(stage)],
    }));
  };

  const removeQuestionnaireQuestion = (stage: (typeof questionnaireStageOrder)[number], questionId: string) => {
    updateCandidateQuestionnaire(stage, (currentQuestionnaire) => ({
      ...currentQuestionnaire,
      questions: currentQuestionnaire.questions.filter((question) => question.id !== questionId),
    }));
  };

  const addQuestionnaireOption = (stage: (typeof questionnaireStageOrder)[number], questionId: string) => {
    updateQuestionnaireQuestion(stage, questionId, (question) => ({
      ...question,
      options: [...question.options, createQuestionnaireOption()],
    }));
  };

  const removeQuestionnaireOption = (
    stage: (typeof questionnaireStageOrder)[number],
    questionId: string,
    optionId: string
  ) => {
    updateQuestionnaireQuestion(stage, questionId, (question) => ({
      ...question,
      options: question.options.filter((option) => option.id !== optionId),
      correctOptionValue:
        question.correctOptionValue === question.options.find((option) => option.id === optionId)?.value
          ? question.options.filter((option) => option.id !== optionId)[0]?.value ?? ''
          : question.correctOptionValue,
      correctOptionValues: (question.correctOptionValues ?? []).filter(
        (value) => value !== question.options.find((option) => option.id === optionId)?.value
      ),
    }));
  };

  return (
    <section className="documents-theme-shell mt-8 space-y-8">
      <TrainerMissionOrdersPanel />
      {canManageTemplates && (
        <section className="zone-panel zone-panel-amber">
          <WorkspaceHeader
            eyebrow="Ressources"
            title="Gestion documentaire"
            icon={<FileText className="h-5 w-5" />}
            tone="amber"
            stickyActions
            stats={[
              { label: 'Documents', value: templatesDraft.documents.length },
              { label: 'Familles', value: groupedDocuments.length },
              {
                label: 'Questionnaires',
                value: templatesDraft.documents.filter((document) => document.category === 'questionnaire_link').length },
            ]}
            actions={
              <div className="flex flex-wrap items-center gap-3">
                {isSoireesSite ? (
                  <button
                    type="button"
                    onClick={openStandaloneConferenceFlyerCreator}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] shadow-sm transition hover:bg-[var(--accent-subtle)]/80"
                  >
                    <Plus className="h-4 w-4" />
                    Créer un flyer
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={openDocumentImportPicker}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] shadow-sm transition hover:bg-cyan-400"
                >
                  <Upload className="h-4 w-4" />
                  Importer / ajouter un document
                </button>
              </div>
            }
          />
            <AdminSectionTabs
              items={[
                { value: 'resources', label: 'Bibliothèque' },
                { value: 'journeys', label: 'Parcours & envois' },
                { value: 'outputs', label: 'Productions' },
              ]}
              activeValue={documentTabGroup}
              onChange={(group) => {
                if (group === 'resources') {
                  returnToDocumentRoot();
                  setActiveTab('library');
                  return;
                }
                setActiveTab(group === 'journeys' ? 'program_questionnaires' : 'generated');
              }}
              className="mt-6"
            />
            {documentTabItems.length > 1 ? (
              <AdminSectionTabs items={documentTabItems} activeValue={activeTab} onChange={setActiveTab} className="mt-3" />
            ) : null}
          {activeTab === 'library' && (
            <>
            <div className="mt-5 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
              <label className="flex items-center gap-3 text-sm font-semibold text-[var(--tx-1)]">
                <Search className="h-4 w-4 text-[var(--accent)]" />
                Rechercher dans toute la base documentaire
                <input value={documentSearchTerm} onChange={(event) => setDocumentSearchTerm(event.target.value)} placeholder="Titre, fichier, famille, usage…" className="input ml-auto w-full max-w-xl" />
              </label>
              {documentSearchTerm && (
                <div className="mt-3 grid gap-2">
                  {matchingDocuments.map((document) => (
                    <button key={document.id} type="button" onClick={() => { selectDocumentFamily(document.family); selectDocumentSubcategory(document.subcategory); beginEditDocument(document); setDocumentSearchTerm(''); }} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-2 text-left hover:border-[var(--accent-border)]">
                      <span><span className="font-semibold text-[var(--tx-1)]">{document.title}</span><span className="ml-2 text-xs text-[var(--tx-3)]">{DOCUMENT_FAMILY_LABELS[document.family]} · {DOCUMENT_SUBCATEGORY_LABELS[document.subcategory]}</span></span><span className="text-xs font-semibold text-[var(--accent)]">Ouvrir</span>
                    </button>
                  ))}
                  {matchingDocuments.length === 0 && <p className="text-sm text-[var(--tx-3)]">Aucun document ne correspond à cette recherche.</p>}
                </div>
              )}
            </div>
            {(selectedDocumentFamily || selectedDocumentSubcategory) ? (
              <nav
                aria-label="Navigation dans la bibliothèque documentaire"
                className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)]/45 p-3 text-sm"
              >
                <button
                  type="button"
                  onClick={returnToDocumentRoot}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--bg-surface)] px-3 py-2 font-semibold text-[var(--accent)] shadow-sm transition hover:bg-[var(--bg-raised)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Toutes les familles
                </button>
                {selectedDocumentFamily ? (
                  <>
                    <ChevronRight className="h-4 w-4 text-[var(--tx-3)]" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={returnToDocumentFamily}
                      className="rounded-lg px-2 py-1.5 font-semibold text-[var(--tx-1)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      {DOCUMENT_FAMILY_LABELS[selectedDocumentFamily]}
                    </button>
                  </>
                ) : null}
                {selectedDocumentSubcategory ? (
                  <>
                    <ChevronRight className="h-4 w-4 text-[var(--tx-3)]" aria-hidden="true" />
                    <span className="rounded-lg bg-[var(--bg-surface)] px-2 py-1.5 font-medium text-[var(--tx-2)]">
                      {DOCUMENT_SUBCATEGORY_LABELS[selectedDocumentSubcategory]}
                    </span>
                  </>
                ) : null}
              </nav>
            ) : null}
            {isSoireesSite && flyerCreationContext ? (
              <div className="mb-5 rounded-[1.35rem] border border-[var(--accent-border)] bg-[var(--accent-subtle)]/55 p-5 shadow-[0_14px_30px_rgba(36,22,10,0.18)]">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Création guidée</p>
                    <h3 className="mt-2 text-lg font-semibold text-[var(--tx-1)]">
                      Nouveau flyer pour « {flyerCreationContext.programTitle} »
                    </h3>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--tx-2)]">
                      Le formulaire est préconfiguré pour créer un flyer de conférence. Une fois enregistré, il sera
                      automatiquement disponible et relié à la conférence en cours d’édition.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={returnToConferenceEditor}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.06] px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-white/[0.1]"
                  >
                    Retour à la conférence
                  </button>
                </div>
              </div>
            ) : null}
            {!selectedDocumentFamily && (
              <>
                {isDocumentImportPickerOpen && (
                  <div className="inset-card mt-5 p-4">
                    <p className="font-semibold text-[var(--tx-1)]">Où souhaitez-vous classer ce document ?</p>
                    <p className="mt-1 text-sm text-white/84">
                      {isSoireesSite
                        ? "Choisissez d'abord la grande famille, puis la rubrique précise avant d'importer le fichier."
                        : "Choisissez d'abord la grande famille. Vous choisirez ensuite la sous-categorie avant d'uploader le fichier."}
                    </p>
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      {DOCUMENT_FAMILY_OPTIONS.map((familyOption) => (
                        <button
                          key={familyOption.value}
                          type="button"
                          onClick={() => selectDocumentFamily(familyOption.value)}
                          className="rounded-xl border border-[var(--bd)] bg-white/[0.05] p-4 text-left transition hover:border-cyan-400/50 hover:bg-white/[0.08]"
                        >
                          <p className="font-semibold text-[var(--tx-1)]">{familyOption.label}</p>
                          <p className="mt-2 text-sm text-[var(--tx-2)]">
                            Ouvrir les sous-categories {familyOption.label.toLowerCase()}.
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {groupedDocuments.map((group) => (
                    <button
                      key={group.value}
                      type="button"
                      onClick={() => selectDocumentFamily(group.value)}
                      className="doc-family-card rounded-2xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:bg-[var(--bg-raised)]"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-xl font-bold text-[var(--tx-1)]">{group.label}</p>
                            <p className="mt-2 text-sm text-[var(--tx-1)]">
                            {group.documents.length} document(s) repartis dans {group.subcategories.length} rubrique(s).
                          </p>
                        </div>
                        <span className="rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-[var(--accent-text)]">
                          Ouvrir
                        </span>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {group.subcategories.map((subcategory) => (
                          <span
                            key={subcategory.value}
                            className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-3 py-1 text-xs font-semibold text-[var(--accent)]"
                          >
                            {subcategory.label}
                          </span>
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {selectedDocumentFamilyGroup && !selectedDocumentSubcategory && (
              <div className="inset-card mt-5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xl font-bold text-[var(--tx-1)]">{selectedDocumentFamilyGroup.label}</p>
                      <p className="mt-2 text-sm text-[var(--tx-1)]">
                      {isSoireesSite
                        ? 'Choisissez une rubrique pour consulter, ajouter ou modifier les documents correspondants.'
                        : 'Choisissez une sous-categorie pour consulter, ajouter ou modifier les documents correspondants.'}
                      </p>
                  </div>
                  <button
                    type="button"
                    onClick={returnToDocumentRoot}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--accent)] shadow-sm transition hover:bg-[var(--accent-subtle)]/75 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Retour aux familles
                  </button>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {selectedDocumentFamilyGroup.subcategories.map((subcategory) => (
                    <button
                      key={subcategory.value}
                      type="button"
                      onClick={() => selectDocumentSubcategory(subcategory.value)}
                      className="rounded-[1.3rem] border border-[var(--bd)] bg-white/[0.05] p-4 text-left shadow-sm transition hover:border-cyan-400/40 hover:bg-white/[0.08]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold text-[var(--tx-1)]">{subcategory.label}</p>
                        <span className="rounded-full bg-cyan-500/12 px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                          {subcategory.documents.length}
                        </span>
                      </div>
                      <p className="mt-3 text-sm text-[var(--tx-2)]">
                        {subcategory.documents.length > 0
                          ? `${subcategory.documents.length} document(s) disponible(s).`
                          : 'Aucun document pour le moment.'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedDocumentFamily && selectedDocumentSubcategory && selectedDocumentSubcategoryGroup && (
              <div className="mt-5 grid gap-4">
                <section className="inset-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
                        {DOCUMENT_FAMILY_LABELS[selectedDocumentFamily]}
                      </p>
                      <h3 className="mt-1 text-2xl font-bold text-[var(--tx-1)]">
                        {DOCUMENT_SUBCATEGORY_LABELS[selectedDocumentSubcategory]}
                      </h3>
                      <p className="mt-2 text-sm text-[var(--tx-1)]">
                        {selectedDocumentSubcategoryGroup.documents.length} document(s) dans cette {isSoireesSite ? 'rubrique' : 'sous-categorie'}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={returnToDocumentFamily}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--accent)] shadow-sm transition hover:bg-[var(--accent-subtle)]/75 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      {isSoireesSite ? 'Retour aux rubriques' : 'Retour aux sous-categories'}
                    </button>
                  </div>

                  <div className="mt-4">
                    {isSoireesSite && documentForm.subcategory === 'flyer' ? (
                      <div className="mb-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)]/50 px-4 py-4 text-sm text-[var(--tx-2)]">
                        <p className="font-semibold text-[var(--tx-1)]">Canevas conseillé pour un flyer conférence</p>
                        <p className="mt-2 leading-6">
                          Prépare un visuel vertical lisible, un titre court, la date, le lieu, l’intervenant principal,
                          le bénéfice pratique pour la certification périodique et un appel à l’inscription.
                        </p>
                      </div>
                    ) : null}
                    <SelectField
                      label="Modifier un document existant"
                      value=""
                      onChange={(documentId) => {
                        const selectedDocument = selectedDocumentSubcategoryGroup.documents.find(
                          (document) => document.id === documentId
                        );
                        if (selectedDocument) {
                          beginEditDocument(selectedDocument);
                        }
                      }}
                      options={[
                        { value: '', label: 'Selectionner un document' },
                        ...selectedDocumentSubcategoryGroup.documents.map((document) => ({
                          value: document.id,
                          label: document.title })),
                      ]}
                    />
                  </div>
                </section>

                <form
                  onSubmit={handleDocumentSubmit}
                  className="admin-theme-shell order-2 grid gap-3 rounded-2xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-[0_20px_48px_rgba(2,8,23,0.28)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[var(--tx-1)]">
                        {documentForm.id ? 'Modifier le document selectionne' : 'Nouveau document'}
                      </p>
                      <p className="mt-1 text-sm text-[var(--tx-2)]">
                        Classement : {DOCUMENT_FAMILY_LABELS[documentForm.family]} / {DOCUMENT_SUBCATEGORY_LABELS[documentForm.subcategory]}
                      </p>
                      {editedDocument?.sourceFile && (
                        <div className="mt-3 rounded-xl bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--tx-2)] ring-1 ring-inset ring-white/10">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">
                              {getSourceFileKindLabel(editedDocument.sourceFile.kind)}
                            </span>
                            <span>{editedDocument.sourceFile.fileName}</span>
                            <a
                              href={editedDocument.sourceFile.url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-[var(--accent)] underline-offset-4 hover:underline"
                            >
                              Ouvrir le fichier source
                            </a>
                          </div>
                          {formatFileSize(editedDocument.sourceFile.size) && (
                            <p className="mt-2 text-xs text-[var(--tx-2)]">
                              Taille : {formatFileSize(editedDocument.sourceFile.size)}
                            </p>
                          )}
                          {editedDocument.sourceFile.mergeFields && editedDocument.sourceFile.mergeFields.length > 0 && (
                            <p className="mt-2 text-xs text-[var(--tx-2)]">
                              Champs de fusion / pre-remplissage : {editedDocument.sourceFile.mergeFields.join(', ')}
                            </p>
                          )}
                          {editedDocument.sourceFile.candidateInputFields &&
                            editedDocument.sourceFile.candidateInputFields.length > 0 && (
                              <p className="mt-2 text-xs text-[var(--tx-2)]">
                                Saisie candidat : {editedDocument.sourceFile.candidateInputFields.join(', ')}
                              </p>
                            )}
                          {editedDocument.sourceFile.candidateInputNote && (
                            <p className="mt-2 text-xs text-[var(--tx-2)]">
                              {editedDocument.sourceFile.candidateInputNote}
                            </p>
                          )}
                        </div>
                      )}
                      {editedDocument && (editedDocument.usageStages?.length || editedDocument.outputActions?.length) ? (
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                          {editedDocument.usageStages?.map((stage) => (
                            <span key={stage} className="rounded-full bg-cyan-500/12 px-3 py-1 font-semibold text-[var(--accent)]">
                              {DOCUMENT_STAGE_LABELS[stage]}
                            </span>
                          ))}
                          {editedDocument.outputActions?.map((action) => (
                            <span key={action} className="rounded-full bg-[var(--badge-ok-bg)] px-3 py-1 font-semibold text-emerald-200">
                              {DOCUMENT_OUTPUT_ACTION_LABELS[action]}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    {documentForm.id && (
                      <button
                        type="button"
                        onClick={resetDocumentEditor}
                        className="rounded-xl border border-[var(--bd)] px-3 py-2 text-sm text-[var(--tx-2)] transition hover:border-cyan-400/50 hover:text-[var(--accent)]"
                      >
                        Nouveau document
                      </button>
                    )}
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <SelectField
                      label="Classement principal"
                      value={documentForm.family}
                      onChange={(value) => updateDocumentFamily(value as DocumentFamily)}
                      options={DOCUMENT_FAMILY_OPTIONS}
                      required
                    />
                    <SelectField
                      label={isSoireesSite ? 'Rubrique' : 'Sous-categorie'}
                      value={documentForm.subcategory}
                      onChange={(value) => updateDocumentSubcategory(value as DocumentSubcategory)}
                      options={DOCUMENT_SUBCATEGORY_OPTIONS[documentForm.family]}
                      required
                    />
                  </div>

                  <Field label="Titre du document" value={documentForm.title} onChange={(value) => setDocumentForm((current) => ({ ...current, title: value }))} required />
                  {isFlyerDocument ? (
                    <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)]/55 px-4 py-4 text-sm text-[var(--tx-2)]">
                      <p className="font-semibold text-[var(--tx-1)]">Création guidée du flyer</p>
                      <p className="mt-2 leading-6">
                        Les zones ci-dessous suivent l’ordre de lecture du flyer : format, informations visibles,
                        contenu puis illustration. L’aperçu se met à jour à chaque modification.
                      </p>
                      <p className="mt-2 leading-6">
                        Après enregistrement, vous pourrez rattacher ce flyer à une conférence depuis la fiche
                        conférence, ou il sera relié automatiquement si vous l’avez créé depuis cette fiche.
                      </p>
                    </div>
                  ) : null}
                  {documentForm.subcategory === 'certificates' && (
                    <div className="rounded-xl border border-cyan-500/15 bg-cyan-500/10 px-4 py-3 text-sm text-[var(--accent)]">
                      {isSoireesSite
                        ? "Cette rubrique regroupe les documents administratifs de la conférence : droit à l’image, attestation de participation, feuille d’émargement et autres documents avec champs de fusion."
                        : "Cette sous-catégorie regroupe les documents administratifs du jour J : droit à l’image, attestation de formation, feuille d emargement et autres documents avec champs de fusion."}
                    </div>
                  )}
                  {documentForm.subcategory === 'day_of_candidate_forms' && (
                    <div className="rounded-xl border border-amber-500/16 bg-[var(--badge-warn-bg)] px-4 py-3 text-sm text-amber-100">
                      Cette sous-categorie sert aux formulaires que les candidats completeront sur tablette le jour J,
                      avec archivage pour analyse ulterieure.
                    </div>
                  )}
                  {documentForm.subcategory === 'fiap_start' && (
                    <div className="rounded-xl border border-cyan-500/15 bg-cyan-500/10 px-4 py-3 text-sm text-[var(--accent)]">
                      Cette sous-categorie peut servir de support pedagogique annexe lie au FIAP. Le FIAP candidat
                      principal est desormais genere automatiquement a partir des objectifs pedagogiques de la fiche de
                      formation et des objectifs personnels saisis le jour J.
                    </div>
                  )}
                  {documentForm.subcategory === 'fiap_end' && (
                    <div className="rounded-xl border border-cyan-500/15 bg-cyan-500/10 px-4 py-3 text-sm text-[var(--accent)]">
                      Cette sous-categorie peut servir de support pedagogique annexe lie au bilan FIAP. Le document FIAP
                      final du candidat est maintenant consolide automatiquement a la fin de session.
                    </div>
                  )}
                  {documentForm.subcategory === 'additional_pedagogical_support' && (
                    <div className="rounded-xl border border-sky-500/16 bg-sky-500/10 px-4 py-3 text-sm text-sky-100">
                      Cette sous-categorie sert aux documents pedagogiques complementaires a afficher pendant la
                      formation. Une fois rattache a une fiche, ce support pourra devenir une etape supplementaire du
                      parcours candidat en lui attribuant un rang.
                    </div>
                  )}
                  {documentForm.subcategory === 'additional_administrative_support' && (
                    <div className="rounded-xl border border-cyan-500/15 bg-cyan-500/10 px-4 py-3 text-sm text-[var(--accent)]">
                      Cette sous-categorie sert aux documents administratifs complementaires du parcours Jour J. Une
                      fois rattache a une fiche, ce support pourra etre ajoute comme etape supplementaire dans le
                      deroule candidat.
                    </div>
                  )}
                  {isQuestionnaireDocumentSubcategory(documentForm.subcategory) && (
                    <div className="rounded-xl border border-violet-500/16 bg-violet-500/10 px-4 py-3 text-sm text-violet-100">
                      Ce document peut etre utilise comme ressource ou consigne complementaire de questionnaire. Les
                      pre-tests, post-tests et la satisfaction peuvent maintenant etre remplis directement dans
                      l&apos;application ; le lien externe devient optionnel comme support d&apos;appoint.
                      {documentForm.questionnaireStage === 'satisfaction' &&
                        ' Ce document existant reste identifie comme questionnaire de satisfaction.'}
                    </div>
                  )}
                  {isFlyerDocument ? (
                    <section className="grid gap-4 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                      <div className="border-b border-[var(--bd)] pb-4">
                        <h3 className="text-base font-bold text-[var(--tx-1)]">Format et rattachement</h3>
                        <p className="mt-1 text-sm leading-6 text-[var(--tx-2)]">
                          Choisissez si vous composez le flyer ici ou si vous publiez un visuel déjà finalisé.
                        </p>
                      </div>
                      <div className="grid gap-4 md:grid-cols-2">
                        <SelectField
                          label="Type de flyer"
                          value={documentForm.flyerMode}
                          onChange={(value) =>
                            setDocumentForm((current) => ({
                              ...current,
                              flyerMode: value === 'upload' ? 'upload' : 'canvas',
                            }))
                          }
                          options={[
                            { value: 'canvas', label: 'Composer un flyer' },
                            { value: 'upload', label: 'Importer un flyer final (PDF ou image)' },
                          ]}
                        />
                        <Field
                          label="En-tête du flyer"
                          value={documentForm.flyerHeader}
                          onChange={(value) => setDocumentForm((current) => ({ ...current, flyerHeader: value }))}
                          required
                        />
                        <SelectField
                          label="Canevas visuel"
                          value={documentForm.flyerTheme}
                          onChange={(value) =>
                            setDocumentForm((current) => ({
                              ...current,
                              flyerTheme: value as typeof current.flyerTheme,
                            }))
                          }
                          options={FLYER_CANVAS_THEME_OPTIONS}
                        />
                      </div>
                      <div className="border-t border-[var(--bd)] pt-5">
                        <h3 className="text-base font-bold text-[var(--tx-1)]">Informations visibles</h3>
                        <p className="mt-1 text-sm leading-6 text-[var(--tx-2)]">
                          Ces éléments structurent le haut du flyer et restent lisibles sur tous les formats.
                        </p>
                      </div>
                      <div className="grid gap-4 md:grid-cols-2">
                        <Field
                          label="Date affichée"
                          value={documentForm.flyerDateLabel}
                          onChange={(value) => setDocumentForm((current) => ({ ...current, flyerDateLabel: value }))}
                        />
                        <Field
                          label="Lieu affiché"
                          value={documentForm.flyerLocation}
                          onChange={(value) => setDocumentForm((current) => ({ ...current, flyerLocation: value }))}
                          placeholder="Hôpital, site ou salle"
                        />
                      </div>
                      <Field
                        label="Titre affiché sur le flyer"
                        value={documentForm.flyerHeadline}
                        onChange={(value) => setDocumentForm((current) => ({ ...current, flyerHeadline: value }))}
                        required
                      />
                      <Field
                        label="Sous-titre / auteurs / conférenciers"
                        value={documentForm.flyerSpeakers}
                        onChange={(value) => setDocumentForm((current) => ({ ...current, flyerSpeakers: value }))}
                      />
                      <div className="border-t border-[var(--bd)] pt-5">
                        <h3 className="text-base font-bold text-[var(--tx-1)]">Présentation et programme</h3>
                        <p className="mt-1 text-sm leading-6 text-[var(--tx-2)]">
                          Rédigez une présentation courte. Les retours à la ligne sont conservés dans l’aperçu pour séparer les paragraphes.
                        </p>
                      </div>
                      <TextareaField
                        label="Texte de présentation de la conférence"
                        value={documentForm.flyerBody}
                        onChange={(value) => setDocumentForm((current) => ({ ...current, flyerBody: value }))}
                        rows={5}
                        required
                        helperText="Un paragraphe court par idée donne le meilleur résultat. L’aperçu adapte automatiquement la taille du texte."
                      />
                      <MultiEntryField
                        label="Sujets abordés"
                        value={documentForm.flyerTopics}
                        onChange={(value) => setDocumentForm((current) => ({ ...current, flyerTopics: value }))}
                        placeholder="Ajouter un sujet abordé"
                        helperText="Chaque ligne alimentera la zone encadrée du flyer."
                      />
                      <div className="border-t border-[var(--bd)] pt-5">
                        <h3 className="text-base font-bold text-[var(--tx-1)]">Illustration et publication</h3>
                        <p className="mt-1 text-sm leading-6 text-[var(--tx-2)]">
                          Ajoutez l’image, puis choisissez éventuellement la conférence à laquelle rattacher le flyer.
                        </p>
                      </div>
                      <SelectField
                        label="Affecter ce flyer à une conférence"
                        value={documentForm.linkedFlyerProgramId}
                        onChange={(value) => setDocumentForm((current) => ({ ...current, linkedFlyerProgramId: value }))}
                        options={[
                          { value: '', label: 'Affectation ultérieure' },
                          ...conferenceFlyerOptions,
                        ]}
                      />
                      {documentForm.flyerMode === 'upload' ? (
                        <label className="block rounded-xl border border-dashed border-[var(--accent-border)] bg-[var(--accent-subtle)]/40 p-4 text-sm font-medium text-[var(--tx-2)]">
                          Flyer final à publier
                          <span className="mt-1 block text-xs font-normal leading-5 text-[var(--tx-3)]">
                            Importez une image ou un PDF : ce fichier sera affiché à la place du canevas composé.
                          </span>
                          <span className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--accent)]">
                            <Upload className="h-4 w-4" /> Choisir un flyer
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                              className="sr-only"
                              onChange={(event) => {
                                void updateDocumentSourceFile(event.target.files?.[0] ?? null);
                                event.target.value = '';
                              }}
                            />
                          </span>
                          {documentForm.sourceFileName ? <span className="mt-3 block text-xs text-[var(--tx-3)]">Fichier prêt : {documentForm.sourceFileName}</span> : null}
                        </label>
                      ) : null}
                      <div className="grid gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
                        <div className="space-y-3">
                          <ImageAssetField
                            label="Illustration du flyer"
                            value={flyerIllustrationUrl}
                            helperText="Importez une image verticale ou carrée pour illustrer le sujet. Si un PDF ou un document non image est déjà associé, remplacez-le par une image pour l’aperçu."
                            onSelect={(file) => {
                              void updateDocumentSourceFile(file);
                            }}
                            onClear={clearDocumentSourceFile}
                          />
                          {documentForm.sourceFileUrl && !flyerIllustrationUrl ? (
                            <div className="rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-3 text-xs leading-6 text-[var(--tx-3)]">
                              Un fichier non image est actuellement associé au flyer.
                              {documentForm.sourceFileName ? ` (${documentForm.sourceFileName})` : ''}
                              {' '}L’aperçu visuel utilise uniquement les images.
                            </div>
                          ) : null}
                        </div>
                        <FlyerCanvasPreview
                          header={documentForm.flyerHeader}
                          mode={documentForm.flyerMode}
                          theme={documentForm.flyerTheme}
                          headline={documentForm.flyerHeadline}
                          speakers={documentForm.flyerSpeakers}
                          body={documentForm.flyerBody}
                          dateLabel={documentForm.flyerDateLabel}
                          location={documentForm.flyerLocation}
                          topics={documentForm.flyerTopics}
                          illustrationUrl={flyerIllustrationUrl}
                        />
                      </div>
                    </section>
                  ) : (
                    <>
                      <TextareaField
                        label="Description"
                        value={documentForm.description}
                        onChange={(value) => setDocumentForm((current) => ({ ...current, description: value }))}
                        rows={3}
                        required
                      />
                      <section className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[var(--tx-1)]">Fichier source a associer</p>
                        <p className="mt-1 text-sm text-[var(--tx-1)]">
                          Importez ici un PDF, un document Word ou une image. Le fichier est conserve sur le serveur
                          au moment de l enregistrement du document dans la base documentaire.
                        </p>
                      </div>
                      {documentForm.sourceFileUrl && (
                        <button
                          type="button"
                          onClick={clearDocumentSourceFile}
                          className="inline-flex items-center gap-2 rounded-xl border border-red-400/20 bg-white/[0.04] px-3 py-2 text-sm text-red-200 transition hover:bg-[var(--badge-err-bg)]"
                        >
                          <Trash2 className="h-4 w-4" />
                          Retirer le fichier
                        </button>
                      )}
                    </div>

                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                      <SelectField
                        label="Type d'utilisation du fichier"
                        value={documentForm.sourceFileKind}
                        onChange={(value) => updateDocumentSourceKind(value as DocumentSourceKind | '')}
                        options={[
                          { value: '', label: 'A definir automatiquement' },
                          ...DOCUMENT_SOURCE_KIND_OPTIONS,
                        ]}
                      />
                      <label className="text-sm font-medium text-[var(--tx-2)]">
                        Importer un fichier
                        <div className="mt-1 flex flex-wrap items-center gap-3">
                          <span className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.05] px-3 py-2 text-sm text-[var(--accent)] transition hover:bg-white/[0.08]">
                            <Upload className="h-4 w-4" />
                            Choisir un document
                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/jpg"
                              className="sr-only"
                              onChange={(event) => {
                                void updateDocumentSourceFile(event.target.files?.[0] ?? null);
                                event.target.value = '';
                              }}
                            />
                          </span>
                          <span className="text-xs text-[var(--tx-2)]">PDF, Word ou image, 8 Mo maximum.</span>
                        </div>
                      </label>
                    </div>

                    {documentForm.sourceFileUrl && (
                      <div className="mt-3 rounded-xl bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--tx-2)] ring-1 ring-inset ring-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-cyan-500/12 px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                            {getSourceFileKindLabel(documentForm.sourceFileKind || 'static_pdf')}
                          </span>
                          <span className="font-medium">{documentForm.sourceFileName}</span>
                          {formatFileSize(documentForm.sourceFileSize) && (
                            <span className="text-xs text-[var(--tx-2)]">{formatFileSize(documentForm.sourceFileSize)}</span>
                          )}
                          <a
                            href={documentForm.sourceFileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-[var(--accent)] underline-offset-4 hover:underline"
                          >
                            Ouvrir le fichier
                          </a>
                        </div>
                      </div>
                    )}

                    <div className="mt-3 rounded-xl bg-[var(--bg-surface)] px-4 py-3 ring-1 ring-inset ring-white/10">
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Utilisation du fichier</p>
                      <p className="mt-1 text-xs text-[var(--tx-2)]">
                        Un meme fichier peut etre utilise a plusieurs moments du parcours.
                      </p>
                      <div className="mt-3 grid gap-2 md:grid-cols-3">
                        {DOCUMENT_STAGE_ORDER.map((stage) => (
                          <label
                            key={stage}
                            className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-2 text-sm text-[var(--tx-2)] transition hover:border-cyan-400/40 hover:bg-white/[0.08]"
                          >
                            <input
                              type="checkbox"
                              checked={documentForm.usageStages.includes(stage)}
                              onChange={() => toggleDocumentUsageStage(stage)}
                              className="rounded border-[var(--bd-hi)] text-[var(--accent)] focus:ring-blue-500"
                            />
                            {DOCUMENT_STAGE_LABELS[stage]}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl bg-[var(--bg-surface)] px-4 py-3 ring-1 ring-inset ring-white/10">
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Sorties possibles apres generation</p>
                      <p className="mt-1 text-xs text-[var(--tx-2)]">
                        Ces choix serviront aux automatisations : generation PDF, export, envoi mail et archivage.
                      </p>
                      <div className="mt-3 grid gap-2 md:grid-cols-2">
                        {DOCUMENT_OUTPUT_ACTION_OPTIONS.map((action) => (
                          <label
                            key={action.value}
                            className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-2 text-sm text-[var(--tx-2)] transition hover:border-cyan-400/40 hover:bg-white/[0.08]"
                          >
                            <input
                              type="checkbox"
                              checked={documentForm.outputActions.includes(action.value)}
                              onChange={() => toggleDocumentOutputAction(action.value)}
                              className="rounded border-[var(--bd-hi)] text-[var(--accent)] focus:ring-blue-500"
                            />
                            {action.label}
                          </label>
                        ))}
                      </div>
                      {(documentForm.sourceFileKind === 'fillable_pdf' || documentForm.sourceMergeFields.trim()) &&
                        !documentForm.outputActions.includes('generate_pdf') && (
                          <p className="mt-3 rounded-xl border border-amber-500/18 bg-[var(--badge-warn-bg)] px-3 py-2 text-xs text-amber-100">
                            Un document avec champs de fusion sera automatiquement marque comme generable en PDF lors
                            de l'enregistrement.
                          </p>
                        )}
                    </div>

                    <div className="mt-3 grid gap-3 lg:grid-cols-2">
                      <TextareaField
                        label="Champs de fusion / pre-remplissage (optionnel)"
                        value={documentForm.sourceMergeFields}
                        onChange={(value) => setDocumentForm((current) => ({ ...current, sourceMergeFields: value }))}
                        rows={4}
                      />
                      <TextareaField
                        label="Zones de saisie candidat Jour J (optionnel)"
                        value={documentForm.sourceCandidateInputFields}
                        onChange={(value) =>
                          setDocumentForm((current) => ({ ...current, sourceCandidateInputFields: value }))
                        }
                        rows={4}
                      />
                    </div>
                    <TextareaField
                      label="Note technique sur le document source (optionnel)"
                      value={documentForm.sourceCandidateInputNote}
                      onChange={(value) =>
                        setDocumentForm((current) => ({ ...current, sourceCandidateInputNote: value }))
                      }
                      rows={2}
                    />
                      </section>
                      {isQuestionnaireDocumentSubcategory(documentForm.subcategory) && (
                        <Field
                          label="Lien externe complémentaire (optionnel)"
                          value={documentForm.externalUrl}
                          onChange={(value) => setDocumentForm((current) => ({ ...current, externalUrl: value }))}
                          required={false}
                        />
                      )}
                      <TextareaField
                        label={
                          isQuestionnaireDocumentSubcategory(documentForm.subcategory)
                            ? 'Consigne ou message d accompagnement'
                            : 'Note, consigne ou canevas de mail'
                        }
                        value={documentForm.content}
                        onChange={(value) => setDocumentForm((current) => ({ ...current, content: value }))}
                        rows={5}
                      />

                      <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--tx-1)]">
                        <p className="font-semibold text-[var(--tx-1)]">Variables disponibles</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {TEMPLATE_TOKENS.map((token) => (
                            <span key={token} className="rounded-full bg-cyan-500/12 px-3 py-1 text-xs font-medium text-[var(--accent)]">
                              {token}
                            </span>
                          ))}
                        </div>
                        <p className="mt-3">
                          Les variables candidat sont surtout utiles pour les documents utilises le jour J sur tablette.
                        </p>
                      </div>
                    </>
                  )}

                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 font-semibold text-[var(--tx-1)] transition hover:bg-cyan-400"
                  >
                    <Save className="h-4 w-4" />
                    {documentForm.id ? 'Mettre a jour le document' : 'Ajouter le document'}
                  </button>
                </form>

                <section className="inset-card order-1 p-4">
                  <p className="font-semibold text-[var(--tx-1)]">Documents de la sous-categorie</p>
                  <div className="mt-4 grid gap-3">
                    {selectedDocumentSubcategoryGroup.documents.map((document) => {
                      const linkedPrograms = documentUsage.get(document.id) ?? [];

                      return (
                        <div key={document.id} className="rounded-[1.3rem] border border-[var(--bd)] bg-white/[0.04] p-4 shadow-sm">
                          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                            <div className="min-w-0">
                              <p className="font-semibold text-[var(--tx-1)]">{document.title}</p>
                              <p className="mt-2 text-sm text-[var(--tx-1)]">{document.description}</p>
                              {document.category === 'questionnaire_link' && document.questionnaireStage && (
                                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                                  <span className="rounded-full bg-violet-500/12 px-3 py-1 font-semibold text-violet-200">
                                    {QUESTIONNAIRE_STAGE_LABELS[document.questionnaireStage]}
                                  </span>
                                  {document.externalUrl && (
                                    <a
                                      href={document.externalUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="font-medium text-violet-200 underline-offset-4 hover:underline"
                                    >
                                      Ouvrir le lien
                                    </a>
                                  )}
                                </div>
                              )}
                              {document.sourceFile && (
                                <div className="mt-3 rounded-xl bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--tx-2)] ring-1 ring-inset ring-white/10">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full bg-cyan-500/12 px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                                      {getSourceFileKindLabel(document.sourceFile.kind)}
                                    </span>
                                    <span className="font-medium">{document.sourceFile.fileName}</span>
                                    {formatFileSize(document.sourceFile.size) && (
                                      <span className="text-xs text-[var(--tx-2)]">
                                        {formatFileSize(document.sourceFile.size)}
                                      </span>
                                    )}
                                    <a
                                      href={document.sourceFile.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-sm font-medium text-[var(--accent)] underline-offset-4 hover:underline"
                                    >
                                      Ouvrir le modele
                                    </a>
                                  </div>
                                  {document.sourceFile.mergeFields && document.sourceFile.mergeFields.length > 0 && (
                                    <p className="mt-2 text-xs text-[var(--tx-2)]">
                                      Champs de fusion / pre-remplissage : {document.sourceFile.mergeFields.join(', ')}
                                    </p>
                                  )}
                                  {document.sourceFile.candidateInputFields &&
                                    document.sourceFile.candidateInputFields.length > 0 && (
                                      <p className="mt-2 text-xs text-[var(--tx-2)]">
                                        Saisie candidat : {document.sourceFile.candidateInputFields.join(', ')}
                                      </p>
                                    )}
                                  {document.sourceFile.candidateInputNote && (
                                    <p className="mt-2 text-xs text-[var(--tx-2)]">{document.sourceFile.candidateInputNote}</p>
                                  )}
                                </div>
                              )}
                              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                                {(document.usageStages ?? getDefaultUsageStagesForSubcategory(document.subcategory)).map((stage) => (
                                  <span key={stage} className="rounded-full bg-cyan-500/12 px-3 py-1 font-semibold text-[var(--accent)]">
                                    {DOCUMENT_STAGE_LABELS[stage]}
                                  </span>
                                ))}
                                {document.outputActions?.map((action) => (
                                  <span key={action} className="rounded-full bg-[var(--badge-ok-bg)] px-3 py-1 font-semibold text-emerald-200">
                                    {DOCUMENT_OUTPUT_ACTION_LABELS[action]}
                                  </span>
                                ))}
                              </div>
                              <p className="mt-3 text-xs font-medium uppercase tracking-[0.18em] text-white/66">
                                Utilisation
                              </p>
                              <p className="mt-1 text-sm text-[var(--tx-2)]">
                                {linkedPrograms.length > 0
                                  ? `${linkedPrograms.length} fiche(s) : ${linkedPrograms.join(', ')}`
                                  : 'Aucune fiche reliée pour le moment'}
                              </p>
                            </div>

                            <div className="flex flex-wrap justify-start gap-2 md:justify-end md:self-start">
                              <button
                                type="button"
                                onClick={() => beginEditDocument(document)}
                                className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/20 px-3 py-2 text-sm text-[var(--accent)] transition hover:bg-cyan-500/10"
                              >
                                <Pencil className="h-4 w-4" />
                                Modifier
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadTextFile(
                                  `${slugify(document.title)}.txt`,
                                  document.content,
                                  'text/plain;charset=utf-8'
                                )
                              }
                                className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] px-3 py-2 text-sm text-[var(--tx-2)] transition hover:border-cyan-400/50 hover:text-[var(--accent)]"
                              >
                                <Download className="h-4 w-4" />
                                Exporter
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDocumentDelete(document)}
                                className="inline-flex items-center gap-2 rounded-xl border border-red-400/20 px-3 py-2 text-sm text-red-200 transition hover:bg-[var(--badge-err-bg)]"
                              >
                                <Trash2 className="h-4 w-4" />
                                Supprimer
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {selectedDocumentSubcategoryGroup.documents.length === 0 && (
                      <p className="rounded-xl border border-dashed border-[var(--bd-hi)] bg-white/[0.03] px-4 py-6 text-sm text-white/46">
                        Aucun document dans cette sous-categorie pour le moment.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            )}
            </>
          )}
          </section>
      )}

      {activeTab === 'program_questionnaires' && canManageTemplates && (
        <section className="zone-panel zone-panel-cyan admin-theme-shell">
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-cyan-300">
                  Questionnaires par fiche
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[var(--tx-1)]">
                  {isSoireesSite ? 'Pré-test, post-test et suivi J+90 par conférence' : 'Pré-test, post-test et J+90 par formation'}
                </h2>
                <p className="mt-2 max-w-4xl text-sm leading-7 text-[var(--tx-2)]">
                  {isSoireesSite
                    ? "Choisis une fiche conférence pour visualiser, générer ou modifier ses questionnaires spécifiques sans passer par l’écran d’édition complet."
                    : "Choisis une fiche formation pour visualiser, générer ou modifier ses questionnaires spécifiques sans passer par l’écran d’édition complet de la fiche."}
                </p>
              </div>
            </div>

            <div className="rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-sm">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
                <div className="min-w-0">
                  <SelectField
                    label={isSoireesSite ? 'Fiche conférence' : 'Fiche formation'}
                    value={selectedQuestionnaireProgram?.id ?? ''}
                    onChange={(value) => {
                      const nextProgram = programs.find((program) => program.id === value);
                      if (nextProgram) {
                        selectProgramQuestionnaireWorkspace(nextProgram);
                      }
                    }}
                    options={questionnaireProgramOptions}
                    placeholder={isSoireesSite ? 'Choisir une conférence' : 'Choisir une formation'}
                  />
                  <p className="mt-3 text-sm leading-7 text-[var(--tx-3)]">
                    {isSoireesSite
                      ? "Le même moteur que dans la fiche conférence est utilisé ici : scénarios et références source, URL externe, import JSON, génération IA et réglages du corrigé post-test."
                      : "Le même moteur que dans la fiche formation est utilisé ici : scénarios et références source, URL externe, import JSON, génération IA et réglages du corrigé post-test."}
                  </p>
                </div>

                <div className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4">
                  <p className="text-sm font-semibold text-[var(--tx-1)]">Fiche actuellement chargée</p>
                  {selectedQuestionnaireProgram ? (
                    <div className="mt-3 space-y-2 text-sm leading-7 text-[var(--tx-2)]">
                      <p className="font-semibold text-[var(--tx-1)]">{selectedQuestionnaireProgram.title}</p>
                      <p>
                        Public cible :{' '}
                        <span className="text-[var(--tx-1)]">
                          {selectedQuestionnaireProgram.publicTarget.length > 0
                            ? selectedQuestionnaireProgram.publicTarget.join(', ')
                            : 'non précisé'}
                        </span>
                      </p>
                      <p>
                        {programForm.scenarioSources.length} source(s) rattachée(s), dont{' '}
                        <span className="text-[var(--tx-1)]">
                          {programForm.scenarioSources.filter((source) => source.useForQuestionnaireGeneration !== false).length}
                        </span>{' '}
                        retenue(s) pour la génération IA
                      </p>
                      <p>
                        Overrides actifs :{' '}
                        <span className="text-[var(--tx-1)]">
                          {(['pre_test', 'post_test', 'follow_up'] as const).filter(
                            (stage) => programForm.questionnaireOverrides[stage]
                          ).length}
                        </span>
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm leading-7 text-[var(--tx-3)]">
                      {isSoireesSite
                        ? 'Aucune fiche n’est encore chargée. Choisis une conférence pour ouvrir son espace questionnaires.'
                        : 'Aucune fiche n’est encore chargée. Choisis une formation pour ouvrir son espace questionnaires.'}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {selectedQuestionnaireProgram ? (
              <ProgramQuestionnairesWorkspace
                questionnaireGenerationActor={questionnaireGenerationActor}
                programForm={programForm}
                setProgramForm={setProgramForm}
                setFeedback={setFeedback}
                templatesDraft={templatesDraft}
                documentMap={documentMap}
                showGenericSatisfactionSummary={false}
                collapsedPreviewMode="full"
                saveAction={{
                  label: programForm.id ? 'Mettre à jour la fiche' : 'Enregistrer la fiche',
                  onSave: saveProgramQuestionnaires,
                }}
              />
            ) : (
              <div className="rounded-[1.3rem] border border-dashed border-[var(--bd-hi)] bg-[var(--bg-input)] px-5 py-5 text-sm leading-7 text-[var(--tx-3)]">
                {isSoireesSite
                  ? 'Sélectionne une fiche conférence ci-dessus pour afficher ses questionnaires spécifiques et les générer depuis cette rubrique.'
                  : 'Sélectionne une fiche formation ci-dessus pour afficher ses questionnaires spécifiques et les générer depuis cette rubrique.'}
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'satisfaction' && canManageTemplates && (
        <section className="zone-panel zone-panel-violet admin-theme-shell">
          <form onSubmit={handleTemplatesSubmit} className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-violet-300">
                  Questionnaire mutualisé
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[var(--tx-1)]">Satisfaction générique de fin de session</h2>
                <p className="mt-2 max-w-4xl text-sm leading-7 text-[var(--tx-1)]">
                  {isSoireesSite
                    ? "Le pré-test, le post-test et le questionnaire J+90 se configurent désormais directement dans chaque fiche conférence, pour éviter les doublons et les incohérences. Cette zone ne sert plus qu&apos;à piloter le questionnaire de satisfaction commun à toutes les conférences."
                    : "Le pré-test, le post-test et le questionnaire J+90 se configurent désormais directement dans chaque fiche de formation, pour éviter les doublons et les incohérences. Cette zone ne sert plus qu&apos;à piloter le questionnaire de satisfaction commun à toutes les formations."}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={applyRecommendedSatisfactionQuestionnaire}
                  className="inline-flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/10 px-4 py-2.5 text-sm font-semibold text-violet-100 transition hover:bg-violet-500/16"
                >
                  <RefreshCw className="h-4 w-4" />
                  Réappliquer le modèle conseillé
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-500"
                >
                  <Save className="h-4 w-4" />
                  Enregistrer la satisfaction générique
                </button>
              </div>
            </div>

            <div className="grid gap-5">
              {questionnaireStageOrder.map((stage) => {
                const questionnaire = templatesDraft.candidateQuestionnaires[stage];

                return (
                  <section
                    key={stage}
                    className="rounded-[1.4rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-violet-300">
                          {QUESTIONNAIRE_STAGE_LABELS[stage]}
                        </p>
                        <h3 className="mt-1 text-xl font-bold text-[var(--tx-1)]">{questionnaire.title}</h3>
                        <p className="mt-2 max-w-3xl text-sm leading-7 text-[var(--tx-2)]">
                          {questionnaire.enabled
                            ? isSoireesSite
                              ? 'Ce questionnaire sera proposé à toutes les conférences comme enquête de satisfaction de fin de session.'
                              : 'Ce questionnaire sera proposé à toutes les formations comme enquête de satisfaction de fin de session.'
                            : `Ce questionnaire générique est désactivé ; la satisfaction ne sera plus proposée dans le parcours ${isSoireesSite ? 'participant' : 'candidat'}.`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateCandidateQuestionnaire(stage, (currentQuestionnaire) => ({
                            ...currentQuestionnaire,
                            enabled: !currentQuestionnaire.enabled,
                          }))
                        }
                        className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                          questionnaire.enabled
                            ? 'bg-violet-600 text-white hover:bg-violet-500'
                            : 'border border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-2)] hover:border-violet-300 hover:text-violet-200'
                        }`}
                      >
                        {questionnaire.enabled ? 'Questionnaire actif' : 'Questionnaire désactivé'}
                      </button>
                    </div>

                    <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_14rem_14rem]">
                      <Field
                        label="Titre interne du questionnaire"
                        value={questionnaire.title}
                        onChange={(value) =>
                          updateCandidateQuestionnaire(stage, (currentQuestionnaire) => ({
                            ...currentQuestionnaire,
                            title: value,
                          }))
                        }
                      />
                      <SelectField
                        label="Calcul du score"
                        value={questionnaire.scoringMode}
                        onChange={(value) =>
                          updateCandidateQuestionnaire(stage, (currentQuestionnaire) => ({
                            ...currentQuestionnaire,
                            scoringMode: value === 'sum' ? 'sum' : 'none',
                          }))
                        }
                        options={[
                          { value: 'sum', label: 'Score cumulé' },
                          { value: 'none', label: 'Sans score' },
                        ]}
                      />
                      <SelectField
                        label="Style visuel de l’échelle"
                        value={questionnaire.scaleStyle ?? 'hearts'}
                        onChange={(value) =>
                          updateCandidateQuestionnaire(stage, (currentQuestionnaire) => ({
                            ...currentQuestionnaire,
                            scaleStyle:
                              value === 'numbers' || value === 'hearts' || value === 'stars' || value === 'dots'
                                ? value
                                : 'hearts',
                          }))
                        }
                        options={questionnaireScaleStyleOptions}
                      />
                    </div>

                    <p className="text-sm text-[var(--tx-2)]">
                      Cette option change seulement la présentation visuelle des notes `1 à 5` côté {participantLabelSingular}. Les
                      libellés, les scores et les champs libres restent modifiables question par question.
                    </p>

                    <TextareaField
                      label="Texte d’introduction"
                      value={questionnaire.description}
                      onChange={(value) =>
                        updateCandidateQuestionnaire(stage, (currentQuestionnaire) => ({
                          ...currentQuestionnaire,
                          description: value,
                        }))
                      }
                      rows={3}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--tx-1)]">Questions affichées dans l&apos;application</p>
                        <p className="mt-1 text-sm text-[var(--tx-2)]">
                          Vous pouvez adapter les libellés, le type de réponse et le barème. Les identifiants internes
                          sont conservés automatiquement.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => addQuestionnaireQuestion(stage)}
                        className="inline-flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/12 px-4 py-2.5 text-sm font-semibold text-violet-100 transition hover:bg-violet-500/18"
                      >
                        <Plus className="h-4 w-4" />
                        Ajouter une question
                      </button>
                    </div>

                    <div className="space-y-4">
                      {questionnaire.questions.map((question, questionIndex) => (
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
                                ID technique conservé : <span className="font-semibold text-[var(--tx-1)]">{question.id}</span>
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                                <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-3 py-1 font-semibold text-violet-200">
                                  {question.kind === 'text'
                                    ? 'Réponse libre'
                                    : stage === 'satisfaction'
                                      ? question.kind === 'multiple_choice'
                                        ? 'Choix multiples'
                                        : 'Note de satisfaction'
                                    : question.kind === 'multiple_choice'
                                      ? question.evaluationMode === 'knowledge_check'
                                        ? 'Choix multiples corrigé'
                                        : 'Choix multiples'
                                    : question.evaluationMode === 'knowledge_check'
                                      ? 'Choix simple corrigé'
                                      : 'Auto-positionnement'}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeQuestionnaireQuestion(stage, question.id)}
                              disabled={questionnaire.questions.length <= 1}
                              className="inline-flex items-center gap-2 rounded-xl border border-red-400/20 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-red-200 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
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
                                updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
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
                                updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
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
                                  options:
                                    value === 'text'
                                      ? []
                                      : currentQuestion.options.length > 0
                                        ? currentQuestion.options
                                        : [
                                            { id: createOptionId(), label: 'Option 1', value: 'option_1', score: 0 },
                                            { id: createOptionId(), label: 'Option 2', value: 'option_2', score: 1 },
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
                              options={questionnaireKindOptions}
                            />
                            <SelectField
                              label="Nature pédagogique"
                              value={question.kind === 'text' ? 'self_assessment' : question.evaluationMode}
                              onChange={(value) =>
                                updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                  ...currentQuestion,
                                  evaluationMode:
                                    currentQuestion.kind !== 'text' && value === 'knowledge_check'
                                      ? 'knowledge_check'
                                      : 'self_assessment',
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
                              options={
                                stage === 'satisfaction'
                                  ? satisfactionEvaluationModeOptions
                                  : questionnaireEvaluationModeOptions
                              }
                              disabled={question.kind === 'text' || stage === 'satisfaction'}
                            />
                            <label className="label">
                              Réponse obligatoire
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                    ...currentQuestion,
                                    required: !currentQuestion.required,
                                  }))
                                }
                                className={`mt-2 inline-flex w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                                  question.required
                                    ? 'bg-violet-600 text-white hover:bg-violet-500'
                                    : 'border border-[var(--bd)] bg-[var(--bg-input)] text-[var(--tx-2)] hover:border-violet-300 hover:text-violet-200'
                                }`}
                              >
                                {question.required ? 'Oui' : 'Non'}
                              </button>
                            </label>
                          </div>

                          <div className="mt-4 grid gap-4 lg:grid-cols-2">
                            <TextareaField
                              label="Texte d’aide"
                              value={question.description ?? ''}
                              onChange={(value) =>
                                updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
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
                                updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                  ...currentQuestion,
                                  placeholder: value,
                                }))
                              }
                            />
                          </div>

                          {(question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
                          question.evaluationMode === 'knowledge_check' ? (
                            <div className="mt-4 grid gap-4 lg:grid-cols-2">
                              {question.kind === 'single_choice' ? (
                                <SelectField
                                  label="Bonne réponse"
                                  value={question.correctOptionValue ?? question.options[0]?.value ?? ''}
                                  onChange={(value) =>
                                    updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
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
                                  updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                    ...currentQuestion,
                                    correctionExplanation: value,
                                  }))
                                }
                                rows={3}
                              />
                            </div>
                          ) : null}

                          {(question.kind === 'single_choice' || question.kind === 'multiple_choice') && (
                            <div className="mt-5 rounded-[1.1rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <p className="text-sm font-semibold text-[var(--tx-1)]">Options proposées</p>
                                  <p className="mt-1 text-sm text-[var(--tx-2)]">
                                    Chaque score est utilisé pour le calcul interne du pré-test, du post-test ou de la satisfaction.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => addQuestionnaireOption(stage, question.id)}
                                  className="inline-flex items-center gap-2 rounded-xl border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-sm font-semibold text-violet-100 transition hover:bg-violet-500/16"
                                >
                                  <Plus className="h-4 w-4" />
                                  Ajouter une option
                                </button>
                              </div>

                              <div className="mt-4 space-y-3">
                                {question.options.map((option) => (
                                  <div
                                    key={option.id}
                                    className="grid gap-3 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-3 md:grid-cols-[1fr_12rem_8rem_auto]"
                                  >
                                    <Field
                                      label="Libellé"
                                      value={option.label}
                                      onChange={(value) =>
                                        updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                          ...currentQuestion,
                                          options: currentQuestion.options.map((currentOption) =>
                                            currentOption.id === option.id
                                              ? { ...currentOption, label: value }
                                              : currentOption
                                          ),
                                        }))
                                      }
                                    />
                                    <Field
                                      label="Valeur enregistrée"
                                      value={option.value}
                                      onChange={(value) =>
                                        updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                          ...currentQuestion,
                                          options: currentQuestion.options.map((currentOption) =>
                                            currentOption.id === option.id
                                              ? { ...currentOption, value }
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
                                        updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                          ...currentQuestion,
                                          options: currentQuestion.options.map((currentOption) =>
                                            currentOption.id === option.id
                                              ? {
                                                  ...currentOption,
                                                  score: Number.isFinite(Number(value)) ? Number(value) : 0,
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
                                              updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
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
                                        {question.evaluationMode === 'knowledge_check' && question.kind === 'single_choice' ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateQuestionnaireQuestion(stage, question.id, (currentQuestion) => ({
                                                ...currentQuestion,
                                                correctOptionValue: option.value,
                                              }))
                                            }
                                            className={`inline-flex h-[42px] flex-1 items-center justify-center rounded-xl border px-3 text-sm font-semibold transition ${
                                              question.correctOptionValue === option.value
                                                ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-100'
                                                : 'border-[var(--bd)] bg-[var(--bg-input)] text-[var(--tx-2)] hover:border-emerald-400/30 hover:text-emerald-100'
                                            }`}
                                          >
                                            Bonne réponse
                                          </button>
                                        ) : null}
                                        <button
                                          type="button"
                                          onClick={() => removeQuestionnaireOption(stage, question.id, option.id)}
                                          disabled={question.options.length <= 2}
                                          className="inline-flex h-[42px] items-center justify-center rounded-xl border border-red-400/20 bg-white/[0.04] px-3 text-sm font-semibold text-red-200 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          </form>
        </section>
      )}

      {activeTab === 'follow_up' && canManageTemplates && (
        <section className="zone-panel zone-panel-amber admin-theme-shell">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-amber-300">Suivi à distance</p>
              <h2 className="mt-2 text-2xl font-bold text-[var(--tx-1)]">Pilotage des questionnaires J+90</h2>
              <p className="mt-2 max-w-4xl text-sm leading-7 text-[var(--tx-2)]">
                Chaque session traitée peut ouvrir un suivi à distance : envoi initial à J+90, relance à J+97 si
                aucune réponse n&apos;a été enregistrée, puis suivi manuel si besoin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFollowUpFeedback(null);
                void onRefreshCatalog();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/20 bg-white/[0.05] px-4 py-2.5 text-sm font-semibold text-amber-100 transition hover:bg-white/[0.08]"
            >
              <RefreshCw className="h-4 w-4" />
              Actualiser
            </button>
          </div>

          <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {[
              { label: "À envoyer aujourd'hui", value: followUpCounters.dueToday },
              { label: 'Envoyés, en attente', value: followUpCounters.pendingAfterSend },
              { label: 'À relancer', value: followUpCounters.reminderDue },
              { label: 'Répondus', value: followUpCounters.responded },
              { label: 'Expirés / invalides', value: followUpCounters.expiredOrInvalid },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--bg-surface)] px-4 py-4 shadow-sm"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--tx-3)]">{stat.label}</p>
                <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{stat.value}</p>
              </div>
            ))}
          </div>

          {followUpFeedback ? (
            <div
              className={`mt-5 rounded-xl border px-4 py-3 text-sm ${
                followUpFeedback.tone === 'success'
                  ? 'border-emerald-500/25 bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]'
                  : 'border-rose-500/25 bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]'
              }`}
            >
              {followUpFeedback.message}
            </div>
          ) : null}

          <div className="mt-5 space-y-4">
            {sortedFollowUpCampaigns.length === 0 ? (
              <div className="rounded-[1.3rem] border border-dashed border-[var(--bd-hi)] bg-[var(--bg-surface)] px-5 py-8 text-sm text-[var(--tx-3)]">
                Aucune campagne J+90 n&apos;est encore planifiée. Elles apparaissent après la clôture d&apos;une session
                portant un questionnaire à distance.
              </div>
            ) : (
              sortedFollowUpCampaigns.map((campaign) => {
                const statusMeta = followUpStatusMeta[campaign.status];
                const isPending = followUpPendingActionId === campaign.id;
                const canSendInitial =
                  !campaign.initialSentAt &&
                  campaign.status !== 'disabled' &&
                  campaign.status !== 'expired' &&
                  campaign.status !== 'responded';
                const canRemind =
                  Boolean(campaign.initialSentAt) &&
                  !campaign.reminderSentAt &&
                  campaign.status !== 'disabled' &&
                  campaign.status !== 'expired' &&
                  campaign.status !== 'responded';
                const canPostpone =
                  campaign.status !== 'disabled' &&
                  campaign.status !== 'expired' &&
                  campaign.status !== 'responded' &&
                  (!campaign.reminderSentAt || !campaign.respondedAt);

                return (
                  <section
                    key={campaign.id}
                    className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--tx-1)]">{campaign.programTitle}</p>
                        <p className="mt-1 text-sm text-[var(--tx-2)]">
                          {formatFollowUpDate(campaign.sessionDate)} · {campaign.sessionSite}
                          {campaign.sessionRoom ? ` · ${campaign.sessionRoom}` : ''}
                        </p>
                        <p className="mt-2 text-sm text-[var(--tx-1)]">
                          {campaign.respondentName || 'Participant non nommé'} · {campaign.respondentEmail}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                      <div className="rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Envoi initial</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--tx-1)]">
                          {formatFollowUpDate(campaign.initialTargetDate)}
                        </p>
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          {campaign.initialSentAt ? `Envoyé le ${formatFollowUpDate(campaign.initialSentAt)}` : 'Pas encore envoyé'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Relance</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--tx-1)]">
                          {campaign.reminderTargetDate ? formatFollowUpDate(campaign.reminderTargetDate) : 'Non prévue'}
                        </p>
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          {campaign.reminderSentAt
                            ? `Relancé le ${formatFollowUpDate(campaign.reminderSentAt)}`
                            : 'Pas encore relancé'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Réponse</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--tx-1)]">
                          {campaign.respondedAt ? formatFollowUpDate(campaign.respondedAt) : 'En attente'}
                        </p>
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          {campaign.answeredCount ? `${campaign.answeredCount} réponse(s) comptées` : 'Aucun retour enregistré'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Lien public</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--tx-1)]">
                          {campaign.expiresAt ? `Valide jusqu’au ${formatFollowUpDate(campaign.expiresAt)}` : 'Lien actif'}
                        </p>
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          {campaign.disabledAt ? 'Diffusion coupée manuellement' : 'Réponse sans connexion requise'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">Dernier mail</p>
                        <p className="mt-1 text-sm font-semibold text-[var(--tx-1)]">
                          {campaign.lastMailJobStatus || 'Aucun'}
                        </p>
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          {campaign.lastMailJobUpdatedAt
                            ? `MAJ le ${formatFollowUpDate(campaign.lastMailJobUpdatedAt)}`
                            : 'Pas encore de trace SMTP'}
                        </p>
                      </div>
                    </div>

                    {campaign.lastErrorMessage ? (
                      <div className="mt-4 rounded-xl border border-rose-500/20 bg-[var(--badge-err-bg)] px-4 py-3 text-sm text-[var(--badge-err-tx)]">
                        Dernière erreur serveur : {campaign.lastErrorMessage}
                      </div>
                    ) : null}

                    <div className="mt-4 flex flex-wrap gap-2">
                      {campaign.publicUrl ? (
                        <a
                          href={campaign.publicUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-500/10 px-3 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/16"
                        >
                          <Download className="h-4 w-4" />
                          Ouvrir le lien
                        </a>
                      ) : null}
                      {campaign.publicUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(campaign.publicUrl).then(
                              () =>
                                setFollowUpFeedback({
                                  tone: 'success',
                                  message: 'Lien J+90 copié dans le presse-papiers.',
                                }),
                              () =>
                                setFollowUpFeedback({
                                  tone: 'error',
                                  message: 'Impossible de copier le lien pour le moment.',
                                })
                            );
                          }}
                          className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-2 text-sm font-semibold text-[var(--tx-2)] transition hover:border-cyan-400/40 hover:text-[var(--accent)]"
                        >
                          <Copy className="h-4 w-4" />
                          Copier le lien
                        </button>
                      ) : null}
                      {canSendInitial ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            void handleFollowUpAction(campaign.id, () => onFollowUpCampaignSendNow(campaign.id))
                          }
                          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/16 disabled:cursor-wait disabled:opacity-60"
                        >
                          <Mail className="h-4 w-4" />
                          Envoyer maintenant
                        </button>
                      ) : null}
                      {canRemind ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            void handleFollowUpAction(campaign.id, () => onFollowUpCampaignRemindNow(campaign.id))
                          }
                          className="inline-flex items-center gap-2 rounded-xl border border-violet-400/20 bg-violet-500/10 px-3 py-2 text-sm font-semibold text-violet-100 transition hover:bg-violet-500/16 disabled:cursor-wait disabled:opacity-60"
                        >
                          <Mail className="h-4 w-4" />
                          Relancer maintenant
                        </button>
                      ) : null}
                      {canPostpone ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            void handleFollowUpAction(campaign.id, () => onFollowUpCampaignPostpone(campaign.id, 7))
                          }
                          className="inline-flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-500/16 disabled:cursor-wait disabled:opacity-60"
                        >
                          <RefreshCw className="h-4 w-4" />
                          Reporter 7 j
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          void handleFollowUpAction(campaign.id, () =>
                            onFollowUpCampaignDisabled(
                              campaign.id,
                              campaign.status !== 'disabled',
                              campaign.status !== 'disabled' ? 'manual_disable' : ''
                            )
                          )
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.04] px-3 py-2 text-sm font-semibold text-[var(--tx-2)] transition hover:border-rose-400/40 hover:text-rose-200 disabled:cursor-wait disabled:opacity-60"
                      >
                        {campaign.status === 'disabled' ? 'Réactiver' : 'Désactiver'}
                      </button>
                    </div>
                  </section>
                );
              })
            )}
          </div>
        </section>
      )}

      {activeTab === 'planning' && (
      <section className="zone-panel zone-panel-slate">
          <div className="flex items-center gap-3">
            <BarChart3 className="h-6 w-6 text-[var(--accent)]" />
            <div>
              <h2 className="text-2xl font-bold text-[var(--tx-1)]">Sessions a venir et planning documentaire</h2>
              <p className="mt-1 text-sm text-white/84">
                Les regles d automatisation definies sur chaque fiche sont visibles ici et se declinent automatiquement sur toutes ses sessions. Les envois reellement automatiques seront relies ensuite au backend et au serveur mail.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <SelectField
              label={`Choisir une ${sessionLabel}`}
              value={selectedPlanningSessionId}
              onChange={setSelectedPlanningSessionId}
              options={
                upcomingSessions.length > 0
                  ? upcomingSessions.map(({ program, session }) => ({
                      value: createPlanningSessionKey(program.id, session.id),
                      label: `${formatDateLabel(session.date)} - ${program.title}` }))
                  : [{ value: '', label: 'Aucune session planifiee' }]
              }
            />
          </div>

          <div className="mt-6 space-y-4">
            {selectedPlanningSession ? [selectedPlanningSession].map(({ program, session, totals }) => {
              const fillRate = totals.total > 0 ? Math.round(((totals.total - totals.available) / totals.total) * 100) : 0;
              const sessionRegistrations = registrations.filter(
                (registration) => registration.programId === program.id && registration.sessionId === session.id
              );
              const pendingRegistrations = sessionRegistrations.filter(
                (registration) => registration.workflowStatus !== 'confirmed'
              );
              const pendingParticipantsCount = pendingRegistrations.reduce(
                (total, registration) => total + countActiveRegistrationParticipants(registration),
                0
              );
              const sessionCheckIns = checkIns
                .filter((record) => record.programId === program.id && record.sessionId === session.id)
                .slice()
                .sort((left, right) => {
                  const leftLabel = `${left.lastName} ${left.firstName}`.toLowerCase();
                  const rightLabel = `${right.lastName} ${right.firstName}`.toLowerCase();
                  return leftLabel.localeCompare(rightLabel);
                });
              const relatedDocuments = getEffectiveSessionDocumentAssignments(program, session)
                .map((assignment) => {
                  const document = templatesDraft.documents.find((item) => item.id === assignment.documentId);

                  return {
                    assignment,
                    document,
                    sourceLabel: 'Configuration de la fiche' };
                })
                .filter(
                  (
                    item
                  ): item is {
                    assignment: ProgramDocumentAssignment;
                    document: DocumentTemplate;
                    sourceLabel: string;
                  } => Boolean(item.document)
                );
              const generatedDayOfDocuments = relatedDocuments.filter(
                ({ assignment }) => assignment.stage === 'day_of_training' && assignment.generatePdf
              );
              const sendDocuments = relatedDocuments.filter(({ assignment }) => assignment.sendByEmail);
              const scheduledSendDocuments = sendDocuments.filter(
                ({ assignment }) => assignment.stage !== 'day_of_training'
              );
              const dayOfSendDocuments = sendDocuments.filter(
                ({ assignment, document }) =>
                  assignment.stage === 'day_of_training' && document.systemKind !== 'attendance_certificate'
              );
              const recipientInfo = collectRecipientInfo(sessionRegistrations);
              const recipientEmails = recipientInfo.allEmails;
              const configuredQuestionnaireLinks = relatedDocuments
                .filter(({ assignment, document }) => assignment.displayOnTablet && Boolean(document.questionnaireStage))
                .map(({ document }) => ({
                  label: document.questionnaireStage ? QUESTIONNAIRE_STAGE_LABELS[document.questionnaireStage] : document.title,
                  document }));
              const flyerDocuments = relatedDocuments.filter(({ document }) => document.subcategory === 'flyer');
              const attendanceCertificateRecipientSummary = [
                `${recipientInfo.participantEmails.length} ${participantLabelPlural} avec e-mail`,
                `${recipientInfo.requesterEmails.length} demandeur(s) ou cadre(s) si inscription par un tiers`,
              ].join(' · ');

              return (
                <div key={session.id} className="rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[var(--tx-1)]">{program.title}</p>
                      <ProgramTags category={program.category} subcategories={program.subcategories} size="xs" className="mt-2" />
                      <p className="mt-2 text-sm text-[var(--tx-2)]">
                        {formatDateLabel(session.date)} · {session.site} · {session.room}
                      </p>
                      <p className="mt-1 text-sm text-[var(--tx-2)]">
                        {session.startTime} - {session.endTime} · {recipientInfo.participantEmails.length} {participantLabelPlural} avec e-mail connu · {recipientInfo.requesterEmails.length} demandeur(s) ou cadre(s)
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-[var(--tx-1)]">{fillRate}% rempli</p>
                      <p className="text-xs text-white/64">{totals.available} place(s) libres</p>
                      {pendingParticipantsCount > 0 && (
                        <p className="mt-1 text-xs font-medium text-amber-200">
                          {pendingParticipantsCount} participant(s) en attente
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 h-2 rounded-full bg-[var(--card-bg-hi)]">
                    <div className="h-2 rounded-full bg-cyan-500" style={{ width: `${fillRate}%` }} />
                  </div>

                  {pendingParticipantsCount > 0 && (
                    <div className="mt-4 rounded-xl border border-amber-500/16 bg-[var(--badge-warn-bg)] px-4 py-3 text-sm text-amber-100">
                      {pendingParticipantsCount} participant(s) ont une demande en attente sur cette session. Ces
                      demandes restent visibles au back-office mais ne decrementent pas encore les places restantes tant
                      qu elles ne sont pas validees.
                    </div>
                  )}

                  {isSoireesSite && flyerDocuments.length > 0 ? (
                    <div className="mt-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                        Flyers liés à cette conférence
                      </p>
                      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {flyerDocuments.map(({ document, assignment }) => (
                          <div
                            key={`${session.id}-${document.id}`}
                            className="flex gap-3 rounded-[1rem] border border-[var(--accent-border)] bg-white/5 p-3"
                          >
                            <div className="h-24 w-16 shrink-0 overflow-hidden rounded-[0.8rem] border border-white/10 bg-[var(--bg-surface)]">
                              {document.sourceFile?.url ?? document.externalUrl ? (
                                <img
                                  src={document.sourceFile?.url ?? document.externalUrl}
                                  alt={document.title}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center px-2 text-center text-[10px] text-[var(--tx-4)]">
                                  Sans visuel
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--tx-1)]">{document.title}</p>
                              <p className="mt-1 text-xs text-[var(--tx-3)]">{DOCUMENT_STAGE_LABELS[assignment.stage]}</p>
                              {document.sourceFile?.url ?? document.externalUrl ? (
                                <a
                                  href={document.sourceFile?.url ?? document.externalUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-2 inline-flex rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-[var(--tx-2)] transition-colors hover:text-[var(--tx-1)]"
                                >
                                  Ouvrir le flyer
                                </a>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {isSoireesSite && flyerDocuments.length === 0 ? (
                    <div className="mt-4 rounded-xl border border-dashed border-[var(--accent-border)] bg-white/[0.03] px-4 py-3 text-sm text-[var(--tx-3)]">
                      Aucun flyer n est encore relié à cette conférence. Vous pouvez l ajouter depuis la fiche de conférence dans
                      la rubrique documents reliés.
                    </div>
                  ) : null}

                  {configuredQuestionnaireLinks.length > 0 && (
                    <div className="mt-4 rounded-xl border border-violet-500/16 bg-violet-500/10 px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-200">
                        Liens et contenus affiches sur tablette pour cette session
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {configuredQuestionnaireLinks.map(({ label, document }) => (
                          <span
                            key={`${session.id}-${label}-${document.id}`}
                            className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-violet-100 ring-1 ring-inset ring-white/10"
                          >
                            {label} · {document.title}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-4 grid gap-4 xl:grid-cols-2">
                    <section className="inset-card p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="rounded-2xl bg-cyan-500 p-3 text-[var(--tx-1)] shadow-sm">
                            <FileText className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300">
                              {isSoireesSite ? 'Session' : 'Jour J'}
                            </p>
                            <h3 className="mt-1 text-lg font-bold text-[var(--tx-1)]">
                              {isSoireesSite ? 'Documents à générer pour la conférence' : 'Documents a generer le jour J'}
                            </h3>
                          </div>
                        </div>
                        <span className="rounded-full bg-cyan-500/12 px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                          Generation automatique attendue
                        </span>
                      </div>

                      <p className="mt-4 text-sm leading-6 text-[var(--tx-2)]">
                        {sessionCheckIns.length > 0
                          ? `${sessionCheckIns.length} participant(s) émargé(s) disponibles. Ces documents sont normalement produits automatiquement à partir de la présence ; les boutons ci-dessous permettent une génération manuelle ou une régénération.`
                          : isSoireesSite
                            ? "Aucune présence pour cette session pour le moment. Les documents de conférence deviendront disponibles après l'émargement."
                            : "Aucun check-in pour cette session pour le moment. Les documents du jour J deviendront disponibles apres l'emargement."}
                      </p>

                      <div className="mt-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-3 text-sm text-[var(--tx-2)]">
                        Le document CNT n&apos;a pas de génération séparée à configurer ici : la synthèse des
                        competences non techniques est deja integree automatiquement dans le dossier {isSoireesSite ? 'participant' : 'candidat'} genere
                        pour chaque participant apres {isSoireesSite ? "l'émargement complet" : 'le check-in complet'}.
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] ring-1 ring-inset ring-white/10">
                          {sessionCheckIns.length} check-in(s)
                        </span>
                        <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] ring-1 ring-inset ring-white/10">
                          {generatedDayOfDocuments.length} document(s) a generer
                        </span>
                        <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] ring-1 ring-inset ring-white/10">
                          {configuredQuestionnaireLinks.length} contenu(s) tablette
                        </span>
                      </div>

                      <div className="mt-5 grid gap-3">
                        {generatedDayOfDocuments.length === 0 && (
                          <div className="rounded-xl border border-dashed border-[var(--bd-hi)] bg-white/[0.03] px-4 py-4 text-sm text-white/52">
                            {isSoireesSite ? 'Aucun document configuré pour une génération PDF pendant la conférence.' : 'Aucun document configure pour une generation PDF le jour J.'}
                          </div>
                        )}

                        {generatedDayOfDocuments.map(({ assignment, document }) => {
                          const needsCheckIn =
                            document.systemKind === 'attendance_certificate' ||
                            document.systemKind === 'attendance_sheet' ||
                            document.category === 'image_rights';

                          return (
                            <div
                              key={`${session.id}-${document.id}-generated`}
                              className={`rounded-xl border px-4 py-4 transition ${
                                needsCheckIn && sessionCheckIns.length === 0
                                  ? 'border-[var(--bd)] bg-white/[0.03] text-[var(--tx-4)]'
                                  : 'border-cyan-500/15 bg-[var(--bg-surface)] text-[var(--tx-1)] shadow-sm'
                              }`}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <p className="font-semibold">{document.title}</p>
                                  <p className="mt-1 text-xs text-[var(--tx-2)]">
                                    {document.systemKind === 'attendance_certificate' &&
                                      'Generation nominative depuis les check-ins.'}
                                    {document.systemKind === 'attendance_sheet' &&
                                      "Generation depuis l'emargement du jour."}
                                    {document.category === 'image_rights' &&
                                      'Autorisation nominative completee depuis la tablette.'}
                                    {document.systemKind !== 'attendance_certificate' &&
                                      document.systemKind !== 'attendance_sheet' &&
                                      document.category !== 'image_rights' &&
                                      'Generation PDF a partir du champ de fusion de la session.'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={needsCheckIn && sessionCheckIns.length === 0}
                                  onClick={() => {
                                    void openProgramDocumentPdf(document, program, session);
                                  }}
                                  className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm ${
                                    needsCheckIn && sessionCheckIns.length === 0
                                      ? 'cursor-not-allowed bg-white/[0.06] text-[var(--tx-4)]'
                                      : 'border border-cyan-500/20 bg-cyan-500/10 text-[var(--accent)] hover:bg-cyan-500/16'
                                  }`}
                                >
                                  <Download className="h-4 w-4" />
                                  Generer manuellement
                                </button>
                              </div>

                              {assignment.sendByEmail && document.systemKind === 'attendance_certificate' && (
                                <div className="mt-4 rounded-xl bg-[var(--badge-ok-bg)] px-4 py-3 text-sm text-emerald-100 ring-1 ring-inset ring-emerald-500/18">
                                  <p className="font-semibold">Envoi automatique prevu a 17h00</p>
                                  <p className="mt-1">Destinataires : {attendanceCertificateRecipientSummary}</p>
                                  <p className="mt-1 text-xs text-emerald-200/90">
                                    Regle metier : a 17h00, l attestation est envoyee au {participantLabelSingular} medical ou paramedical,
                                    puis aussi au demandeur ou au cadre si l inscription a ete faite pour lui.
                                  </p>
                                </div>
                              )}

                              {assignment.displayOnTablet && (
                                <div className="mt-4 rounded-xl bg-violet-500/10 px-4 py-3 text-sm text-violet-100 ring-1 ring-inset ring-violet-500/18">
                                  {isSoireesSite
                                    ? 'Ce document apparait aussi sur le support participant pendant la conférence.'
                                    : 'Ce document apparait aussi sur la tablette du candidat le jour J.'}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    <section className="inset-card p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="rounded-2xl bg-[var(--badge-warn-bg)]0 p-3 text-[var(--tx-1)] shadow-sm">
                            <Mail className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-300">
                              Envois
                            </p>
                            <h3 className="mt-1 text-lg font-bold text-[var(--tx-1)]">Documents a envoyer</h3>
                          </div>
                        </div>
                        <span className="rounded-full bg-[var(--badge-warn-bg)] px-3 py-1 text-xs font-semibold text-amber-200">
                          Demandeur ou cadre puis candidats connus
                        </span>
                      </div>

                      <p className="mt-4 text-sm leading-6 text-[var(--tx-2)]">
                        Les documents ci-dessous suivent un planning d envoi. Ils sont prepares pour le demandeur ou
                        cadre lorsqu une inscription est faite pour un tiers, puis egalement pour les candidats dont
                        l e-mail est renseigne.
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-amber-100 ring-1 ring-inset ring-white/10">
                          {recipientInfo.requesterEmails.length} demandeur(s) ou cadre(s)
                        </span>
                        <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-amber-100 ring-1 ring-inset ring-white/10">
                          {recipientInfo.participantEmails.length} {participantLabelPlural} avec e-mail
                        </span>
                        <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-amber-100 ring-1 ring-inset ring-white/10">
                          {scheduledSendDocuments.length + dayOfSendDocuments.length} document(s) d envoi
                        </span>
                      </div>

                      <div className="mt-5 space-y-3">
                        {scheduledSendDocuments.length === 0 && dayOfSendDocuments.length === 0 && (
                          <div className="rounded-xl border border-dashed border-[var(--bd-hi)] bg-white/[0.03] px-4 py-4 text-sm text-white/52">
                            {isSoireesSite ? 'Aucun document d’envoi relié à cette conférence.' : 'Aucun document d’envoi relié à cette formation.'}
                          </div>
                        )}

                        {scheduledSendDocuments.map(({ assignment, document, sourceLabel }) => (
                          <div
                            key={`${session.id}-${document.id}`}
                            className="rounded-xl border border-amber-500/16 bg-[var(--bg-surface)] p-4 shadow-sm"
                          >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-[var(--tx-1)]">{document.title}</p>
                            <p className="mt-1 text-sm text-[var(--tx-2)]">
                              {DOCUMENT_CATEGORY_LABELS[document.category]} · {document.description}
                            </p>
                            <p className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-amber-300">
                              {sourceLabel}
                            </p>
                            <p className="mt-2 text-sm text-[var(--tx-2)]">
                              Envoi prevu vers le demandeur / cadre, puis aussi vers les participants dont l adresse est connue.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                `${slugify(program.title)}-${slugify(document.title)}.txt`,
                                replaceTemplateTokens(document, program, session, templatesDraft),
                                'text/plain;charset=utf-8'
                              )
                            }
                            className="inline-flex items-center gap-2 rounded-md border border-amber-500/20 bg-[var(--badge-warn-bg)] px-3 py-2 text-sm text-amber-100 hover:bg-[var(--badge-warn-bg)]"
                          >
                            <Download className="h-4 w-4" />
                            Exporter le document
                          </button>
                        </div>
                        {assignment.deliveryTimings.length === 0 ? (
                          <div className="mt-3 rounded-xl bg-[var(--badge-warn-bg)] px-3 py-3 text-sm text-amber-100">
                            Document relié sans envoi planifié. Usage sur place, en remise manuelle ou sur tablette.
                          </div>
                        ) : (
                          <div className="mt-4 grid gap-2">
                            {assignment.deliveryTimings.map((timing) => {
                              const deliveryDate = getDeliveryDate(timing, session.date);
                              return (
                                <div
                                  key={`${document.id}-${timing}`}
                                  className="flex flex-col gap-3 rounded-xl bg-[#111827] px-3 py-3 md:flex-row md:items-center md:justify-between"
                                >
                                  <div>
                                    <p className="font-medium text-[var(--tx-1)]">{DOCUMENT_DELIVERY_LABELS[timing]}</p>
                                    <p className="text-sm text-[var(--tx-2)]">
                                      {deliveryDate ? `Date cible : ${formatDateInput(deliveryDate)}` : 'Declenche a la confirmation de l inscription'}
                                    </p>
                                  </div>
                                  {recipientEmails.length > 0 && (
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void queueDocumentDeliveryMail({
                                            document,
                                            program,
                                            session,
                                            recipients: recipientEmails,
                                            stage: assignment.stage,
                                            timing,
                                            recipientCount: recipientEmails.length })
                                        }
                                        className="inline-flex items-center gap-2 rounded-md border border-emerald-500/20 bg-[var(--badge-ok-bg)] px-3 py-2 text-sm text-emerald-100 hover:bg-[var(--badge-ok-bg)]"
                                      >
                                        <Mail className="h-4 w-4" />
                                        File serveur
                                      </button>
                                      <a
                                        href={buildMailtoLink(document, program, session, recipientEmails, templatesDraft)}
                                        className="inline-flex items-center gap-2 rounded-md border border-amber-500/20 bg-[var(--badge-warn-bg)] px-3 py-2 text-sm text-amber-100 hover:bg-[var(--badge-warn-bg)]"
                                      >
                                        <Mail className="h-4 w-4" />
                                        Preparer le mail
                                      </a>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                        ))}

                        {dayOfSendDocuments.map(({ document, sourceLabel }) => (
                          <div
                            key={`${session.id}-${document.id}-day-of-send`}
                            className="rounded-xl border border-emerald-500/16 bg-[var(--bg-surface)] p-4 shadow-sm"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="font-semibold text-[var(--tx-1)]">{document.title}</p>
                                <p className="mt-1 text-sm text-[var(--tx-2)]">
                                  {DOCUMENT_CATEGORY_LABELS[document.category]} · {document.description}
                                </p>
                                <p className="mt-2 text-xs font-medium uppercase tracking-[0.18em] text-emerald-300">
                                  {sourceLabel}
                                </p>
                              </div>
                              {recipientEmails.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void queueDocumentDeliveryMail({
                                        document,
                                        program,
                                        session,
                                        recipients: recipientEmails,
                                        stage: 'day_of_training',
                                        recipientCount: recipientEmails.length })
                                    }
                                    className="inline-flex items-center gap-2 rounded-md border border-emerald-500/20 bg-[var(--badge-ok-bg)] px-3 py-2 text-sm text-emerald-100 hover:bg-[var(--badge-ok-bg)]"
                                  >
                                    <Mail className="h-4 w-4" />
                                    File serveur
                                  </button>
                                  <a
                                    href={buildMailtoLink(document, program, session, recipientEmails, templatesDraft)}
                                    className="inline-flex items-center gap-2 rounded-md border border-emerald-500/20 bg-[var(--badge-ok-bg)] px-3 py-2 text-sm text-emerald-100 hover:bg-[var(--badge-ok-bg)]"
                                  >
                                    <Mail className="h-4 w-4" />
                                    Preparer le mail
                                  </a>
                                </div>
                              )}
                            </div>

                            <div className="mt-3 rounded-xl bg-[var(--badge-ok-bg)] px-3 py-3 text-sm text-emerald-100">
                              {document.systemKind === 'attendance_certificate'
                                ? "Envoi prevu le jour J a 17h00 apres generation de l'attestation."
                                : 'Envoi prévu le jour J depuis le workflow documentaire.'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              );
            }) : (
              <p className="rounded-lg border border-dashed border-[var(--bd-hi)] bg-white/[0.03] px-4 py-6 text-sm text-white/52">
                Aucune session a venir n est encore disponible pour afficher le planning documentaire.
              </p>
            )}
          </div>
        </section>
      )}
      {activeTab === 'generated' && canManageTemplates && (
      <section className="mt-8 grid gap-8 xl:grid-cols-[1fr_1fr]">
          <form id="admin-settings" onSubmit={handleTemplatesSubmit} className="zone-panel zone-panel-cyan admin-theme-shell">
            <div className="flex items-center gap-3">
              <FileText className="h-6 w-6 text-cyan-300" />
              <div>
                <h2 className="text-2xl font-bold text-[var(--tx-1)]">Parametres des documents generes</h2>
                <p className="mt-1 text-sm text-white/84">
                  Ces reglages pilotent les PDF generes automatiquement apres le Jour J : attestation, feuille d emargement
                  et pages du dossier candidat comme le FIAP, l autorisation d image et le bilan CNT.
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-4">
              <div className="rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <p className="text-sm font-semibold text-[var(--tx-1)]">Identité du centre et signataire</p>
                <p className="mt-2 text-sm text-[var(--tx-1)]">
                  Ces informations sont injectees au moment de creer les PDF. Elles servent ensuite selon le document
                  choisi dans la liste deroulante ci-dessous.
                </p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Field
                    label="Nom du signataire"
                    value={templatesDraft.signatoryName}
                    onChange={(value) =>
                      setTemplatesDraft((current) => ({ ...current, signatoryName: value }))
                    }
                  />
                  <Field
                    label="Fonction du signataire"
                    value={templatesDraft.signatoryTitle}
                    onChange={(value) =>
                      setTemplatesDraft((current) => ({ ...current, signatoryTitle: value }))
                    }
                  />
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-3">
                  <ImageAssetField
                    label="En-tête du centre"
                    value={templatesDraft.centerSignatureDataUrl}
                    helperText="PNG ou JPG inferieur a 1,5 Mo recommande. Ce visuel sert de bandeau en tete des documents generes."
                    onSelect={(file) => {
                      void updateTemplateAsset('centerSignatureDataUrl', file);
                    }}
                    onClear={() => clearTemplateAsset('centerSignatureDataUrl')}
                  />
                  <ImageAssetField
                    label="Signature du signataire"
                    value={templatesDraft.signatorySignatureDataUrl}
                    helperText="Signature manuscrite du signataire. Elle peut etre affichee ou non selon le document choisi."
                    onSelect={(file) => {
                      void updateTemplateAsset('signatorySignatureDataUrl', file);
                    }}
                    onClear={() => clearTemplateAsset('signatorySignatureDataUrl')}
                  />
                  <ImageAssetField
                    label="Tampon du centre"
                    value={templatesDraft.centerStampDataUrl}
                    helperText="Ce visuel peut etre injecte selon le document choisi."
                    onSelect={(file) => {
                      void updateTemplateAsset('centerStampDataUrl', file);
                    }}
                    onClear={() => clearTemplateAsset('centerStampDataUrl')}
                  />
                </div>
              </div>

              <div className="rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <SelectField
                  label="Document a paramétrer"
                  value={selectedGeneratedDocumentKind}
                  onChange={(value) =>
                    setSelectedGeneratedDocumentKind(value as GeneratedDocumentAppearanceKind)
                  }
                  options={generatedDocumentOptions}
                />
                <div className="mt-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-3 text-sm text-[var(--tx-2)]">
                  <p className="font-semibold text-[var(--tx-1)]">{selectedGeneratedDocumentMeta.title}</p>
                  <p className="mt-2">{selectedGeneratedDocumentMeta.description}</p>
                  <p className="mt-2">{selectedGeneratedDocumentMeta.usageNote}</p>
                  <p className="mt-2">
                    Le logo utilise ici est celui defini dans <span className="font-medium text-[var(--tx-1)]">Contenu du site &gt; Logo &amp; marque</span>.
                  </p>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {generatedDocumentAppearanceOptions.map(([typedKey, label]) => {
                    const isActive = selectedGeneratedDocumentSettings[typedKey];

                    return (
                      <button
                        key={typedKey}
                        type="button"
                        onClick={() => updateGeneratedDocumentSetting(typedKey, !isActive)}
                        className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${
                          isActive
                            ? 'border-cyan-500/70 bg-cyan-500 text-cyan-950 shadow-sm shadow-cyan-500/20'
                            : 'border-[var(--bd)] bg-white/[0.02] text-[var(--tx-2)] hover:border-cyan-400/35 hover:text-[var(--tx-1)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span>{label}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${
                              isActive
                                ? 'bg-slate-950/12 text-slate-950'
                                : 'bg-white/8 text-[var(--tx-2)]'
                            }`}
                          >
                            {isActive ? 'Oui' : 'Non'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-raised)] p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Aperçu avant génération</p>
                      <p className="mt-1 text-sm text-[var(--tx-2)]">
                        Cette maquette résume les éléments qui seront injectés automatiquement dans le PDF choisi.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]">
                        {selectedGeneratedDocumentEnabledFeatures.length} élément(s) actif(s)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void handleOpenGeneratedDocumentPreview();
                        }}
                        className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/12 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/18"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {isGeneratedPreviewLoading ? 'Préparation...' : 'Aperçu PDF réel'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 rounded-[1.4rem] border border-[var(--bd)] bg-white px-5 py-5 text-slate-900 shadow-[0_18px_36px_rgba(15,23,42,0.10)]">
                    {selectedGeneratedDocumentSettings.includeCenterHeader ? (
                      templatesDraft.centerSignatureDataUrl ? (
                        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                          <img
                            src={templatesDraft.centerSignatureDataUrl}
                            alt="En-tête du centre"
                            className="h-24 w-full object-contain bg-white"
                          />
                        </div>
                      ) : (
                        <div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700">
                          En-tête du centre
                        </div>
                      )
                    ) : null}

                    <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
                      <div className="max-w-xl">
                        {selectedGeneratedDocumentSettings.includeDocumentTitle ? (
                          <p className="text-2xl font-bold text-slate-950">{selectedGeneratedDocumentMeta.title}</p>
                        ) : (
                          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
                            Titre masqué
                          </p>
                        )}
                        <p className="mt-3 text-sm leading-6 text-slate-600">
                          {selectedGeneratedDocumentMeta.description}
                        </p>
                      </div>

                      {selectedGeneratedDocumentSettings.includeCenterLogo ? (
                        templatesDraft.siteMedia.headerLogoUrl ? (
                          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                            <img
                              src={templatesDraft.siteMedia.headerLogoUrl}
                              alt={templatesDraft.siteMedia.headerLogoAlt || 'Logo du centre'}
                              className="h-16 max-w-[10rem] object-contain"
                            />
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
                            Logo du centre
                          </div>
                        )
                      ) : null}
                    </div>

                    <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm leading-6 text-slate-600">
                      {selectedGeneratedDocumentKind === 'session_attendance_sheet' ? (
                        <>
                          <p className="font-semibold text-slate-800">Exemple de rendu attendu</p>
                          <p className="mt-2">
                            Tableau de session avec les colonnes <span className="font-semibold text-slate-800">Nom</span>,{' '}
                            <span className="font-semibold text-slate-800">Prénom</span>,{' '}
                            <span className="font-semibold text-slate-800">Fonction</span> et{' '}
                            <span className="font-semibold text-slate-800">Signature / Absent</span>, suivi du tableau
                            formateurs.
                          </p>
                        </>
                      ) : selectedGeneratedDocumentKind === 'attendance_certificate' ? (
                        <>
                          <p className="font-semibold text-slate-800">Exemple de rendu attendu</p>
                          <p className="mt-2">
                            Attestation individuelle avec identité du candidat, intitulé de formation, date de session et
                            bloc de signature en bas de page.
                          </p>
                        </>
                      ) : selectedGeneratedDocumentKind === 'fiap_end' ? (
                        <>
                          <p className="font-semibold text-slate-800">Exemple de rendu attendu</p>
                          <p className="mt-2">
                            Synthèse FIAP de fin reprenant les objectifs travaillés, leur niveau d’atteinte et le
                            commentaire de fin de session.
                          </p>
                        </>
                      ) : selectedGeneratedDocumentKind === 'image_rights' ? (
                        <>
                          <p className="font-semibold text-slate-800">Exemple de rendu attendu</p>
                          <p className="mt-2">
                            Restitution du choix concernant le droit à l’image, intégrée au dossier candidat avec son
                            habillage documentaire.
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-semibold text-slate-800">Exemple de rendu attendu</p>
                          <p className="mt-2">
                            Tableau CNT avec une ligne par compétence et le niveau retenu pour le candidat.
                          </p>
                        </>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {selectedGeneratedDocumentEnabledFeatures.map((label) => (
                        <span
                          key={label}
                          className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-700"
                        >
                          {label}
                        </span>
                      ))}
                      {selectedGeneratedDocumentEnabledFeatures.length === 0 ? (
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-500">
                          Aucun habillage additionnel
                        </span>
                      ) : null}
                    </div>

                    {(selectedGeneratedDocumentSettings.includeSignatory ||
                      selectedGeneratedDocumentSettings.includeSignatorySignature ||
                      selectedGeneratedDocumentSettings.includeCenterStamp) && (
                      <div className="mt-8 grid gap-4 md:grid-cols-3">
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Signataire</p>
                          <p className="mt-2 text-sm font-semibold text-slate-800">
                            {selectedGeneratedDocumentSettings.includeSignatory
                              ? templatesDraft.signatoryName || 'Nom du signataire'
                              : 'Masqué'}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {selectedGeneratedDocumentSettings.includeSignatory
                              ? templatesDraft.signatoryTitle || 'Fonction du signataire'
                              : 'Aucune fonction affichée'}
                          </p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm font-semibold text-slate-600">
                          {selectedGeneratedDocumentSettings.includeSignatorySignature ? (
                            templatesDraft.signatorySignatureDataUrl ? (
                              <img
                                src={templatesDraft.signatorySignatureDataUrl}
                                alt="Signature du signataire"
                                className="h-20 w-full object-contain"
                              />
                            ) : (
                              'Signature du signataire'
                            )
                          ) : (
                            'Signature masquée'
                          )}
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm font-semibold text-slate-600">
                          {selectedGeneratedDocumentSettings.includeCenterStamp ? (
                            templatesDraft.centerStampDataUrl ? (
                              <img
                                src={templatesDraft.centerStampDataUrl}
                                alt="Tampon du centre"
                                className="h-20 w-full object-contain"
                              />
                            ) : (
                              'Tampon du centre'
                            )
                          ) : (
                            'Tampon masqué'
                          )}
                        </div>
                      </div>
                    )}

                    {generatedPreviewError ? (
                      <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                        {generatedPreviewError}
                      </div>
                    ) : null}

                    {generatedPreviewUrl ? (
                      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
                        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-900">Aperçu PDF serveur</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {selectedGeneratedDocumentKind === 'session_attendance_sheet'
                                ? "La feuille d'émargement est générée avec des données de démonstration."
                                : selectedGeneratedDocumentKind === 'attendance_certificate'
                                  ? "L'attestation est générée avec un candidat de démonstration."
                                  : 'Le dossier candidat réel est généré avec une page de démonstration pour ce type de document.'}
                            </p>
                          </div>
                          <a
                            href={generatedPreviewUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Ouvrir
                          </a>
                        </div>
                        <iframe
                          title={`Aperçu PDF ${selectedGeneratedDocumentKind}`}
                          src={generatedPreviewUrl}
                          className="h-[38rem] w-full bg-white"
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="rounded-[1.3rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-4 shadow-sm">
                <p className="text-sm font-semibold text-[var(--tx-1)]">Textes systeme relies aux documents generes</p>
                <p className="mt-2 text-sm text-[var(--tx-2)]">
                  {`Les champs ci-dessous ne servent pas tous au meme document. L attestation utilise un texte complet. La feuille d emargement utilise surtout une introduction courte. Le FIAP, le document image et le CNT sont, eux, alimentes automatiquement depuis le parcours ${
                    isSoireesSite ? 'participant' : 'Jour J'
                  } et la fiche ${isSoireesSite ? 'conférence' : 'formation'}.`}
                </p>
                <div className="mt-4 grid gap-4">
                  <TextareaField
                    label={isSoireesSite ? 'Texte modele - attestation de participation' : 'Texte modele - attestation de formation'}
                    value={templatesDraft.attendanceCertificate}
                    onChange={(value) =>
                      setTemplatesDraft((current) => ({ ...current, attendanceCertificate: value }))
                    }
                    rows={5}
                    helperText={`Corps du document attestation. Les variables comme {{candidate_full_name}}, {{formation_title}} ou {{session_date}} seront remplacees automatiquement.`}
                  />
                  <TextareaField
                    label="Texte d introduction - feuille d emargement"
                    value={templatesDraft.attendanceSheetTemplate}
                    onChange={(value) =>
                      setTemplatesDraft((current) => ({ ...current, attendanceSheetTemplate: value }))
                    }
                    rows={4}
                    helperText="Court texte affiche au-dessus du tableau d emargement si vous souhaitez ajouter une mention de session, une consigne ou un rappel."
                  />
                </div>

                <div className="mt-4 rounded-xl border border-[var(--bd)] bg-white/[0.03] p-4 text-sm text-[var(--tx-2)]">
                  <p className="font-semibold text-[var(--tx-1)]">Variables utiles dans les textes systeme</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {TEMPLATE_TOKENS.map((token) => (
                      <span key={token} className="rounded-full bg-cyan-500/12 px-3 py-1 text-xs font-medium text-[var(--accent)]">
                        {token}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 font-semibold text-[var(--tx-1)] transition hover:bg-cyan-400"
            >
              <Save className="h-4 w-4" />
              Enregistrer les parametres
            </button>
          </form>
      </section>
      )}

      {activeTab === 'exports' && (
      <section className="zone-panel zone-panel-slate mt-8">
        <h2 className="text-2xl font-bold text-[var(--tx-1)]">Exports</h2>
        <div className="mt-6 grid gap-3 md:grid-cols-1">
          <button
            type="button"
            onClick={exportRegistrations}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd)] bg-white/[0.04] px-4 py-3 text-sm text-[var(--tx-1)] transition hover:border-cyan-400/40 hover:text-[var(--accent)]"
          >
            <Download className="h-4 w-4" />
            Exporter les inscriptions
          </button>
        </div>
      </section>
      )}
    </section>
  );
}

function FlyerCanvasPreview({
  header,
  mode,
  theme,
  headline,
  speakers,
  body,
  dateLabel,
  location,
  topics,
  illustrationUrl,
}: {
  header: string;
  mode: 'canvas' | 'upload';
  theme: FlyerCanvasThemeId;
  headline: string;
  speakers: string;
  body: string;
  dateLabel: string;
  location: string;
  topics: string;
  illustrationUrl: string;
}) {
  const posterUrl = useMemo(
    () =>
      buildFlyerPosterDataUrl(
        {
          header,
          mode,
          theme,
          headline,
          speakers,
          body,
          dateLabel,
          location,
          topics: topics
            .split('\n')
            .map((item) => item.trim())
            .filter(Boolean),
        },
        {
          illustrationUrl,
        }
      ),
    [body, dateLabel, header, headline, illustrationUrl, location, mode, speakers, theme, topics]
  );

  return (
    <div className="rounded-[1.8rem] border border-[var(--bd)] bg-[linear-gradient(160deg,rgba(35,26,14,0.96),rgba(93,55,18,0.94)_42%,rgba(18,20,31,0.98))] p-4 shadow-[0_24px_60px_rgba(10,10,18,0.34)]">
      <div className="mx-auto w-full max-w-[25rem]">
        <img
          src={posterUrl}
          alt={headline.trim() || 'Aperçu du flyer conférence'}
          className="block w-full rounded-[1.6rem] border border-white/10 shadow-[0_22px_54px_rgba(0,0,0,0.28)]"
        />
        <p className="mt-3 text-center text-xs leading-5 text-[var(--tx-3)]">
          Aperçu fidèle du flyer final, avec les mêmes proportions, zones et tailles typographiques.
        </p>
      </div>
    </div>
  );
}
