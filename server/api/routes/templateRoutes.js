import express from 'express';
import crypto from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  decodeUploadFileName,
  isAllowedUploadMimeType,
  normalizeUploadMimeType,
  resolveServedFileHeaders,
} from '../uploadSecurity.js';

function asTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeTemplateVariant(value) {
  if (value === 'conferences' || value === 'soirees') {
    return 'conferences';
  }

  return 'simghef';
}

function resolveTemplateStateKey(req) {
  const headerVariant = normalizeTemplateVariant(asTrimmedString(req.headers['x-site-variant']));
  return headerVariant === 'conferences' ? 'variant:conferences' : 'variant:simghef';
}

async function loadTemplateState(pool, stateKey, emptyTemplates, normalizeAdminTemplatesPayload) {
  const result = await pool.query(
    `
      select payload
      from admin_templates_state
      where state_key = $1
      limit 1
    `,
    [stateKey]
  );

  if (result.rowCount > 0) {
    return normalizeAdminTemplatesPayload(result.rows[0].payload);
  }

  if (stateKey === 'variant:conferences') {
    const legacyResult = await pool.query(
      `
        select payload
        from admin_templates_state
        where state_key = 'global'
        limit 1
      `
    );

    if (legacyResult.rowCount > 0) {
      return normalizeAdminTemplatesPayload(legacyResult.rows[0].payload);
    }
  }

  return emptyTemplates;
}

async function saveTemplateState(pool, stateKey, templates, normalizeAdminTemplatesPayload) {
  const result = await pool.query(
    `
      insert into admin_templates_state (state_key, payload)
      values ($1, $2::jsonb)
      on conflict (state_key) do update
      set
        payload = excluded.payload,
        updated_at = now()
      returning payload
    `,
    [stateKey, JSON.stringify(templates)]
  );

  return normalizeAdminTemplatesPayload(result.rows[0].payload);
}

function buildUploadedAssetUrl(assetId) {
  return assetId ? `/api/uploads/${assetId}` : '';
}

// Storage kind is not a visibility policy. In particular, document_source can
// hold pedagogical or administrative material and must be classified per row.
export function isPublicUploadedAssetStorageKind(storageKind) {
  const normalizedKind = asTrimmedString(storageKind);
  return (
    normalizedKind === 'live_media_source' ||
    normalizedKind === 'checkin_welcome_logo' ||
    normalizedKind === 'program_hero' ||
    normalizedKind.startsWith('site_media_') ||
    normalizedKind.startsWith('site_event_')
  );
}

const DOCUMENT_VISIBILITIES = new Set(['public', 'training_private', 'admin_private']);

export function normalizeDocumentVisibilityInput(input = {}, fallback = 'admin_private') {
  const visibility = asTrimmedString(input.visibility) || fallback;
  const trainingProgramId = asTrimmedString(input.trainingProgramId);
  const trainingSessionId = asTrimmedString(input.trainingSessionId);

  if (!DOCUMENT_VISIBILITIES.has(visibility)) {
    return { error: 'document_visibility_invalid' };
  }

  // A program can contain several distinct sessions. Requiring the session
  // prevents a source attached only to a program from being downloaded by a
  // participant or trainer of another session of that program.
  if (visibility === 'training_private' && !trainingSessionId) {
    return { error: 'training_document_session_required' };
  }

  if (visibility !== 'training_private' && (trainingProgramId || trainingSessionId)) {
    return { error: 'training_document_context_not_allowed' };
  }

  return { visibility, trainingProgramId, trainingSessionId };
}

const pendingTemplateSourceUploads = new Map();

