import { portalRequest } from '../../../lib/trainerDocumentsApi';
import { Dispatch, ReactNode, SetStateAction, useEffect, useId, useMemo, useState } from 'react';
import { differenceInDays, differenceInMonths } from 'date-fns';
import {
  BarChart3,
  BookOpen,
  Check,
  Clock3,
  Download,
  EyeOff,
  Link2,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import ProgramTags from '../../../components/ProgramTags';
import { QUALIOPI_CRITERIA, QUALIOPI_EVIDENCE_PRESET_TEMPLATES, QUALIOPI_INDICATORS_BY_CRITERION } from '../../../data/qualiopi';
import {
  createServerQualiopiAuditCampaign,
  downloadServerQualiopiAuditPackZip,
  fetchServerQualiopiAuditCampaigns,
  generateServerAdminAiInsights,
  generateServerQualiopiCandidateActions,
  fetchServerQualiopiCandidateActionsState,
  saveServerQualiopiCandidateActionsState,
  uploadServerAdminDocumentSource,
} from '../../../lib/api';
import { escapeHtml, openAiInsightsReportWindow } from '../../../lib/printDocuments';
import { buildQualiopiSuggestionsAiReportInput, mergeQualiopiAiReport } from '../../../lib/qualiopiAiReports';
import { generateQualiopiSuggestionsAiReport } from '../../../lib/qualiopiAiSuggestionsAction';
import { filterApplicableQualiopiIndicators, getActiveQualiopiScopes } from '../../../lib/qualiopiScope';
import { getSiteVariantConfig } from '../../../lib/siteVariant';
import { downloadCsvFile, downloadTextFile } from '../../../lib/storage';
import { applyCertainRnqMigration, buildRnqMigrationProposals, parseRnqReferenceImport, RnqMigrationProposal, RnqReferenceImport } from '../../../lib/rnqReferenceUpdate';
import {
  AiInsightsReport,
  ACTIVITY_LOG_ACTION_LABELS,
  ActivityLog,
  AdminTemplates,
  CandidateImprovementAction,
  CandidateImprovementActionsState,
  CandidateImprovementActionStatus,
  CandidateImprovementFeedbackEntry,
  CANDIDATE_IMPROVEMENT_ACTION_STATUS_LABELS,
  CheckInRecord,
  QUALIOPI_AUDIT_WORKFLOW_LABELS,
  QUALIOPI_EVIDENCE_STATUS_LABELS,
  QUALIOPI_SCOPE_LABELS,
  QualiopiAuditCampaign,
  QualiopiAuditWorkflowStatus,
  QualiopiCriterion,
  QualiopiEvidenceAttachment,
  QualiopiEvidenceItem,
  QualiopiEvidenceStatus,
  QualiopiIndicator,
  QualiopiEvidenceSuggestion,
  QualiopiQualityActionSuggestion,
  QualiopiSuggestionPriority,
  TrainingProgram } from '../../../types';
import { AdminSectionTabs, Field, SelectField, TextareaField, WorkspaceHeader } from '../AdminShared';
import { createDraftId } from '../adminPageUtils';
import { AdminView, FeedbackState } from '../adminTypes';

const QUALIOPI_STATUS_OPTIONS: Array<{ value: QualiopiEvidenceStatus; label: string }> = [
  { value: 'missing', label: QUALIOPI_EVIDENCE_STATUS_LABELS.missing },
  { value: 'in_progress', label: QUALIOPI_EVIDENCE_STATUS_LABELS.in_progress },
  { value: 'ready', label: QUALIOPI_EVIDENCE_STATUS_LABELS.ready },
  { value: 'to_review', label: QUALIOPI_EVIDENCE_STATUS_LABELS.to_review },
];

const QUALIOPI_STATUS_STYLES: Record<QualiopiEvidenceStatus, string> = {
  missing: 'bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)] ring-[var(--badge-err-bd)]',
  in_progress: 'badge-warn ring-[var(--badge-warn-bd)]',
  ready: 'badge-ok ring-[var(--badge-ok-bd)]',
  to_review: 'bg-[var(--badge-info-bg)] text-[var(--accent)] ring-[var(--badge-info-bd)]',
};

const QUALIOPI_AUDIT_WORKFLOW_OPTIONS: Array<{ value: QualiopiAuditWorkflowStatus; label: string }> = [
  { value: 'draft', label: QUALIOPI_AUDIT_WORKFLOW_LABELS.draft },
  { value: 'to_verify', label: QUALIOPI_AUDIT_WORKFLOW_LABELS.to_verify },
  { value: 'validated', label: QUALIOPI_AUDIT_WORKFLOW_LABELS.validated },
  { value: 'archived', label: QUALIOPI_AUDIT_WORKFLOW_LABELS.archived },
];

const QUALIOPI_AUDIT_WORKFLOW_STYLES: Record<QualiopiAuditWorkflowStatus, string> = {
  draft: 'bg-[var(--bg-raised)] text-[var(--tx-2)] ring-slate-200',
  to_verify: 'badge-warn ring-[var(--badge-warn-bd)]',
  validated: 'badge-ok ring-[var(--badge-ok-bd)]',
  archived: 'bg-[var(--badge-info-bg)] text-[var(--accent)] ring-[var(--badge-info-bd)]',
};

const QUALIOPI_SUGGESTION_CONFIDENCE_LABELS: Record<QualiopiEvidenceSuggestion['confidence'], string> = {
  high: 'Confiance élevée',
  medium: 'Confiance moyenne',
};

const QUALIOPI_SUGGESTION_CONFIDENCE_STYLES: Record<QualiopiEvidenceSuggestion['confidence'], string> = {
  high: 'badge-ok ring-[var(--badge-ok-bd)]',
  medium: 'badge-warn ring-[var(--badge-warn-bd)]',
};

const QUALIOPI_ACTION_PRIORITY_LABELS: Record<QualiopiSuggestionPriority, string> = {
  critical: 'Priorité critique',
  high: 'Priorité haute',
  medium: 'Priorité modérée',
  low: 'Priorité basse',
};

const QUALIOPI_ACTION_PRIORITY_STYLES: Record<QualiopiSuggestionPriority, string> = {
  critical: 'bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)] ring-[var(--badge-err-bd)]',
  high: 'badge-warn ring-[var(--badge-warn-bd)]',
  medium: 'bg-[var(--badge-info-bg)] text-[var(--accent)] ring-[var(--badge-info-bd)]',
  low: 'bg-[var(--bg-raised)] text-[var(--tx-2)] ring-slate-200',
};

const CANDIDATE_ACTION_STATUS_STYLES: Record<CandidateImprovementActionStatus, string> = {
  not_feasible: 'bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)] ring-[var(--badge-err-bd)]',
  in_progress: 'bg-[var(--badge-warn-bg)] text-[var(--badge-warn-tx)] ring-[var(--badge-warn-bd)]',
  done: 'bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)] ring-[var(--badge-ok-bd)]',
};

const EMPTY_CANDIDATE_IMPROVEMENT_ACTIONS_STATE: CandidateImprovementActionsState = {
  items: [],
  keyThemes: [],
  sourceVerbatimCount: 0,
};

const AI_BUTTON_GRADIENT =
  'linear-gradient(135deg, rgba(99, 102, 241, 0.96), rgba(6, 182, 212, 0.94), rgba(236, 72, 153, 0.92))';

function AiActionButton({
  label,
  icon,
  onClick,
  disabled = false,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <span
      className={`inline-flex rounded-[1rem] p-[1px] shadow-[0_16px_38px_rgba(79,70,229,0.2)] ${
        disabled ? 'opacity-60' : ''
      }`}
      style={{ background: AI_BUTTON_GRADIENT }}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="inline-flex items-center gap-2 rounded-[calc(1rem-1px)] bg-[var(--card-bg)]/95 px-4 py-2.5 text-sm font-semibold text-[var(--tx-1)] transition hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed"
      >
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[linear-gradient(135deg,rgba(99,102,241,0.18),rgba(236,72,153,0.2))] text-[var(--tx-1)]">
          {icon}
        </span>
        {label}
      </button>
    </span>
  );
}

function getQualiopiDueStatus(item: QualiopiEvidenceItem) {
  if (!item.dueDate) {
    return {
      label: 'Sans rappel',
      className: 'bg-[var(--bg-raised)] text-[var(--tx-2)] ring-1 ring-inset ring-slate-200' };
  }

  const dueDate = new Date(`${item.dueDate}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (Number.isNaN(dueDate.getTime())) {
    return {
      label: 'Date invalide',
      className: 'bg-[var(--bg-raised)] text-[var(--tx-2)] ring-1 ring-inset ring-slate-200' };
  }

  if (dueDate < today) {
    return {
      label: 'Rappel dépassé',
      className: 'bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)] ring-1 ring-inset ring-[var(--badge-err-bd)]' };
  }

  const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) {
    return {
      label: 'Rappel à 30 jours',
      className: 'badge-warn ring-1 ring-inset ring-[var(--badge-warn-bd)]' };
  }

  return {
    label: 'Rappel planifié',
    className: 'badge-ok ring-1 ring-inset ring-[var(--badge-ok-bd)]' };
}

function getQualiopiApplicabilityLabel(applicability: 'common' | 'certifying_only' | 'cfa_only') {
  if (applicability === 'certifying_only') {
    return 'Certification uniquement';
  }

  if (applicability === 'cfa_only') {
    return 'CFA uniquement';
  }

  return 'Commun';
}

function hasQualiopiAttachment(item: QualiopiEvidenceItem) {
  return (
    getQualiopiAttachmentItems(item).length > 0 ||
    Boolean(item.externalLinkUrl && item.externalLinkUrl.trim())
  );
}

function hasQualiopiValidatedEvidence(item: QualiopiEvidenceItem) {
  return (
    item.auditWorkflowStatus === 'validated' &&
    (hasQualiopiAttachment(item) || item.expectedEvidence.trim().length > 0)
  );
}

function getQualiopiAttachmentItems(item: QualiopiEvidenceItem): QualiopiEvidenceAttachment[] {
  if (Array.isArray(item.attachmentItems) && item.attachmentItems.length > 0) {
    return item.attachmentItems.filter((attachment) => typeof attachment.url === 'string' && attachment.url.trim().length > 0);
  }

  if (item.attachmentUrl) {
    return [
      {
        assetId: item.attachmentAssetId,
        url: item.attachmentUrl,
        fileName: item.attachmentFileName || 'piece-jointe',
        mimeType: item.attachmentMimeType,
        sizeBytes: item.attachmentSizeBytes,
      },
    ];
  }

  return [];
}

function getQualiopiPrimaryAttachment(item: QualiopiEvidenceItem): QualiopiEvidenceAttachment | null {
  return getQualiopiAttachmentItems(item)[0] ?? null;
}

function extractActivityLogStrings(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
}

function isQualiopiItemDueInDays(item: QualiopiEvidenceItem, days: number) {
  if (!item.dueDate) {
    return false;
  }

  const dueDate = new Date(`${item.dueDate}T00:00:00`);
  if (Number.isNaN(dueDate.getTime())) {
    return false;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= days;
}

function isQualiopiItemOverdue(item: QualiopiEvidenceItem) {
  if (!item.dueDate) {
    return false;
  }

  const dueDate = new Date(`${item.dueDate}T00:00:00`);
  if (Number.isNaN(dueDate.getTime())) {
    return false;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return dueDate < today;
}

function formatQualiopiUpdatedAtLabel(value: string | undefined) {
  if (!value?.trim()) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleDateString('fr-FR');
}

function getQualiopiRenewalStatus(item: QualiopiEvidenceItem) {
  if (!item.expectedRenewalMonths || !item.updatedAt?.trim()) {
    return 'not_applicable' as const;
  }

  const updatedAt = new Date(item.updatedAt);
  if (Number.isNaN(updatedAt.getTime())) {
    return 'not_applicable' as const;
  }

  const ageMonths = differenceInMonths(new Date(), updatedAt);

  if (ageMonths > item.expectedRenewalMonths) {
    return 'expired' as const;
  }

  if (ageMonths > item.expectedRenewalMonths * 0.8) {
    return 'warning' as const;
  }

  return 'fresh' as const;
}

function computeEvidenceQualityScore(item: QualiopiEvidenceItem) {
  let score = 0;

  if (item.status === 'ready' || item.status === 'to_review') {
    score += 20;
  } else if (item.status === 'in_progress') {
    score += 10;
  }

  if (getQualiopiAttachmentItems(item).length > 0) {
    score += 25;
  }

  if (item.externalLinkUrl?.trim()) {
    score += 10;
  }

  if (item.auditWorkflowStatus === 'validated') {
    score += 20;
  } else if (item.auditWorkflowStatus === 'to_verify') {
    score += 10;
  }

  if (item.owner.trim()) {
    score += 5;
  }

  if (item.ownerEmail?.trim()) {
    score += 5;
  }

  if (item.auditCampaign?.trim()) {
    score += 5;
  }

  if (item.dueDate?.trim()) {
    if (isQualiopiItemOverdue(item)) {
      score -= 15;
    } else {
      score += 10;
    }
  }

  const renewalStatus = getQualiopiRenewalStatus(item);
  if (renewalStatus === 'expired') {
    score -= 20;
  } else if (renewalStatus === 'warning') {
    score -= 8;
  }

  return Math.max(0, Math.min(100, score));
}

function buildCandidateImprovementActionMatchKey(action: Pick<CandidateImprovementAction, 'title'>) {
  return action.title.trim().toLocaleLowerCase('fr').replace(/\s+/g, ' ');
}

function mergeCandidateImprovementActions(
  existingItems: CandidateImprovementAction[],
  generatedItems: CandidateImprovementAction[]
) {
  const existingByKey = new Map(existingItems.map((item) => [buildCandidateImprovementActionMatchKey(item), item]));
  const matchedKeys = new Set<string>();
  const mergedGeneratedItems = generatedItems.map((item) => {
    const key = buildCandidateImprovementActionMatchKey(item);
    const existingItem = existingByKey.get(key);
    matchedKeys.add(key);

    if (!existingItem) {
      return item;
    }

    return {
      ...item,
      id: existingItem.id,
      status: existingItem.status,
      createdAt: existingItem.createdAt,
      updatedAt: new Date().toISOString(),
    };
  });

  const untouchedItems = existingItems.filter((item) => !matchedKeys.has(buildCandidateImprovementActionMatchKey(item)));
  return [...mergedGeneratedItems, ...untouchedItems];
}

function ProgressRing({
  percent,
  label,
  helper,
}: {
  percent: number;
  label: string;
  helper: string;
}) {
  const gradientId = useId();
  const clampedPercent = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clampedPercent / 100) * circumference;
  const gradientStartHue = Math.max(0, Math.round(8 + clampedPercent * 0.9));
  const gradientEndHue = Math.min(165, gradientStartHue + 42);
  const centerTint = `hsla(${gradientEndHue}, 72%, 82%, 0.18)`;

  return (
    <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-4">
      <div className="flex flex-col items-center text-center">
        <div className="relative h-20 w-20 shrink-0">
          <svg viewBox="0 0 72 72" className="h-20 w-20 -rotate-90">
            <defs>
              <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={`hsl(${gradientStartHue} 80% 58%)`} />
                <stop offset="100%" stopColor={`hsl(${gradientEndHue} 76% 48%)`} />
              </linearGradient>
            </defs>
            <circle cx="36" cy="36" r={radius} fill="none" stroke="rgba(148,163,184,0.26)" strokeWidth="6" />
            <circle
              cx="36"
              cy="36"
              r={radius}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              className="transition-all"
            />
          </svg>
          <div
            className="pointer-events-none absolute inset-[14px] flex items-center justify-center rounded-full border border-[var(--bd)] text-sm font-bold text-[var(--tx-1)]"
            style={{ background: centerTint }}
          >
            <span>{clampedPercent}%</span>
          </div>
        </div>
        <div className="mt-3 min-w-0 w-full">
          <p className="break-words text-[13px] font-semibold leading-5 text-[var(--tx-1)]">{label}</p>
          <p className="mt-1 break-words text-[11px] leading-5 text-[var(--tx-3)]">{helper}</p>
        </div>
      </div>
    </div>
  );
}

interface ScopeSummary {
  value: string;
  label: string;
  count: number;
}

interface EvidenceSummary {
  value: QualiopiEvidenceStatus;
  label: string;
  count: number;
}

interface AnnualSatisfactionSummary {
  year: string;
  eligibleCount: number;
  responseCount: number;
  responseRate: number | null;
  overallAnsweredCount: number;
  positiveCount: number;
  positiveRate: number | null;
  averageOverallScore: number | null;
  overallMaxScore: number;
  averageContentScore: number | null;
  averageAnimationScore: number | null;
  averageTransferScore: number | null;
  commentsCount: number;
  sessionCount: number;
  programCount: number;
}

interface AdminQualiopiSectionProps {
  canManagePrograms: boolean;
  adminView: AdminView;
  existingPrograms: TrainingProgram[];
  checkIns: CheckInRecord[];
  annualSatisfactionSummaries: AnnualSatisfactionSummary[];
  qualiopiDraftItems: QualiopiEvidenceItem[];
  setQualiopiDraftItems: Dispatch<SetStateAction<QualiopiEvidenceItem[]>>;
  visibleQualiopiAutoSuggestions: QualiopiEvidenceSuggestion[];
  visibleQualityActionSuggestions: QualiopiQualityActionSuggestion[];
  qualiopiScopeSummaries: ScopeSummary[];
  qualiopiEvidenceStats: EvidenceSummary[];
  recentActivityLogs: ActivityLog[];
  templatesDraft: AdminTemplates;
  setFeedback: (feedback: FeedbackState | null) => void;
  exportQualiopiEvidence: () => void;
  persistQualiopiDraftItems: () => void;
  beginEditProgram: (program: TrainingProgram) => void;
  openDocumentSource: (documentId: string) => void;
  openSiteResultsContent: () => void;
  openQualiopiSuggestionAuditPack: () => void;
  validateAllQualiopiSuggestions: () => void;
  pendingQualiopiSuggestionKeys: string[];
  openQualiopiSuggestionAuditPreview: (suggestion: QualiopiEvidenceSuggestion) => void;
  exportQualiopiSuggestionDraft: (suggestion: QualiopiEvidenceSuggestion) => void;
  validateQualiopiSuggestion: (suggestion: QualiopiEvidenceSuggestion) => Promise<void>;
  setHiddenQualiopiSuggestionKeys: Dispatch<SetStateAction<string[]>>;
  openQualityActionAuditPack: () => void;
  validateAllQualityActionSuggestions: () => void;
  pendingQualityActionKeys: string[];
  openQualityActionAuditPreview: (suggestion: QualiopiQualityActionSuggestion) => void;
  exportQualityActionDraft: (suggestion: QualiopiQualityActionSuggestion) => void;
  validateQualityActionSuggestion: (suggestion: QualiopiQualityActionSuggestion) => Promise<void>;
  setHiddenQualityActionKeys: Dispatch<SetStateAction<string[]>>;
  addQualiopiDraftItem: (criterionId: QualiopiEvidenceItem['criterionId']) => void;
  addQualiopiDraftItemFromTemplate: (
    input: Pick<QualiopiEvidenceItem, 'criterionId' | 'indicatorId' | 'title' | 'expectedEvidence' | 'owner' | 'reminderNote'> & {
      dueDate?: string;
    }
  ) => void;
  addMissingQualiopiDraftItemsFromTemplates: (
    inputs: Array<
      Pick<QualiopiEvidenceItem, 'criterionId' | 'indicatorId' | 'title' | 'expectedEvidence' | 'owner' | 'reminderNote'> & {
        dueDate?: string;
      }
    >
  ) => void;
  removeQualiopiDraftItem: (itemId: string) => void;
  updateQualiopiDraftItem: <Key extends keyof QualiopiEvidenceItem>(
    itemId: string,
    field: Key,
    value: QualiopiEvidenceItem[Key]
  ) => void;
  qualiopiIndicatorById: Map<string, QualiopiIndicator>;
  qualiopiCriterionById: Map<string, QualiopiCriterion>;
}

export default function AdminQualiopiSection({
  canManagePrograms,
  adminView,
  existingPrograms,
  checkIns,
  annualSatisfactionSummaries,
  qualiopiDraftItems,
  setQualiopiDraftItems,
  visibleQualiopiAutoSuggestions,
  visibleQualityActionSuggestions,
  qualiopiScopeSummaries,
  qualiopiEvidenceStats,
  recentActivityLogs,
  templatesDraft,
  setFeedback,
  exportQualiopiEvidence,
  persistQualiopiDraftItems,
  beginEditProgram,
  openDocumentSource,
  openSiteResultsContent,
  openQualiopiSuggestionAuditPack,
  validateAllQualiopiSuggestions,
  pendingQualiopiSuggestionKeys,
  openQualiopiSuggestionAuditPreview,
  exportQualiopiSuggestionDraft,
  validateQualiopiSuggestion,
  setHiddenQualiopiSuggestionKeys,
  qualiopiIndicatorById,
  qualiopiCriterionById,
  openQualityActionAuditPack,
  validateAllQualityActionSuggestions,
  pendingQualityActionKeys,
  openQualityActionAuditPreview,
  exportQualityActionDraft,
  validateQualityActionSuggestion,
  setHiddenQualityActionKeys,
  addQualiopiDraftItem,
  addQualiopiDraftItemFromTemplate,
  addMissingQualiopiDraftItemsFromTemplates,
  removeQualiopiDraftItem,
  updateQualiopiDraftItem }: AdminQualiopiSectionProps) {
  const [trainerOptions,setTrainerOptions]=useState<{id:string;full_name:string}[]>([]);
  const [trainerLinkMessage,setTrainerLinkMessage]=useState('');
  const [trainerLinkBusy,setTrainerLinkBusy]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    portalRequest<{trainers:{id:string;full_name:string}[]}>('/admin/qualiopi/trainer-options',controller.signal).then(r=>setTrainerOptions(r.trainers)).catch(()=>{if(!controller.signal.aborted)setTrainerLinkMessage('La liste des formateurs n’a pas pu être chargée.');});
    return()=>controller.abort();
  },[]);
  async function linkTrainer(evidenceId:string,trainerId:string){
    setTrainerLinkBusy(evidenceId);setTrainerLinkMessage('');
    try{await portalRequest('/admin/qualiopi/trainer-evidence/'+encodeURIComponent(evidenceId),undefined,'POST',{trainerId});updateQualiopiDraftItem(evidenceId,'relatedTrainerUserId',trainerId);}
    catch(error){setTrainerLinkMessage((error as Error).message);}finally{setTrainerLinkBusy('');}
  }
  const siteConfig = getSiteVariantConfig();
  const isConferencesSite = siteConfig.variant === 'conferences';
  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'programs'
    | 'suggestions'
    | 'candidateSuggestions'
    | 'actions'
    | 'evidence'
    | 'institutional'
    | 'library'
    | 'preaudit'
    | 'audit'
    | 'reference_update'
  >('overview');
  const [rnqReference, setRnqReference] = useState<RnqReferenceImport | null>(null);
  const [rnqProposals, setRnqProposals] = useState<RnqMigrationProposal[]>([]);
  const [rnqImportError, setRnqImportError] = useState('');
  const [evidenceSearchTerm, setEvidenceSearchTerm] = useState('');
  const [evidenceIndicatorFilter, setEvidenceIndicatorFilter] = useState('');
  const [evidenceStatusFilter, setEvidenceStatusFilter] = useState<'all' | QualiopiEvidenceStatus>('all');
  const [evidenceWorkflowFilter, setEvidenceWorkflowFilter] = useState<'all' | QualiopiAuditWorkflowStatus>('all');
  const [evidenceOwnerFilter, setEvidenceOwnerFilter] = useState<'all' | string>('all');
  const [evidenceRelationFilter, setEvidenceRelationFilter] = useState<'all' | 'linked' | 'transverse'>('all');
  const [evidenceDueFilter, setEvidenceDueFilter] = useState<
    'all' | 'due_30' | 'overdue' | 'with_attachment' | 'without_attachment'
  >('all');
  const [auditSearchTerm, setAuditSearchTerm] = useState('');
  const [auditCriterionFilter, setAuditCriterionFilter] = useState<'all' | string>('all');
  const [auditCampaignFilter, setAuditCampaignFilter] = useState<'all' | string>('all');
  const [auditCompactMode, setAuditCompactMode] = useState(false);
  const [librarySearchTerm, setLibrarySearchTerm] = useState('');
  const [libraryWorkflowFilter, setLibraryWorkflowFilter] = useState<'all' | QualiopiAuditWorkflowStatus>('all');
  const [evidenceCampaignFilter, setEvidenceCampaignFilter] = useState<'all' | string>('all');
  const [libraryCampaignFilter, setLibraryCampaignFilter] = useState<'all' | string>('all');
  const [preAuditCampaignFilter, setPreAuditCampaignFilter] = useState<'all' | string>('all');
  const [selectedEvidenceTemplateId, setSelectedEvidenceTemplateId] = useState<string>(
    QUALIOPI_EVIDENCE_PRESET_TEMPLATES[0]?.id ?? ''
  );
  const [attachmentUploadingItemId, setAttachmentUploadingItemId] = useState<string | null>(null);
  const [suggestionsAiReport, setSuggestionsAiReport] = useState<AiInsightsReport | null>(null);
  const [isGeneratingSuggestionsAiReport, setIsGeneratingSuggestionsAiReport] = useState(false);
  const [qualiopiAuditCampaigns, setQualiopiAuditCampaigns] = useState<QualiopiAuditCampaign[]>([]);
  const [candidateActionsState, setCandidateActionsState] = useState<CandidateImprovementActionsState>(
    EMPTY_CANDIDATE_IMPROVEMENT_ACTIONS_STATE
  );
  const [candidateActionsBaseline, setCandidateActionsBaseline] = useState<CandidateImprovementActionsState>(
    EMPTY_CANDIDATE_IMPROVEMENT_ACTIONS_STATE
  );
  const [isLoadingCandidateActions, setIsLoadingCandidateActions] = useState(true);
  const [isSavingCandidateActions, setIsSavingCandidateActions] = useState(false);
  const [isGeneratingCandidateActions, setIsGeneratingCandidateActions] = useState(false);

  const findRelatedSourceDocument = (item: QualiopiEvidenceItem) => {
    const normalizedTitle = (item.relatedDocumentTitle ?? '').trim().toLocaleLowerCase('fr');
    const attachmentUrls = new Set(getQualiopiAttachmentItems(item).map((attachment) => attachment.url));
    const attachmentAssetIds = new Set(
      getQualiopiAttachmentItems(item)
        .map((attachment) => attachment.assetId)
        .filter((assetId): assetId is string => Boolean(assetId))
    );

    return templatesDraft.documents.find((document) => {
      const sourceFile = document.sourceFile;

      return (
        (normalizedTitle.length > 0 && document.title.trim().toLocaleLowerCase('fr') === normalizedTitle) ||
        Boolean(sourceFile?.url && attachmentUrls.has(sourceFile.url)) ||
        Boolean(sourceFile?.assetId && attachmentAssetIds.has(sourceFile.assetId)) ||
        Boolean(document.externalUrl && attachmentUrls.has(document.externalUrl))
      );
    });
  };

  useEffect(() => {
    let isMounted = true;

    void (async () => {
      const [campaigns, candidateActions] = await Promise.all([
        fetchServerQualiopiAuditCampaigns(),
        fetchServerQualiopiCandidateActionsState(),
      ]);

      if (!isMounted) {
        return;
      }

      if (campaigns) {
        setQualiopiAuditCampaigns(campaigns);
      }

      if (candidateActions) {
        setCandidateActionsState(candidateActions.state);
        setCandidateActionsBaseline(candidateActions.state);
      }

      setIsLoadingCandidateActions(false);
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  const activeQualiopiScopes = useMemo(
    () => getActiveQualiopiScopes(existingPrograms),
    [existingPrograms]
  );

  const applicableIndicatorsByCriterion = useMemo(
    () =>
      QUALIOPI_CRITERIA.reduce((accumulator, criterion) => {
        accumulator[criterion.id] = filterApplicableQualiopiIndicators(
          QUALIOPI_INDICATORS_BY_CRITERION[criterion.id] ?? [],
          activeQualiopiScopes
        );
        return accumulator;
      }, {} as Record<string, QualiopiIndicator[]>),
    [activeQualiopiScopes]
  );

  const applicableIndicatorCatalog = useMemo(
    () => QUALIOPI_CRITERIA.flatMap((criterion) => applicableIndicatorsByCriterion[criterion.id] ?? []),
    [applicableIndicatorsByCriterion]
  );

  const applicableCriterionCatalog = useMemo(
    () => QUALIOPI_CRITERIA.filter((criterion) => (applicableIndicatorsByCriterion[criterion.id] ?? []).length > 0),
    [applicableIndicatorsByCriterion]
  );

  const applicableIndicatorIdSet = useMemo(
    () => new Set(applicableIndicatorCatalog.map((indicator) => indicator.id)),
    [applicableIndicatorCatalog]
  );

  const applicableQualiopiDraftItems = useMemo(
    () => qualiopiDraftItems.filter((item) => applicableIndicatorIdSet.has(item.indicatorId)),
    [applicableIndicatorIdSet, qualiopiDraftItems]
  );

  const applicableIndicatorItemsMap = useMemo(() => {
    const nextMap = new Map<string, QualiopiEvidenceItem[]>();

    applicableQualiopiDraftItems.forEach((item) => {
      const currentItems = nextMap.get(item.indicatorId) ?? [];
      nextMap.set(item.indicatorId, [...currentItems, item]);
    });

    return nextMap;
  }, [applicableQualiopiDraftItems]);

  const globalIndicatorCount = useMemo(() => applicableIndicatorCatalog.length, [applicableIndicatorCatalog]);

  const criterionProgress = useMemo(
    () =>
      applicableCriterionCatalog.map((criterion) => {
        const indicators = applicableIndicatorsByCriterion[criterion.id] ?? [];
        const coverageCount = indicators.filter((indicator) => (applicableIndicatorItemsMap.get(indicator.id) ?? []).length > 0).length;
        const readyCount = indicators.filter((indicator) =>
          (applicableIndicatorItemsMap.get(indicator.id) ?? []).some(
            (item) => (item.status === 'ready' || item.status === 'to_review') && (hasQualiopiAttachment(item) || item.expectedEvidence.trim())
          )
        ).length;

        return {
          criterion,
          indicatorCount: indicators.length,
          coverageCount,
          readyCount,
          coveragePercent: indicators.length > 0 ? (coverageCount / indicators.length) * 100 : 0,
          readyPercent: indicators.length > 0 ? (readyCount / indicators.length) * 100 : 0,
        };
      }),
    [applicableCriterionCatalog, applicableIndicatorItemsMap, applicableIndicatorsByCriterion]
  );

  const globalReadinessPercent = useMemo(() => {
    const readyIndicators = criterionProgress.reduce((total, item) => total + item.readyCount, 0);
    return globalIndicatorCount > 0 ? (readyIndicators / globalIndicatorCount) * 100 : 0;
  }, [criterionProgress, globalIndicatorCount]);

  const dueSoonItems = useMemo(
    () =>
      applicableQualiopiDraftItems
        .filter((item) => isQualiopiItemDueInDays(item, 30))
        .sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
    [applicableQualiopiDraftItems]
  );

  const overdueItems = useMemo(
    () =>
      applicableQualiopiDraftItems
        .filter((item) => isQualiopiItemOverdue(item))
        .sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
    [applicableQualiopiDraftItems]
  );

  const ownerOptions = useMemo(
    () =>
      Array.from(
        new Set(
          qualiopiDraftItems
            .map((item) => item.owner.trim())
            .filter((value) => value.length > 0)
        )
      ).sort((left, right) => left.localeCompare(right, 'fr')),
    [qualiopiDraftItems]
  );

  const activeAuditCampaign = useMemo(
    () => qualiopiAuditCampaigns.find((campaign) => campaign.isActive) ?? null,
    [qualiopiAuditCampaigns]
  );

  const campaignOptions = useMemo(() => {
    const labels = new Set<string>();

    qualiopiAuditCampaigns.forEach((campaign) => {
      if (campaign.label.trim()) {
        labels.add(campaign.label.trim());
      }
    });

    qualiopiDraftItems.forEach((item) => {
      const label = (item.auditCampaign ?? '').trim();
      if (label) {
        labels.add(label);
      }
    });

    return Array.from(labels).sort((left, right) => {
      if (activeAuditCampaign?.label === left) {
        return -1;
      }

      if (activeAuditCampaign?.label === right) {
        return 1;
      }

      return right.localeCompare(left, 'fr');
    });
  }, [activeAuditCampaign?.label, qualiopiAuditCampaigns, qualiopiDraftItems]);

  useEffect(() => {
    if (!activeAuditCampaign?.label) {
      return;
    }

    setAuditCampaignFilter((current) => (current === 'all' ? activeAuditCampaign.label : current));
    setPreAuditCampaignFilter((current) => (current === 'all' ? activeAuditCampaign.label : current));
  }, [activeAuditCampaign?.label]);

  const programsById = useMemo(
    () => new Map(existingPrograms.map((program) => [program.id, program])),
    [existingPrograms]
  );

  const candidateImprovementFeedbackEntries = useMemo<CandidateImprovementFeedbackEntry[]>(() => {
    const sessionMetaById = new Map(
      existingPrograms.flatMap((program) =>
        program.sessions.map((session) => [
          session.id,
          {
            programId: program.id,
            programTitle: program.title,
            sessionDate: session.date,
          },
        ] as const)
      )
    );

    return checkIns
      .map<CandidateImprovementFeedbackEntry | null>((record) => {
        const excerpt = String(record.satisfactionAnswers?.improvement_suggestions ?? '').trim();
        if (!excerpt) {
          return null;
        }

        const sessionMeta = sessionMetaById.get(record.sessionId);
        if (!sessionMeta) {
          return null;
        }

        const respondentRole = record.role.trim();

        return {
          id: `candidate-feedback-${record.id}`,
          checkInId: record.id,
          programId: sessionMeta.programId,
          programTitle: sessionMeta.programTitle,
          sessionId: record.sessionId,
          sessionDate: sessionMeta.sessionDate,
          respondentLabel: `${record.firstName} ${record.lastName}`.trim() || 'Participant Jour J',
          ...(respondentRole ? { respondentRole } : {}),
          submittedAt: record.submittedAt,
          overallScore: null,
          excerpt,
        };
      })
      .filter((entry): entry is CandidateImprovementFeedbackEntry => Boolean(entry))
      .sort((left, right) => right.sessionDate.localeCompare(left.sessionDate));
  }, [checkIns, existingPrograms]);

  const candidateActionStatusCounts = useMemo(
    () => ({
      not_feasible: candidateActionsState.items.filter((item) => item.status === 'not_feasible').length,
      in_progress: candidateActionsState.items.filter((item) => item.status === 'in_progress').length,
      done: candidateActionsState.items.filter((item) => item.status === 'done').length,
    }),
    [candidateActionsState.items]
  );

  const candidateActionPendingCount = useMemo(
    () => candidateActionsState.items.filter((item) => item.status === 'in_progress').length,
    [candidateActionsState.items]
  );

  const hasUnsavedCandidateActions = useMemo(
    () => JSON.stringify(candidateActionsState) !== JSON.stringify(candidateActionsBaseline),
    [candidateActionsBaseline, candidateActionsState]
  );

  const itemsWithoutAttachment = useMemo(
    () =>
      applicableQualiopiDraftItems.filter(
        (item) => (item.status === 'ready' || item.status === 'to_review') && !hasQualiopiAttachment(item)
      ),
    [applicableQualiopiDraftItems]
  );

  const itemsLinkedToInactivePrograms = useMemo(
    () =>
      applicableQualiopiDraftItems.filter((item) => {
        if (!item.relatedProgramId) {
          return false;
        }

        const linkedProgram = programsById.get(item.relatedProgramId);
        return linkedProgram?.isActive === false;
      }),
    [applicableQualiopiDraftItems, programsById]
  );

  const workflowStats = useMemo(
    () =>
      QUALIOPI_AUDIT_WORKFLOW_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
        count: applicableQualiopiDraftItems.filter((item) => item.auditWorkflowStatus === option.value).length,
      })),
    [applicableQualiopiDraftItems]
  );

  const ownerActionRows = useMemo(
    () =>
      ownerOptions.map((owner) => {
        const ownerItems = applicableQualiopiDraftItems.filter((item) => item.owner.trim() === owner);
        const actionableItems = ownerItems.filter(
          (item) =>
            item.auditWorkflowStatus !== 'validated' &&
            (item.status === 'missing' ||
              item.status === 'in_progress' ||
              isQualiopiItemOverdue(item) ||
              isQualiopiItemDueInDays(item, 30) ||
              !hasQualiopiAttachment(item))
        );
        const ownerEmail =
          ownerItems.find((item) => item.ownerEmail && item.ownerEmail.trim().length > 0)?.ownerEmail?.trim() ?? '';

        return {
          owner,
          ownerEmail,
          totalCount: ownerItems.length,
          actionableCount: actionableItems.length,
          overdueCount: actionableItems.filter((item) => isQualiopiItemOverdue(item)).length,
          dueSoonCount: actionableItems.filter((item) => isQualiopiItemDueInDays(item, 30)).length,
          noAttachmentCount: actionableItems.filter((item) => !hasQualiopiAttachment(item)).length,
          items: actionableItems.sort((left, right) => left.title.localeCompare(right.title, 'fr')),
        };
      }).filter((row) => row.totalCount > 0),
    [applicableQualiopiDraftItems, ownerOptions]
  );

  const validatedAuditCount = useMemo(
    () => applicableQualiopiDraftItems.filter((item) => item.auditWorkflowStatus === 'validated').length,
    [applicableQualiopiDraftItems]
  );

  const globalEvidenceQualityScore = useMemo(() => {
    if (applicableQualiopiDraftItems.length === 0) {
      return 0;
    }

    const total = applicableQualiopiDraftItems.reduce((sum, item) => sum + computeEvidenceQualityScore(item), 0);
    return total / applicableQualiopiDraftItems.length;
  }, [applicableQualiopiDraftItems]);

  const criterionQualityProgress = useMemo(
    () =>
      applicableCriterionCatalog.map((criterion) => {
        const items = applicableQualiopiDraftItems.filter((item) => item.criterionId === criterion.id);
        const score =
          items.length > 0 ? items.reduce((sum, item) => sum + computeEvidenceQualityScore(item), 0) / items.length : 0;
        return {
          criterion,
          itemCount: items.length,
          score,
        };
      }),
    [applicableCriterionCatalog, applicableQualiopiDraftItems]
  );

  const qualiopiCriteriaCatalog = useMemo(
    () =>
      applicableCriterionCatalog
        .map((criterion) => qualiopiCriterionById.get(criterion.id) ?? criterion)
        .sort((left, right) => left.number - right.number),
    [applicableCriterionCatalog, qualiopiCriterionById]
  );

  const qualiopiIndicatorCatalog = useMemo(
    () =>
      applicableIndicatorCatalog
        .map((indicator) => qualiopiIndicatorById.get(indicator.id) ?? indicator)
        .sort((left, right) =>
          left.criterionId === right.criterionId
            ? left.number - right.number
            : left.criterionId.localeCompare(right.criterionId, 'fr')
        ),
    [applicableIndicatorCatalog, qualiopiIndicatorById]
  );

  const filteredQualiopiDraftItems = useMemo(() => {
    const normalizedSearch = evidenceSearchTerm.trim().toLocaleLowerCase('fr');

    return qualiopiDraftItems.filter((item) => {
      if (evidenceIndicatorFilter && item.indicatorId !== evidenceIndicatorFilter) {
        return false;
      }

      if (evidenceStatusFilter !== 'all' && item.status !== evidenceStatusFilter) {
        return false;
      }

      if (evidenceWorkflowFilter !== 'all' && item.auditWorkflowStatus !== evidenceWorkflowFilter) {
        return false;
      }

      if (evidenceOwnerFilter !== 'all' && item.owner.trim() !== evidenceOwnerFilter) {
        return false;
      }

      if (evidenceRelationFilter === 'linked' && !item.relatedProgramId) {
        return false;
      }

      if (evidenceRelationFilter === 'transverse' && item.relatedProgramId) {
        return false;
      }

      if (evidenceCampaignFilter !== 'all' && (item.auditCampaign ?? '').trim() !== evidenceCampaignFilter) {
        return false;
      }

      if (evidenceDueFilter === 'due_30' && !isQualiopiItemDueInDays(item, 30)) {
        return false;
      }

      if (evidenceDueFilter === 'overdue' && !isQualiopiItemOverdue(item)) {
        return false;
      }

      if (evidenceDueFilter === 'with_attachment' && !hasQualiopiAttachment(item)) {
        return false;
      }

      if (evidenceDueFilter === 'without_attachment' && hasQualiopiAttachment(item)) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      const haystack = [
        item.title,
        item.expectedEvidence,
        item.owner,
        item.relatedDocumentTitle,
        item.reminderNote,
        item.internalNote,
        item.auditCampaign,
        item.attachmentFileName,
        ...getQualiopiAttachmentItems(item).map((attachment) => attachment.fileName),
        item.externalLinkUrl,
        qualiopiIndicatorById.get(item.indicatorId)?.title,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('fr');

      return haystack.includes(normalizedSearch);
    });
  }, [
    evidenceDueFilter,
    evidenceIndicatorFilter,
    evidenceCampaignFilter,
    evidenceOwnerFilter,
    evidenceRelationFilter,
    evidenceSearchTerm,
    evidenceStatusFilter,
    evidenceWorkflowFilter,
    qualiopiDraftItems,
    qualiopiIndicatorById,
  ]);

  const openIndicatorInEvidence = (indicatorId: string) => {
    setActiveTab('evidence');
    setEvidenceIndicatorFilter(indicatorId);
    setEvidenceSearchTerm('');
    setEvidenceStatusFilter('all');
    setEvidenceWorkflowFilter('all');
    setEvidenceOwnerFilter('all');
    setEvidenceRelationFilter('all');
    setEvidenceCampaignFilter('all');
    setEvidenceDueFilter('all');

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openTransverseEvidenceView = () => {
    setActiveTab('evidence');
    setEvidenceIndicatorFilter('');
    setEvidenceSearchTerm('');
    setEvidenceStatusFilter('all');
    setEvidenceWorkflowFilter('all');
    setEvidenceOwnerFilter('all');
    setEvidenceRelationFilter('transverse');
    setEvidenceCampaignFilter('all');
    setEvidenceDueFilter('all');

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const auditIndicatorRows = useMemo(
    () =>
      applicableCriterionCatalog.flatMap((criterion) =>
        (applicableIndicatorsByCriterion[criterion.id] ?? []).map((indicator) => ({
          criterion,
          indicator,
          items: (applicableIndicatorItemsMap.get(indicator.id) ?? [])
            .filter((item) =>
              auditCampaignFilter === 'all' ? true : (item.auditCampaign ?? '').trim() === auditCampaignFilter
            )
            .sort((left, right) => left.title.localeCompare(right.title, 'fr')),
        }))
      ).filter((row) => {
        if (auditCriterionFilter !== 'all' && row.criterion.id !== auditCriterionFilter) {
          return false;
        }

        const normalizedSearch = auditSearchTerm.trim().toLocaleLowerCase('fr');
        if (!normalizedSearch) {
          return true;
        }

        const haystack = [
          row.criterion.shortTitle,
          row.indicator.title,
          ...row.items.map((item) => item.title),
          ...row.items.map((item) => item.expectedEvidence),
        ]
          .join(' ')
          .toLocaleLowerCase('fr');

        return haystack.includes(normalizedSearch);
      }),
    [
      applicableCriterionCatalog,
      applicableIndicatorItemsMap,
      applicableIndicatorsByCriterion,
      auditCampaignFilter,
      auditCriterionFilter,
      auditSearchTerm,
    ]
  );

  const auditVisibleItems = useMemo(
    () => auditIndicatorRows.flatMap((row) => row.items),
    [auditIndicatorRows]
  );

  const programIndicatorCoverage = useMemo(() => {
    const coverage = new Map<string, { indicatorNumbers: number[]; evidenceCount: number; suggestionCount: number }>();

    existingPrograms.forEach((program) => {
      const directItems = applicableQualiopiDraftItems.filter((item) => item.relatedProgramId === program.id);
      const suggestedItems = visibleQualiopiAutoSuggestions.filter(
        (item) => item.relatedProgramId === program.id && applicableIndicatorIdSet.has(item.indicatorId)
      );
      const indicatorNumbers = Array.from(
        new Set(
          [...directItems.map((item) => qualiopiIndicatorById.get(item.indicatorId)?.number), ...suggestedItems.map((item) => qualiopiIndicatorById.get(item.indicatorId)?.number)]
            .filter((value): value is number => typeof value === 'number')
            .sort((left, right) => left - right)
        )
      );

      coverage.set(program.id, {
        indicatorNumbers,
        evidenceCount: directItems.length,
        suggestionCount: suggestedItems.length,
      });
    });

    return coverage;
  }, [applicableIndicatorIdSet, applicableQualiopiDraftItems, existingPrograms, qualiopiIndicatorById, visibleQualiopiAutoSuggestions]);

  const recentQualiopiActivityLogs = useMemo(
    () =>
      recentActivityLogs.filter(
        (log) =>
          log.actionKey === 'qualiopi_evidence_saved' ||
          log.targetType === 'qualiopi_evidence' ||
          log.targetType === 'qualiopi_state'
      ),
    [recentActivityLogs]
  );

  const evidenceHistoryByTitle = useMemo(() => {
    const history = new Map<
      string,
      Array<{
        logId: string;
        occurredAt: string;
        actorLabel: string;
        actionLabel: string;
        eventType: 'added' | 'updated' | 'removed' | 'saved';
        changedFields: string[];
      }>
    >();

    recentQualiopiActivityLogs.forEach((log) => {
      const actorLabel = log.actorLabel || log.actorRole;
      const addedItems = extractActivityLogStrings(log.details.addedItems);
      const updatedItems = extractActivityLogStrings(log.details.updatedItems);
      const removedItems = extractActivityLogStrings(log.details.removedItems);
      const updatedFieldChanges =
        log.details.updatedFieldChanges && typeof log.details.updatedFieldChanges === 'object'
          ? (log.details.updatedFieldChanges as Record<string, unknown>)
          : {};
      const touchedTitles = new Set([...addedItems, ...updatedItems, ...removedItems]);

      const pushHistoryEntry = (
        title: string,
        eventType: 'added' | 'updated' | 'removed' | 'saved',
        changedFields: string[] = []
      ) => {
        const currentEntries = history.get(title) ?? [];
        history.set(title, [
          ...currentEntries,
          {
            logId: log.id,
            occurredAt: log.occurredAt,
            actorLabel,
            actionLabel: `${ACTIVITY_LOG_ACTION_LABELS[log.actionKey]}${
              log.unknownActionKey ? ` (${log.unknownActionKey})` : ''
            }`,
            eventType,
            changedFields,
          },
        ]);
      };

      touchedTitles.forEach((title) => {
        let eventType: 'added' | 'updated' | 'removed' | 'saved' = 'saved';
        if (removedItems.includes(title)) {
          eventType = 'removed';
        } else if (addedItems.includes(title)) {
          eventType = 'added';
        } else if (updatedItems.includes(title)) {
          eventType = 'updated';
        }
        const changedFields = extractActivityLogStrings(updatedFieldChanges[title]);
        pushHistoryEntry(title, eventType, changedFields);
      });
    });

    history.forEach((entries, title) => {
      history.set(
        title,
        [...entries].sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
      );
    });

    return history;
  }, [recentQualiopiActivityLogs]);

  const filteredLibraryItems = useMemo(() => {
    const normalizedSearch = librarySearchTerm.trim().toLocaleLowerCase('fr');

    return qualiopiDraftItems
      .filter((item) => !item.relatedProgramId)
      .filter((item) => (libraryWorkflowFilter === 'all' ? true : item.auditWorkflowStatus === libraryWorkflowFilter))
      .filter((item) => (libraryCampaignFilter === 'all' ? true : (item.auditCampaign ?? '').trim() === libraryCampaignFilter))
      .filter((item) => {
        if (!normalizedSearch) {
          return true;
        }

        const haystack = [
          item.title,
          item.expectedEvidence,
          item.owner,
          item.relatedDocumentTitle,
          item.reminderNote,
          item.internalNote,
          item.auditCampaign,
        ]
          .filter(Boolean)
          .join(' ')
          .toLocaleLowerCase('fr');

        return haystack.includes(normalizedSearch);
      })
      .sort((left, right) => left.title.localeCompare(right.title, 'fr'));
  }, [libraryCampaignFilter, librarySearchTerm, libraryWorkflowFilter, qualiopiDraftItems]);

  const institutionalEvidenceItems = useMemo(
    () =>
      qualiopiDraftItems
        .filter((item) => !item.relatedProgramId)
        .sort((left, right) => left.title.localeCompare(right.title, 'fr')),
    [qualiopiDraftItems]
  );

  const institutionalTemplateRows = useMemo(() => {
    return QUALIOPI_EVIDENCE_PRESET_TEMPLATES.map((template) => {
      const linkedItem =
        institutionalEvidenceItems.find(
          (item) =>
            item.title.trim().toLocaleLowerCase('fr') === template.title.trim().toLocaleLowerCase('fr') &&
            item.indicatorId === template.indicatorId
        ) ??
        institutionalEvidenceItems.find(
          (item) => item.criterionId === template.criterionId && item.indicatorId === template.indicatorId
        ) ??
        null;

      const hasEvidencePayload =
        linkedItem !== null &&
        (linkedItem.expectedEvidence.trim().length > 0 ||
          hasQualiopiAttachment(linkedItem) ||
          Boolean(linkedItem.externalLinkUrl?.trim()));
      const isValidated = linkedItem?.auditWorkflowStatus === 'validated';

      return {
        template,
        linkedItem,
        state: linkedItem === null ? 'missing' : isValidated && hasEvidencePayload ? 'ready' : 'todo',
      } as const;
    });
  }, [institutionalEvidenceItems]);

  const missingInstitutionalTemplateRows = useMemo(
    () => institutionalTemplateRows.filter((row) => row.state === 'missing'),
    [institutionalTemplateRows]
  );

  const todoInstitutionalTemplateRows = useMemo(
    () => institutionalTemplateRows.filter((row) => row.state === 'todo'),
    [institutionalTemplateRows]
  );

  const readyInstitutionalTemplateRows = useMemo(
    () => institutionalTemplateRows.filter((row) => row.state === 'ready'),
    [institutionalTemplateRows]
  );

  const uncategorizedInstitutionalItems = useMemo(() => {
    const coveredIds = new Set(
      institutionalTemplateRows
        .map((row) => row.linkedItem?.id)
        .filter((value): value is string => typeof value === 'string' && value.length > 0)
    );

    return institutionalEvidenceItems.filter((item) => !coveredIds.has(item.id));
  }, [institutionalEvidenceItems, institutionalTemplateRows]);

  const preAuditItems = useMemo(
    () =>
      applicableQualiopiDraftItems.filter((item) =>
        preAuditCampaignFilter === 'all' ? true : (item.auditCampaign ?? '').trim() === preAuditCampaignFilter
      ),
    [applicableQualiopiDraftItems, preAuditCampaignFilter]
  );

  const preAuditValidatedIndicatorIdSet = useMemo(
    () =>
      new Set(
        preAuditItems
          .filter((item) => hasQualiopiValidatedEvidence(item))
          .map((item) => item.indicatorId)
      ),
    [preAuditItems]
  );

  const preAuditValidatedIndicatorCount = useMemo(
    () => preAuditValidatedIndicatorIdSet.size,
    [preAuditValidatedIndicatorIdSet]
  );

  const preAuditIndicatorsWithoutValidatedEvidence = useMemo(
    () =>
      applicableIndicatorCatalog
        .filter((indicator) => !preAuditValidatedIndicatorIdSet.has(indicator.id))
        .map((indicator) => {
          const criterion = qualiopiCriterionById.get(indicator.criterionId);
          return criterion ? { criterion, indicator } : null;
        })
        .filter(
          (
            row
          ): row is {
            criterion: QualiopiCriterion;
            indicator: QualiopiIndicator;
          } => Boolean(row)
        ),
    [applicableIndicatorCatalog, preAuditValidatedIndicatorIdSet, qualiopiCriterionById]
  );

  const preAuditBlockedItems = useMemo(
    () =>
      preAuditItems.filter(
        (item) => {
          const linkedProgram = item.relatedProgramId ? programsById.get(item.relatedProgramId) : null;
          const renewalStatus = getQualiopiRenewalStatus(item);
          const isHardBlocked =
            item.status === 'missing' ||
            item.auditWorkflowStatus === 'draft' ||
            item.auditWorkflowStatus === 'to_verify' ||
            renewalStatus === 'expired' ||
            linkedProgram?.isActive === false;
          const hasNoEvidence =
            !hasQualiopiAttachment(item) &&
            !item.externalLinkUrl?.trim() &&
            !item.expectedEvidence.trim();

          return isHardBlocked || (item.auditWorkflowStatus === 'validated' && hasNoEvidence);
        }
      ),
    [preAuditItems, programsById]
  );

  const preAuditRenewalAttentionItems = useMemo(
    () =>
      preAuditItems.filter((item) => {
        const renewalStatus = getQualiopiRenewalStatus(item);
        return renewalStatus === 'warning' || renewalStatus === 'expired';
      }),
    [preAuditItems]
  );

  const preAuditExpiredRenewalCount = useMemo(
    () => preAuditRenewalAttentionItems.filter((item) => getQualiopiRenewalStatus(item) === 'expired').length,
    [preAuditRenewalAttentionItems]
  );

  const preAuditStandaloneBlockedItems = useMemo(
    () => preAuditBlockedItems.filter((item) => preAuditValidatedIndicatorIdSet.has(item.indicatorId)),
    [preAuditBlockedItems, preAuditValidatedIndicatorIdSet]
  );

  const preAuditBlockerCount = useMemo(
    () => preAuditStandaloneBlockedItems.length + preAuditIndicatorsWithoutValidatedEvidence.length,
    [preAuditIndicatorsWithoutValidatedEvidence.length, preAuditStandaloneBlockedItems.length]
  );

  const preAuditQualityScore = useMemo(() => {
    if (preAuditItems.length === 0) {
      return 0;
    }

    return preAuditItems.reduce((sum, item) => sum + computeEvidenceQualityScore(item), 0) / preAuditItems.length;
  }, [preAuditItems]);

  const preAuditVerdict = useMemo(() => {
    if (preAuditItems.length === 0) {
      return {
        label: 'Pré-audit à initialiser',
        helper: "Ajoutez d'abord des justificatifs pour évaluer la préparation.",
        className: 'border-slate-200 bg-[var(--bg-input)] text-[var(--tx-2)]',
      };
    }

    if (preAuditBlockerCount === 0 && preAuditQualityScore >= 85) {
      return {
        label: 'Prêt à présenter',
        helper: 'Aucun blocage majeur détecté sur la campagne sélectionnée.',
        className: 'border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]',
      };
    }

    if (preAuditBlockerCount <= Math.max(2, Math.floor(globalIndicatorCount * 0.2))) {
      return {
        label: 'À sécuriser',
        helper: 'Quelques points restent à verrouiller avant de présenter le dossier.',
        className: 'border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] text-[var(--badge-warn-tx)]',
      };
    }

    return {
      label: 'Non prêt',
      helper: 'Des preuves importantes restent absentes, non validées ou périmées.',
      className: 'border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]',
    };
  }, [globalIndicatorCount, preAuditBlockerCount, preAuditItems.length, preAuditQualityScore]);

  const duplicateValidatedItemsIntoCampaign = (sourceCampaignLabel: string, targetCampaignLabel: string) => {
    const normalizedTargetLabel = targetCampaignLabel.trim();

    if (!normalizedTargetLabel) {
      return 0;
    }

    const now = new Date().toISOString();
    const existingKeys = new Set(
      qualiopiDraftItems
        .filter((item) => (item.auditCampaign ?? '').trim() === normalizedTargetLabel)
        .map((item) => `${item.indicatorId}:${item.title.trim().toLocaleLowerCase('fr')}`)
    );
    const duplicates = qualiopiDraftItems
      .filter(
        (item) =>
          item.auditWorkflowStatus === 'validated' &&
          (sourceCampaignLabel ? (item.auditCampaign ?? '').trim() === sourceCampaignLabel : true)
      )
      .filter((item) => !existingKeys.has(`${item.indicatorId}:${item.title.trim().toLocaleLowerCase('fr')}`))
      .map((item) => ({
        ...item,
        id: createDraftId('qualiopi'),
        auditCampaign: normalizedTargetLabel,
        auditWorkflowStatus: 'draft' as const,
        validatedForAuditAt: undefined,
        validatedForAuditBy: undefined,
        createdAt: now,
        updatedAt: now,
      }));

    if (duplicates.length > 0) {
      setQualiopiDraftItems((current) => [...current, ...duplicates]);
    }

    return duplicates.length;
  };

  const handleCreateQualiopiAuditCampaign = async () => {
    const suggestedLabel = `Audit ${new Date().getFullYear()}`;
    const rawLabel = window.prompt('Nom de la nouvelle campagne d’audit Qualiopi', suggestedLabel);
    const label = rawLabel?.trim() ?? '';

    if (!label) {
      return;
    }

    const rawAuditDate = window.prompt(
      'Date prévue de l’audit (AAAA-MM-JJ, optionnel)',
      activeAuditCampaign?.auditDate ?? ''
    );
    const auditDate = rawAuditDate?.trim() ?? '';
    const sourceCampaignLabel =
      activeAuditCampaign?.label && activeAuditCampaign.label !== label
        ? activeAuditCampaign.label
        : campaignOptions.find((campaign) => campaign !== label) ?? '';
    const result = await createServerQualiopiAuditCampaign({
      label,
      auditDate: auditDate || undefined,
      activate: true,
    });

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    if (result.campaigns) {
      setQualiopiAuditCampaigns(result.campaigns);
    } else if (result.campaign) {
      setQualiopiAuditCampaigns((current) => [result.campaign as QualiopiAuditCampaign, ...current]);
    }

    setAuditCampaignFilter(label);
    setPreAuditCampaignFilter(label);
    const duplicatedCount = duplicateValidatedItemsIntoCampaign(sourceCampaignLabel, label);

    setFeedback({
      tone: 'success',
      message:
        duplicatedCount > 0
          ? `Campagne d’audit créée et ${duplicatedCount} justificatif(s) validé(s) dupliqués en brouillon.`
          : result.message,
    });
  };

  const exportQualiopiGapReport = () => {
    const gapItems = preAuditItems.filter(
      (item) => item.status !== 'ready' || item.auditWorkflowStatus !== 'validated'
    );

    if (gapItems.length === 0) {
      setFeedback({
        tone: 'error',
        message: 'Aucune lacune à exporter sur le périmètre sélectionné.',
      });
      return;
    }

    downloadCsvFile(
      `lacunes-qualiopi-${preAuditCampaignFilter === 'all' ? 'global' : preAuditCampaignFilter}.csv`,
      gapItems.map((item) => ({
        critere: `Critère ${qualiopiCriterionById.get(item.criterionId)?.number ?? '?'}`,
        indicateur: `Indicateur ${qualiopiIndicatorById.get(item.indicatorId)?.number ?? '?'}`,
        titre_attendu: item.title,
        statut_actuel: `${QUALIOPI_EVIDENCE_STATUS_LABELS[item.status]} · ${QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus]}`,
        score_qualite: Math.round(computeEvidenceQualityScore(item)),
        responsable: item.owner,
        echeance: item.dueDate,
        jours_restants: (() => {
          if (!item.dueDate) {
            return '';
          }

          const dueDate = new Date(`${item.dueDate}T00:00:00`);
          return Number.isNaN(dueDate.getTime()) ? '' : differenceInDays(dueDate, new Date());
        })(),
      }))
    );

    setFeedback({
      tone: 'success',
      message: 'Rapport de lacunes Qualiopi téléchargé.',
    });
  };

  const updateCandidateActionStatus = (actionId: string, status: CandidateImprovementActionStatus) => {
    setCandidateActionsState((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.id === actionId
          ? {
              ...item,
              status,
              updatedAt: new Date().toISOString(),
            }
          : item
      ),
    }));
  };

  const handleSaveCandidateActions = async () => {
    setIsSavingCandidateActions(true);

    try {
      const saved = await saveServerQualiopiCandidateActionsState(candidateActionsState);
      if (!saved) {
        setFeedback({
          tone: 'error',
          message: "Le serveur n'a pas pu enregistrer les suggestions candidats Qualiopi.",
        });
        return;
      }

      setCandidateActionsState(saved.state);
      setCandidateActionsBaseline(saved.state);
      setFeedback({
        tone: 'success',
        message: 'Suggestions candidats Qualiopi enregistrées.',
      });
    } finally {
      setIsSavingCandidateActions(false);
    }
  };

  const handleGenerateCandidateActions = async () => {
    if (candidateImprovementFeedbackEntries.length === 0) {
      setFeedback({
        tone: 'error',
        message: 'Aucun verbatim improvement_suggestions n est disponible pour cette compilation.',
      });
      return;
    }

    setIsGeneratingCandidateActions(true);

    try {
      const result = await generateServerQualiopiCandidateActions({
        entries: candidateImprovementFeedbackEntries,
        overview: {
          questionId: 'improvement_suggestions',
          satisfactionResponseCount: candidateImprovementFeedbackEntries.length,
          annualSatisfactionSummary: annualSatisfactionSummaries[0] ?? null,
          programCount: new Set(candidateImprovementFeedbackEntries.map((entry) => entry.programId)).size,
          sessionCount: new Set(candidateImprovementFeedbackEntries.map((entry) => entry.sessionId)).size,
        },
      });

      if (!result.ok) {
        setFeedback({
          tone: 'error',
          message: result.message,
        });
        return;
      }

      const mergedState: CandidateImprovementActionsState = {
        ...result.state,
        items: mergeCandidateImprovementActions(candidateActionsState.items, result.state.items),
      };
      setCandidateActionsState(mergedState);
      setFeedback({
        tone: 'success',
        message: result.message,
      });
    } finally {
      setIsGeneratingCandidateActions(false);
    }
  };

  const downloadQualiopiAuditPack = () => {
    const generatedAt = new Date().toLocaleString('fr-FR');
    const indicatorCardsHtml = auditIndicatorRows
      .map((row) => {
        const evidenceHtml =
          row.items.length > 0
            ? row.items
                .map((item) => {
                  const attachments = getQualiopiAttachmentItems(item);
                  const historyEntries = evidenceHistoryByTitle.get(item.title) ?? [];
                  const updatedAtLabel = formatQualiopiUpdatedAtLabel(item.updatedAt);
                  const historyHtml =
                    historyEntries.length > 0
                      ? `<ul>${historyEntries
                          .slice(0, 3)
                          .map((entry) => {
                            const eventLabel =
                              entry.eventType === 'added'
                                ? 'Ajout'
                                : entry.eventType === 'updated'
                                  ? 'Mise à jour'
                                  : entry.eventType === 'removed'
                                    ? 'Suppression'
                                    : 'Enregistrement';

                            return `<li><strong>${escapeHtml(eventLabel)}</strong> · ${escapeHtml(entry.actorLabel)} · ${escapeHtml(
                              new Date(entry.occurredAt).toLocaleString('fr-FR')
                            )}${entry.changedFields.length > 0 ? ` · champs : ${escapeHtml(entry.changedFields.join(', '))}` : ''}</li>`;
                          })
                          .join('')}</ul>`
                      : '<p class="muted">Aucune trace récente détaillée.</p>';

                  return `
                    <article class="evidence-card">
                      <div class="evidence-head">
                        <div>
                          <h4>${escapeHtml(item.title)}</h4>
                          <p>${escapeHtml(QUALIOPI_EVIDENCE_STATUS_LABELS[item.status])} · ${escapeHtml(
                            item.owner || 'Responsable à préciser'
                          )} · ${escapeHtml(QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus])}</p>
                        </div>
                        <div class="links">
                          ${attachments
                            .map(
                              (attachment, attachmentIndex) =>
                                `<a href="${escapeHtml(attachment.url)}" target="_blank" rel="noreferrer">Pièce jointe ${attachmentIndex + 1}</a>`
                            )
                            .join('')}
                          ${
                            item.externalLinkUrl
                              ? `<a href="${escapeHtml(item.externalLinkUrl)}" target="_blank" rel="noreferrer">Lien externe</a>`
                              : ''
                          }
                        </div>
                      </div>
                      <p class="evidence-text">${escapeHtml(item.expectedEvidence || 'Aucune preuve détaillée saisie.')}</p>
                      ${
                        item.reminderNote
                          ? `<p class="muted"><strong>Rappel :</strong> ${escapeHtml(item.reminderNote)}</p>`
                          : ''
                      }
                      ${
                        item.relatedDocumentTitle
                          ? `<p class="muted"><strong>Document lié :</strong> ${escapeHtml(item.relatedDocumentTitle)}</p>`
                          : ''
                      }
                      ${updatedAtLabel ? `<p class="muted"><strong>Mis à jour le :</strong> ${escapeHtml(updatedAtLabel)}</p>` : ''}
                      ${item.auditCampaign ? `<p class="muted"><strong>Campagne audit :</strong> ${escapeHtml(item.auditCampaign)}</p>` : ''}
                      <div class="history-block">
                        <p class="history-title">Historique récent</p>
                        ${historyHtml}
                      </div>
                    </article>
                  `;
                })
                .join('')
            : '<p class="empty-state">Aucune preuve encore rattachée à cet indicateur.</p>';

        return `
          <section class="indicator-card">
            <div class="indicator-meta">
              <span>Critère ${row.criterion.number}</span>
              <span>Indicateur ${row.indicator.number}</span>
              <span>${row.items.length} preuve(s)</span>
            </div>
            <h3>${escapeHtml(row.indicator.title)}</h3>
            <p class="muted">${escapeHtml(row.criterion.shortTitle)}</p>
            <div class="evidence-list">${evidenceHtml}</div>
          </section>
        `;
      })
      .join('');

    const html = `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Pack audit Qualiopi - SIMGHEF</title>
    <style>
      :root {
        color-scheme: light;
        font-family: "Aptos", "Helvetica Neue", Arial, sans-serif;
        background: #eef3f8;
        color: #142033;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        background: linear-gradient(180deg, #eef4ff 0%, #f6f8fb 100%);
        color: #142033;
      }
      .page {
        width: min(1120px, calc(100vw - 40px));
        margin: 32px auto 48px;
      }
      .hero, .indicator-card {
        border: 1px solid #d8e1f0;
        background: rgba(255,255,255,0.96);
        border-radius: 24px;
        box-shadow: 0 22px 48px rgba(15, 23, 42, 0.08);
      }
      .hero {
        padding: 28px 30px;
      }
      .hero h1 {
        margin: 0;
        font-size: 30px;
        line-height: 1.2;
      }
      .hero p {
        margin: 10px 0 0;
        line-height: 1.7;
      }
      .stats {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 14px;
        margin-top: 18px;
      }
      .stat {
        border-radius: 18px;
        border: 1px solid #dde6f5;
        background: #f8fbff;
        padding: 16px 18px;
      }
      .stat strong {
        display: block;
        font-size: 28px;
      }
      .indicator-list {
        display: grid;
        gap: 18px;
        margin-top: 22px;
      }
      .indicator-card {
        padding: 22px 24px;
      }
      .indicator-meta, .links {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .indicator-meta span, .links a {
        display: inline-flex;
        align-items: center;
        border-radius: 999px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 700;
        text-decoration: none;
      }
      .indicator-meta span {
        background: #eef5ff;
        color: #265caa;
        border: 1px solid #d3e4ff;
      }
      .links a {
        background: #e9f5ef;
        color: #1d6b47;
        border: 1px solid #cfe9da;
      }
      .indicator-card h3, .evidence-card h4 {
        margin: 12px 0 0;
      }
      .muted {
        color: #5c6d84;
      }
      .evidence-list {
        display: grid;
        gap: 14px;
        margin-top: 18px;
      }
      .evidence-card {
        border-radius: 18px;
        border: 1px solid #e1e8f4;
        background: #fbfdff;
        padding: 16px 18px;
      }
      .evidence-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
      }
      .evidence-head p {
        margin: 6px 0 0;
      }
      .evidence-text {
        margin: 14px 0 0;
        line-height: 1.7;
      }
      .history-block {
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px solid #e3e8f2;
      }
      .history-title {
        margin: 0 0 8px;
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #48607d;
      }
      .history-block ul {
        margin: 0;
        padding-left: 18px;
        color: #334155;
      }
      .empty-state {
        margin: 0;
        padding: 18px;
        border: 1px dashed #d5deec;
        border-radius: 16px;
        background: #f9fbfe;
        color: #5c6d84;
      }
    </style>
  </head>
  <body>
    <main class="page">
      <section class="hero">
        <h1>Pack audit Qualiopi</h1>
        <p>Synthèse exportée depuis le back-office SIMGHEF. Ce document regroupe les indicateurs, les preuves déjà préparées, les pièces jointes ou liens disponibles, ainsi que l’historique récent de mise à jour.</p>
        <div class="stats">
          <div class="stat"><span>Préparation globale</span><strong>${Math.round(globalReadinessPercent)}%</strong></div>
          <div class="stat"><span>Justificatifs</span><strong>${auditVisibleItems.length}</strong></div>
          <div class="stat"><span>Rappels dépassés</span><strong>${auditVisibleItems.filter((item) => isQualiopiItemOverdue(item)).length}</strong></div>
          <div class="stat"><span>Export</span><strong>${escapeHtml(generatedAt)}</strong></div>
        </div>
      </section>
      <section class="indicator-list">
        ${indicatorCardsHtml}
      </section>
    </main>
  </body>
</html>`;

    downloadTextFile('simghef-pack-audit-qualiopi.html', html, 'text/html;charset=utf-8');
    setFeedback({
      tone: 'success',
      message: "Pack audit Qualiopi téléchargé. Ouvrez le fichier HTML pour relire les indicateurs et accéder aux pièces en un clic.",
    });
  };

  const downloadQualiopiAuditIndexCsv = () => {
    downloadCsvFile(
      'simghef-pack-audit-qualiopi.csv',
      auditIndicatorRows.flatMap<Record<string, string | number>>((row) =>
        row.items.length > 0
          ? row.items.map((item) => ({
              critere: row.criterion.number,
              indicateur: row.indicator.number,
              libelle_indicateur: row.indicator.title,
              justificatif: item.title,
              responsable: item.owner,
              email_responsable: item.ownerEmail ?? '',
              statut_preuve: QUALIOPI_EVIDENCE_STATUS_LABELS[item.status],
              workflow_audit: QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus],
              date_rappel: item.dueDate,
              piece_jointe: getQualiopiPrimaryAttachment(item)?.fileName ?? '',
              url_piece_jointe: getQualiopiPrimaryAttachment(item)?.url ?? '',
              pieces_jointes: getQualiopiAttachmentItems(item).map((attachment) => attachment.fileName).join(' | '),
              lien_externe: item.externalLinkUrl ?? '',
              campagne_audit: item.auditCampaign ?? '',
              mise_a_jour: formatQualiopiUpdatedAtLabel(item.updatedAt),
              score_qualite: Math.round(computeEvidenceQualityScore(item)),
            }))
          : [
              {
                critere: row.criterion.number,
                indicateur: row.indicator.number,
                libelle_indicateur: row.indicator.title,
                justificatif: '',
                responsable: '',
                email_responsable: '',
                statut_preuve: '',
                workflow_audit: '',
                date_rappel: '',
                piece_jointe: '',
                url_piece_jointe: '',
                lien_externe: '',
                mise_a_jour: '',
                score_qualite: '',
              },
            ]
      )
    );
    setFeedback({
      tone: 'success',
      message: "Index CSV du pack audit téléchargé.",
    });
  };

  const downloadQualiopiAuditZipPack = async () => {
    const result = await downloadServerQualiopiAuditPackZip(auditVisibleItems);
    setFeedback({
      tone: result.ok ? 'success' : 'error',
      message: result.message,
    });
  };

  const downloadOwnerActionList = (owner: string) => {
    const ownerRow = ownerActionRows.find((row) => row.owner === owner);
    if (!ownerRow || ownerRow.items.length === 0) {
      setFeedback({
        tone: 'error',
        message: 'Aucune action à exporter pour ce responsable.',
      });
      return;
    }

    const content = [
      `Liste d actions Qualiopi - ${owner}`,
      `Export du ${new Date().toLocaleString('fr-FR')}`,
      '',
      ...ownerRow.items.map((item) =>
        [
          `- ${item.title}`,
          `  Statut preuve : ${QUALIOPI_EVIDENCE_STATUS_LABELS[item.status]}`,
          `  Workflow audit : ${QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus]}`,
          `  Date de rappel : ${item.dueDate || 'Aucune'}`,
          `  Pièce ou lien : ${hasQualiopiAttachment(item) ? 'Oui' : 'Non'}`,
          `  Note : ${item.reminderNote || '—'}`,
        ].join('\n')
      ),
    ].join('\n');

    downloadTextFile(`simghef-actions-qualiopi-${owner.replace(/\s+/g, '-').toLowerCase()}.txt`, content, 'text/plain;charset=utf-8');
    setFeedback({
      tone: 'success',
      message: `Liste d actions téléchargée pour ${owner}.`,
    });
  };

  const openStoredAiReport = (report: AiInsightsReport) => {
    const opened = openAiInsightsReportWindow(report);
    if (!opened) {
      setFeedback({
        tone: 'error',
        message: "Le navigateur a bloqué la fenêtre d'analyse IA. Autorise les popups puis réessaie.",
      });
    }
  };

  const handleGenerateSuggestionsAiReport = async () => {
    if (isGeneratingSuggestionsAiReport) {
      return;
    }

    setIsGeneratingSuggestionsAiReport(true);
    const { promptData, fallbackReport } = buildQualiopiSuggestionsAiReportInput({
      templates: templatesDraft,
      programs: existingPrograms,
      checkIns,
      annualSatisfactionSummaries,
      evidenceItems: qualiopiDraftItems,
      autoSuggestions: visibleQualiopiAutoSuggestions,
      qualityActions: visibleQualityActionSuggestions,
      recentActivityLogs,
      criteria: qualiopiCriteriaCatalog,
      indicators: qualiopiIndicatorCatalog,
    });

    await generateQualiopiSuggestionsAiReport({
      promptData,
      fallbackReport,
      generateAiInsights: generateServerAdminAiInsights,
      mergeAiReport: mergeQualiopiAiReport,
      setSuggestionsAiReport,
      setIsGenerating: setIsGeneratingSuggestionsAiReport,
      openStoredAiReport,
      setFeedback,
    });
  };

  const openOwnerReminderMail = (owner: string, ownerEmail: string) => {
    const ownerRow = ownerActionRows.find((row) => row.owner === owner);
    if (!ownerRow || !ownerEmail) {
      setFeedback({
        tone: 'error',
        message: 'Aucune adresse e-mail renseignée pour ce responsable.',
      });
      return;
    }

    const body = [
      `Bonjour ${owner},`,
      '',
      'Voici les justificatifs Qualiopi à vérifier ou compléter :',
      '',
      ...ownerRow.items.slice(0, 10).map(
        (item) =>
          `- ${item.title} (${QUALIOPI_EVIDENCE_STATUS_LABELS[item.status]} / ${QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus]})`
      ),
      '',
      'Merci de procéder aux mises à jour dans le back-office SIMGHEF.',
    ].join('\n');

    window.open(
      `mailto:${encodeURIComponent(ownerEmail)}?subject=${encodeURIComponent('[SIMGHEF] Relance justificatifs Qualiopi')}&body=${encodeURIComponent(body)}`,
      '_blank'
    );
  };

  const handleQualiopiEvidenceAttachmentUpload = async (itemId: string, file: File | null) => {
    if (!file) {
      return;
    }

    setAttachmentUploadingItemId(itemId);
    const result = await uploadServerAdminDocumentSource(file);
    setAttachmentUploadingItemId(null);

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    const currentItem = qualiopiDraftItems.find((item) => item.id === itemId);
    const nextAttachment: QualiopiEvidenceAttachment = {
      assetId: result.asset.assetId,
      url: result.asset.url,
      fileName: result.asset.fileName,
      mimeType: result.asset.mimeType,
      sizeBytes: result.asset.size,
    };
    const nextAttachments = [...(currentItem ? getQualiopiAttachmentItems(currentItem) : []), nextAttachment];
    updateQualiopiDraftItem(itemId, 'attachmentItems', nextAttachments);
    updateQualiopiDraftItem(itemId, 'attachmentAssetId', nextAttachments[0]?.assetId);
    updateQualiopiDraftItem(itemId, 'attachmentUrl', nextAttachments[0]?.url);
    updateQualiopiDraftItem(itemId, 'attachmentFileName', nextAttachments[0]?.fileName);
    updateQualiopiDraftItem(itemId, 'attachmentMimeType', nextAttachments[0]?.mimeType);
    updateQualiopiDraftItem(itemId, 'attachmentSizeBytes', nextAttachments[0]?.sizeBytes);
    setFeedback({
      tone: 'success',
      message: "Pièce jointe ajoutée. Pensez à enregistrer le suivi Qualiopi pour finaliser le rattachement.",
    });
  };

  const qualiopiTabGroup =
    activeTab === 'programs' || activeTab === 'preaudit' || activeTab === 'audit' || activeTab === 'reference_update'
      ? 'audit'
      : activeTab === 'suggestions' || activeTab === 'candidateSuggestions'
        ? 'improvements'
        : activeTab === 'evidence' || activeTab === 'institutional' || activeTab === 'library'
          ? 'evidence'
          : 'pilotage';
  const qualiopiTabItems =
    qualiopiTabGroup === 'pilotage'
      ? [
          { value: 'overview' as const, label: 'Vue d’ensemble' },
          {
            value: 'actions' as const,
            label: 'Plan d’actions',
            badge: visibleQualityActionSuggestions.length > 0 ? visibleQualityActionSuggestions.length : undefined,
            badgeTone: 'err' as const,
          },
        ]
      : qualiopiTabGroup === 'improvements'
        ? [
            { value: 'suggestions' as const, label: 'Suggestions' },
            {
              value: 'candidateSuggestions' as const,
              label: isConferencesSite ? 'Suggestions participants' : 'Suggestions candidats',
              badge: candidateActionPendingCount > 0 ? candidateActionPendingCount : undefined,
              badgeTone: 'warn' as const,
            },
          ]
        : qualiopiTabGroup === 'evidence'
          ? [
              { value: 'evidence' as const, label: 'Justificatifs' },
              {
                value: 'institutional' as const,
                label: 'Hors session / institutionnel',
                badge: missingInstitutionalTemplateRows.length + todoInstitutionalTemplateRows.length,
                badgeTone:
                  missingInstitutionalTemplateRows.length + todoInstitutionalTemplateRows.length > 0
                    ? ('warn' as const)
                    : undefined,
              },
              { value: 'library' as const, label: 'Bibliothèque transverse' },
            ]
          : [
              { value: 'programs' as const, label: 'Périmètre des fiches' },
              {
                value: 'preaudit' as const,
                label: 'Pré-audit',
                badge: preAuditBlockerCount > 0 ? preAuditBlockerCount : undefined,
                badgeTone: 'warn' as const,
              },
              { value: 'audit' as const, label: 'Mode audit' },
              { value: 'reference_update' as const, label: 'Mise à jour référentiel' },
            ];

  if (!canManagePrograms || adminView !== 'qualiopi') {
    return null;
  }

  return (
    <section className="mt-8 space-y-8">
      <section className="zone-panel zone-panel-violet">
        <WorkspaceHeader
          eyebrow="Qualité"
          title="Suivi Qualiopi"
          icon={<BarChart3 className="h-5 w-5" />}
          tone="violet"
          stickyActions
          stats={[
            { label: 'Fiches', value: existingPrograms.length },
            { label: 'Justificatifs', value: qualiopiDraftItems.length },
            { label: 'Suggestions', value: visibleQualiopiAutoSuggestions.length },
          ]}
          actions={
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportQualiopiEvidence}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--tx-2)] hover:border-blue-400 hover:text-[var(--accent)]"
              >
                <Download className="h-4 w-4" />
                Exporter
              </button>
              <button
                type="button"
                onClick={persistQualiopiDraftItems}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
              >
                <Save className="h-4 w-4" />
                Enregistrer
              </button>
            </div>
          }
        />

        <div className="mt-6 rounded-xl border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-3 text-sm text-[var(--badge-warn-tx)]">
          {`Les indicateurs affichés s’ajustent automatiquement au périmètre Qualiopi réellement actif sur vos ${
            isConferencesSite ? 'conférences' : 'formations'
          }. Les indicateurs hors scope ne remontent plus dans le pré-audit, le mode audit et les suggestions automatiques.`}
        </div>

        <AdminSectionTabs
          items={[
            { value: 'pilotage', label: 'Suivi quotidien' },
            { value: 'evidence', label: 'Preuves RNQ' },
            { value: 'improvements', label: 'Amélioration continue' },
            { value: 'audit', label: 'Préparer l’audit' },
          ]}
          activeValue={qualiopiTabGroup}
          onChange={(group) => {
            setActiveTab(
              group === 'pilotage'
                ? 'overview'
                : group === 'evidence'
                  ? 'evidence'
                  : group === 'improvements'
                    ? 'suggestions'
                    : 'preaudit'
            );
          }}
          className="mt-6"
        />
        <AdminSectionTabs items={qualiopiTabItems} activeValue={activeTab} onChange={setActiveTab} className="mt-3" />

        {activeTab === 'overview' && (
          <div className="mt-6 space-y-5">
            <section className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Publication site</p>
                  <h3 className="mt-2 text-lg font-bold text-[var(--tx-1)]">Les résultats publics se pilotent désormais dans le contenu du site</h3>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-[var(--tx-2)]">
                    Les chiffres, témoignages et textes de la page <span className="font-semibold text-[var(--tx-1)]">Nos résultats</span> ne sont plus édités dans Qualiopi.
                    Ils sont regroupés dans <span className="font-semibold text-[var(--tx-1)]">Contenu → Résultats & témoignages</span> pour éviter le doublon.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openSiteResultsContent}
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)]"
                >
                  <BarChart3 className="h-4 w-4" />
                  Ouvrir Résultats & témoignages
                </button>
              </div>
            </section>

            <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
              <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                <h3 className="text-lg font-bold text-[var(--tx-1)]">Périmètre des fiches</h3>
                <p className="mt-1 text-sm text-[var(--tx-3)]">
                  {isConferencesSite
                    ? 'Ce classement sert à séparer les conférences rattachées à la certification périodique, les formats internes et les contenus hors périmètre.'
                    : 'Ce classement sert à séparer formation continue, formation initiale interne, formation certifiante et hors périmètre.'}
                </p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {qualiopiScopeSummaries.map((summary) => (
                    <div key={summary.value} className="rounded-xl bg-[var(--card-bg)] px-4 py-3 ring-1 ring-inset ring-[var(--bd-hi)]">
                      <p className="text-2xl font-bold text-[var(--tx-1)]">{summary.count}</p>
                      <p className="mt-1 text-xs font-semibold text-[var(--tx-3)]">{summary.label}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--tx-1)]">Maturité de préparation audit</h3>
                    <p className="mt-1 text-sm text-[var(--tx-3)]">
                      Progression visuelle par critère et score global de préparation du dossier Qualiopi.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-4 py-3 text-right">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Prêt à l’audit</p>
                    <p className="mt-1 text-3xl font-bold text-[var(--tx-1)]">{Math.round(globalReadinessPercent)}%</p>
                    <p className="mt-2 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--tx-3)]">Qualité des preuves</p>
                    <p className="mt-1 text-xl font-bold text-[var(--tx-1)]">{Math.round(globalEvidenceQualityScore)}%</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {criterionProgress.map((item) => (
                    <ProgressRing
                      key={item.criterion.id}
                      percent={item.readyPercent}
                      label={`Critère ${item.criterion.number} · ${item.criterion.shortTitle}`}
                      helper={`${item.readyCount}/${item.indicatorCount} indicateurs prêts · ${item.coverageCount}/${item.indicatorCount} couverts`}
                    />
                  ))}
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {criterionQualityProgress.map((item) => (
                    <ProgressRing
                      key={`quality-${item.criterion.id}`}
                      percent={item.score}
                      label={`Qualité · Critère ${item.criterion.number}`}
                      helper={
                        item.itemCount > 0
                          ? `${item.itemCount} justificatif(s) évalué(s)`
                          : 'Aucun justificatif encore qualifié'
                      }
                    />
                  ))}
                </div>
              </section>
            </div>

            <div className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
              <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                <h3 className="text-lg font-bold text-[var(--tx-1)]">Avancement des justificatifs</h3>
                <p className="mt-1 text-sm text-[var(--tx-3)]">
                  Les statuts permettent de préparer l’audit, puis de suivre les preuves à mettre à jour dans le temps.
                </p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {qualiopiEvidenceStats.map((summary) => (
                    <div key={summary.value} className={`rounded-xl px-4 py-3 ring-1 ring-inset ${QUALIOPI_STATUS_STYLES[summary.value]}`}>
                      <p className="text-2xl font-bold">{summary.count}</p>
                      <p className="mt-1 text-xs font-semibold">{summary.label}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--tx-1)]">Alertes de rafraîchissement</h3>
                    <p className="mt-1 text-sm text-[var(--tx-3)]">
                      Justificatifs à mettre à jour rapidement avant dérive des dates de rappel.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full bg-[var(--badge-err-bg)] px-3 py-1 text-xs font-semibold text-[var(--badge-err-tx)]">
                      {overdueItems.length} dépassé(s)
                    </span>
                    <span className="rounded-full bg-[var(--badge-warn-bg)] px-3 py-1 text-xs font-semibold text-[var(--badge-warn-tx)]">
                      {dueSoonItems.length} à rafraîchir sous 30 jours
                    </span>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-err-tx)]">Rappels dépassés</p>
                    <div className="mt-3 space-y-2">
                      {overdueItems.slice(0, 5).map((item) => (
                        <div key={`overdue-${item.id}`} className="rounded-lg border border-[var(--badge-err-bd)] bg-[var(--card-bg)] px-3 py-2">
                          <p className="text-sm font-semibold text-[var(--tx-1)]">{item.title}</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">{item.dueDate} · {item.owner || 'Responsable à préciser'}</p>
                        </div>
                      ))}
                      {overdueItems.length === 0 ? (
                        <p className="text-sm text-[var(--tx-2)]">Aucun rappel dépassé actuellement.</p>
                      ) : null}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-warn-tx)]">À rafraîchir sous 30 jours</p>
                    <div className="mt-3 space-y-2">
                      {dueSoonItems.slice(0, 5).map((item) => (
                        <div key={`due-soon-${item.id}`} className="rounded-lg border border-[var(--badge-warn-bd)] bg-[var(--card-bg)] px-3 py-2">
                          <p className="text-sm font-semibold text-[var(--tx-1)]">{item.title}</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">{item.dueDate} · {item.owner || 'Responsable à préciser'}</p>
                        </div>
                      ))}
                      {dueSoonItems.length === 0 ? (
                        <p className="text-sm text-[var(--tx-2)]">Aucun justificatif à rafraîchir dans les 30 jours.</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
              <h3 className="text-lg font-bold text-[var(--tx-1)]">Journal d’audit Qualiopi</h3>
              <p className="mt-1 text-sm text-[var(--tx-3)]">
                Traçabilité des enregistrements et des mises à jour du suivi Qualiopi.
              </p>
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {recentQualiopiActivityLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
                    <p className="text-sm font-semibold text-[var(--tx-1)]">{log.actorLabel || log.actorRole}</p>
                    <p className="mt-1 text-xs text-[var(--tx-3)]">{new Date(log.occurredAt).toLocaleString('fr-FR')}</p>
                    <p className="mt-3 text-sm text-[var(--tx-2)]">
                      {Array.isArray(log.details.updatedItems) && log.details.updatedItems.length > 0
                        ? `Mises à jour : ${String(log.details.updatedItems.slice(0, 3).join(' · '))}`
                        : Array.isArray(log.details.addedItems) && log.details.addedItems.length > 0
                          ? `Ajouts : ${String(log.details.addedItems.slice(0, 3).join(' · '))}`
                          : `Enregistrement de ${String(log.details.itemCount ?? 0)} justificatif(s)`}
                    </p>
                  </div>
                ))}
                {recentQualiopiActivityLogs.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-input)] px-4 py-5 text-sm text-[var(--tx-2)]">
                    Aucune trace Qualiopi récente pour le moment.
                  </p>
                ) : null}
              </div>
            </section>

            <div className="grid gap-4 xl:grid-cols-[0.82fr_1.18fr]">
              <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--tx-1)]">Workflow de validation audit</h3>
                    <p className="mt-1 text-sm text-[var(--tx-3)]">
                      Différenciez ce qui est simplement saisi de ce qui est réellement prêt à être présenté pendant l’audit.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] px-4 py-3 text-right">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-ok-tx)]">Validés pour audit</p>
                    <p className="mt-1 text-3xl font-bold text-[var(--tx-1)]">{validatedAuditCount}</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {workflowStats.map((summary) => (
                    <div
                      key={`workflow-stat-${summary.value}`}
                      className={`rounded-xl px-4 py-3 ring-1 ring-inset ${QUALIOPI_AUDIT_WORKFLOW_STYLES[summary.value]}`}
                    >
                      <p className="text-2xl font-bold">{summary.count}</p>
                      <p className="mt-1 text-xs font-semibold">{summary.label}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                <h3 className="text-lg font-bold text-[var(--tx-1)]">À faire cette semaine</h3>
                <p className="mt-1 text-sm text-[var(--tx-3)]">
                  Vue opérationnelle rapide pour les preuves à compléter, rafraîchir ou reclasser avant l’audit.
                </p>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--badge-err-tx)]">Rappels dépassés</p>
                    <p className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{overdueItems.length}</p>
                  </div>
                  <div className="rounded-xl border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--badge-warn-tx)]">À rafraîchir sous 30 jours</p>
                    <p className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{dueSoonItems.length}</p>
                  </div>
                  <div className="rounded-xl border border-blue-200 bg-[var(--badge-info-bg)] px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">Prêtes sans pièce</p>
                    <p className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{itemsWithoutAttachment.length}</p>
                  </div>
                  <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">Liées à une fiche inactive</p>
                    <p className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{itemsLinkedToInactivePrograms.length}</p>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  {[
                    ...overdueItems.slice(0, 2),
                    ...dueSoonItems.slice(0, 2),
                    ...itemsLinkedToInactivePrograms.slice(0, 2),
                  ]
                    .slice(0, 5)
                    .map((item) => (
                      <div key={`weekly-focus-${item.id}`} className="rounded-lg border border-[var(--bd)] bg-[var(--bg-input)] px-3 py-3">
                        <p className="text-sm font-semibold text-[var(--tx-1)]">{item.title}</p>
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          {item.owner || 'Responsable à préciser'}
                          {item.dueDate ? ` · rappel ${item.dueDate}` : ''}
                          {item.relatedProgramId && programsById.get(item.relatedProgramId)
                            ? ` · ${programsById.get(item.relatedProgramId)?.title}`
                            : ''}
                        </p>
                      </div>
                    ))}
                  {overdueItems.length === 0 &&
                  dueSoonItems.length === 0 &&
                  itemsWithoutAttachment.length === 0 &&
                  itemsLinkedToInactivePrograms.length === 0 ? (
                    <p className="text-sm text-[var(--tx-2)]">Aucune alerte opérationnelle forte cette semaine.</p>
                  ) : null}
                </div>
              </section>
            </div>

            <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-[var(--tx-1)]">Pilotage par responsable</h3>
                  <p className="mt-1 text-sm text-[var(--tx-3)]">
                    Repérez rapidement qui porte encore des justificatifs à compléter, puis exportez ou relancez au besoin.
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-3">
                {ownerActionRows.length > 0 ? (
                  ownerActionRows.map((row) => (
                    <div key={`owner-row-${row.owner}`} className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[var(--tx-1)]">{row.owner}</p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">
                            {row.totalCount} justificatif(s) · {row.actionableCount} action(s) en cours
                            {row.ownerEmail ? ` · ${row.ownerEmail}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <span className="rounded-full bg-[var(--badge-err-bg)] px-3 py-1 text-xs font-semibold text-[var(--badge-err-tx)]">
                            {row.overdueCount} en retard
                          </span>
                          <span className="rounded-full bg-[var(--badge-warn-bg)] px-3 py-1 text-xs font-semibold text-[var(--badge-warn-tx)]">
                            {row.dueSoonCount} à 30 jours
                          </span>
                          <span className="rounded-full bg-[var(--badge-info-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                            {row.noAttachmentCount} sans pièce
                          </span>
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => downloadOwnerActionList(row.owner)}
                          className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                        >
                          <Download className="h-4 w-4" />
                          Exporter sa liste d’actions
                        </button>
                        {row.ownerEmail ? (
                          <button
                            type="button"
                            onClick={() => openOwnerReminderMail(row.owner, row.ownerEmail)}
                            className="inline-flex items-center gap-2 rounded-md border border-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10"
                          >
                            <Link2 className="h-4 w-4" />
                            Relance rapide par e-mail
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-input)] px-4 py-5 text-sm text-[var(--tx-2)]">
                    Ajoutez des responsables sur les justificatifs pour activer ce pilotage.
                  </p>
                )}
              </div>
            </section>
          </div>
        )}
      </section>

      {activeTab === 'programs' && (
      <section className="zone-panel zone-panel-slate">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold text-[var(--tx-1)]">Formations et périmètre qualité</h3>
            <p className="mt-1 text-sm text-[var(--tx-2)]">
              Modifiez le périmètre depuis la fiche complète pour garder une source unique de vérité.
            </p>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-[var(--bd)] text-sm">
            <thead className="bg-[var(--card-bg)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--tx-3)]">
              <tr>
                <th className="px-3 py-3">Formation</th>
                <th className="px-3 py-3">Périmètre Qualiopi</th>
                <th className="px-3 py-3">Sessions</th>
                <th className="px-3 py-3">Indicateurs reliés</th>
                <th className="px-3 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bd)] bg-[var(--card-bg)]">
              {existingPrograms.map((program) => {
                const programCoverage = programIndicatorCoverage.get(program.id) ?? {
                  indicatorNumbers: [],
                  evidenceCount: 0,
                  suggestionCount: 0,
                };

                return (
                  <tr key={`qualiopi-program-${program.id}`}>
                    <td className="min-w-[260px] px-3 py-4 align-top">
                      <p className="font-semibold text-[var(--tx-1)]">{program.title}</p>
                      <ProgramTags category={program.category} subcategories={program.subcategories} size="xs" className="mt-2" />
                    </td>
                    <td className="px-3 py-4 align-top">
                      <span className="rounded-full bg-[var(--badge-ok-bg)] px-3 py-1 text-xs font-semibold text-[var(--badge-ok-tx)] ring-1 ring-inset ring-[var(--badge-ok-bd)]">
                        {QUALIOPI_SCOPE_LABELS[program.qualiopiScope]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 align-top text-[var(--tx-2)]">
                      {program.sessions.length} session(s)
                    </td>
                    <td className="min-w-[220px] px-3 py-4 align-top">
                      {programCoverage.indicatorNumbers.length > 0 ? (
                        <>
                          <div className="flex flex-wrap gap-2">
                            {programCoverage.indicatorNumbers.map((indicatorNumber) => (
                              <span
                                key={`program-indicator-${program.id}-${indicatorNumber}`}
                                className="rounded-full bg-[var(--badge-info-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]"
                              >
                                Ind. {indicatorNumber}
                              </span>
                            ))}
                          </div>
                          <p className="mt-2 text-xs text-[var(--tx-3)]">
                            {programCoverage.evidenceCount} justificatif(s) relié(s) · {programCoverage.suggestionCount} proposition(s) automatiques
                          </p>
                        </>
                      ) : (
                        <p className="text-sm text-[var(--tx-3)]">
                          Aucun rattachement automatique détecté pour le moment.
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-4 align-top">
                      <button
                        type="button"
                        onClick={() => beginEditProgram(program)}
                        className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                      >
                        <Pencil className="h-4 w-4" />
                        Modifier la fiche
                      </button>
                    </td>
                  </tr>
                );
              })}
              {existingPrograms.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-[var(--tx-3)]">
                    {isConferencesSite ? 'Aucune conférence à classer pour le moment.' : 'Aucune formation à classer pour le moment.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {activeTab === 'suggestions' && (
      <section className="zone-panel zone-panel-violet">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[var(--accent-subtle)] p-3 text-[var(--accent)] ring-1 ring-inset ring-[var(--accent-border)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-[var(--tx-1)]">Justificatifs proposés automatiquement</h3>
              <p className="mt-1 text-sm text-[var(--tx-2)]">
                {`Ces propositions s'appuient sur les fiches ${isConferencesSite ? 'conférence' : 'formation'}, les inscriptions, les ${
                  isConferencesSite ? 'présences' : 'check-ins Jour J'
                }, les questionnaires, les documents reliés et le journal documentaire. L'administrateur garde la validation finale avant intégration au suivi Qualiopi.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <AiActionButton
              label={isGeneratingSuggestionsAiReport ? 'Analyse IA en cours…' : 'Analyse IA des suggestions'}
              icon={<Sparkles className="h-4 w-4" />}
              onClick={() => {
                void handleGenerateSuggestionsAiReport();
              }}
              disabled={isGeneratingSuggestionsAiReport}
            />
            {suggestionsAiReport ? (
              <button
                type="button"
                onClick={() => openStoredAiReport(suggestionsAiReport)}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--bd)] px-4 py-2 text-sm font-semibold text-[var(--tx-1)] hover:bg-[var(--bg-input)]"
              >
                <BarChart3 className="h-4 w-4" />
                Consulter le rapport IA
              </button>
            ) : null}
            {visibleQualiopiAutoSuggestions.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={openQualiopiSuggestionAuditPack}
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)]"
                >
                  <Download className="h-4 w-4" />
                  Exporter le pack PDF audit
                </button>
                <button
                  type="button"
                  onClick={validateAllQualiopiSuggestions}
                  disabled={pendingQualiopiSuggestionKeys.length > 0}
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  Valider toutes les propositions visibles
                </button>
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-6 grid gap-4">
          {visibleQualiopiAutoSuggestions.map((suggestion) => {
            const indicator = qualiopiIndicatorById.get(suggestion.indicatorId);
            const criterion = qualiopiCriterionById.get(suggestion.criterionId);
            const isPending = pendingQualiopiSuggestionKeys.includes(suggestion.proposalKey);

            return (
              <div key={suggestion.proposalKey} className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--tx-1)] ring-1 ring-inset ring-[var(--accent-border)]">
                        Critère {criterion?.number ?? '?'}
                      </span>
                      <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                        Indicateur {indicator?.number ?? '?'}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${QUALIOPI_SUGGESTION_CONFIDENCE_STYLES[suggestion.confidence]}`}
                      >
                        {QUALIOPI_SUGGESTION_CONFIDENCE_LABELS[suggestion.confidence]}
                      </span>
                    </div>
                    <div>
                      <h4 className="text-lg font-bold text-[var(--tx-1)]">{suggestion.title}</h4>
                      <p className="mt-1 text-sm text-[var(--tx-3)]">{indicator?.title ?? suggestion.rationale}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openQualiopiSuggestionAuditPreview(suggestion)}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      Synthèse PDF audit
                    </button>
                    <button
                      type="button"
                      onClick={() => exportQualiopiSuggestionDraft(suggestion)}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      Exporter le brouillon
                    </button>
                    <button
                      type="button"
                      onClick={() => void validateQualiopiSuggestion(suggestion)}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      {isPending ? 'Validation...' : 'Valider ce justificatif'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHiddenQualiopiSuggestionKeys((current) => [...current, suggestion.proposalKey])}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-md border border-[var(--bd-hi)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <EyeOff className="h-4 w-4" />
                      Masquer
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
                  <div className="rounded-xl bg-[var(--bg-surface)] p-4 ring-1 ring-inset ring-[var(--bd)]">
                    <p className="text-sm font-bold uppercase tracking-[0.14em] text-[var(--tx-1)]">
                      Justificatif proposé
                    </p>
                    <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">{suggestion.expectedEvidence}</p>
                    <p className="mt-3 text-sm text-[var(--tx-3)]">{suggestion.reminderNote}</p>
                  </div>

                  <div className="space-y-3 rounded-xl bg-[var(--bg-surface)] p-4 ring-1 ring-inset ring-[var(--bd)]">
                    <div>
                      <p className="text-sm font-bold uppercase tracking-[0.14em] text-[var(--tx-1)]">
                        Pourquoi cette proposition
                      </p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">{suggestion.rationale}</p>
                    </div>

                    {suggestion.sourceLabels.length > 0 && (
                      <div>
                        <p className="text-sm font-bold uppercase tracking-[0.14em] text-[var(--tx-1)]">
                          Sources détectées
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {suggestion.sourceLabels.map((label) => (
                            <span
                              key={`${suggestion.proposalKey}-${label}`}
                              className="rounded-full border border-[var(--bd)] bg-[var(--bg-input)] px-3 py-1 text-xs font-semibold text-[var(--tx-1)]"
                            >
                              {label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid gap-2 text-sm text-[var(--tx-3)]">
                      <div>
                          <span className="font-semibold text-[var(--tx-1)]">Responsable proposé :</span> {suggestion.owner}
                      </div>
                      {suggestion.relatedDocumentTitle && (
                        <div>
                          <span className="font-semibold text-[var(--tx-1)]">Support relié :</span>{' '}
                          {suggestion.relatedDocumentTitle}
                        </div>
                      )}
                      {suggestion.relatedProgramId && (
                        <div>
                          <span className="font-semibold text-[var(--tx-1)]">{isConferencesSite ? 'Conférence reliée' : 'Formation reliée'} :</span>{' '}
                          {existingPrograms.find((program) => program.id === suggestion.relatedProgramId)?.title ?? (isConferencesSite ? 'Conférence ciblée' : 'Formation ciblée')}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {visibleQualiopiAutoSuggestions.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[var(--accent-border)] bg-[var(--accent-subtle)] px-5 py-6 text-sm text-[var(--tx-1)]">
              <p className="font-semibold">Aucune nouvelle proposition automatique pour l’instant.</p>
              <p className="mt-2 text-[var(--tx-2)]">
                Les propositions disparaissent automatiquement une fois validées. Si les données du site évoluent
                (nouveaux questionnaires, nouvelles sessions, nouveaux documents, nouveaux résultats), de nouvelles
                suggestions réapparaîtront ici.
              </p>
            </div>
          )}
        </div>
      </section>
      )}

      {activeTab === 'candidateSuggestions' && (
      <section className="zone-panel zone-panel-violet">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[var(--accent-subtle)] p-3 text-[var(--accent)] ring-1 ring-inset ring-[var(--accent-border)]">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-[var(--tx-1)]">{isConferencesSite ? 'Suggestions participants à traiter' : 'Suggestions candidats à traiter'}</h3>
              <p className="mt-1 max-w-3xl text-sm text-[var(--tx-2)]">
                Cette vue compile les verbatim <span className="font-semibold text-[var(--tx-1)]">improvement_suggestions</span> du questionnaire de satisfaction pour créer une todo list Qualiopi exploitable.
                Chaque action reste traçable jusqu’aux extraits {isConferencesSite ? 'participants' : 'candidats'} qui l’ont déclenchée.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <AiActionButton
              label={isGeneratingCandidateActions ? 'Compilation IA en cours…' : isConferencesSite ? 'Compiler les suggestions participants' : 'Compiler les suggestions candidats'}
              icon={<Sparkles className="h-4 w-4" />}
              onClick={() => {
                void handleGenerateCandidateActions();
              }}
              disabled={isGeneratingCandidateActions || candidateImprovementFeedbackEntries.length === 0}
            />
            <button
              type="button"
              onClick={() => {
                void handleSaveCandidateActions();
              }}
              disabled={isSavingCandidateActions || !hasUnsavedCandidateActions}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {isSavingCandidateActions ? 'Enregistrement…' : 'Enregistrer la todo list'}
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-4 xl:grid-cols-4">
          <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Verbatim disponibles</p>
            <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{candidateImprovementFeedbackEntries.length}</p>
            <p className="mt-1 text-sm text-[var(--tx-3)]">{`issus des retours satisfaction ${isConferencesSite ? 'participants' : 'candidats'}`}</p>
          </div>
          <div className="rounded-2xl border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-warn-tx)]">En cours</p>
            <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{candidateActionStatusCounts.in_progress}</p>
            <p className="mt-1 text-sm text-[var(--tx-3)]">actions à suivre ou arbitrer</p>
          </div>
          <div className="rounded-2xl border border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-ok-tx)]">Réalisé</p>
            <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{candidateActionStatusCounts.done}</p>
            <p className="mt-1 text-sm text-[var(--tx-3)]">actions clôturées</p>
          </div>
          <div className="rounded-2xl border border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-err-tx)]">Non réalisable</p>
            <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{candidateActionStatusCounts.not_feasible}</p>
            <p className="mt-1 text-sm text-[var(--tx-3)]">pistes écartées mais tracées</p>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[var(--tx-1)]">Dernière compilation</p>
              <p className="mt-1 text-sm text-[var(--tx-3)]">
                {candidateActionsState.lastGeneratedAt
                  ? `Générée le ${new Date(candidateActionsState.lastGeneratedAt).toLocaleString('fr-FR')}${
                      candidateActionsState.generator ? ` via ${candidateActionsState.generator}` : ''
                    }${candidateActionsState.model ? ` (${candidateActionsState.model})` : ''}.`
                  : 'Aucune compilation IA enregistrée pour le moment.'}
              </p>
            </div>
            {hasUnsavedCandidateActions ? (
              <span className="rounded-full border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-3 py-1 text-xs font-semibold text-[var(--badge-warn-tx)]">
                Modifications non enregistrées
              </span>
            ) : null}
          </div>

          {candidateActionsState.summary ? (
            <p className="mt-3 text-sm leading-6 text-[var(--tx-2)]">{candidateActionsState.summary}</p>
          ) : null}

          {candidateActionsState.keyThemes.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {candidateActionsState.keyThemes.map((theme) => (
                <span
                  key={theme}
                  className="rounded-full border border-[var(--bd)] bg-[var(--bg-input)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)]"
                >
                  {theme}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {isLoadingCandidateActions ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-5 py-6 text-sm text-[var(--tx-2)]">
            {`Chargement des suggestions ${isConferencesSite ? 'participants' : 'candidats'} Qualiopi…`}
          </div>
        ) : candidateImprovementFeedbackEntries.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-5 py-6 text-sm text-[var(--tx-2)]">
            <p className="font-semibold text-[var(--tx-1)]">Aucun verbatim improvement_suggestions trouvé.</p>
            <p className="mt-2">
              {`Dès que des ${isConferencesSite ? 'participants' : 'candidats'} laisseront des pistes d’amélioration dans le questionnaire de satisfaction, tu pourras les compiler ici en actions Qualiopi suivies.`}
            </p>
          </div>
        ) : candidateActionsState.items.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--accent-border)] bg-[var(--accent-subtle)] px-5 py-6 text-sm text-[var(--tx-2)]">
            <p className="font-semibold text-[var(--tx-1)]">La todo list n’est pas encore générée.</p>
            <p className="mt-2">
              Utilise <span className="font-semibold text-[var(--tx-1)]">{isConferencesSite ? 'Compiler les suggestions participants' : 'Compiler les suggestions candidats'}</span> pour transformer les verbatim satisfaction en pistes Qualiopi suivies.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4">
            {[...candidateActionsState.items]
              .sort((left, right) => left.title.localeCompare(right.title, 'fr'))
              .map((action) => (
                <article key={action.id} className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${CANDIDATE_ACTION_STATUS_STYLES[action.status]}`}>
                          {CANDIDATE_IMPROVEMENT_ACTION_STATUS_LABELS[action.status]}
                        </span>
                        <span className="rounded-full border border-[var(--bd)] bg-[var(--bg-input)] px-3 py-1 font-semibold text-[var(--tx-2)]">
                          {action.sourceExcerpts.length} verbatim source{action.sourceExcerpts.length > 1 ? 's' : ''}
                        </span>
                      </div>
                      <h4 className="mt-3 text-lg font-bold text-[var(--tx-1)]">{action.title}</h4>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">{action.summary}</p>
                      {action.rationale ? (
                        <p className="mt-3 text-sm text-[var(--tx-3)]">{action.rationale}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {([
                        { value: 'not_feasible', label: 'Non réalisable', icon: <XCircle className="h-4 w-4" /> },
                        { value: 'in_progress', label: 'En cours', icon: <Clock3 className="h-4 w-4" /> },
                        { value: 'done', label: 'Réalisé', icon: <Check className="h-4 w-4" /> },
                      ] as const).map((option) => {
                        const isActive = action.status === option.value;
                        return (
                          <button
                            key={`${action.id}-${option.value}`}
                            type="button"
                            onClick={() => updateCandidateActionStatus(action.id, option.value)}
                            className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold ring-1 ring-inset transition ${
                              isActive
                                ? CANDIDATE_ACTION_STATUS_STYLES[option.value]
                                : 'bg-[var(--card-bg)] text-[var(--tx-2)] ring-[var(--bd)] hover:bg-[var(--bg-input)]'
                            }`}
                          >
                            {option.icon}
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {action.sourceProgramTitles.length > 0 ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {action.sourceProgramTitles.map((programTitle) => (
                        <span
                          key={`${action.id}-${programTitle}`}
                          className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-3 py-1 text-xs font-semibold text-[var(--accent)]"
                        >
                          {programTitle}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    {action.sourceExcerpts.slice(0, 4).map((source) => (
                      <div
                        key={source.id}
                        className="rounded-xl border border-[var(--bd)] bg-[var(--bg-surface)] p-4"
                      >
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--tx-3)]">
                          {source.programTitle || 'Formation'} · {source.sessionDate || 'Session'}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">“{source.excerpt}”</p>
                        <p className="mt-3 text-xs text-[var(--tx-3)]">
                          {source.respondentLabel}
                          {source.respondentRole ? ` · ${source.respondentRole}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
          </div>
        )}
      </section>
      )}

      {activeTab === 'actions' && (
      <section className="zone-panel zone-panel-rose">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[var(--badge-err-bg)] p-3 text-[var(--badge-err-tx)] ring-1 ring-inset ring-[var(--badge-err-bd)]">
              <RefreshCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-[var(--tx-1)]">Plan d’actions qualité proposé</h3>
              <p className="mt-1 text-sm text-[var(--tx-2)]">
                Cette zone repère automatiquement des pistes d'amélioration à partir des taux de retour,
                incidents documentaires, annulations, validations en attente et écarts de paramétrage. Chaque
                action reste à confirmer par l'administrateur.
              </p>
            </div>
          </div>

          {visibleQualityActionSuggestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openQualityActionAuditPack}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-err-bd)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)]"
              >
                <Download className="h-4 w-4" />
                Exporter le pack PDF actions
              </button>
              <button
                type="button"
                onClick={validateAllQualityActionSuggestions}
                disabled={pendingQualityActionKeys.length > 0}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] px-4 py-2 text-sm font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                Valider toutes les actions visibles
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 grid gap-4">
          {visibleQualityActionSuggestions.map((suggestion) => {
            const indicator = qualiopiIndicatorById.get(suggestion.indicatorId);
            const criterion = qualiopiCriterionById.get(suggestion.criterionId);
            const isPending = pendingQualityActionKeys.includes(suggestion.proposalKey);

            return (
              <div key={suggestion.proposalKey} className="rounded-2xl border border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--badge-err-tx)] ring-1 ring-inset ring-[var(--badge-err-bd)]">
                        Critère {criterion?.number ?? '?'}
                      </span>
                      <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                        Indicateur {indicator?.number ?? '?'}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${QUALIOPI_ACTION_PRIORITY_STYLES[suggestion.priority]}`}
                      >
                        {QUALIOPI_ACTION_PRIORITY_LABELS[suggestion.priority]}
                      </span>
                    </div>
                    <div>
                      <h4 className="text-lg font-bold text-[var(--tx-1)]">{suggestion.title}</h4>
                      <p className="mt-1 text-sm text-[var(--tx-3)]">{indicator?.title ?? suggestion.rationale}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openQualityActionAuditPreview(suggestion)}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-err-bd)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      Synthèse PDF audit
                    </button>
                    <button
                      type="button"
                      onClick={() => exportQualityActionDraft(suggestion)}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-err-bd)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      Exporter le brouillon
                    </button>
                    <button
                      type="button"
                      onClick={() => void validateQualityActionSuggestion(suggestion)}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-md bg-rose-600 px-4 py-2 text-sm font-semibold text-[var(--tx-1)] hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      {isPending ? 'Validation...' : 'Valider cette action'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHiddenQualityActionKeys((current) => [...current, suggestion.proposalKey])}
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-md border border-[var(--bd-hi)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <EyeOff className="h-4 w-4" />
                      Masquer
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
                  <div className="space-y-4 rounded-xl bg-[var(--card-bg)] p-4 ring-1 ring-inset ring-[var(--badge-err-bd)]">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-err-tx)]">Constat</p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">{suggestion.issueSummary}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-err-tx)]">
                        Action proposée
                      </p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">{suggestion.proposedAction}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-err-tx)]">
                        Résultat attendu
                      </p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">{suggestion.expectedOutcome}</p>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl bg-[var(--card-bg)] p-4 ring-1 ring-inset ring-[var(--badge-err-bd)]">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-err-tx)]">
                        Pourquoi cette action
                      </p>
                      <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">{suggestion.rationale}</p>
                    </div>

                    <div className="grid gap-2 text-sm text-[var(--tx-3)]">
                      <div>
                        <span className="font-semibold text-[var(--tx-1)]">Responsable proposé :</span> {suggestion.owner}
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--tx-1)]">Échéance proposée :</span>{' '}
                        {suggestion.dueDate || 'À définir'}
                      </div>
                    </div>

                    {suggestion.sourceLabels.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--badge-err-tx)]">
                          Sources détectées
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {suggestion.sourceLabels.map((label) => (
                            <span
                              key={`${suggestion.proposalKey}-${label}`}
                              className="rounded-full bg-[var(--badge-err-bg)] px-3 py-1 text-xs font-semibold text-[var(--badge-err-tx)] ring-1 ring-inset ring-[var(--badge-err-bd)]"
                            >
                              {label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {visibleQualityActionSuggestions.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)]/30 px-5 py-6 text-sm text-[var(--badge-err-tx)]">
              <p className="font-semibold">Aucune action qualité supplémentaire à proposer pour l’instant.</p>
              <p className="mt-2 text-[var(--badge-err-tx)]">
                Cette zone se nourrit des incidents, annulations, taux de retour et écarts visibles dans
                l’application. De nouvelles actions réapparaîtront si de nouveaux signaux qualité sont détectés.
              </p>
            </div>
          )}
        </div>
      </section>
      )}

      {activeTab === 'reference_update' && (
        <section className="zone-panel zone-panel-violet">
          <div className="max-w-4xl">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">Assistant RNQ</p>
            <h3 className="mt-2 text-2xl font-bold text-[var(--tx-1)]">Mise à jour référentiel Qualiopi</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--tx-3)]">Importez un fichier JSON structuré. Les correspondances explicites sont proposées automatiquement ; les autres restent à vérifier avant toute activation.</p>
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <label className="block text-sm font-semibold text-[var(--tx-1)]">Fichier référentiel JSON
              <input type="file" accept="application/json,.json" className="mt-2 block w-full text-sm text-[var(--tx-2)]" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  try {
                    const reference = parseRnqReferenceImport(JSON.parse(String(reader.result ?? '')));
                    if (!reference) throw new Error('format');
                    setRnqReference(reference);
                    setRnqProposals(buildRnqMigrationProposals(qualiopiDraftItems, reference));
                    setRnqImportError('');
                  } catch { setRnqReference(null); setRnqProposals([]); setRnqImportError('Format invalide. Le fichier doit contenir version et indicators (id, number, criterionId, title, replaces optionnel).'); }
                };
                reader.readAsText(file);
              }} />
            </label>
            {rnqReference && <span className="rounded-xl border border-[var(--badge-info-bd)] bg-[var(--badge-info-bg)] px-4 py-3 text-sm font-semibold text-[var(--badge-info-tx)]">Version importée : {rnqReference.version}</span>}
          </div>
          {rnqImportError && <p className="mt-4 rounded-xl border border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] px-4 py-3 text-sm text-[var(--badge-err-tx)]">{rnqImportError}</p>}
          {rnqReference && (
            <div className="mt-6">
              <div className="grid gap-3 md:grid-cols-3">
                <div className="inset-card"><p className="text-xs uppercase tracking-wide text-[var(--tx-3)]">Indicateurs importés</p><p className="mt-2 text-2xl font-bold text-[var(--tx-1)]">{rnqReference.indicators.length}</p></div>
                <div className="inset-card"><p className="text-xs uppercase tracking-wide text-[var(--tx-3)]">Migrations certaines</p><p className="mt-2 text-2xl font-bold text-[var(--badge-ok-tx)]">{rnqProposals.filter((item) => item.confidence === 'certain').length}</p></div>
                <div className="inset-card"><p className="text-xs uppercase tracking-wide text-[var(--tx-3)]">À valider</p><p className="mt-2 text-2xl font-bold text-[var(--badge-warn-tx)]">{rnqProposals.filter((item) => item.confidence === 'review').length}</p></div>
              </div>
              <div className="mt-5 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)]">
                {rnqProposals.map((proposal) => <div key={proposal.evidenceId} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bd)] px-4 py-3 text-sm last:border-0"><span className="font-medium text-[var(--tx-1)]">{proposal.title}</span><span className={proposal.confidence === 'certain' ? 'badge-ok rounded-full px-3 py-1 text-xs' : 'badge-warn rounded-full px-3 py-1 text-xs'}>{proposal.confidence === 'certain' ? 'Migration certaine' : 'Validation requise'}</span></div>)}
              </div>
              <div className="mt-5 flex flex-wrap gap-3"><button type="button" onClick={() => { setQualiopiDraftItems(applyCertainRnqMigration(qualiopiDraftItems, rnqProposals)); setFeedback({ tone: 'success', message: 'Correspondances certaines appliquées au brouillon. Vérifiez les cas restants puis enregistrez.' }); }} className="btn-primary">Appliquer les correspondances certaines</button><button type="button" onClick={() => downloadTextFile(`rnq-migration-${rnqReference.version}.json`, JSON.stringify({ reference: rnqReference, proposals: rnqProposals }, null, 2), 'application/json') } className="btn-secondary">Télécharger le rapport</button></div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'evidence' && (
      <section className="zone-panel zone-panel-cyan">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold text-[var(--tx-1)]">Justificatifs et rappels par critère</h3>
            <p className="mt-1 text-sm text-[var(--tx-2)]">
              Chaque critère contient ses indicateurs. Les justificatifs se rangent directement sous le bon indicateur, sans quitter la carte en cours d'édition.
            </p>
          </div>
          <button
            type="button"
            onClick={persistQualiopiDraftItems}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
          >
            <Save className="h-4 w-4" />
            Enregistrer les changements
          </button>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">
          <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
            <div className="flex items-center gap-2 text-[var(--tx-3)]">
              <Search className="h-4 w-4" />
              <span className="text-xs font-semibold uppercase tracking-[0.16em]">Recherche</span>
            </div>
            <input
              type="text"
              value={evidenceSearchTerm}
              onChange={(event) => setEvidenceSearchTerm(event.target.value)}
              placeholder="Titre, preuve, document, lien..."
              className="mt-3 w-full rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-2.5 text-sm text-[var(--tx-1)] outline-none transition focus:border-[var(--accent-border)]"
            />
          </div>

          <SelectField
            label="Filtre indicateur"
            value={evidenceIndicatorFilter}
            onChange={setEvidenceIndicatorFilter}
            className="min-w-0"
            selectClassName="text-[13px] leading-5"
            options={[
              { value: '', label: 'Tous les indicateurs' },
              ...Object.values(QUALIOPI_INDICATORS_BY_CRITERION)
                .flat()
                .map((indicator) => ({
                  value: indicator.id,
                  label: `Indicateur ${indicator.number} - ${indicator.title}`,
                })),
            ]}
          />

          <SelectField
            label="Statut"
            value={evidenceStatusFilter}
            onChange={(value) => setEvidenceStatusFilter(value as 'all' | QualiopiEvidenceStatus)}
            className="min-w-0"
            selectClassName="text-[13px] leading-5"
            options={[{ value: 'all', label: 'Tous les statuts' }, ...QUALIOPI_STATUS_OPTIONS]}
          />

          <SelectField
            label="Workflow audit"
            value={evidenceWorkflowFilter}
            onChange={(value) => setEvidenceWorkflowFilter(value as 'all' | QualiopiAuditWorkflowStatus)}
            className="min-w-0"
            selectClassName="text-[13px] leading-5"
            options={[{ value: 'all', label: 'Tous les workflows' }, ...QUALIOPI_AUDIT_WORKFLOW_OPTIONS]}
          />

          <SelectField
            label="Responsable"
            value={evidenceOwnerFilter}
            onChange={(value) => setEvidenceOwnerFilter(value as 'all' | string)}
            className="min-w-0"
            selectClassName="text-[13px] leading-5"
            options={[
              { value: 'all', label: 'Tous les responsables' },
              ...ownerOptions.map((owner) => ({ value: owner, label: owner })),
            ]}
          />

          <SelectField
            label="Portée"
            value={evidenceRelationFilter}
            onChange={(value) => setEvidenceRelationFilter(value as 'all' | 'linked' | 'transverse')}
            className="min-w-0"
            selectClassName="text-[13px] leading-5"
            options={[
              { value: 'all', label: 'Toutes les preuves' },
              { value: 'linked', label: 'Liées à une fiche' },
              { value: 'transverse', label: 'Transverses' },
            ]}
          />

          <SelectField
            label="Campagne audit"
            value={evidenceCampaignFilter}
            onChange={(value) => setEvidenceCampaignFilter(value as 'all' | string)}
            className="min-w-0"
            selectClassName="text-[13px] leading-5"
            options={[
              { value: 'all', label: 'Toutes les campagnes' },
              ...campaignOptions.map((campaign) => ({ value: campaign, label: campaign })),
            ]}
          />

          <SelectField
            label="Échéance / pièces"
            value={evidenceDueFilter}
            onChange={(value) =>
              setEvidenceDueFilter(
                value as 'all' | 'due_30' | 'overdue' | 'with_attachment' | 'without_attachment'
              )
            }
            className="min-w-0"
            selectClassName="text-[13px] leading-5"
            options={[
              { value: 'all', label: 'Tout afficher' },
              { value: 'due_30', label: 'À rafraîchir sous 30 jours' },
              { value: 'overdue', label: 'Rappels dépassés' },
              { value: 'with_attachment', label: 'Avec pièce ou lien' },
              { value: 'without_attachment', label: 'Sans pièce ni lien' },
            ]}
          />
        </div>

        <div className="mt-6 space-y-5">
          {QUALIOPI_CRITERIA.map((criterion) => {
            const criterionIndicators = QUALIOPI_INDICATORS_BY_CRITERION[criterion.id] ?? [];
            const criterionItems = filteredQualiopiDraftItems
              .filter((item) => item.criterionId === criterion.id)
              .sort((left, right) => {
                const leftIndicator = qualiopiIndicatorById.get(left.indicatorId)?.number ?? 999;
                const rightIndicator = qualiopiIndicatorById.get(right.indicatorId)?.number ?? 999;

                if (leftIndicator !== rightIndicator) {
                  return leftIndicator - rightIndicator;
                }

                return left.title.localeCompare(right.title);
              });

            return (
              <section key={criterion.id} className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                      Critère {criterion.number}
                    </p>
                    <h4 className="mt-1 text-lg font-bold text-[var(--tx-1)]">{criterion.shortTitle}</h4>
                    <p className="mt-1 text-sm text-[var(--tx-3)]">{criterion.title}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                      {criterionIndicators.length} indicateur(s)
                    </span>
                    <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                      {criterionItems.length} justificatif(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => addQualiopiDraftItem(criterion.id)}
                      className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                    >
                      <Plus className="h-4 w-4" />
                      Ajouter un justificatif
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 xl:grid-cols-2">
                  {criterionIndicators.map((indicator) => (
                    <div key={indicator.id} className="rounded-xl bg-[var(--card-bg)] px-4 py-3 ring-1 ring-inset ring-[var(--bd-hi)]">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                            Indicateur {indicator.number}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[var(--tx-1)]">{indicator.title}</p>
                        </div>
                        <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--tx-3)] ring-1 ring-inset ring-[var(--bd-hi)]">
                          {getQualiopiApplicabilityLabel(indicator.applicability)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid gap-4">
                  {criterionItems.map((item) => {
                    const dueStatus = getQualiopiDueStatus(item);
                    const indicator = qualiopiIndicatorById.get(item.indicatorId);
                    const historyEntries = evidenceHistoryByTitle.get(item.title) ?? [];

                    return (
                      <div key={item.id} className="rounded-[1.3rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm shadow-sm">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-wrap gap-2 text-xs">
                            <span className="rounded-full bg-[var(--badge-info-bg)] px-3 py-1 font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                              Indicateur {indicator?.number ?? '?'}
                            </span>
                            {item.sourceKind === 'automatic' && (
                              <span className="rounded-full bg-[var(--accent-subtle)] px-3 py-1 font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--accent-border)]">
                                Proposition automatique validée
                              </span>
                            )}
                            <span className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${QUALIOPI_STATUS_STYLES[item.status]}`}>
                              {QUALIOPI_EVIDENCE_STATUS_LABELS[item.status]}
                            </span>
                            <span className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${QUALIOPI_AUDIT_WORKFLOW_STYLES[item.auditWorkflowStatus]}`}>
                              {QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus]}
                            </span>
                            <span className={`rounded-full px-3 py-1 font-semibold ${dueStatus.className}`}>
                              {dueStatus.label}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeQualiopiDraftItem(item.id)}
                            className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-err-bd)] px-3 py-2 text-xs font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)]"
                          >
                            <Trash2 className="h-4 w-4" />
                            Supprimer
                          </button>
                        </div>

                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <Field
                            label="Intitulé du justificatif"
                            value={item.title}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'title', value)}
                          />
                          <SelectField
                            label="Indicateur"
                            value={item.indicatorId}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'indicatorId', value)}
                            options={criterionIndicators.map((option) => ({
                              value: option.id,
                              label: `Indicateur ${option.number} - ${option.title}` }))}
                          />
                          <SelectField
                            label="Statut"
                            value={item.status}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'status', value as QualiopiEvidenceStatus)}
                            options={QUALIOPI_STATUS_OPTIONS}
                          />
                          <SelectField
                            label="Workflow audit"
                            value={item.auditWorkflowStatus}
                            onChange={(value) => {
                              const nextValue = value as QualiopiAuditWorkflowStatus;
                              updateQualiopiDraftItem(item.id, 'auditWorkflowStatus', nextValue);
                              if (nextValue === 'validated') {
                                updateQualiopiDraftItem(item.id, 'validatedForAuditAt', new Date().toISOString());
                                updateQualiopiDraftItem(item.id, 'validatedForAuditBy', 'Back-office');
                              }
                            }}
                            options={QUALIOPI_AUDIT_WORKFLOW_OPTIONS}
                          />
                          <Field
                            label="Responsable"
                            value={item.owner}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'owner', value)}
                          />
                          <Field
                            label="E-mail responsable"
                            type="email"
                            value={item.ownerEmail ?? ''}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'ownerEmail', value)}
                          />
                          <Field
                            label="Date de rappel"
                            type="date"
                            value={item.dueDate}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'dueDate', value)}
                          />
                          <Field
                            label="Renouvellement attendu (mois)"
                            type="number"
                            value={item.expectedRenewalMonths ? String(item.expectedRenewalMonths) : ''}
                            onChange={(value) =>
                              updateQualiopiDraftItem(
                                item.id,
                                'expectedRenewalMonths',
                                value.trim() ? Math.max(1, Number.parseInt(value, 10) || 1) : undefined
                              )
                            }
                          />
                          <Field
                            label="Campagne / millésime"
                            value={item.auditCampaign ?? ''}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'auditCampaign', value)}
                          />
                          <SelectField
                            label="Formation reliée (optionnel)"
                            value={item.relatedProgramId ?? ''}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'relatedProgramId', value)}
                            options={[
                              { value: '', label: 'Justificatif transverse' },
                              ...existingPrograms.map((program) => ({ value: program.id, label: program.title })),
                            ]}
                          />
                          <label className="block text-sm font-medium text-[var(--tx-1)]">Formateur relié (optionnel)
                            <select disabled={trainerLinkBusy===item.id} className="mt-2 w-full rounded-lg border border-[var(--bd)] bg-[var(--bg-surface)] px-3 py-2" value={item.relatedTrainerUserId || ''} onChange={event=>void linkTrainer(item.id,event.target.value)}>
                              <option value="">Aucun formateur</option>{trainerOptions.map(trainer=><option key={trainer.id} value={trainer.id}>{trainer.full_name}</option>)}
                            </select>
                            {trainerLinkMessage?<span role="alert" className="mt-1 block text-sm">{trainerLinkMessage}</span>:null}
                          </label>
                          <Field
                            label="Document ou dossier relié"
                            value={item.relatedDocumentTitle ?? ''}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'relatedDocumentTitle', value)}
                          />
                        </div>

                        {(() => {
                          const sourceDocument = findRelatedSourceDocument(item);

                          return sourceDocument ? (
                            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--badge-info-bd)] bg-[var(--badge-info-bg)] px-4 py-3">
                              <div>
                                <p className="text-sm font-semibold text-[var(--badge-info-tx)]">Document source identifié</p>
                                <p className="mt-1 text-xs text-[var(--tx-2)]">{sourceDocument.title}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => openDocumentSource(sourceDocument.id)}
                                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--badge-info-bd)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)]"
                              >
                                <BookOpen className="h-4 w-4" />
                                Ouvrir dans Documents
                              </button>
                            </div>
                          ) : null;
                        })()}

                        {(item.validatedForAuditAt || item.validatedForAuditBy) ? (
                          <div className="mt-3 rounded-lg border border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] px-4 py-3 text-sm text-[var(--badge-ok-tx)]">
                            Dernière validation audit : {item.validatedForAuditAt ? new Date(item.validatedForAuditAt).toLocaleString('fr-FR') : 'date non précisée'}
                            {item.validatedForAuditBy ? ` · ${item.validatedForAuditBy}` : ''}
                          </div>
                        ) : null}

                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <TextareaField
                            label="Preuve attendue"
                            value={item.expectedEvidence}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'expectedEvidence', value)}
                            rows={3}
                          />
                          <TextareaField
                            label="Rappel / action à prévoir"
                            value={item.reminderNote}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'reminderNote', value)}
                            rows={3}
                          />
                          <TextareaField
                            label="Commentaire interne (non exporté)"
                            value={item.internalNote ?? ''}
                            onChange={(value) => updateQualiopiDraftItem(item.id, 'internalNote', value)}
                            rows={3}
                          />
                        </div>

                        <div className="mt-4 grid gap-4 xl:grid-cols-2">
                          <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-4">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-[var(--tx-1)]">Pièce jointe audit</p>
                                <p className="mt-1 text-xs text-[var(--tx-3)]">
                                  Importez un PDF, une image ou tout autre document justificatif directement lié à cette preuve.
                                </p>
                              </div>
                              {getQualiopiPrimaryAttachment(item)?.url ? (
                                <a
                                  href={getQualiopiPrimaryAttachment(item)?.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                                >
                                  <Link2 className="h-4 w-4" />
                                  Ouvrir
                                </a>
                              ) : null}
                            </div>

                            {getQualiopiAttachmentItems(item).length > 0 ? (
                              <div className="mt-4 space-y-2">
                                {getQualiopiAttachmentItems(item).map((attachment, attachmentIndex) => (
                                  <div
                                    key={`${item.id}-attachment-${attachment.assetId ?? attachment.url}-${attachmentIndex}`}
                                    className="rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-3"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                      <div>
                                        <p className="text-sm font-semibold text-[var(--tx-1)]">
                                          {attachment.fileName || 'Pièce jointe importée'}
                                        </p>
                                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                                          {attachment.mimeType || 'Type non précisé'}
                                          {typeof attachment.sizeBytes === 'number' && attachment.sizeBytes > 0
                                            ? ` · ${(attachment.sizeBytes / 1024 / 1024).toFixed(2)} Mo`
                                            : ''}
                                        </p>
                                      </div>
                                      <div className="flex flex-wrap gap-2">
                                        <a
                                          href={attachment.url}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                                        >
                                          <Link2 className="h-4 w-4" />
                                          Ouvrir
                                        </a>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextAttachments = getQualiopiAttachmentItems(item).filter((_, index) => index !== attachmentIndex);
                                            const nextPrimaryAttachment = nextAttachments[0];
                                            updateQualiopiDraftItem(item.id, 'attachmentItems', nextAttachments);
                                            updateQualiopiDraftItem(item.id, 'attachmentAssetId', nextPrimaryAttachment?.assetId);
                                            updateQualiopiDraftItem(item.id, 'attachmentUrl', nextPrimaryAttachment?.url);
                                            updateQualiopiDraftItem(item.id, 'attachmentFileName', nextPrimaryAttachment?.fileName);
                                            updateQualiopiDraftItem(item.id, 'attachmentMimeType', nextPrimaryAttachment?.mimeType);
                                            updateQualiopiDraftItem(item.id, 'attachmentSizeBytes', nextPrimaryAttachment?.sizeBytes);
                                          }}
                                          className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-err-bd)] px-3 py-2 text-xs font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)]"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                          Retirer
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="mt-4 rounded-lg border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-3 py-4 text-sm text-[var(--tx-3)]">
                                Aucun fichier importé pour l’instant.
                              </div>
                            )}

                            <div className="mt-4 flex flex-wrap gap-2">
                              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]">
                                <Upload className="h-4 w-4" />
                                {attachmentUploadingItemId === item.id ? 'Import en cours...' : 'Importer un fichier'}
                                <input
                                  type="file"
                                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                                  className="sr-only"
                                  disabled={attachmentUploadingItemId === item.id}
                                  onChange={(event) => {
                                    const file = event.target.files?.[0] ?? null;
                                    void handleQualiopiEvidenceAttachmentUpload(item.id, file);
                                    event.target.value = '';
                                  }}
                                />
                              </label>
                              {getQualiopiAttachmentItems(item).length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateQualiopiDraftItem(item.id, 'attachmentItems', []);
                                    updateQualiopiDraftItem(item.id, 'attachmentAssetId', undefined);
                                    updateQualiopiDraftItem(item.id, 'attachmentUrl', undefined);
                                    updateQualiopiDraftItem(item.id, 'attachmentFileName', undefined);
                                    updateQualiopiDraftItem(item.id, 'attachmentMimeType', undefined);
                                    updateQualiopiDraftItem(item.id, 'attachmentSizeBytes', undefined);
                                  }}
                                  className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-err-bd)] px-3 py-2 text-xs font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Tout retirer
                                </button>
                              ) : null}
                            </div>
                          </div>

                          <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-4">
                            <p className="text-sm font-semibold text-[var(--tx-1)]">Lien externe complémentaire</p>
                            <p className="mt-1 text-xs text-[var(--tx-3)]">
                              Exemple : règlement intérieur, convention, politique handicap ou procédure hébergée ailleurs.
                            </p>
                            <Field
                              label="URL"
                              value={item.externalLinkUrl ?? ''}
                              onChange={(value) => updateQualiopiDraftItem(item.id, 'externalLinkUrl', value)}
                            />
                            {item.externalLinkUrl ? (
                              <a
                                href={item.externalLinkUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-4 inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                              >
                                <Link2 className="h-4 w-4" />
                                Ouvrir le lien externe
                              </a>
                            ) : (
                              <p className="mt-4 text-sm text-[var(--tx-3)]">
                                Vous pouvez aussi coller ici l’URL d’un document déjà disponible hors application.
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[var(--tx-1)]">Historique du justificatif</p>
                              <p className="mt-1 text-xs text-[var(--tx-3)]">
                                Lecture rapide des dernières mises à jour enregistrées dans le journal Qualiopi.
                              </p>
                            </div>
                            <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 text-[11px] font-semibold text-[var(--tx-3)] ring-1 ring-inset ring-[var(--bd-hi)]">
                              {historyEntries.length} trace(s) récente(s)
                            </span>
                          </div>

                          {historyEntries.length > 0 ? (
                            <div className="mt-4 space-y-2">
                              {historyEntries.slice(0, 3).map((entry) => {
                                const eventLabel =
                                  entry.eventType === 'added'
                                    ? 'Ajout'
                                    : entry.eventType === 'updated'
                                      ? 'Mise à jour'
                                      : entry.eventType === 'removed'
                                        ? 'Suppression'
                                        : 'Enregistrement';

                                return (
                                  <div
                                    key={`${item.id}-${entry.logId}`}
                                    className="rounded-lg border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-3"
                                  >
                                    <p className="text-sm font-semibold text-[var(--tx-1)]">
                                      {eventLabel} · {entry.actorLabel}
                                    </p>
                                    <p className="mt-1 text-xs text-[var(--tx-3)]">
                                      {new Date(entry.occurredAt).toLocaleString('fr-FR')} · {entry.actionLabel}
                                    </p>
                                    {entry.changedFields.length > 0 ? (
                                      <p className="mt-2 text-xs text-[var(--tx-3)]">
                                        Champs modifiés : {entry.changedFields.join(', ')}
                                      </p>
                                    ) : null}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="mt-4 text-sm text-[var(--tx-3)]">
                              Aucune trace détaillée récente pour ce justificatif. La prochaine sauvegarde du suivi Qualiopi alimentera ce journal.
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {criterionItems.length === 0 && (
                    <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--card-bg)] px-4 py-5 text-center text-sm text-[var(--tx-3)]">
                      Aucun justificatif rattache a ce critere pour le moment.
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </section>
      )}

      {activeTab === 'library' && (
        <section className="zone-panel zone-panel-slate">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-[var(--tx-1)]">Bibliothèque de preuves transverses</h3>
              <p className="mt-1 text-sm text-[var(--tx-2)]">
                Centralisez ici les justificatifs non rattachés à une seule fiche : règlement intérieur, procédure handicap, veille, dossier formateurs, réclamations, etc.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <SelectField
                label="Modèle"
                value={selectedEvidenceTemplateId}
                onChange={setSelectedEvidenceTemplateId}
                options={QUALIOPI_EVIDENCE_PRESET_TEMPLATES.map((template) => ({
                  value: template.id,
                  label: template.title,
                }))}
              />
              <button
                type="button"
                onClick={() => {
                  const template = QUALIOPI_EVIDENCE_PRESET_TEMPLATES.find((entry) => entry.id === selectedEvidenceTemplateId);
                  if (!template) {
                    setFeedback({
                      tone: 'error',
                      message: 'Sélectionnez d’abord un modèle de preuve.',
                    });
                    return;
                  }

                  addQualiopiDraftItemFromTemplate(template);
                }}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
              >
                <Plus className="h-4 w-4" />
                Ajouter depuis un modèle
              </button>
              <button
                type="button"
                onClick={() => addQualiopiDraftItem('criterion_6')}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
              >
                <Plus className="h-4 w-4" />
                Ajouter une preuve transverse
              </button>
              <button
                type="button"
                onClick={openTransverseEvidenceView}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--bd-hi)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              >
                <Search className="h-4 w-4" />
                Ouvrir dans Justificatifs
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-[1.4fr_1fr_1fr]">
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
              <div className="flex items-center gap-2 text-[var(--tx-3)]">
                <Search className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-[0.16em]">Recherche transverse</span>
              </div>
              <input
                type="text"
                value={librarySearchTerm}
                onChange={(event) => setLibrarySearchTerm(event.target.value)}
                placeholder="Titre, responsable, note, document..."
                className="mt-3 w-full rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-2.5 text-sm text-[var(--tx-1)] outline-none transition focus:border-[var(--accent-border)]"
              />
            </div>
            <SelectField
              label="Workflow audit"
              value={libraryWorkflowFilter}
              onChange={(value) => setLibraryWorkflowFilter(value as 'all' | QualiopiAuditWorkflowStatus)}
              options={[{ value: 'all', label: 'Tous les workflows' }, ...QUALIOPI_AUDIT_WORKFLOW_OPTIONS]}
            />
            <SelectField
              label="Campagne audit"
              value={libraryCampaignFilter}
              onChange={(value) => setLibraryCampaignFilter(value as 'all' | string)}
              options={[
                { value: 'all', label: 'Toutes les campagnes' },
                ...campaignOptions.map((campaign) => ({ value: campaign, label: campaign })),
              ]}
            />
          </div>

          <div className="mt-6 grid gap-4">
            {filteredLibraryItems.length > 0 ? (
              filteredLibraryItems.map((item) => (
                <div key={`library-item-${item.id}`} className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${QUALIOPI_STATUS_STYLES[item.status]}`}>
                          {QUALIOPI_EVIDENCE_STATUS_LABELS[item.status]}
                        </span>
                        <span className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${QUALIOPI_AUDIT_WORKFLOW_STYLES[item.auditWorkflowStatus]}`}>
                          {QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus]}
                        </span>
                        {item.auditCampaign ? (
                          <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--tx-3)] ring-1 ring-inset ring-[var(--bd-hi)]">
                            Campagne {item.auditCampaign}
                          </span>
                        ) : null}
                      </div>
                      <h4 className="mt-3 text-lg font-bold text-[var(--tx-1)]">{item.title}</h4>
                      <p className="mt-1 text-sm text-[var(--tx-3)]">{item.owner || 'Responsable à préciser'}</p>
                      {formatQualiopiUpdatedAtLabel(item.updatedAt) ? (
                        <p className="mt-1 text-xs text-[var(--tx-3)]">
                          Mis à jour le {formatQualiopiUpdatedAtLabel(item.updatedAt)}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {getQualiopiAttachmentItems(item).length > 0 ? (
                        <a
                          href={getQualiopiPrimaryAttachment(item)?.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                        >
                          <Download className="h-4 w-4" />
                          Pièce jointe
                        </a>
                      ) : null}
                      {item.externalLinkUrl ? (
                        <a
                          href={item.externalLinkUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                        >
                          <Link2 className="h-4 w-4" />
                          Lien externe
                        </a>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-[var(--tx-2)]">{item.expectedEvidence || 'Aucune preuve détaillée saisie.'}</p>
                  {item.reminderNote ? (
                    <p className="mt-2 text-sm text-[var(--tx-3)]">Rappel : {item.reminderNote}</p>
                  ) : null}
                  {item.internalNote ? (
                    <p className="mt-2 text-sm text-[var(--tx-3)]">Note interne : {item.internalNote}</p>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-input)] px-4 py-5 text-sm text-[var(--tx-2)]">
                Aucune preuve transverse ne correspond aux filtres actuels.
              </p>
            )}
          </div>
        </section>
      )}

      {activeTab === 'institutional' && (
        <section className="zone-panel zone-panel-slate">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-[var(--tx-1)]">Justificatifs hors session / institutionnels</h3>
              <p className="mt-1 text-sm text-[var(--tx-2)]">
                Cette vue sert de liste de travail pour toutes les preuves qui ne remontent pas automatiquement des
                {isConferencesSite ? ' conférences' : ' formations'}, des sessions ou du contenu du site :
                procédures, veille, dossier formateurs, réclamations, documents qualité, etc.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  addMissingQualiopiDraftItemsFromTemplates(
                    missingInstitutionalTemplateRows.map((row) => row.template)
                  )
                }
                disabled={missingInstitutionalTemplateRows.length === 0}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Créer toutes les fiches manquantes
              </button>
              <button
                type="button"
                onClick={openTransverseEvidenceView}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--bd-hi)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
              >
                <Search className="h-4 w-4" />
                Ouvrir les justificatifs transverses
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
              >
                <BookOpen className="h-4 w-4" />
                Ouvrir la bibliothèque transverse
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-5 py-4">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--badge-warn-tx)]">À créer</p>
              <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{missingInstitutionalTemplateRows.length}</p>
              <p className="mt-2 text-sm text-[var(--tx-2)]">Modèles institutionnels encore absents du suivi.</p>
            </div>
            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-5 py-4">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">À compléter</p>
              <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{todoInstitutionalTemplateRows.length}</p>
              <p className="mt-2 text-sm text-[var(--tx-2)]">Preuves créées mais encore incomplètes ou non validées.</p>
            </div>
            <div className="rounded-2xl border border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] px-5 py-4">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--badge-ok-tx)]">Déjà en place</p>
              <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{readyInstitutionalTemplateRows.length}</p>
              <p className="mt-2 text-sm text-[var(--tx-2)]">Preuves institutionnelles déjà exploitables côté audit.</p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_1fr]">
            <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-lg font-bold text-[var(--tx-1)]">To-do prioritaire</h4>
                  <p className="mt-1 text-sm text-[var(--tx-2)]">
                    Les modèles ci-dessous représentent les justificatifs institutionnels les plus classiques à préparer.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-4">
                {missingInstitutionalTemplateRows.map(({ template }) => (
                  <div key={template.id} className="rounded-2xl border border-[var(--badge-warn-bd)] bg-[var(--bg-input)] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap gap-2 text-xs">
                          <span className="rounded-full px-3 py-1 font-semibold ring-1 ring-inset badge-warn ring-[var(--badge-warn-bd)]">
                            À créer
                          </span>
                          <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--tx-3)] ring-1 ring-inset ring-[var(--bd-hi)]">
                            Indicateur {qualiopiIndicatorById.get(template.indicatorId)?.number ?? '?'}
                          </span>
                        </div>
                        <h5 className="mt-3 text-base font-bold text-[var(--tx-1)]">{template.title}</h5>
                        <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">{template.expectedEvidence}</p>
                        <p className="mt-2 text-sm text-[var(--tx-3)]">Responsable suggéré : {template.owner}</p>
                        {template.reminderNote ? (
                          <p className="mt-1 text-sm text-[var(--tx-3)]">Rappel : {template.reminderNote}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => addQualiopiDraftItemFromTemplate(template)}
                        className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                      >
                        <Plus className="h-4 w-4" />
                        Créer la fiche
                      </button>
                    </div>
                  </div>
                ))}

                {todoInstitutionalTemplateRows.map(({ template, linkedItem }) => (
                  <div key={`${template.id}-todo`} className="rounded-2xl border border-[var(--accent-border)] bg-[var(--bg-input)] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap gap-2 text-xs">
                          <span className="rounded-full px-3 py-1 font-semibold ring-1 ring-inset bg-[var(--badge-info-bg)] text-[var(--accent)] ring-[var(--badge-info-bd)]">
                            À compléter
                          </span>
                          <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--tx-3)] ring-1 ring-inset ring-[var(--bd-hi)]">
                            {linkedItem?.owner || template.owner || 'Responsable à préciser'}
                          </span>
                        </div>
                        <h5 className="mt-3 text-base font-bold text-[var(--tx-1)]">{linkedItem?.title || template.title}</h5>
                        <p className="mt-2 text-sm leading-6 text-[var(--tx-2)]">
                          {linkedItem?.expectedEvidence || template.expectedEvidence}
                        </p>
                        <p className="mt-2 text-sm text-[var(--tx-3)]">
                          Manques repérés :
                          {' '}
                          {[
                            !linkedItem?.expectedEvidence.trim() ? 'preuve détaillée' : null,
                            linkedItem && !hasQualiopiAttachment(linkedItem) && !linkedItem.externalLinkUrl?.trim() ? 'pièce ou lien' : null,
                            linkedItem?.auditWorkflowStatus !== 'validated' ? 'validation audit' : null,
                          ]
                            .filter(Boolean)
                            .join(', ') || 'finalisation de la fiche'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={openTransverseEvidenceView}
                        className="inline-flex items-center gap-2 rounded-md border border-[var(--bd-hi)] px-3 py-2 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--card-bg)] hover:text-[var(--tx-1)]"
                      >
                        <Pencil className="h-4 w-4" />
                        Compléter
                      </button>
                    </div>
                  </div>
                ))}

                {missingInstitutionalTemplateRows.length === 0 && todoInstitutionalTemplateRows.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-input)] px-4 py-5 text-sm text-[var(--tx-2)]">
                    Aucun manque prioritaire détecté sur les modèles institutionnels suivis.
                  </p>
                ) : null}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
              <h4 className="text-lg font-bold text-[var(--tx-1)]">Autres preuves institutionnelles</h4>
              <p className="mt-1 text-sm text-[var(--tx-2)]">
                Justificatifs transverses déjà saisis mais non couverts par les modèles standard.
              </p>

              <div className="mt-5 grid gap-3">
                {uncategorizedInstitutionalItems.length > 0 ? (
                  uncategorizedInstitutionalItems.map((item) => (
                    <div key={`institutional-extra-${item.id}`} className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] p-4">
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${QUALIOPI_STATUS_STYLES[item.status]}`}>
                          {QUALIOPI_EVIDENCE_STATUS_LABELS[item.status]}
                        </span>
                        <span className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${QUALIOPI_AUDIT_WORKFLOW_STYLES[item.auditWorkflowStatus]}`}>
                          {QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus]}
                        </span>
                      </div>
                      <h5 className="mt-3 text-sm font-bold text-[var(--tx-1)]">{item.title}</h5>
                      <p className="mt-1 text-sm text-[var(--tx-3)]">{item.owner || 'Responsable à préciser'}</p>
                    </div>
                  ))
                ) : (
                  <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-input)] px-4 py-5 text-sm text-[var(--tx-2)]">
                    Aucune autre preuve institutionnelle saisie pour le moment.
                  </p>
                )}
              </div>

              {readyInstitutionalTemplateRows.length > 0 ? (
                <div className="mt-6 rounded-2xl border border-[var(--badge-ok-bd)] bg-[var(--badge-ok-bg)] p-4">
                  <p className="text-sm font-semibold text-[var(--badge-ok-tx)]">
                    {readyInstitutionalTemplateRows.length} justificatif(s) institutionnel(s) déjà prêts pour l’audit.
                  </p>
                </div>
              ) : null}
            </section>
          </div>
        </section>
      )}

      {activeTab === 'preaudit' && (
        <section className="zone-panel zone-panel-amber">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-[var(--tx-1)]">Pré-audit</h3>
              <p className="mt-1 text-sm text-[var(--tx-2)]">
                Vue go / no-go avant audit pour repérer immédiatement ce qui bloque, ce qui reste à valider et la qualité réelle des preuves.
              </p>
            </div>
            <div className="flex flex-wrap items-start gap-3">
              <button
                type="button"
                onClick={exportQualiopiGapReport}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
              >
                <Download className="h-4 w-4" />
                Exporter les lacunes
              </button>
              <div className={`rounded-2xl border px-4 py-3 ${preAuditVerdict.className}`}>
                <p className="text-xs font-semibold uppercase tracking-[0.18em]">Verdict</p>
                <p className="mt-1 text-2xl font-bold">{preAuditVerdict.label}</p>
                <p className="mt-1 text-sm">{preAuditVerdict.helper}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-[1fr_1fr_1fr_1fr]">
            <SelectField
              label="Campagne audit"
              value={preAuditCampaignFilter}
              onChange={(value) => setPreAuditCampaignFilter(value as 'all' | string)}
              options={[
                { value: 'all', label: 'Toutes les campagnes' },
                ...campaignOptions.map((campaign) => ({ value: campaign, label: campaign })),
              ]}
            />
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">Qualité moyenne</p>
              <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{Math.round(preAuditQualityScore)}%</p>
            </div>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--badge-warn-tx)]">Blocages</p>
              <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">{preAuditBlockerCount}</p>
            </div>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--badge-ok-tx)]">Validés pour audit</p>
              <p className="mt-2 text-3xl font-bold text-[var(--tx-1)]">
                {preAuditValidatedIndicatorCount}/{globalIndicatorCount}
              </p>
              <p className="mt-1 text-xs text-[var(--tx-3)]">indicateur(s) avec au moins une preuve validée</p>
            </div>
          </div>

          {preAuditRenewalAttentionItems.length > 0 ? (
            <div className="mt-4 rounded-2xl border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-3 text-sm text-[var(--badge-warn-tx)]">
              {preAuditRenewalAttentionItems.length} justificatif(s) à renouveler avant l’audit
              {preAuditExpiredRenewalCount > 0 ? `, dont ${preAuditExpiredRenewalCount} déjà expiré(s)` : ''}.
            </div>
          ) : null}

          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
              <h4 className="text-lg font-bold text-[var(--tx-1)]">Points bloquants avant audit</h4>
              <div className="mt-4 space-y-3">
                {preAuditBlockedItems.length > 0 ? (
                  preAuditBlockedItems.slice(0, 12).map((item) => (
                    <div key={`preaudit-blocker-${item.id}`} className="rounded-xl border border-[var(--badge-err-bd)] bg-[var(--badge-err-bg)] px-4 py-3">
                      <p className="text-sm font-semibold text-[var(--tx-1)]">{item.title}</p>
                      <p className="mt-1 text-xs text-[var(--tx-3)]">
                        {QUALIOPI_EVIDENCE_STATUS_LABELS[item.status]} · {QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus]}
                        {item.owner ? ` · ${item.owner}` : ''}
                        {item.auditCampaign ? ` · campagne ${item.auditCampaign}` : ''}
                      </p>
                      <p className="mt-2 text-sm text-[var(--tx-2)]">
                        {!hasQualiopiAttachment(item) ? 'Aucune pièce ni lien rapide. ' : ''}
                        {isQualiopiItemOverdue(item) ? 'Rappel dépassé. ' : ''}
                        {getQualiopiRenewalStatus(item) === 'expired' ? 'Justificatif à renouveler. ' : ''}
                        {item.auditWorkflowStatus !== 'validated' ? 'Validation audit non finalisée.' : ''}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openIndicatorInEvidence(item.indicatorId)}
                          className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-err-bd)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--badge-err-tx)] hover:bg-[var(--badge-err-bg)]"
                        >
                          <Search className="h-4 w-4" />
                          Ouvrir dans Justificatifs
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-input)] px-4 py-5 text-sm text-[var(--tx-2)]">
                    Aucun blocage majeur détecté sur le périmètre sélectionné.
                  </p>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
              <div className="flex items-center justify-between gap-3">
                <h4 className="text-lg font-bold text-[var(--tx-1)]">Couverture par indicateur</h4>
                <span className="rounded-full bg-[var(--bg-input)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)] ring-1 ring-inset ring-[var(--bd-hi)]">
                  {preAuditIndicatorsWithoutValidatedEvidence.length} sans preuve validée
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {preAuditIndicatorsWithoutValidatedEvidence.length > 0 ? (
                  preAuditIndicatorsWithoutValidatedEvidence.slice(0, 14).map((row) => (
                    <div
                      key={`preaudit-indicator-gap-${row.indicator.id}`}
                      className="rounded-xl border border-[var(--badge-warn-bd)] bg-[var(--badge-warn-bg)] px-4 py-3"
                    >
                      <p className="text-sm font-semibold text-[var(--tx-1)]">
                        Indicateur {row.indicator.number} · {row.indicator.title}
                      </p>
                      <p className="mt-1 text-xs text-[var(--tx-3)]">
                        Critère {row.criterion.number} · {row.criterion.shortTitle}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openIndicatorInEvidence(row.indicator.id)}
                          className="inline-flex items-center gap-2 rounded-md border border-[var(--badge-warn-bd)] bg-[var(--card-bg)] px-3 py-2 text-xs font-semibold text-[var(--badge-warn-tx)] hover:bg-[var(--badge-warn-bg)]"
                        >
                          <Search className="h-4 w-4" />
                          Ouvrir dans Justificatifs
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="rounded-lg border border-dashed border-[var(--bd)] bg-[var(--bg-input)] px-4 py-5 text-sm text-[var(--tx-2)]">
                    Tous les indicateurs applicables disposent d’au moins une preuve validée sur le périmètre sélectionné.
                  </p>
                )}
              </div>

              <div className="mt-5 border-t border-[var(--bd)] pt-5">
                <h5 className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--tx-3)]">Critères à sécuriser</h5>
                <div className="mt-3 grid gap-3">
                  {criterionQualityProgress.map((item) => (
                    <div key={`preaudit-criterion-${item.criterion.id}`} className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[var(--tx-1)]">
                            Critère {item.criterion.number} · {item.criterion.shortTitle}
                          </p>
                          <p className="mt-1 text-xs text-[var(--tx-3)]">{item.itemCount} justificatif(s) pris en compte</p>
                        </div>
                        <span className="rounded-full bg-[var(--badge-info-bg)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                          {Math.round(item.score)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </section>
      )}

      {activeTab === 'audit' && (
        <section className="zone-panel zone-panel-emerald">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-[var(--tx-1)]">Mode audit</h3>
              <p className="mt-1 text-sm text-[var(--tx-2)]">
                Vue simplifiée pour une visite auditeur : un indicateur, ses preuves disponibles, puis l’accès direct aux pièces en un clic.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setAuditCompactMode((current) => !current)}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--bd-hi)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--tx-2)] hover:bg-[var(--bg-input)]"
              >
                {auditCompactMode ? 'Vue détaillée' : 'Vue compacte'}
              </button>
              <button
                type="button"
                onClick={() => void handleCreateQualiopiAuditCampaign()}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
              >
                <Plus className="h-4 w-4" />
                Préparer un nouvel audit
              </button>
              <details className="relative">
                <summary className="inline-flex list-none items-center gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)] [&::-webkit-details-marker]:hidden">
                  <Download className="h-4 w-4" />
                  Exporter
                  <span aria-hidden="true" className="text-xs">▾</span>
                </summary>
                <div className="absolute right-0 z-10 mt-2 flex min-w-[220px] flex-col gap-1 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      void downloadQualiopiAuditZipPack();
                    }}
                    className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-[var(--tx-1)] hover:bg-[var(--bg-input)]"
                  >
                    <Download className="h-4 w-4 text-[var(--accent)]" />
                    Pack ZIP audit
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      downloadQualiopiAuditPack();
                    }}
                    className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-[var(--tx-1)] hover:bg-[var(--bg-input)]"
                  >
                    <Download className="h-4 w-4 text-[var(--accent)]" />
                    Pack HTML audit
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      downloadQualiopiAuditIndexCsv();
                    }}
                    className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-[var(--tx-1)] hover:bg-[var(--bg-input)]"
                  >
                    <Download className="h-4 w-4 text-[var(--accent)]" />
                    Index CSV audit
                  </button>
                </div>
              </details>
              <button
                type="button"
                onClick={persistQualiopiDraftItems}
                className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
              >
                <Save className="h-4 w-4" />
                Enregistrer les changements
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-[1.1fr_0.9fr_1fr]">
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
              <div className="flex items-center gap-2 text-[var(--tx-3)]">
                <Search className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-[0.16em]">Recherche audit</span>
              </div>
              <input
                type="text"
                value={auditSearchTerm}
                onChange={(event) => setAuditSearchTerm(event.target.value)}
                placeholder="Indicateur, justificatif, preuve..."
                className="mt-3 w-full rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-3 py-2.5 text-sm text-[var(--tx-1)] outline-none transition focus:border-[var(--accent-border)]"
              />
            </div>
            <SelectField
              label="Campagne"
              value={auditCampaignFilter}
              onChange={(value) => setAuditCampaignFilter(value as 'all' | string)}
              options={[
                { value: 'all', label: 'Toutes les campagnes' },
                ...campaignOptions.map((campaign) => ({ value: campaign, label: campaign })),
              ]}
            />
            <SelectField
              label="Critère"
              value={auditCriterionFilter}
              onChange={setAuditCriterionFilter}
              options={[
                { value: 'all', label: 'Tous les critères' },
                ...applicableCriterionCatalog.map((criterion) => ({
                  value: criterion.id,
                  label: `Critère ${criterion.number} - ${criterion.shortTitle}`,
                })),
              ]}
            />
          </div>

          <div className="mt-6 space-y-4">
            {auditIndicatorRows.map((row) => (
              <div key={`audit-${row.indicator.id}`} className="rounded-2xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                        Critère {row.criterion.number}
                      </span>
                      <span className="rounded-full bg-[var(--card-bg)] px-3 py-1 font-semibold text-[var(--accent)] ring-1 ring-inset ring-[var(--badge-info-bd)]">
                        Indicateur {row.indicator.number}
                      </span>
                    </div>
                    <h4 className="mt-3 text-lg font-bold text-[var(--tx-1)]">{row.indicator.title}</h4>
                    <p className="mt-1 text-sm text-[var(--tx-3)]">{row.criterion.shortTitle}</p>
                  </div>
                  <span className="rounded-full bg-[var(--bg-input)] px-3 py-1 text-xs font-semibold text-[var(--tx-2)] ring-1 ring-inset ring-[var(--bd-hi)]">
                    {row.items.length} preuve(s)
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  {row.items.length > 0 ? (
                    row.items.map((item) => {
                      const linkedProgram = item.relatedProgramId ? programsById.get(item.relatedProgramId) : null;
                      const renewalStatus = getQualiopiRenewalStatus(item);

                      return (
                        <div key={`audit-item-${item.id}`} className="rounded-xl border border-[var(--bd)] bg-[var(--bg-input)] px-4 py-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[var(--tx-1)]">{item.title}</p>
                              <p className="mt-1 text-xs text-[var(--tx-3)]">
                                {QUALIOPI_EVIDENCE_STATUS_LABELS[item.status]} · {QUALIOPI_AUDIT_WORKFLOW_LABELS[item.auditWorkflowStatus]} · {item.owner || 'Responsable à préciser'}
                              </p>
                              {formatQualiopiUpdatedAtLabel(item.updatedAt) ? (
                                <p className="mt-1 text-xs text-[var(--tx-3)]">
                                  Mis à jour le {formatQualiopiUpdatedAtLabel(item.updatedAt)}
                                </p>
                              ) : null}
                              {renewalStatus === 'expired' ? (
                                <p className="mt-1 text-xs font-semibold text-[var(--badge-err-tx)]">
                                  Justificatif à renouveler avant audit
                                </p>
                              ) : renewalStatus === 'warning' ? (
                                <p className="mt-1 text-xs font-semibold text-[var(--badge-warn-tx)]">
                                  Justificatif à rafraîchir prochainement
                                </p>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {linkedProgram ? (
                                <button
                                  type="button"
                                  onClick={() => beginEditProgram(linkedProgram)}
                                  className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                                >
                                  <Pencil className="h-4 w-4" />
                                  Voir la fiche
                                </button>
                              ) : null}
                              {getQualiopiPrimaryAttachment(item)?.url ? (
                                <a
                                  href={getQualiopiPrimaryAttachment(item)?.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                                >
                                  <Download className="h-4 w-4" />
                                  Pièce jointe
                                </a>
                              ) : null}
                              {item.externalLinkUrl ? (
                                <a
                                  href={item.externalLinkUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-2 rounded-md border border-[var(--accent-border)] px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                                >
                                  <Link2 className="h-4 w-4" />
                                  Lien externe
                                </a>
                              ) : null}
                            </div>
                          </div>
                          {!auditCompactMode ? (
                            <>
                              <p className="mt-3 text-sm leading-6 text-[var(--tx-2)]">{item.expectedEvidence || 'Aucune preuve détaillée saisie.'}</p>
                              {getQualiopiAttachmentItems(item).length > 1 ? (
                                <p className="mt-2 text-xs leading-5 text-[var(--tx-3)]">
                                  {getQualiopiAttachmentItems(item).length} pièces jointes disponibles.
                                </p>
                              ) : null}
                              {item.reminderNote ? (
                                <p className="mt-2 text-xs leading-5 text-[var(--tx-3)]">Rappel : {item.reminderNote}</p>
                              ) : null}
                            </>
                          ) : (
                            <p className="mt-3 text-xs text-[var(--tx-3)]">
                              {hasQualiopiAttachment(item) ? 'Pièce ou lien disponible en un clic.' : 'Aucune pièce jointe rapide.'}
                            </p>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <p className="rounded-lg border border-dashed border-[var(--bd)] bg-white/[0.03] px-4 py-5 text-sm text-[var(--tx-2)]">
                      Aucune preuve encore rattachée à cet indicateur.
                    </p>
                  )}
                </div>
              </div>
            ))}

            {auditIndicatorRows.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--bd)] bg-white/[0.03] px-4 py-5 text-sm text-[var(--tx-2)]">
                Aucun indicateur ne correspond aux filtres du mode audit pour le moment.
              </p>
            ) : null}
          </div>
        </section>
      )}
    </section>
  );
}
