import { format } from 'date-fns';
import { Dispatch, SetStateAction } from 'react';
import { getDefaultQualiopiIndicatorId } from '../../data/qualiopi';
import { buildQualiopiEvidenceItemFromQualityActionSuggestion, buildQualiopiEvidenceItemFromSuggestion } from '../../lib/qualiopiSuggestions';
import { escapeHtml, openPrintPreview } from '../../lib/printDocuments';
import { downloadTextFile } from '../../lib/storage';
import {
  QualiopiEvidenceItem,
  QualiopiEvidenceSuggestion,
  QualiopiQualityActionSuggestion,
  TrainingProgram,
} from '../../types';
import { FeedbackState } from './adminTypes';
import {
  createDraftId,
  QUALIOPI_ACTION_PRIORITY_LABELS,
  QUALIOPI_SUGGESTION_CONFIDENCE_LABELS,
} from './adminPageUtils';

interface UseAdminQualiopiActionsInput {
  existingPrograms: TrainingProgram[];
  qualiopiDraftItems: QualiopiEvidenceItem[];
  setQualiopiDraftItems: Dispatch<SetStateAction<QualiopiEvidenceItem[]>>;
  visibleQualiopiAutoSuggestions: QualiopiEvidenceSuggestion[];
  visibleQualityActionSuggestions: QualiopiQualityActionSuggestion[];
  setHiddenQualiopiSuggestionKeys: Dispatch<SetStateAction<string[]>>;
  setPendingQualiopiSuggestionKeys: Dispatch<SetStateAction<string[]>>;
  setHiddenQualityActionKeys: Dispatch<SetStateAction<string[]>>;
  setPendingQualityActionKeys: Dispatch<SetStateAction<string[]>>;
  qualiopiIndicatorById: Map<string, { id: string; number: number; title: string; applicability: 'common' | 'certifying_only' | 'cfa_only' }>;
  qualiopiCriterionById: Map<string, { id: string; number: number; shortTitle: string; title: string }>;
  onQualiopiEvidenceSave: (
    items: QualiopiEvidenceItem[]
  ) => Promise<{ ok: true; message: string; items: QualiopiEvidenceItem[] } | { ok: false; message: string }>;
  setFeedback: (feedback: FeedbackState | null) => void;
}