function cleanupPendingTemplateSourceUploads() {
  const now = Date.now();
  for (const [uploadId, entry] of pendingTemplateSourceUploads.entries()) {
    if (!entry || now - entry.updatedAt > 1000 * 60 * 30) {
      pendingTemplateSourceUploads.delete(uploadId);
    }
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeZipCrc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc ^= buffer[index];
    for (let bitIndex = 0; bitIndex < 8; bitIndex += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeZipDosDateTime(input) {
  const date = input instanceof Date && !Number.isNaN(input.getTime()) ? input : new Date();
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  return {
    dosDate: dosDate & 0xffff,
    dosTime: dosTime & 0xffff,
  };
}

function buildStoredZipBuffer(entries) {
  const localChunks = [];
  const centralChunks = [];
  let currentOffset = 0;

  entries.forEach((entry) => {
    const nameBuffer = Buffer.from(String(entry.name).replace(/\\/g, '/'), 'utf8');
    const dataBuffer = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const crc32 = computeZipCrc32(dataBuffer);
    const { dosDate, dosTime } = encodeZipDosDateTime(entry.modifiedAt);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc32, 14);
    localHeader.writeUInt32LE(dataBuffer.length, 18);
    localHeader.writeUInt32LE(dataBuffer.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localChunks.push(localHeader, nameBuffer, dataBuffer);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc32, 16);
    centralHeader.writeUInt32LE(dataBuffer.length, 20);
    centralHeader.writeUInt32LE(dataBuffer.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(currentOffset, 42);
    centralChunks.push(centralHeader, nameBuffer);

    currentOffset += localHeader.length + nameBuffer.length + dataBuffer.length;
  });

  const centralDirectoryOffset = currentOffset;
  const centralDirectorySize = centralChunks.reduce((total, chunk) => total + chunk.length, 0);
  const endOfCentralDirectory = Buffer.alloc(22);
  endOfCentralDirectory.writeUInt32LE(0x06054b50, 0);
  endOfCentralDirectory.writeUInt16LE(0, 4);
  endOfCentralDirectory.writeUInt16LE(0, 6);
  endOfCentralDirectory.writeUInt16LE(entries.length, 8);
  endOfCentralDirectory.writeUInt16LE(entries.length, 10);
  endOfCentralDirectory.writeUInt32LE(centralDirectorySize, 12);
  endOfCentralDirectory.writeUInt32LE(centralDirectoryOffset, 16);
  endOfCentralDirectory.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, endOfCentralDirectory]);
}

function getQualiopiAttachmentItems(item) {
  if (Array.isArray(item?.attachmentItems) && item.attachmentItems.length > 0) {
    return item.attachmentItems.filter((attachment) => typeof attachment?.url === 'string' && attachment.url.trim().length > 0);
  }

  if (typeof item?.attachmentUrl === 'string' && item.attachmentUrl.trim().length > 0) {
    return [
      {
        assetId: typeof item.attachmentAssetId === 'string' ? item.attachmentAssetId : '',
        url: item.attachmentUrl,
        fileName: typeof item.attachmentFileName === 'string' && item.attachmentFileName.trim().length > 0 ? item.attachmentFileName : 'piece-jointe',
        mimeType: typeof item.attachmentMimeType === 'string' ? item.attachmentMimeType : '',
        sizeBytes: typeof item.attachmentSizeBytes === 'number' ? item.attachmentSizeBytes : 0,
      },
    ];
  }

  return [];
}

function extractTrailingNumber(value, fallback = '?') {
  const match = String(value ?? '').match(/(\d+)$/);
  return match ? match[1] : fallback;
}

function sortQualiopiEvidenceItems(items) {
  return [...items].sort((left, right) => {
    const criterionDelta =
      Number.parseInt(extractTrailingNumber(left.criterionId, '999'), 10) -
      Number.parseInt(extractTrailingNumber(right.criterionId, '999'), 10);

    if (criterionDelta !== 0) {
      return criterionDelta;
    }

    const indicatorDelta =
      Number.parseInt(extractTrailingNumber(left.indicatorId, '999'), 10) -
      Number.parseInt(extractTrailingNumber(right.indicatorId, '999'), 10);

    if (indicatorDelta !== 0) {
      return indicatorDelta;
    }

    return String(left.title).localeCompare(String(right.title), 'fr');
  });
}

function normalizeQualiopiEvidenceItemRow(row) {
  return {
    id: row.id,
    criterionId: row.criterion_id,
    indicatorId: row.indicator_id,
    title: row.title,
    expectedEvidence: row.expected_evidence,
    owner: row.owner,
    ownerEmail: row.owner_email ?? '',
    dueDate: row.due_date,
    status: row.status,
    auditWorkflowStatus: row.audit_workflow_status,
    auditCampaign: row.audit_campaign ?? '',
    relatedProgramId: row.related_program_id ?? '',
    ...(row.related_trainer_user_id ? {relatedTrainerUserId:row.related_trainer_user_id} : {}),
    relatedDocumentTitle: row.related_document_title ?? '',
    reminderNote: row.reminder_note ?? '',
    expectedRenewalMonths: Number.isFinite(row.expected_renewal_months) ? Number(row.expected_renewal_months) : undefined,
    internalNote: row.internal_note ?? '',
    sourceKind: row.source_kind,
    proposalKey: row.proposal_key ?? '',
    attachmentAssetId: row.attachment_asset_id ?? '',
    attachmentUrl: row.attachment_url ?? '',
    attachmentFileName: row.attachment_file_name ?? '',
    attachmentMimeType: row.attachment_mime_type ?? '',
    attachmentSizeBytes: Number.isFinite(row.attachment_size_bytes) ? Number(row.attachment_size_bytes) : 0,
    attachmentItems: Array.isArray(row.attachment_items) ? row.attachment_items : [],
    externalLinkUrl: row.external_link_url ?? '',
    validatedForAuditAt: row.validated_for_audit_at?.toISOString?.() ?? row.validated_for_audit_at ?? '',
    validatedForAuditBy: row.validated_for_audit_by ?? '',
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
    updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
  };
}

function normalizeQualiopiAuditCampaignRow(row) {
  return {
    id: row.id,
    label: row.label,
    auditDate:
      row.audit_date instanceof Date
        ? row.audit_date.toISOString().slice(0, 10)
        : row.audit_date ?? '',
    isActive: row.is_active === true,
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

function normalizeStringArray(value, maxItems = 8, maxLength = 180) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => asTrimmedString(item).slice(0, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

function normalizeCandidateImprovementFeedbackEntry(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const id = asTrimmedString(value.id);
  const excerpt = asTrimmedString(value.excerpt);
  if (!id || !excerpt) {
    return null;
  }

  return {
    id,
    checkInId: asTrimmedString(value.checkInId),
    programId: asTrimmedString(value.programId),
    programTitle: asTrimmedString(value.programTitle),
    sessionId: asTrimmedString(value.sessionId),
    sessionDate: asTrimmedString(value.sessionDate),
    respondentLabel: asTrimmedString(value.respondentLabel),
    respondentRole: asTrimmedString(value.respondentRole),
    submittedAt: asTrimmedString(value.submittedAt),
    overallScore:
      typeof value.overallScore === 'number' && Number.isFinite(value.overallScore) ? value.overallScore : null,
    excerpt: excerpt.slice(0, 500),
  };
}

function normalizeCandidateImprovementActionSource(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const id = asTrimmedString(value.id);
  const excerpt = asTrimmedString(value.excerpt);
  if (!id || !excerpt) {
    return null;
  }

  return {
    id,
    checkInId: asTrimmedString(value.checkInId),
    programId: asTrimmedString(value.programId),
    programTitle: asTrimmedString(value.programTitle),
    sessionId: asTrimmedString(value.sessionId),
    sessionDate: asTrimmedString(value.sessionDate),
    respondentLabel: asTrimmedString(value.respondentLabel),
    respondentRole: asTrimmedString(value.respondentRole) || undefined,
    excerpt: excerpt.slice(0, 500),
  };
}

function normalizeCandidateImprovementAction(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value;
  const title = asTrimmedString(candidate.title);
  const summary = asTrimmedString(candidate.summary);
  if (!title || !summary) {
    return null;
  }

  const createdAt = asTrimmedString(candidate.createdAt) || new Date().toISOString();
  const updatedAt = asTrimmedString(candidate.updatedAt) || createdAt;

  return {
    id: asTrimmedString(candidate.id) || `candidate-improvement-${crypto.randomUUID()}`,
    title: title.slice(0, 140),
    summary: summary.slice(0, 320),
    rationale: asTrimmedString(candidate.rationale).slice(0, 320),
    status:
      candidate.status === 'done'
        ? 'done'
        : candidate.status === 'not_feasible'
          ? 'not_feasible'
          : 'in_progress',
    sourceExcerptIds: normalizeStringArray(candidate.sourceExcerptIds, 8, 80),
    sourceProgramIds: normalizeStringArray(candidate.sourceProgramIds, 8, 80),
    sourceProgramTitles: normalizeStringArray(candidate.sourceProgramTitles, 8, 160),
    sourceExcerpts: Array.isArray(candidate.sourceExcerpts)
      ? candidate.sourceExcerpts
          .map(normalizeCandidateImprovementActionSource)
          .filter(Boolean)
      : [],
    createdAt,
    updatedAt,
  };
}

function normalizeCandidateImprovementActionsState(value) {
  const candidate = value && typeof value === 'object' ? value : {};
  return {
    items: Array.isArray(candidate.items)
      ? candidate.items
          .map(normalizeCandidateImprovementAction)
          .filter(Boolean)
      : [],
    lastGeneratedAt: asTrimmedString(candidate.lastGeneratedAt) || undefined,
    generator:
      candidate.generator === 'gemini' || candidate.generator === 'openai' || candidate.generator === 'fallback'
        ? candidate.generator
        : undefined,
    model: asTrimmedString(candidate.model) || null,
    summary: asTrimmedString(candidate.summary) || undefined,
    keyThemes: normalizeStringArray(candidate.keyThemes, 8, 140),
    sourceVerbatimCount:
      typeof candidate.sourceVerbatimCount === 'number' && Number.isFinite(candidate.sourceVerbatimCount)
        ? Math.max(0, Math.round(candidate.sourceVerbatimCount))
        : 0,
  };
}

function toNullableText(value) {
  const normalized = asTrimmedString(value);
  return normalized || null;
}

function formatQualiopiUpdatedAtLabel(value) {
  const normalized = asTrimmedString(value);
  if (!normalized) {
    return '';
  }

  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleDateString('fr-FR');
}

function sanitizeZipFileName(value, fallback = 'piece-jointe') {
  const safeValue = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return safeValue || fallback;
}

function wrapPdfText(text, font, fontSize, maxWidth) {
  const words = String(text ?? '')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return [''];
  }

  const lines = [];
  let currentLine = '';

  words.forEach((word) => {
    const candidate = currentLine ? `${currentLine} ${word}` : word;

    if (!currentLine || font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      currentLine = candidate;
      return;
    }

    lines.push(currentLine);
    currentLine = word;
  });

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

async function buildQualiopiAuditBordereauPdf(attachmentEntries, generatedAt = new Date()) {
  const pdfDoc = await PDFDocument.create();
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 48;
  const footerY = 24;
  const generatedAtLabel = generatedAt.toLocaleString('fr-FR');
  const sortedEntries = [...attachmentEntries].sort((left, right) => {
    if (left.criterionNumber !== right.criterionNumber) {
      return left.criterionNumber - right.criterionNumber;
    }

    if (left.indicatorNumber !== right.indicatorNumber) {
      return left.indicatorNumber - right.indicatorNumber;
    }

    return left.entryName.localeCompare(right.entryName, 'fr');
  });

  const groupedEntries = new Map();
  sortedEntries.forEach((entry) => {
    const groupKey = String(entry.criterionNumber);
    const currentEntries = groupedEntries.get(groupKey) ?? [];
    currentEntries.push(entry);
    groupedEntries.set(groupKey, currentEntries);
  });

  const drawCriterionPageHeader = (page, criterionNumber, isContinuation = false) => {
    page.drawText('BORDEREAU DE REMISE - AUDIT QUALIOPI', {
      x: margin,
      y: pageHeight - 56,
      size: 18,
      font: boldFont,
      color: rgb(0.08, 0.16, 0.3),
    });
    page.drawText('Organisme : SIMGHEF', {
      x: margin,
      y: pageHeight - 78,
      size: 11,
      font: regularFont,
      color: rgb(0.2, 0.28, 0.38),
    });
    page.drawText(`Date de préparation : ${generatedAtLabel}`, {
      x: margin,
      y: pageHeight - 94,
      size: 10,
      font: regularFont,
      color: rgb(0.33, 0.4, 0.5),
    });
    page.drawText(`Critère ${criterionNumber}${isContinuation ? ' - suite' : ''}`, {
      x: margin,
      y: pageHeight - 128,
      size: 14,
      font: boldFont,
      color: rgb(0.08, 0.16, 0.3),
    });
    page.drawLine({
      start: { x: margin, y: pageHeight - 136 },
      end: { x: pageWidth - margin, y: pageHeight - 136 },
      thickness: 1,
      color: rgb(0.83, 0.87, 0.92),
    });

    return pageHeight - 160;
  };

  if (sortedEntries.length === 0) {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    drawCriterionPageHeader(page, '?');
    page.drawText('Aucune pièce jointe n’est actuellement disponible dans le pack audit.', {
      x: margin,
      y: pageHeight - 196,
      size: 11,
      font: regularFont,
      color: rgb(0.2, 0.28, 0.38),
    });
  } else {
    Array.from(groupedEntries.entries())
      .sort((left, right) => Number(left[0]) - Number(right[0]))
      .forEach(([criterionNumber, entries]) => {
        let page = pdfDoc.addPage([pageWidth, pageHeight]);
        let cursorY = drawCriterionPageHeader(page, criterionNumber);

        entries.forEach((entry) => {
          const heading = `Indicateur ${entry.indicatorNumber} - ${entry.referenceCode}`;
          const detailLines = wrapPdfText(
            `${entry.evidenceTitle} ..... ${entry.entryName}`,
            regularFont,
            10,
            pageWidth - margin * 2 - 8
          );
          const blockHeight = 22 + detailLines.length * 13;

          if (cursorY - blockHeight < 72) {
            page = pdfDoc.addPage([pageWidth, pageHeight]);
            cursorY = drawCriterionPageHeader(page, criterionNumber, true);
          }

          page.drawText(heading, {
            x: margin,
            y: cursorY,
            size: 10.5,
            font: boldFont,
            color: rgb(0.1, 0.18, 0.32),
          });
          cursorY -= 14;

          detailLines.forEach((line) => {
            page.drawText(line, {
              x: margin + 8,
              y: cursorY,
              size: 10,
              font: regularFont,
              color: rgb(0.2, 0.28, 0.38),
            });
            cursorY -= 13;
          });

          cursorY -= 8;
        });
      });
  }

  const pages = pdfDoc.getPages();
  pages.forEach((page, index) => {
    page.drawLine({
      start: { x: margin, y: footerY + 12 },
      end: { x: pageWidth - margin, y: footerY + 12 },
      thickness: 1,
      color: rgb(0.88, 0.9, 0.94),
    });
    page.drawText(`Préparé le ${generatedAtLabel}`, {
      x: margin,
      y: footerY,
      size: 9,
      font: regularFont,
      color: rgb(0.4, 0.46, 0.56),
    });
    page.drawText(`Page ${index + 1}/${pages.length}`, {
      x: pageWidth - margin - 56,
      y: footerY,
      size: 9,
      font: regularFont,
      color: rgb(0.4, 0.46, 0.56),
    });
  });

  return Buffer.from(await pdfDoc.save());
}

function buildQualiopiAuditPackCsv(items) {
  const lines = [
    'critere;indicateur;justificatif;statut;workflow_audit;responsable;email_responsable;campagne;date_rappel;pieces_jointes;lien_externe;preuve_attendue',
  ];

  items.forEach((item) => {
    lines.push(
      [
        extractTrailingNumber(item.criterionId),
        extractTrailingNumber(item.indicatorId),
        item.title ?? '',
        item.status ?? '',
        item.auditWorkflowStatus ?? '',
        item.owner ?? '',
        item.ownerEmail ?? '',
        item.auditCampaign ?? '',
        item.dueDate ?? '',
        getQualiopiAttachmentItems(item)
          .map((attachment) => attachment.fileName || 'piece-jointe')
          .join(' | '),
        item.externalLinkUrl ?? '',
        item.expectedEvidence ?? '',
      ]
        .map((value) => `"${String(value).replace(/"/g, '""')}"`)
        .join(';')
    );
  });

  return `${lines.join('\n')}\n`;
}

function buildQualiopiAuditPackHtml(items) {
  const generatedAt = new Date().toLocaleString('fr-FR');
  const blocks = items
    .map((item) => {
      const attachments = getQualiopiAttachmentItems(item);
      const updatedAtLabel = formatQualiopiUpdatedAtLabel(item.updatedAt);
      return `
        <section class="card">
          <p class="meta">Critère ${escapeHtml(extractTrailingNumber(item.criterionId))} · Indicateur ${escapeHtml(extractTrailingNumber(item.indicatorId))}</p>
          <h3>${escapeHtml(item.title || 'Justificatif')}</h3>
          <p class="meta">${escapeHtml(item.status || 'missing')} · ${escapeHtml(item.auditWorkflowStatus || 'draft')} · ${escapeHtml(item.owner || 'Responsable à préciser')}</p>
          ${updatedAtLabel ? `<p class="meta">Mis à jour le ${escapeHtml(updatedAtLabel)}</p>` : ''}
          ${item.auditCampaign ? `<p><strong>Campagne :</strong> ${escapeHtml(item.auditCampaign)}</p>` : ''}
          ${item.expectedEvidence ? `<p>${escapeHtml(item.expectedEvidence)}</p>` : '<p class="muted">Aucune preuve détaillée saisie.</p>'}
          ${item.reminderNote ? `<p class="muted"><strong>Rappel :</strong> ${escapeHtml(item.reminderNote)}</p>` : ''}
          ${attachments.length > 0 ? `<p><strong>Pièces jointes :</strong> ${attachments.map((attachment) => escapeHtml(attachment.fileName || 'piece-jointe')).join(' · ')}</p>` : ''}
          ${item.externalLinkUrl ? `<p><strong>Lien externe :</strong> <a href="${escapeHtml(item.externalLinkUrl)}" target="_blank" rel="noreferrer">${escapeHtml(item.externalLinkUrl)}</a></p>` : ''}
        </section>
      `;
    })
    .join('');

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Pack audit Qualiopi</title>
    <style>
      body { font-family: Inter, Aptos, "Helvetica Neue", Arial, sans-serif; margin: 0; background: #f4f7fb; color: #142033; }
      main { width: min(1100px, calc(100vw - 40px)); margin: 32px auto; }
      .hero, .card { background: #fff; border: 1px solid #d9e2ef; border-radius: 20px; box-shadow: 0 18px 38px rgba(15, 23, 42, 0.06); }
      .hero { padding: 28px; }
      .grid { display: grid; gap: 16px; margin-top: 20px; }
      .card { padding: 20px; }
      .meta { color: #5c6d84; font-size: 13px; }
      .muted { color: #5c6d84; }
      a { color: #265caa; }
    </style>
  </head>
  <body>
    <main>
      <section class="hero">
        <h1>Pack audit Qualiopi</h1>
        <p class="meta">Export du ${escapeHtml(generatedAt)} · ${items.length} justificatif(s)</p>
      </section>
      <div class="grid">${blocks}</div>
    </main>
  </body>
</html>`;
}

export default function registerTemplateRoutes(app, deps) {
  const {
    authorizePortalAsset,
    asyncRoute,
    pool,
    EMPTY_ADMIN_TEMPLATES,
    normalizeAdminTemplatesPayload,
    normalizeTrainingProgramPayload,
    persistTemplateSourceFiles,
    buildGeneratedDocumentPreviewBuffer,
    normalizeActivityActor,
    appendActivityLog,
    normalizeQualiopiEvidenceItemsPayload,
    requireAdminSessionContext,
    resolveAdminSessionFromRequest,
    resolveUserSessionFromRequest,
    generateProgramQuestionnaire,
    generateAiInsights,
    generateCandidateImprovementActions,
  } = deps;

  async function resolveTrainingDocumentContext(input) {
    let trainingProgramId = input.trainingProgramId;
    const trainingSessionId = input.trainingSessionId;

    if (!trainingSessionId) {
      return { trainingProgramId, trainingSessionId: '' };
    }

    const sessionResult = await pool.query(
      'select program_id from training_sessions where id = $1 limit 1',
      [trainingSessionId]
    );
    if (sessionResult.rowCount === 0) {
      return { error: 'training_session_not_found' };
    }

    const sessionProgramId = sessionResult.rows[0].program_id;
    if (trainingProgramId && trainingProgramId !== sessionProgramId) {
      return { error: 'training_document_context_mismatch' };
    }

    trainingProgramId = sessionProgramId;
    return { trainingProgramId, trainingSessionId };
  }

  async function resolveDocumentUploadClassification(req) {
    const normalized = normalizeDocumentVisibilityInput({
      visibility: req.headers['x-document-visibility'],
      trainingProgramId: req.headers['x-training-program-id'],
      trainingSessionId: req.headers['x-training-session-id'],
    });
    if (normalized.error) return normalized;
    return resolveTrainingDocumentContext(normalized);
  }

  async function authorizeTrainingDocumentDownload(req, res, asset) {
    // Rows created outside the application may carry only a program id. They
    // are deliberately fail-closed: only an administrator can inspect them
    // until an explicit session context is recorded.
    if (!asset.training_session_id) {
      res.status(403).json({ ok: false, error: 'document_access_forbidden', message: 'Accès refusé à ce document.' });
      return false;
    }

    const userContext = await resolveUserSessionFromRequest(req);
    if (!userContext) {
      res.status(401).json({ ok: false, error: 'authentication_required', message: 'Authentification requise pour ce document.' });
      return false;
    }

    const userId = userContext.session.userId;
    const email = asTrimmedString(userContext.account?.email).toLowerCase();
    const accountRole = asTrimmedString(userContext.session.accountRole);
    const result = await pool.query(
      `
        select 1
        where exists (
          select 1
          from training_session_trainers assignments
          inner join training_sessions sessions on sessions.id = assignments.session_id
          inner join user_accounts accounts on accounts.id = assignments.user_id
          where assignments.user_id = $1
            and accounts.account_role = 'trainer'
            and ($2::text is null or sessions.id = $2)
            and ($3::text is null or sessions.program_id = $3)
        ) or exists (
          select 1
          from registrations
          where workflow_status = 'confirmed'
            and cancellation_status is distinct from 'approved'
            and $5 <> 'trainer'
            and ($2::text is null or session_id = $2)
            and ($3::text is null or program_id = $3)
            and (
              requester_user_id = $1
              or lower(requester_email) = $4
              or exists (
                select 1
                from jsonb_array_elements(participants) participant
                where lower(coalesce(participant->>'email', '')) = $4
              )
            )
        )
        limit 1
      `,
      [userId, asset.training_session_id || null, asset.training_program_id || null, email, accountRole]
    );

    if (result.rowCount === 0) {
      res.status(403).json({ ok: false, error: 'document_access_forbidden', message: 'Accès refusé à ce document.' });
      return false;
    }

    return true;
  }

  async function hasQualiopiEvidenceItemsTable(queryable) {
    const result = await queryable.query(
      `
        select to_regclass('public.qualiopi_evidence_items') as relation_name
      `
    );

    return Boolean(result.rows[0]?.relation_name);
  }

  async function hasQualiopiAuditCampaignsTable(queryable) {
    const result = await queryable.query(
      `
        select to_regclass('public.qualiopi_audit_campaigns') as relation_name
      `
    );

    return Boolean(result.rows[0]?.relation_name);
  }

  async function loadQualiopiAuditCampaigns(queryable) {
    if (!(await hasQualiopiAuditCampaignsTable(queryable))) {
      return [];
    }

    const result = await queryable.query(
      `
        select id, label, audit_date, is_active, created_at
        from qualiopi_audit_campaigns
        order by is_active desc, coalesce(audit_date::text, '') desc, created_at desc, label asc
      `
    );

    return result.rows.map(normalizeQualiopiAuditCampaignRow);
  }

  async function loadLegacyQualiopiEvidenceState(queryable) {
    const legacyResult = await queryable.query(
      `
        select payload, is_initialized
        from admin_qualiopi_state
        where state_key = 'global'
        limit 1
      `
    );

    const rawPayload = legacyResult.rowCount === 0 ? [] : legacyResult.rows[0].payload;

    return {
      items: sortQualiopiEvidenceItems(normalizeQualiopiEvidenceItemsPayload(rawPayload)),
      hasStoredState: legacyResult.rowCount > 0 ? legacyResult.rows[0].is_initialized === true : false,
    };
  }

  async function loadStoredQualiopiEvidenceState(queryable) {
    if (!(await hasQualiopiEvidenceItemsTable(queryable))) {
      return loadLegacyQualiopiEvidenceState(queryable);
    }

    const itemsResult = await queryable.query(
      `
        select *
        from qualiopi_evidence_items
      `
    );

    if (itemsResult.rowCount === 0) {
      return loadLegacyQualiopiEvidenceState(queryable);
    }

    return {
      items: sortQualiopiEvidenceItems(
        normalizeQualiopiEvidenceItemsPayload(itemsResult.rows.map(normalizeQualiopiEvidenceItemRow))
      ),
      hasStoredState: true,
    };
  }

  async function loadCandidateImprovementActionsState(queryable) {
    const result = await queryable.query(
      `
        select payload, is_initialized
        from admin_qualiopi_state
        where state_key = 'candidate_feedback_actions'
        limit 1
      `
    );

    return {
      state: normalizeCandidateImprovementActionsState(result.rowCount > 0 ? result.rows[0].payload : {}),
      hasStoredState: result.rowCount > 0 ? result.rows[0].is_initialized === true : false,
    };
  }

  async function persistCandidateImprovementActionsState(queryable, state) {
    const normalizedState = normalizeCandidateImprovementActionsState(state);
    const result = await queryable.query(
      `
        insert into admin_qualiopi_state (state_key, payload, is_initialized)
        values ('candidate_feedback_actions', $1::jsonb, true)
        on conflict (state_key) do update
        set
          payload = excluded.payload,
          is_initialized = true,
          updated_at = now()
        returning payload, is_initialized
      `,
      [JSON.stringify(normalizedState)]
    );

    return {
      state: normalizeCandidateImprovementActionsState(result.rows[0]?.payload ?? {}),
      hasStoredState: result.rows[0]?.is_initialized === true,
    };
  }

  app.get(
    '/uploads/:id',
    asyncRoute(async (req, res) => {
      const result = await pool.query(
        `
          select id, storage_kind, document_visibility, training_program_id, training_session_id,
                 file_name, mime_type, binary_data, size_bytes
          from uploaded_assets
          where id = $1
          limit 1
        `,
        [req.params.id]
      );

      if (result.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'uploaded_asset_not_found',
          message: 'Fichier source introuvable sur le serveur.',
        });
        return;
      }

      const asset = result.rows[0];
      const portalAccess = authorizePortalAsset ? await authorizePortalAsset(req, res, req.params.id) : null;
      if (portalAccess === false) return;
      if (portalAccess === true) {
        res.setHeader('Cache-Control', 'private, no-store');
      } else if (asset.document_visibility === 'public' || (asset.document_visibility === null && isPublicUploadedAssetStorageKind(asset.storage_kind))) {
        // Explicitly public assets and the pre-existing non-document public kinds.
      } else if (asset.document_visibility === 'training_private') {
        const adminContext = await resolveAdminSessionFromRequest(req);
        if (!adminContext && !(await authorizeTrainingDocumentDownload(req, res, asset))) {
          return;
        }
      } else {
        const adminContext = await requireAdminSessionContext(req, res);
        if (!adminContext) {
          return;
        }
      }

      const binaryData = asset.binary_data;
      const totalSize = Number(asset.size_bytes ?? binaryData?.length ?? 0);

      const servedHeaders = resolveServedFileHeaders({ mimeType: asset.mime_type, fileName: asset.file_name });
      for (const [headerName, headerValue] of Object.entries(servedHeaders)) {
        res.setHeader(headerName, headerValue);
      }
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', portalAccess === true ? 'private, no-store' : 'private, max-age=3600');

      const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : '';
      const rangeMatch = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);

      if (rangeMatch && Buffer.isBuffer(binaryData) && totalSize > 0) {
        const rawStart = rangeMatch[1];
        const rawEnd = rangeMatch[2];

        let start = rawStart ? Number.parseInt(rawStart, 10) : 0;
        let end = rawEnd ? Number.parseInt(rawEnd, 10) : totalSize - 1;

        if (Number.isNaN(start)) {
          start = 0;
        }
        if (Number.isNaN(end) || end >= totalSize) {
          end = totalSize - 1;
        }
        if (start < 0) {
          start = 0;
        }

        if (start > end || start >= totalSize) {
          res.status(416);
          res.setHeader('Content-Range', `bytes */${totalSize}`);
          res.end();
          return;
        }

        const chunk = binaryData.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Length', String(chunk.length));
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.end(chunk);
        return;
      }

      res.setHeader('Content-Length', String(totalSize));
      res.send(binaryData);
    })
  );

  app.get(
    '/admin/templates',
    asyncRoute(async (req, res) => {
      const stateKey = resolveTemplateStateKey(req);
      const templates = await loadTemplateState(pool, stateKey, EMPTY_ADMIN_TEMPLATES, normalizeAdminTemplatesPayload);

      res.json({ ok: true, templates });
    })
  );

  app.put(
    '/admin/templates',
    asyncRoute(async (req, res) => {
      const stateKey = resolveTemplateStateKey(req);
      const incomingTemplates = normalizeAdminTemplatesPayload(req.body);
      const templates = await persistTemplateSourceFiles(pool, incomingTemplates);
      const savedTemplates = await saveTemplateState(pool, stateKey, templates, normalizeAdminTemplatesPayload);

      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'admin_templates_saved',
        targetType: 'admin_templates',
        targetId: stateKey,
        targetLabel: 'Base documentaire',
        details: {
          documentCount: Array.isArray(templates.documents) ? templates.documents.length : 0,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({ ok: true, templates: savedTemplates });
    })
  );

  app.post(
    '/admin/program-questionnaires/generate',
    asyncRoute(async (req, res) => {
      const stage =
        req.body?.stage === 'post_test'
          ? 'post_test'
          : req.body?.stage === 'follow_up'
            ? 'follow_up'
            : req.body?.stage === 'pre_test'
              ? 'pre_test'
              : '';
      if (!stage) {
        res.status(400).json({
          ok: false,
          error: 'invalid_questionnaire_stage',
          message: 'Le serveur attend un stage de questionnaire pre_test, post_test ou follow_up.',
        });
        return;
      }

      const program = normalizeTrainingProgramPayload(req.body?.program);
      if (!program) {
        res.status(400).json({
          ok: false,
          error: 'invalid_program_payload',
          message: 'La fiche de formation transmise pour la génération IA est invalide.',
        });
        return;
      }

      const questionCount = Number.isFinite(Number(req.body?.questionCount))
        ? Math.max(4, Math.min(30, Math.round(Number(req.body.questionCount))))
        : 5;
      const rawComposition = req.body?.composition;
      const composition =
        rawComposition && typeof rawComposition === 'object'
          ? {
              selfAssessmentCount: Number(rawComposition.selfAssessmentCount),
              knowledgeQuestionCount: Number(rawComposition.knowledgeQuestionCount),
              freeTextCount: Number(rawComposition.freeTextCount),
            }
          : undefined;
      const knowledgeAudiences = Array.isArray(req.body?.knowledgeAudiences)
        ? Array.from(
            new Set(
              req.body.knowledgeAudiences.filter(
                (value) => value === 'medical' || value === 'paramedical'
              )
            )
          )
        : undefined;
      const generated = await generateProgramQuestionnaire(pool, {
        program,
        stage,
        questionCount,
        composition,
        knowledgeAudiences,
      });

      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'program_questionnaire_generated',
        targetType: 'training_program',
        targetId: program.id,
        targetLabel: program.title,
        details: {
          stage,
          generator: generated.generator,
          model: generated.model,
          questionCount: generated.questionnaire.questions.length,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        questionnaire: generated.questionnaire,
        generator: generated.generator,
        model: generated.model,
        message: generated.message,
      });
    })
  );

  app.post(
    '/admin/ai-insights',
    asyncRoute(async (req, res) => {
      const accessContext = await requireAdminSessionContext(req, res);
      if (!accessContext) {
        return;
      }

      const kind =
        req.body?.kind === 'qualiopi_suggestions' || req.body?.kind === 'qualiopi_results'
          ? req.body.kind
          : null;

      if (!kind) {
        res.status(400).json({
          ok: false,
          error: 'invalid_ai_insights_kind',
          message: "Le type d'analyse IA demandé est invalide.",
        });
        return;
      }

      const promptData =
        req.body?.promptData && typeof req.body.promptData === 'object' && !Array.isArray(req.body.promptData)
          ? req.body.promptData
          : null;

      if (!promptData) {
        res.status(400).json({
          ok: false,
          error: 'invalid_ai_insights_payload',
          message: "Les données d'analyse IA sont incomplètes ou invalides.",
        });
        return;
      }

      const generated = await generateAiInsights({
        kind,
        promptData,
      });

      res.json({
        ok: true,
        report: generated.report,
        generator: generated.generator,
        model: generated.model,
        message: generated.message,
      });
    })
  );

  app.post(
    '/admin/generated-document-preview/:documentKind',
    asyncRoute(async (req, res) => {
      const accessContext = await requireAdminSessionContext(req, res);
      if (!accessContext) {
        return;
      }

      const documentKind = asTrimmedString(req.params.documentKind);
      if (
        documentKind !== 'attendance_certificate' &&
        documentKind !== 'session_attendance_sheet' &&
        documentKind !== 'fiap_end' &&
        documentKind !== 'image_rights' &&
        documentKind !== 'non_technical_competencies'
      ) {
        res.status(400).json({
          ok: false,
          error: 'invalid_generated_document_kind',
          message: 'Type de document généré invalide pour cet aperçu.',
        });
        return;
      }

      const templates = normalizeAdminTemplatesPayload(req.body?.templates ?? EMPTY_ADMIN_TEMPLATES);
      const buffer = await buildGeneratedDocumentPreviewBuffer(pool, templates, documentKind);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `inline; filename="${documentKind}-preview.pdf"`);
      res.end(buffer);
    })
  );

  app.post(
    '/admin/template-documents',
    asyncRoute(async (req, res) => {
      const stateKey = resolveTemplateStateKey(req);
      const document =
        normalizeAdminTemplatesPayload({
          documents: [req.body?.document],
        }).documents[0] ?? null;

      if (!document) {
        res.status(400).json({
          ok: false,
          error: 'invalid_document_payload',
          message: 'Le document transmis est incomplet ou invalide.',
        });
        return;
      }

      const currentTemplates = await loadTemplateState(
        pool,
        stateKey,
        EMPTY_ADMIN_TEMPLATES,
        normalizeAdminTemplatesPayload
      );

      const nextDocuments = currentTemplates.documents.some((item) => item.id === document.id)
        ? currentTemplates.documents.map((item) => (item.id === document.id ? document : item))
        : [...currentTemplates.documents, document];

      const persistedTemplates = await persistTemplateSourceFiles(pool, {
        ...currentTemplates,
        documents: nextDocuments.sort((left, right) => left.title.localeCompare(right.title)),
      });
      const savedTemplates = await saveTemplateState(pool, stateKey, persistedTemplates, normalizeAdminTemplatesPayload);

      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'admin_templates_saved',
        targetType: 'admin_templates_document',
        targetId: document.id,
        targetLabel: document.title,
        details: {
          action: currentTemplates.documents.some((item) => item.id === document.id) ? 'updated' : 'created',
          subcategory: document.subcategory,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        document,
        templates: savedTemplates,
      });
    })
  );

  const deleteTemplateDocumentHandler = async (req, res) => {
    const stateKey = resolveTemplateStateKey(req);
    const documentId = asTrimmedString(req.params.id);
    if (!documentId) {
      res.status(400).json({
        ok: false,
        error: 'invalid_document_id',
        message: 'Identifiant de document invalide.',
      });
      return;
    }

    const currentTemplates = await loadTemplateState(
      pool,
      stateKey,
      EMPTY_ADMIN_TEMPLATES,
      normalizeAdminTemplatesPayload
    );

    const existingDocument = currentTemplates.documents.find((item) => item.id === documentId) ?? null;
    const nextDocuments = currentTemplates.documents.filter((item) => item.id !== documentId);
    const savedTemplates = await saveTemplateState(
      pool,
      stateKey,
      { ...currentTemplates, documents: nextDocuments },
      normalizeAdminTemplatesPayload
    );

    const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
    if (existingDocument) {
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'admin_templates_saved',
        targetType: 'admin_templates_document',
        targetId: existingDocument.id,
        targetLabel: existingDocument.title,
        details: {
          action: 'deleted',
          subcategory: existingDocument.subcategory,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));
    }

    res.json({
      ok: true,
      templates: savedTemplates,
    });
  };

  app.delete(
    '/admin/template-documents/:id',
    asyncRoute(async (req, res) => {
      await deleteTemplateDocumentHandler(req, res);
    })
  );

  app.post(
    '/admin/template-documents/:id/delete',
    asyncRoute(async (req, res) => {
      await deleteTemplateDocumentHandler(req, res);
    })
  );

  app.post(
    '/admin/template-source-upload',
    express.raw({ type: '*/*', limit: '25mb' }),
    asyncRoute(async (req, res) => {
      const binaryData = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
      if (binaryData.length === 0) {
        res.status(400).json({
          ok: false,
          error: 'uploaded_asset_empty',
          message: 'Le fichier sélectionné est vide ou illisible.',
        });
        return;
      }

      const fileName = decodeUploadFileName(req.headers['x-upload-filename']);
      const mimeType = normalizeUploadMimeType(req.headers['content-type']) || 'application/octet-stream';
      if (!isAllowedUploadMimeType(mimeType)) {
        res.status(415).json({ ok: false, error: 'unsupported_media_type', message: 'Ce type de fichier n’est pas autorisé.' });
        return;
      }
      const classification = await resolveDocumentUploadClassification(req);
      if (classification.error) {
        res.status(400).json({ ok: false, error: classification.error, message: 'La visibilité ou le contexte de formation est invalide.' });
        return;
      }
      const assetId = crypto.randomUUID();

      await pool.query(
        `
          insert into uploaded_assets (
            id,
            storage_kind,
            document_visibility,
            training_program_id,
            training_session_id,
            file_name,
            mime_type,
            size_bytes,
            binary_data
          )
          values ($1, 'document_source', $2, $3, $4, $5, $6, $7, $8)
        `,
        [assetId, classification.visibility, classification.trainingProgramId || null, classification.trainingSessionId || null, fileName, mimeType, binaryData.length, binaryData]
      );

      res.status(201).json({
        ok: true,
        asset: {
          assetId,
          url: buildUploadedAssetUrl(assetId),
          fileName,
          mimeType,
          size: binaryData.length,
        },
      });
    })
  );

  app.post(
    '/admin/template-source-upload-chunk',
    express.raw({ type: '*/*', limit: '1024kb' }),
    asyncRoute(async (req, res) => {
      cleanupPendingTemplateSourceUploads();

      const uploadId = asTrimmedString(req.headers['x-upload-id']);
      const fileName = decodeUploadFileName(req.headers['x-upload-filename']);
      const mimeType = normalizeUploadMimeType(req.headers['x-upload-mimetype']) || 'application/octet-stream';
      const chunkIndex = Number.parseInt(asTrimmedString(req.headers['x-upload-chunk-index']) || '0', 10);
      const chunkCount = Number.parseInt(asTrimmedString(req.headers['x-upload-chunk-count']) || '0', 10);
      const binaryData = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);

      if (!uploadId || !fileName || !Number.isInteger(chunkIndex) || !Number.isInteger(chunkCount) || chunkCount <= 0) {
        res.status(400).json({
          ok: false,
          error: 'invalid_chunk_upload_headers',
          message: 'Les informations de découpage du fichier sont incomplètes.',
        });
        return;
      }

      if (binaryData.length === 0) {
        res.status(400).json({
          ok: false,
          error: 'uploaded_asset_empty',
          message: 'Le fichier sélectionné est vide ou illisible.',
        });
        return;
      }

      if (!isAllowedUploadMimeType(mimeType)) {
        res.status(415).json({ ok: false, error: 'unsupported_media_type', message: 'Ce type de fichier n’est pas autorisé.' });
        return;
      }

      const existing = pendingTemplateSourceUploads.get(uploadId);
      const uploadState =
        existing && existing.fileName === fileName && existing.mimeType === mimeType && existing.chunkCount === chunkCount
          ? existing
          : {
              fileName,
              mimeType,
              chunkCount,
              chunks: new Array(chunkCount),
              updatedAt: Date.now(),
            };

      uploadState.chunks[chunkIndex] = binaryData;
      uploadState.updatedAt = Date.now();
      pendingTemplateSourceUploads.set(uploadId, uploadState);

      const receivedChunkCount = uploadState.chunks.filter(Boolean).length;
      if (receivedChunkCount < chunkCount) {
        res.status(202).json({
          ok: true,
          complete: false,
          receivedChunkCount,
          chunkCount,
        });
        return;
      }

      const completeBinary = Buffer.concat(uploadState.chunks);
      const classification = await resolveDocumentUploadClassification(req);
      if (classification.error) {
        pendingTemplateSourceUploads.delete(uploadId);
        res.status(400).json({ ok: false, error: classification.error, message: 'La visibilité ou le contexte de formation est invalide.' });
        return;
      }
      const assetId = crypto.randomUUID();

      await pool.query(
        `
          insert into uploaded_assets (
            id,
            storage_kind,
            document_visibility,
            training_program_id,
            training_session_id,
            file_name,
            mime_type,
            size_bytes,
            binary_data
          )
          values ($1, 'document_source', $2, $3, $4, $5, $6, $7, $8)
        `,
        [assetId, classification.visibility, classification.trainingProgramId || null, classification.trainingSessionId || null, fileName, mimeType, completeBinary.length, completeBinary]
      );

      pendingTemplateSourceUploads.delete(uploadId);

      res.status(201).json({
        ok: true,
        complete: true,
        asset: {
          assetId,
          url: buildUploadedAssetUrl(assetId),
          fileName,
          mimeType,
          size: completeBinary.length,
        },
      });
    })
  );

  app.patch(
    '/admin/uploaded-assets/:id/visibility',
    express.json({ limit: '16kb' }),
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) return;

      const normalized = normalizeDocumentVisibilityInput(req.body ?? {});
      if (normalized.error) {
        res.status(400).json({ ok: false, error: normalized.error, message: 'La visibilité ou le contexte de formation est invalide.' });
        return;
      }

      const classification = await resolveTrainingDocumentContext(normalized);
      if (classification.error) {
        res.status(400).json({ ok: false, error: classification.error, message: 'Le contexte de formation est invalide.' });
        return;
      }

      const result = await pool.query(
        `
          update uploaded_assets
          set document_visibility = $2,
              training_program_id = $3,
              training_session_id = $4
          where id = $1
            and storage_kind = 'document_source'
          returning id, document_visibility, training_program_id, training_session_id
        `,
        [req.params.id, classification.visibility, classification.trainingProgramId || null, classification.trainingSessionId || null]
      );

      if (result.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'document_source_not_found', message: 'Document source introuvable.' });
        return;
      }

      res.json({ ok: true, asset: result.rows[0] });
    })
  );

  app.get(
    '/admin/qualiopi-evidence',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const storedState = await loadStoredQualiopiEvidenceState(pool);
      res.json({ ok: true, items: storedState.items, hasStoredState: storedState.hasStoredState });
    })
  );

  app.put(
    '/admin/qualiopi-evidence',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const items = normalizeQualiopiEvidenceItemsPayload(req.body?.items ?? req.body);
      const client = await pool.connect();
      let previousItems = [];
      let savedItems = [];

      try {
        await client.query('begin');
        const previousState = await loadStoredQualiopiEvidenceState(client);
        const hasRowStorage = await hasQualiopiEvidenceItemsTable(client);
        previousItems = previousState.items;

        const previousById = new Map(previousItems.map((item) => [item.id, item]));
        const nextById = new Map(items.map((item) => [item.id, item]));
        const addedItems = items.filter((item) => !previousById.has(item.id));
        const removedItems = previousItems.filter((item) => !nextById.has(item.id));
        const updatedItems = items.filter((item) => {
          const previousItem = previousById.get(item.id);
          if (!previousItem) {
            return false;
          }

          return JSON.stringify(previousItem) !== JSON.stringify(item);
        });
        const changedItems = [...addedItems, ...updatedItems];
        const updatedFieldChanges = Object.fromEntries(
          updatedItems
            .map((item) => {
              const previousItem = previousById.get(item.id);
              if (!previousItem) {
                return null;
              }

              const changedFields = Object.keys(item).filter((fieldName) => {
                return JSON.stringify(previousItem[fieldName]) !== JSON.stringify(item[fieldName]);
              });

              return changedFields.length > 0 ? [item.title, changedFields] : null;
            })
            .filter((entry) => Array.isArray(entry))
        );
        const attachmentCount = items.filter(
          (item) =>
            (typeof item.attachmentUrl === 'string' && item.attachmentUrl.trim().length > 0) ||
            (typeof item.externalLinkUrl === 'string' && item.externalLinkUrl.trim().length > 0)
        ).length;

        if (!hasRowStorage) {
          await client.query(
            `
              insert into admin_qualiopi_state (state_key, payload, is_initialized)
              values ('global', $1::jsonb, true)
              on conflict (state_key) do update
              set
                payload = excluded.payload,
                is_initialized = true,
                updated_at = now()
            `,
            [JSON.stringify(items)]
          );

          savedItems = sortQualiopiEvidenceItems(items);
        } else {
          await client.query(
            `
              insert into admin_qualiopi_state (state_key, payload, is_initialized)
              values ('global', '[]'::jsonb, true)
              on conflict (state_key) do update
              set
                payload = '[]'::jsonb,
                is_initialized = true,
                updated_at = now()
            `
          );

          if (removedItems.length > 0) {
            await client.query(
              `
                delete from qualiopi_evidence_items
                where id = any($1::text[])
              `,
              [removedItems.map((item) => item.id)]
            );
          }

          if (changedItems.length > 0) {
            await client.query(
              `
                insert into qualiopi_evidence_items (
                  id,
                  criterion_id,
                  indicator_id,
                  title,
                  expected_evidence,
                  owner,
                  owner_email,
                  due_date,
                  status,
                  audit_workflow_status,
                  audit_campaign,
                  related_program_id,
                  related_document_title,
                  reminder_note,
                  expected_renewal_months,
                  internal_note,
                  source_kind,
                  proposal_key,
                  attachment_asset_id,
                  attachment_url,
                  attachment_file_name,
                  attachment_mime_type,
                  attachment_size_bytes,
                  attachment_items,
                  external_link_url,
                  validated_for_audit_at,
                  validated_for_audit_by,
                  created_at,
                  updated_at
                )
                select
                  row.id,
                  row.criterion_id,
                  row.indicator_id,
                  row.title,
                  row.expected_evidence,
                  row.owner,
                  row.owner_email,
                  row.due_date,
                  row.status,
                  row.audit_workflow_status,
                  row.audit_campaign,
                  row.related_program_id,
                  row.related_document_title,
                  row.reminder_note,
                  row.expected_renewal_months,
                  row.internal_note,
                  row.source_kind,
                  row.proposal_key,
                  row.attachment_asset_id,
                  row.attachment_url,
                  row.attachment_file_name,
                  row.attachment_mime_type,
                  row.attachment_size_bytes,
                  row.attachment_items,
                  row.external_link_url,
                  row.validated_for_audit_at,
                  row.validated_for_audit_by,
                  row.created_at,
                  row.updated_at
                from jsonb_to_recordset($1::jsonb) as row(
                  id text,
                  criterion_id text,
                  indicator_id text,
                  title text,
                  expected_evidence text,
                  owner text,
                  owner_email text,
                  due_date text,
                  status text,
                  audit_workflow_status text,
                  audit_campaign text,
                  related_program_id text,
                  related_document_title text,
                  reminder_note text,
                  expected_renewal_months integer,
                  internal_note text,
                  source_kind text,
                  proposal_key text,
                  attachment_asset_id text,
                  attachment_url text,
                  attachment_file_name text,
                  attachment_mime_type text,
                  attachment_size_bytes integer,
                  attachment_items jsonb,
                  external_link_url text,
                  validated_for_audit_at timestamptz,
                  validated_for_audit_by text,
                  created_at timestamptz,
                  updated_at timestamptz
                )
                on conflict (id) do update
                set
                  criterion_id = excluded.criterion_id,
                  indicator_id = excluded.indicator_id,
                  title = excluded.title,
                  expected_evidence = excluded.expected_evidence,
                  owner = excluded.owner,
                  owner_email = excluded.owner_email,
                  due_date = excluded.due_date,
                  status = excluded.status,
                  audit_workflow_status = excluded.audit_workflow_status,
                  audit_campaign = excluded.audit_campaign,
                  related_program_id = excluded.related_program_id,
                  related_document_title = excluded.related_document_title,
                  reminder_note = excluded.reminder_note,
                  expected_renewal_months = excluded.expected_renewal_months,
                  internal_note = excluded.internal_note,
                  source_kind = excluded.source_kind,
                  proposal_key = excluded.proposal_key,
                  attachment_asset_id = excluded.attachment_asset_id,
                  attachment_url = excluded.attachment_url,
                  attachment_file_name = excluded.attachment_file_name,
                  attachment_mime_type = excluded.attachment_mime_type,
                  attachment_size_bytes = excluded.attachment_size_bytes,
                  attachment_items = excluded.attachment_items,
                  external_link_url = excluded.external_link_url,
                  validated_for_audit_at = excluded.validated_for_audit_at,
                  validated_for_audit_by = excluded.validated_for_audit_by
              `,
              [
                JSON.stringify(
                  changedItems.map((item) => ({
                    id: item.id,
                    criterion_id: item.criterionId,
                    indicator_id: item.indicatorId,
                    title: item.title,
                    expected_evidence: item.expectedEvidence,
                    owner: item.owner,
                    owner_email: toNullableText(item.ownerEmail),
                    due_date: item.dueDate,
                    status: item.status,
                    audit_workflow_status: item.auditWorkflowStatus,
                    audit_campaign: toNullableText(item.auditCampaign),
                    related_program_id: toNullableText(item.relatedProgramId),
                    related_document_title: item.relatedDocumentTitle,
                    reminder_note: item.reminderNote,
                    expected_renewal_months:
                      typeof item.expectedRenewalMonths === 'number' && Number.isFinite(item.expectedRenewalMonths)
                        ? Math.max(1, Math.round(item.expectedRenewalMonths))
                        : null,
                    internal_note: toNullableText(item.internalNote),
                    source_kind: item.sourceKind || 'manual',
                    proposal_key: toNullableText(item.proposalKey),
                    attachment_asset_id: toNullableText(item.attachmentAssetId),
                    attachment_url: toNullableText(item.attachmentUrl),
                    attachment_file_name: toNullableText(item.attachmentFileName),
                    attachment_mime_type: toNullableText(item.attachmentMimeType),
                    attachment_size_bytes:
                      typeof item.attachmentSizeBytes === 'number' && Number.isFinite(item.attachmentSizeBytes)
                        ? Math.max(0, Math.round(item.attachmentSizeBytes))
                        : 0,
                    attachment_items: Array.isArray(item.attachmentItems) ? item.attachmentItems : [],
                    external_link_url: toNullableText(item.externalLinkUrl),
                    validated_for_audit_at: toNullableText(item.validatedForAuditAt),
                    validated_for_audit_by: toNullableText(item.validatedForAuditBy),
                    created_at: item.createdAt,
                    updated_at: item.updatedAt,
                  }))
                ),
              ]
            );
          }

          const storedState = await loadStoredQualiopiEvidenceState(client);
          savedItems = storedState.items;
        }
        await client.query('commit');

        const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey: 'qualiopi_evidence_saved',
          targetType: 'qualiopi_evidence',
          targetId: 'global',
          targetLabel: 'Suivi Qualiopi',
          details: {
            itemCount: Array.isArray(items) ? items.length : 0,
            attachmentCount,
            addedItems: addedItems.slice(0, 8).map((item) => item.title),
            updatedItems: updatedItems.slice(0, 8).map((item) => item.title),
            removedItems: removedItems.slice(0, 8).map((item) => item.title),
            updatedFieldChanges,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }

      res.json({
        ok: true,
        items: savedItems,
        hasStoredState: true,
      });
    })
  );

  app.get(
    '/admin/qualiopi-candidate-actions',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const storedState = await loadCandidateImprovementActionsState(pool);
      res.json({ ok: true, state: storedState.state, hasStoredState: storedState.hasStoredState });
    })
  );

  app.put(
    '/admin/qualiopi-candidate-actions',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const nextState = normalizeCandidateImprovementActionsState(req.body?.state ?? req.body);
      const savedState = await persistCandidateImprovementActionsState(pool, nextState);
      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
      const statusCounts = savedState.state.items.reduce(
        (accumulator, item) => ({
          ...accumulator,
          [item.status]: accumulator[item.status] + 1,
        }),
        {
          not_feasible: 0,
          in_progress: 0,
          done: 0,
        }
      );

      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'qualiopi_candidate_actions_saved',
        targetType: 'qualiopi_candidate_actions',
        targetId: 'candidate_feedback_actions',
        targetLabel: 'Suggestions candidats Qualiopi',
        details: {
          itemCount: savedState.state.items.length,
          statusCounts,
          sourceVerbatimCount: savedState.state.sourceVerbatimCount,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        state: savedState.state,
        hasStoredState: savedState.hasStoredState,
      });
    })
  );

  app.post(
    '/admin/qualiopi-candidate-actions/generate',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const entries = Array.isArray(req.body?.entries)
        ? req.body.entries
            .map(normalizeCandidateImprovementFeedbackEntry)
            .filter(Boolean)
        : [];

      if (entries.length === 0) {
        res.status(400).json({
          ok: false,
          error: 'candidate_feedback_entries_missing',
          message: 'Aucun verbatim candidat exploitable n a été transmis pour l analyse.',
        });
        return;
      }

      const overview = req.body?.overview && typeof req.body.overview === 'object' ? req.body.overview : {};
      const generated = await generateCandidateImprovementActions({
        promptData: {
          overview,
          entries,
        },
      });
      const now = new Date().toISOString();
      const entryById = new Map(entries.map((entry) => [entry.id, entry]));

      const state = normalizeCandidateImprovementActionsState({
        items: Array.isArray(generated.actions)
          ? generated.actions.map((action) => {
              const referencedSources = Array.isArray(action.sourceExcerptIds)
                ? action.sourceExcerptIds
                    .map((sourceId) => entryById.get(sourceId))
                    .filter(Boolean)
                : [];
              const fallbackSources =
                referencedSources.length > 0
                  ? referencedSources
                  : Array.isArray(action.relatedProgramIds) && action.relatedProgramIds.length > 0
                    ? entries.filter((entry) => action.relatedProgramIds.includes(entry.programId)).slice(0, 4)
                    : entries.slice(0, Math.min(3, entries.length));
              const sourceExcerpts = Array.from(
                new Map(fallbackSources.map((entry) => [entry.id, entry])).values()
              ).slice(0, 5);

              return {
                id: `candidate-improvement-${crypto.randomUUID()}`,
                title: action.title,
                summary: action.summary,
                rationale: action.rationale,
                status: action.status,
                sourceExcerptIds: sourceExcerpts.map((entry) => entry.id),
                sourceProgramIds: Array.from(
                  new Set(
                    [
                      ...(Array.isArray(action.relatedProgramIds) ? action.relatedProgramIds : []),
                      ...sourceExcerpts.map((entry) => entry.programId).filter(Boolean),
                    ]
                  )
                ),
                sourceProgramTitles: Array.from(
                  new Set(sourceExcerpts.map((entry) => entry.programTitle).filter(Boolean))
                ),
                sourceExcerpts: sourceExcerpts.map((entry) => ({
                  id: entry.id,
                  checkInId: entry.checkInId,
                  programId: entry.programId,
                  programTitle: entry.programTitle,
                  sessionId: entry.sessionId,
                  sessionDate: entry.sessionDate,
                  respondentLabel: entry.respondentLabel,
                  respondentRole: entry.respondentRole,
                  excerpt: entry.excerpt,
                })),
                createdAt: now,
                updatedAt: now,
              };
            })
          : [],
        lastGeneratedAt: now,
        generator: generated.generator,
        model: generated.model,
        summary: generated.summary,
        keyThemes: generated.keyThemes,
        sourceVerbatimCount: entries.length,
      });
      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');

      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'qualiopi_candidate_actions_generated',
        targetType: 'qualiopi_candidate_actions',
        targetId: 'candidate_feedback_actions',
        targetLabel: 'Suggestions candidats Qualiopi',
        details: {
          itemCount: state.items.length,
          sourceVerbatimCount: entries.length,
          generator: generated.generator,
          model: generated.model,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        state,
        message: generated.message,
      });
    })
  );

  app.get(
    '/admin/qualiopi-evidence/campaigns',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const campaigns = await loadQualiopiAuditCampaigns(pool);
      res.json({ ok: true, campaigns });
    })
  );

  app.post(
    '/admin/qualiopi-evidence/campaigns',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      if (!(await hasQualiopiAuditCampaignsTable(pool))) {
        res.status(503).json({
          ok: false,
          error: 'qualiopi_campaigns_unavailable',
          message: "Les campagnes d'audit Qualiopi ne sont pas encore disponibles sur cette base.",
        });
        return;
      }

      const label = asTrimmedString(req.body?.label);
      const auditDate = asTrimmedString(req.body?.auditDate);
      const activate = req.body?.activate !== false;

      if (!label) {
        res.status(400).json({
          ok: false,
          error: 'invalid_qualiopi_campaign_label',
          message: 'Le libellé de campagne est obligatoire.',
        });
        return;
      }

      if (auditDate && !/^\d{4}-\d{2}-\d{2}$/.test(auditDate)) {
        res.status(400).json({
          ok: false,
          error: 'invalid_qualiopi_campaign_date',
          message: "La date d'audit doit être au format AAAA-MM-JJ.",
        });
        return;
      }

      const client = await pool.connect();

      try {
        await client.query('begin');

        const duplicateResult = await client.query(
          `
            select id
            from qualiopi_audit_campaigns
            where lower(label) = lower($1)
            limit 1
          `,
          [label]
        );

        if (duplicateResult.rowCount > 0) {
          await client.query('rollback');
          res.status(409).json({
            ok: false,
            error: 'qualiopi_campaign_already_exists',
            message: 'Une campagne portant ce libellé existe déjà.',
          });
          return;
        }

        if (activate) {
          await client.query(
            `
              update qualiopi_audit_campaigns
              set is_active = false
              where is_active = true
            `
          );
        }

        const campaignId = `qualiopi-campaign-${crypto.randomUUID()}`;
        const insertResult = await client.query(
          `
            insert into qualiopi_audit_campaigns (
              id,
              label,
              audit_date,
              is_active
            ) values (
              $1,
              $2,
              $3::date,
              $4
            )
            returning *
          `,
          [campaignId, label, auditDate || null, activate]
        );

        await client.query('commit');

        const campaign = normalizeQualiopiAuditCampaignRow(insertResult.rows[0]);
        const campaigns = await loadQualiopiAuditCampaigns(pool);
        res.status(201).json({
          ok: true,
          campaign,
          campaigns,
          message: "Campagne d'audit Qualiopi créée.",
        });
      } catch (error) {
        try {
          await client.query('rollback');
        } catch {
          // ignore rollback failure
        }
        throw error;
      } finally {
        client.release();
      }
    })
  );

  app.post(
    '/admin/qualiopi-evidence/audit-pack.zip',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }

      const items = sortQualiopiEvidenceItems(normalizeQualiopiEvidenceItemsPayload(req.body?.items ?? req.body));
      const generatedAt = new Date();

      const zipEntries = [
        {
          name: 'index.html',
          data: Buffer.from(buildQualiopiAuditPackHtml(items), 'utf8'),
          modifiedAt: generatedAt,
        },
        {
          name: 'index.csv',
          data: Buffer.from(buildQualiopiAuditPackCsv(items), 'utf8'),
          modifiedAt: generatedAt,
        },
      ];

      const seenAttachmentAssetIds = new Set();
      const usedEntryNames = new Set(zipEntries.map((entry) => entry.name));
      const bordereauEntries = [];
      let attachmentReferenceCounter = 1;
      const allAssetIds = [...new Set(
        items
          .flatMap((item) => getQualiopiAttachmentItems(item))
          .map((attachment) => attachment.assetId)
          .filter((assetId) => typeof assetId === 'string' && assetId.length > 0)
      )];
      const assetsResult = allAssetIds.length > 0
        ? await pool.query(
            `
              select id, file_name, binary_data
              from uploaded_assets
              where id = any($1::text[])
            `,
            [allAssetIds]
          )
        : { rows: [] };
      const assetMap = new Map(
        assetsResult.rows
          .filter((row) => row?.id && row.binary_data)
          .map((row) => [row.id, row])
      );

      for (const item of items) {
        const criterionFolder = `critere-${extractTrailingNumber(item.criterionId, 'x')}`;
        const indicatorFolder = `indicateur-${extractTrailingNumber(item.indicatorId, 'x')}`;
        const criterionNumber = Number.parseInt(extractTrailingNumber(item.criterionId, '0'), 10) || 0;
        const indicatorNumber = Number.parseInt(extractTrailingNumber(item.indicatorId, '0'), 10) || 0;

        for (const [attachmentIndex, attachment] of getQualiopiAttachmentItems(item).entries()) {
          if (!attachment.assetId || seenAttachmentAssetIds.has(attachment.assetId)) {
            continue;
          }

          const assetRow = assetMap.get(attachment.assetId);
          if (!assetRow) {
            continue;
          }

          seenAttachmentAssetIds.add(attachment.assetId);
          const preferredFileName = sanitizeZipFileName(attachment.fileName || assetRow.file_name || `piece-${attachmentIndex + 1}`);
          const referenceCode = `DOC-${String(attachmentReferenceCounter).padStart(3, '0')}`;
          const referencedFileName = `${referenceCode.toLowerCase()}-${preferredFileName}`;
          let entryName = `pieces-jointes/${criterionFolder}/${indicatorFolder}/${referencedFileName}`;
          let duplicateIndex = 2;

          while (usedEntryNames.has(entryName)) {
            const dotIndex = referencedFileName.lastIndexOf('.');
            const baseName = dotIndex > 0 ? referencedFileName.slice(0, dotIndex) : referencedFileName;
            const extension = dotIndex > 0 ? preferredFileName.slice(dotIndex) : '';
            entryName = `pieces-jointes/${criterionFolder}/${indicatorFolder}/${baseName}-${duplicateIndex}${extension}`;
            duplicateIndex += 1;
          }

          usedEntryNames.add(entryName);
          zipEntries.push({
            name: entryName,
            data: assetRow.binary_data,
            modifiedAt: generatedAt,
          });
          bordereauEntries.push({
            criterionNumber,
            indicatorNumber,
            evidenceTitle: item.title || 'Justificatif Qualiopi',
            referenceCode,
            entryName: entryName.split('/').pop() || referencedFileName,
          });
          attachmentReferenceCounter += 1;
        }
      }

      zipEntries.unshift({
        name: '00_bordereau.pdf',
        data: await buildQualiopiAuditBordereauPdf(bordereauEntries, generatedAt),
        modifiedAt: generatedAt,
      });

      const zipBuffer = buildStoredZipBuffer(zipEntries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.setHeader('Content-Disposition', 'attachment; filename="simghef-pack-audit-qualiopi.zip"');
      res.send(zipBuffer);
    })
  );
}