export function useAdminQualiopiActions({
  existingPrograms,
  qualiopiDraftItems,
  setQualiopiDraftItems,
  visibleQualiopiAutoSuggestions,
  visibleQualityActionSuggestions,
  setHiddenQualiopiSuggestionKeys,
  setPendingQualiopiSuggestionKeys,
  setHiddenQualityActionKeys,
  setPendingQualityActionKeys,
  qualiopiIndicatorById,
  qualiopiCriterionById,
  onQualiopiEvidenceSave,
  setFeedback,
}: UseAdminQualiopiActionsInput) {
  const currentCampaign = String(new Date().getFullYear());

  const addQualiopiDraftItem = (criterionId: QualiopiEvidenceItem['criterionId']) => {
    const now = new Date().toISOString();
    setQualiopiDraftItems((current) => [
      ...current,
      {
        id: createDraftId('qualiopi'),
        criterionId,
        indicatorId: getDefaultQualiopiIndicatorId(criterionId),
        title: 'Nouveau justificatif',
        expectedEvidence: '',
        owner: '',
        ownerEmail: '',
        dueDate: '',
        status: 'missing',
        auditWorkflowStatus: 'draft',
        auditCampaign: currentCampaign,
        relatedProgramId: '',
        relatedDocumentTitle: '',
        reminderNote: '',
        expectedRenewalMonths: undefined,
        internalNote: '',
        attachmentAssetId: undefined,
        attachmentUrl: undefined,
        attachmentFileName: undefined,
        attachmentMimeType: undefined,
        attachmentSizeBytes: undefined,
        attachmentItems: [],
        externalLinkUrl: undefined,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    setFeedback(null);
  };

  const addQualiopiDraftItemFromTemplate = (
    input: Pick<QualiopiEvidenceItem, 'criterionId' | 'indicatorId' | 'title' | 'expectedEvidence' | 'owner' | 'reminderNote'> & {
      dueDate?: string;
    }
  ) => {
    const now = new Date().toISOString();
    setQualiopiDraftItems((current) => [
      ...current,
      {
        id: createDraftId('qualiopi'),
        criterionId: input.criterionId,
        indicatorId: input.indicatorId,
        title: input.title,
        expectedEvidence: input.expectedEvidence,
        owner: input.owner,
        ownerEmail: '',
        dueDate: input.dueDate ?? '',
        status: 'missing',
        auditWorkflowStatus: 'draft',
        auditCampaign: currentCampaign,
        relatedProgramId: '',
        relatedDocumentTitle: '',
        reminderNote: input.reminderNote,
        expectedRenewalMonths: undefined,
        internalNote: '',
        attachmentAssetId: undefined,
        attachmentUrl: undefined,
        attachmentFileName: undefined,
        attachmentMimeType: undefined,
        attachmentSizeBytes: undefined,
        attachmentItems: [],
        externalLinkUrl: undefined,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    setFeedback({ tone: 'success', message: 'Modèle de preuve Qualiopi ajouté au suivi.' });
  };

  const addMissingQualiopiDraftItemsFromTemplates = (
    inputs: Array<
      Pick<QualiopiEvidenceItem, 'criterionId' | 'indicatorId' | 'title' | 'expectedEvidence' | 'owner' | 'reminderNote'> & {
        dueDate?: string;
      }
    >
  ) => {
    if (inputs.length === 0) {
      setFeedback({ tone: 'error', message: 'Aucun justificatif institutionnel manquant à créer.' });
      return;
    }

    const now = new Date().toISOString();
    setQualiopiDraftItems((current) => [
      ...current,
      ...inputs.map((input) => ({
        id: createDraftId('qualiopi'),
        criterionId: input.criterionId,
        indicatorId: input.indicatorId,
        title: input.title,
        expectedEvidence: input.expectedEvidence,
        owner: input.owner,
        ownerEmail: '',
        dueDate: input.dueDate ?? '',
        status: 'missing' as const,
        auditWorkflowStatus: 'draft' as const,
        auditCampaign: currentCampaign,
        relatedProgramId: '',
        relatedDocumentTitle: '',
        reminderNote: input.reminderNote,
        expectedRenewalMonths: undefined,
        internalNote: '',
        attachmentAssetId: undefined,
        attachmentUrl: undefined,
        attachmentFileName: undefined,
        attachmentMimeType: undefined,
        attachmentSizeBytes: undefined,
        attachmentItems: [],
        externalLinkUrl: undefined,
        createdAt: now,
        updatedAt: now,
      })),
    ]);
    setFeedback({
      tone: 'success',
      message:
        inputs.length === 1
          ? 'Justificatif institutionnel manquant créé.'
          : `${inputs.length} justificatifs institutionnels manquants ont été créés.`,
    });
  };

  const updateQualiopiDraftItem = <Key extends keyof QualiopiEvidenceItem>(
    itemId: string,
    field: Key,
    value: QualiopiEvidenceItem[Key]
  ) => {
    setQualiopiDraftItems((current) =>
      current.map((item) =>
        item.id === itemId
          ? {
              ...item,
              [field]: value,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
    setFeedback(null);
  };

  const removeQualiopiDraftItem = (itemId: string) => {
    setQualiopiDraftItems((current) => current.filter((item) => item.id !== itemId));
    setFeedback(null);
  };

  const persistQualiopiDraftItems = async () => {
    const result = await onQualiopiEvidenceSave(qualiopiDraftItems);

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return false;
    }

    setQualiopiDraftItems(result.items);
    setFeedback({ tone: 'success', message: result.message });
    return true;
  };

  const applyQualiopiSuggestions = async (suggestions: QualiopiEvidenceSuggestion[], successMessage: string) => {
    if (suggestions.length === 0) {
      return;
    }

    setPendingQualiopiSuggestionKeys((current) => [
      ...current,
      ...suggestions.map((suggestion) => suggestion.proposalKey),
    ]);

    const existingByProposalKey = new Map(
      qualiopiDraftItems
        .filter((item) => typeof item.proposalKey === 'string' && item.proposalKey.trim().length > 0)
        .map((item) => [item.proposalKey as string, item])
    );

    const manualItems = qualiopiDraftItems.filter(
      (item) =>
        !suggestions.some(
          (suggestion) =>
            suggestion.proposalKey === item.proposalKey ||
            (item.indicatorId === suggestion.indicatorId && item.title.trim() === suggestion.title.trim())
        )
    );
    const nextItems = [
      ...manualItems,
      ...suggestions.map((suggestion) => {
        const existing = existingByProposalKey.get(suggestion.proposalKey);
        const baseItem = buildQualiopiEvidenceItemFromSuggestion(suggestion);

        return existing
          ? {
              ...baseItem,
              id: existing.id,
              createdAt: existing.createdAt,
              attachmentAssetId: existing.attachmentAssetId,
              attachmentUrl: existing.attachmentUrl,
              attachmentFileName: existing.attachmentFileName,
              attachmentMimeType: existing.attachmentMimeType,
              attachmentSizeBytes: existing.attachmentSizeBytes,
              attachmentItems: existing.attachmentItems,
              externalLinkUrl: existing.externalLinkUrl,
              ownerEmail: existing.ownerEmail,
              auditWorkflowStatus: existing.auditWorkflowStatus,
              auditCampaign: existing.auditCampaign,
              expectedRenewalMonths: existing.expectedRenewalMonths ?? baseItem.expectedRenewalMonths,
              internalNote: existing.internalNote,
              validatedForAuditAt: existing.validatedForAuditAt,
              validatedForAuditBy: existing.validatedForAuditBy,
            }
          : baseItem;
      }),
    ];

    const result = await onQualiopiEvidenceSave(nextItems);

    setPendingQualiopiSuggestionKeys((current) =>
      current.filter((key) => !suggestions.some((suggestion) => suggestion.proposalKey === key))
    );

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    setQualiopiDraftItems(result.items);
    setHiddenQualiopiSuggestionKeys((current) =>
      current.filter((key) => !suggestions.some((suggestion) => suggestion.proposalKey === key))
    );
    setFeedback({ tone: 'success', message: successMessage });
  };

  const validateQualiopiSuggestion = async (suggestion: QualiopiEvidenceSuggestion) => {
    await applyQualiopiSuggestions([suggestion], 'Justificatif propose integre au suivi Qualiopi.');
  };

  const validateAllQualiopiSuggestions = async () => {
    await applyQualiopiSuggestions(
      visibleQualiopiAutoSuggestions,
      'Toutes les propositions automatiques visibles ont ete integrees au suivi Qualiopi.'
    );
  };

  const applyQualityActionSuggestions = async (
    suggestions: QualiopiQualityActionSuggestion[],
    successMessage: string
  ) => {
    if (suggestions.length === 0) {
      return;
    }

    setPendingQualityActionKeys((current) => [...current, ...suggestions.map((suggestion) => suggestion.proposalKey)]);

    const existingByProposalKey = new Map(
      qualiopiDraftItems
        .filter((item) => typeof item.proposalKey === 'string' && item.proposalKey.trim().length > 0)
        .map((item) => [item.proposalKey as string, item])
    );

    const preservedItems = qualiopiDraftItems.filter(
      (item) =>
        !suggestions.some(
          (suggestion) =>
            suggestion.proposalKey === item.proposalKey ||
            (item.indicatorId === suggestion.indicatorId && item.title.trim() === suggestion.title.trim())
        )
    );
    const nextItems = [
      ...preservedItems,
      ...suggestions.map((suggestion) => {
        const existing = existingByProposalKey.get(suggestion.proposalKey);
        const baseItem = buildQualiopiEvidenceItemFromQualityActionSuggestion(suggestion);

        return existing
          ? {
              ...baseItem,
              id: existing.id,
              createdAt: existing.createdAt,
              attachmentAssetId: existing.attachmentAssetId,
              attachmentUrl: existing.attachmentUrl,
              attachmentFileName: existing.attachmentFileName,
              attachmentMimeType: existing.attachmentMimeType,
              attachmentSizeBytes: existing.attachmentSizeBytes,
              attachmentItems: existing.attachmentItems,
              externalLinkUrl: existing.externalLinkUrl,
              ownerEmail: existing.ownerEmail,
              auditWorkflowStatus: existing.auditWorkflowStatus,
              auditCampaign: existing.auditCampaign,
              internalNote: existing.internalNote,
              validatedForAuditAt: existing.validatedForAuditAt,
              validatedForAuditBy: existing.validatedForAuditBy,
            }
          : baseItem;
      }),
    ];

    const result = await onQualiopiEvidenceSave(nextItems);

    setPendingQualityActionKeys((current) =>
      current.filter((key) => !suggestions.some((suggestion) => suggestion.proposalKey === key))
    );

    if (!result.ok) {
      setFeedback({ tone: 'error', message: result.message });
      return;
    }

    setQualiopiDraftItems(result.items);
    setHiddenQualityActionKeys((current) =>
      current.filter((key) => !suggestions.some((suggestion) => suggestion.proposalKey === key))
    );
    setFeedback({ tone: 'success', message: successMessage });
  };

  const validateQualityActionSuggestion = async (suggestion: QualiopiQualityActionSuggestion) => {
    await applyQualityActionSuggestions([suggestion], 'Action qualité proposée intégrée au suivi Qualiopi.');
  };

  const validateAllQualityActionSuggestions = async () => {
    await applyQualityActionSuggestions(
      visibleQualityActionSuggestions,
      'Toutes les actions qualité visibles ont été intégrées au suivi Qualiopi.'
    );
  };

  const exportQualiopiSuggestionDraft = (suggestion: QualiopiEvidenceSuggestion) => {
    const indicator = qualiopiIndicatorById.get(suggestion.indicatorId);
    const criterion = qualiopiCriterionById.get(suggestion.criterionId);
    const relatedProgram = existingPrograms.find((program) => program.id === suggestion.relatedProgramId);
    const content = [
      'Justificatif Qualiopi proposé automatiquement',
      `Critère : ${criterion?.number ?? '?'} - ${criterion?.shortTitle ?? suggestion.criterionId}`,
      `Indicateur : ${indicator?.number ?? '?'} - ${indicator?.title ?? suggestion.indicatorId}`,
      `Intitulé : ${suggestion.title}`,
      `Niveau de confiance : ${QUALIOPI_SUGGESTION_CONFIDENCE_LABELS[suggestion.confidence]}`,
      `Responsable proposé : ${suggestion.owner}`,
      relatedProgram ? `Formation reliée : ${relatedProgram.title}` : '',
      suggestion.relatedDocumentTitle ? `Support relié : ${suggestion.relatedDocumentTitle}` : '',
      '',
      'Justificatif proposé :',
      suggestion.expectedEvidence,
      '',
      'Pourquoi cette proposition :',
      suggestion.rationale,
      '',
      'Action ou rappel :',
      suggestion.reminderNote,
      '',
      suggestion.sourceLabels.length > 0 ? `Sources détectées : ${suggestion.sourceLabels.join(' | ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    downloadTextFile(`simghef-qualiopi-${suggestion.proposalKey}.txt`, content, 'text/plain;charset=utf-8');
  };

  const buildQualiopiSuggestionAuditPageHtml = (suggestion: QualiopiEvidenceSuggestion) => {
    const indicator = qualiopiIndicatorById.get(suggestion.indicatorId);
    const criterion = qualiopiCriterionById.get(suggestion.criterionId);
    const relatedProgram = existingPrograms.find((program) => program.id === suggestion.relatedProgramId);
    const sourceListHtml =
      suggestion.sourceLabels.length > 0
        ? `<ul style="margin:8px 0 0 18px;padding:0;line-height:1.6;">${suggestion.sourceLabels
            .map((label) => `<li>${escapeHtml(label)}</li>`)
            .join('')}</ul>`
        : '<p class="template-block template-block--muted">Aucune source détaillée supplémentaire.</p>';

    return `
      <article class="doc-page">
        <div class="doc-meta-right">
          <div>SIMGHEF</div>
          <div>Préparation audit Qualiopi</div>
          <div>${escapeHtml(format(new Date(), 'dd/MM/yyyy HH:mm'))}</div>
        </div>
        <div class="doc-boxed-title">Synthèse justificatif proposé</div>
        <div class="doc-body">
          <div class="template-block"><strong>Critère :</strong> ${escapeHtml(
            `${criterion?.number ?? '?'} - ${criterion?.shortTitle ?? suggestion.criterionId}`
          )}</div>
          <div class="template-block"><strong>Indicateur :</strong> ${escapeHtml(
            `${indicator?.number ?? '?'} - ${indicator?.title ?? suggestion.indicatorId}`
          )}</div>
          <div class="template-block"><strong>Intitulé :</strong> ${escapeHtml(suggestion.title)}</div>
          <div class="template-block"><strong>Niveau de fiabilité :</strong> ${escapeHtml(
            QUALIOPI_SUGGESTION_CONFIDENCE_LABELS[suggestion.confidence]
          )}</div>
          <div class="template-block"><strong>Responsable proposé :</strong> ${escapeHtml(suggestion.owner)}</div>
          ${
            relatedProgram
              ? `<div class="template-block"><strong>Formation reliée :</strong> ${escapeHtml(relatedProgram.title)}</div>`
              : ''
          }
          ${
            suggestion.relatedDocumentTitle
              ? `<div class="template-block"><strong>Support relié :</strong> ${escapeHtml(
                  suggestion.relatedDocumentTitle
                )}</div>`
              : ''
          }
          <div class="template-block" style="margin-top:18px;"><strong>Justificatif propose</strong></div>
          <div class="template-block">${escapeHtml(suggestion.expectedEvidence)}</div>
          <div class="template-block" style="margin-top:18px;"><strong>Pourquoi cette proposition</strong></div>
          <div class="template-block">${escapeHtml(suggestion.rationale)}</div>
          <div class="template-block" style="margin-top:18px;"><strong>Actions ou points à vérifier avant validation finale</strong></div>
          <div class="template-block">${escapeHtml(suggestion.reminderNote)}</div>
          <div class="template-block" style="margin-top:18px;"><strong>Sources détectées dans l’application</strong></div>
          ${sourceListHtml}
          <div class="template-block" style="margin-top:24px;">
            <strong>Validation administrateur :</strong> _______________________________________________
          </div>
          <div class="template-block">
            <strong>Date :</strong> ______________________ <strong style="margin-left:24px;">Visa :</strong> ______________________
          </div>
        </div>
      </article>
    `;
  };

  const openQualiopiSuggestionAuditPreview = (suggestion: QualiopiEvidenceSuggestion) => {
    const opened = openPrintPreview(
      `Synthèse audit - ${suggestion.title}`,
      buildQualiopiSuggestionAuditPageHtml(suggestion)
    );

    if (!opened) {
      setFeedback({
        tone: 'error',
        message: "Le navigateur a bloqué l'ouverture de l'aperçu PDF. Autorisez les fenêtres pop-up puis recommencez.",
      });
    }
  };

  const openQualiopiSuggestionAuditPack = () => {
    if (visibleQualiopiAutoSuggestions.length === 0) {
      setFeedback({
        tone: 'error',
        message: 'Aucune proposition automatique visible à exporter en synthèse audit.',
      });
      return;
    }

    const opened = openPrintPreview(
      'Pack audit Qualiopi - propositions automatiques',
      visibleQualiopiAutoSuggestions.map(buildQualiopiSuggestionAuditPageHtml).join('')
    );

    if (!opened) {
      setFeedback({
        tone: 'error',
        message: "Le navigateur a bloqué l'ouverture du pack PDF. Autorisez les fenêtres pop-up puis recommencez.",
      });
    }
  };

  const exportQualityActionDraft = (suggestion: QualiopiQualityActionSuggestion) => {
    const indicator = qualiopiIndicatorById.get(suggestion.indicatorId);
    const criterion = qualiopiCriterionById.get(suggestion.criterionId);
    const relatedProgram = existingPrograms.find((program) => program.id === suggestion.relatedProgramId);
    const content = [
      'Plan d’action qualité proposé automatiquement',
      `Critère : ${criterion?.number ?? '?'} - ${criterion?.shortTitle ?? suggestion.criterionId}`,
      `Indicateur : ${indicator?.number ?? '?'} - ${indicator?.title ?? suggestion.indicatorId}`,
      `Action : ${suggestion.title}`,
      `Priorité : ${QUALIOPI_ACTION_PRIORITY_LABELS[suggestion.priority]}`,
      `Responsable proposé : ${suggestion.owner}`,
      `Échéance proposée : ${suggestion.dueDate || 'À définir'}`,
      relatedProgram ? `Formation reliée : ${relatedProgram.title}` : '',
      '',
      'Constat :',
      suggestion.issueSummary,
      '',
      'Action proposée :',
      suggestion.proposedAction,
      '',
      'Résultat attendu :',
      suggestion.expectedOutcome,
      '',
      'Rationale :',
      suggestion.rationale,
      '',
      suggestion.sourceLabels.length > 0 ? `Sources détectées : ${suggestion.sourceLabels.join(' | ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    downloadTextFile(`simghef-plan-action-${suggestion.proposalKey}.txt`, content, 'text/plain;charset=utf-8');
  };

  const buildQualityActionAuditPageHtml = (suggestion: QualiopiQualityActionSuggestion) => {
    const indicator = qualiopiIndicatorById.get(suggestion.indicatorId);
    const criterion = qualiopiCriterionById.get(suggestion.criterionId);
    const relatedProgram = existingPrograms.find((program) => program.id === suggestion.relatedProgramId);
    const sourceListHtml =
      suggestion.sourceLabels.length > 0
        ? `<ul style="margin:8px 0 0 18px;padding:0;line-height:1.6;">${suggestion.sourceLabels
            .map((label) => `<li>${escapeHtml(label)}</li>`)
            .join('')}</ul>`
        : '<p class="template-block template-block--muted">Aucune source détaillée supplémentaire.</p>';

    return `
      <article class="doc-page">
        <div class="doc-meta-right">
          <div>SIMGHEF</div>
          <div>Plan d’actions qualité proposé</div>
          <div>${escapeHtml(format(new Date(), 'dd/MM/yyyy HH:mm'))}</div>
        </div>
        <div class="doc-boxed-title">Action qualité proposée</div>
        <div class="doc-body">
          <div class="template-block"><strong>Critère :</strong> ${escapeHtml(
            `${criterion?.number ?? '?'} - ${criterion?.shortTitle ?? suggestion.criterionId}`
          )}</div>
          <div class="template-block"><strong>Indicateur :</strong> ${escapeHtml(
            `${indicator?.number ?? '?'} - ${indicator?.title ?? suggestion.indicatorId}`
          )}</div>
          <div class="template-block"><strong>Action :</strong> ${escapeHtml(suggestion.title)}</div>
          <div class="template-block"><strong>Priorité :</strong> ${escapeHtml(
            QUALIOPI_ACTION_PRIORITY_LABELS[suggestion.priority]
          )}</div>
          <div class="template-block"><strong>Responsable proposé :</strong> ${escapeHtml(suggestion.owner)}</div>
          <div class="template-block"><strong>Échéance proposée :</strong> ${escapeHtml(
            suggestion.dueDate || 'À définir'
          )}</div>
          ${
            relatedProgram
              ? `<div class="template-block"><strong>Formation reliée :</strong> ${escapeHtml(relatedProgram.title)}</div>`
              : ''
          }
          <div class="template-block" style="margin-top:18px;"><strong>Constat</strong></div>
          <div class="template-block">${escapeHtml(suggestion.issueSummary)}</div>
          <div class="template-block" style="margin-top:18px;"><strong>Action proposée</strong></div>
          <div class="template-block">${escapeHtml(suggestion.proposedAction)}</div>
          <div class="template-block" style="margin-top:18px;"><strong>Résultat attendu</strong></div>
          <div class="template-block">${escapeHtml(suggestion.expectedOutcome)}</div>
          <div class="template-block" style="margin-top:18px;"><strong>Pourquoi cette action</strong></div>
          <div class="template-block">${escapeHtml(suggestion.rationale)}</div>
          <div class="template-block" style="margin-top:18px;"><strong>Sources détectées dans l’application</strong></div>
          ${sourceListHtml}
          <div class="template-block" style="margin-top:24px;">
            <strong>Decision administrateur :</strong> _______________________________________________
          </div>
          <div class="template-block">
            <strong>Date :</strong> ______________________ <strong style="margin-left:24px;">Visa :</strong> ______________________
          </div>
        </div>
      </article>
    `;
  };

  const openQualityActionAuditPreview = (suggestion: QualiopiQualityActionSuggestion) => {
    const opened = openPrintPreview(`Plan d’action - ${suggestion.title}`, buildQualityActionAuditPageHtml(suggestion));

    if (!opened) {
      setFeedback({
        tone: 'error',
        message: "Le navigateur a bloqué l'ouverture de l'aperçu PDF. Autorisez les fenêtres pop-up puis recommencez.",
      });
    }
  };

  const openQualityActionAuditPack = () => {
    if (visibleQualityActionSuggestions.length === 0) {
      setFeedback({
        tone: 'error',
        message: 'Aucune action qualité visible à exporter en synthèse audit.',
      });
      return;
    }

    const opened = openPrintPreview(
      'Pack audit Qualiopi - plan d’actions qualité',
      visibleQualityActionSuggestions.map(buildQualityActionAuditPageHtml).join('')
    );

    if (!opened) {
      setFeedback({
        tone: 'error',
        message: "Le navigateur a bloqué l'ouverture du pack PDF. Autorisez les fenêtres pop-up puis recommencez.",
      });
    }
  };

  return {
    addQualiopiDraftItem,
    addQualiopiDraftItemFromTemplate,
    addMissingQualiopiDraftItemsFromTemplates,
    updateQualiopiDraftItem,
    removeQualiopiDraftItem,
    persistQualiopiDraftItems,
    validateQualiopiSuggestion,
    validateAllQualiopiSuggestions,
    validateQualityActionSuggestion,
    validateAllQualityActionSuggestions,
    exportQualiopiSuggestionDraft,
    openQualiopiSuggestionAuditPreview,
    openQualiopiSuggestionAuditPack,
    exportQualityActionDraft,
    openQualityActionAuditPreview,
    openQualityActionAuditPack,
  };
}
