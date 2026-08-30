import type { AiInsightsReport, AiInsightsChart, CandidateQuestionnaireDefinition } from '../types';

function escapeMarker(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderTemplateBlocksToHtml(
  template: string,
  replacements: Record<string, string>,
  rawReplacements: Record<string, string> = {}
) {
  const markers = new Map<string, string>();
  let markerIndex = 0;

  const withMarkers = template.replace(/\{\{([^}]+)\}\}/g, (_, rawKey: string) => {
    const key = rawKey.trim();
    const marker = `@@TOKEN_${markerIndex}@@`;
    markerIndex += 1;

    if (rawReplacements[key] !== undefined) {
      markers.set(marker, rawReplacements[key]);
      return marker;
    }

    markers.set(marker, escapeHtml(replacements[key] ?? `{{${key}}}`));
    return marker;
  });

  const escapedTemplate = escapeHtml(withMarkers);

  return escapedTemplate
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      let html = block.replace(/\n/g, '<br />');

      markers.forEach((value, marker) => {
        html = html.replace(new RegExp(escapeMarker(marker), 'g'), value);
      });

      return html;
    })
    .filter(Boolean);
}

export function renderTemplateToHtml(
  template: string,
  replacements: Record<string, string>,
  rawReplacements: Record<string, string> = {}
) {
  return renderTemplateBlocksToHtml(template, replacements, rawReplacements)
    .map((block) => `<div class="template-block">${block}</div>`)
    .join('');
}

export function openPrintPreview(title: string, pagesHtml: string) {
  if (typeof window === 'undefined') {
    return false;
  }

  const previewWindow = window.open('', '_blank');
  if (!previewWindow) {
    return false;
  }

  previewWindow.document.open();
  previewWindow.document.write(`<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      :root {
        color-scheme: light;
        font-family: "Inter", "Aptos", "Helvetica Neue", Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        background: #e8eef5;
        color: #132238;
      }

      .doc-page {
        width: 210mm;
        min-height: 297mm;
        margin: 12mm auto;
        padding: 16mm 16mm 18mm;
        background: #ffffff;
        box-shadow: 0 22px 50px rgba(15, 23, 42, 0.14);
        page-break-after: always;
      }

      .doc-page:last-child {
        page-break-after: auto;
      }

      .template-block {
        margin: 0 0 8px;
        line-height: 1.55;
        font-size: 14px;
      }

      .template-block--muted {
        color: #475569;
      }

      .template-block strong {
        font-weight: 700;
      }

      .doc-page--certificate {
        padding: 18mm 20mm 18mm;
      }

      .doc-page--image-rights {
        padding: 16mm 18mm 18mm;
      }

      .doc-page--attendance {
        padding: 14mm 12mm 16mm;
      }

      .doc-meta-right {
        text-align: right;
        font-size: 13px;
        line-height: 1.45;
      }

      .doc-reference {
        margin-top: 8mm;
        font-size: 13px;
      }

      .doc-center-title {
        margin-top: 14mm;
        text-align: center;
        font-size: 22px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        text-decoration: underline;
        text-underline-offset: 4px;
      }

      .doc-boxed-title {
        width: fit-content;
        margin: 16mm auto 0;
        padding: 8px 22px;
        border: 1px solid #94a3b8;
        font-size: 19px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }

      .doc-body {
        margin-top: 16mm;
        font-size: 15px;
        line-height: 1.85;
      }

      .doc-body .template-block {
        margin-bottom: 12px;
      }

      .doc-highlight-line {
        margin: 14mm auto;
        text-align: center;
        font-size: 18px;
        min-height: 28px;
      }

      .doc-focus-line {
        margin: 10mm auto 6mm;
        text-align: center;
        font-size: 16px;
        min-height: 24px;
      }

      .doc-closing {
        margin-top: 10mm;
      }

      .doc-assets {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 24px;
        margin-top: 14mm;
      }

      .doc-assets--single {
        justify-content: flex-end;
      }

      .doc-asset {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .doc-asset--stamp {
        align-items: flex-end;
      }

      .doc-asset-label {
        font-size: 12px;
        color: #475569;
      }

      .doc-title-plain {
        margin-top: 4mm;
        font-size: 20px;
        font-weight: 700;
      }

      .doc-title-center {
        text-align: center;
        font-size: 20px;
        font-weight: 700;
      }

      .doc-subhead {
        margin-top: 10mm;
        font-size: 13px;
      }

      .doc-form-line {
        display: flex;
        gap: 8px;
        align-items: baseline;
      }

      .doc-form-line__label {
        white-space: nowrap;
        font-size: 13px;
      }

      .doc-form-line__value {
        flex: 1;
        border-bottom: 1px solid #475569;
        min-height: 18px;
      }

      .doc-legal-body {
        margin-top: 10mm;
        font-size: 13px;
        line-height: 1.75;
      }

      .doc-legal-body .template-block {
        margin-bottom: 10px;
      }

      .doc-signoff {
        margin-top: 12mm;
        font-size: 13px;
      }

      .doc-signoff__line {
        margin-top: 14mm;
      }

      .attendance-header {
        position: relative;
        min-height: 34px;
      }

      .attendance-header__left {
        font-size: 18px;
        font-weight: 700;
      }

      .attendance-header__center {
        position: absolute;
        left: 50%;
        top: 0;
        transform: translateX(-50%);
        font-size: 18px;
        font-weight: 700;
      }

      .attendance-meta {
        margin-top: 10mm;
        display: grid;
        gap: 5px;
        font-size: 13px;
      }

      .attendance-meta__row {
        display: flex;
        gap: 8px;
        align-items: baseline;
      }

      .attendance-meta__label {
        font-weight: 700;
        white-space: nowrap;
      }

      .attendance-meta__value {
        flex: 1;
        min-height: 18px;
        border-bottom: 1px solid #475569;
      }

      .doc-actions-note {
        width: 210mm;
        margin: 10mm auto 0;
        color: #475569;
        font-size: 12px;
        text-align: center;
      }

      .attendance-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 10mm;
        font-size: 12px;
      }

      .attendance-table th,
      .attendance-table td {
        border: 1px solid #bfc7d4;
        padding: 7px 6px;
        vertical-align: middle;
      }

      .attendance-table th {
        background: #f5f7fb;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        font-size: 11px;
      }

      .attendance-table .attendance-table__signature {
        width: 128px;
      }

      .attendance-table .attendance-table__date {
        width: 92px;
      }

      .attendance-table .attendance-table__service {
        width: 140px;
      }

      .signature-image {
        max-width: 160px;
        max-height: 62px;
        object-fit: contain;
        display: block;
      }

      .stamp-image {
        max-width: 120px;
        max-height: 120px;
        object-fit: contain;
        display: block;
      }

      .signature-slot,
      .stamp-slot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #64748b;
        border: 1px dashed #94a3b8;
        background: #f8fafc;
        text-align: center;
      }

      .signature-slot {
        min-width: 180px;
        min-height: 68px;
        padding: 8px 12px;
      }

      .signature-slot--compact {
        min-width: 120px;
        min-height: 48px;
        padding: 4px 6px;
      }

      .stamp-slot {
        width: 120px;
        height: 120px;
        padding: 8px;
      }

      .doc-asset-row {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        margin-top: 24px;
      }

      .doc-asset-col {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .doc-asset-label {
        font-size: 12px;
        color: #475569;
      }

      .attendance-note {
        margin-top: 10px;
        font-size: 12px;
        color: #475569;
      }

      .attendance-footer {
        margin-top: 10mm;
        display: grid;
        gap: 5px;
        font-size: 13px;
      }

      .attendance-footer__line {
        display: flex;
        gap: 10px;
        align-items: baseline;
      }

      .attendance-footer__label {
        font-weight: 700;
        white-space: nowrap;
      }

      .attendance-footer__value {
        flex: 1;
        border-bottom: 1px solid #475569;
        min-height: 18px;
      }

      @page {
        size: A4;
        margin: 10mm;
      }

      @media print {
        body {
          background: #ffffff;
        }

        .doc-actions-note {
          display: none;
        }

        .doc-page {
          width: auto;
          min-height: auto;
          margin: 0;
          padding: 0;
          box-shadow: none;
        }
      }
    </style>
  </head>
  <body>
    <div class="doc-actions-note">La fenetre s ouvre au format impression. Choisis "Enregistrer au format PDF" pour produire le document.</div>
    ${pagesHtml}
    <script>
      window.addEventListener('load', () => {
        const images = Array.from(document.images);
        Promise.all(
          images.map((image) =>
            image.complete
              ? Promise.resolve()
              : new Promise((resolve) => {
                  image.addEventListener('load', resolve, { once: true });
                  image.addEventListener('error', resolve, { once: true });
                })
          )
        ).then(() => {
          window.setTimeout(() => {
            window.focus();
            window.print();
          }, 200);
        });
      });
    </script>
  </body>
</html>`);
  previewWindow.document.close();

  return true;
}

export function openQuestionnairePreviewWindow(
  title: string,
  questionnaire: CandidateQuestionnaireDefinition,
  options: {
    heading?: string;
    helperText?: string;
    showCorrections?: boolean;
  } = {}
) {
  if (typeof window === 'undefined') {
    return false;
  }

  const previewWindow = window.open('', '_blank');
  if (!previewWindow) {
    return false;
  }

  const getKnowledgeQuestionLabel = (kind: CandidateQuestionnaireDefinition['questions'][number]['kind']) => {
    if (kind === 'multiple_choice') {
      if (questionnaire.stage === 'post_test') {
        return 'Choix multiples corrigé';
      }
      if (questionnaire.stage === 'follow_up') {
        return 'Choix multiples de transfert';
      }
      return 'Choix multiples';
    }

    if (questionnaire.stage === 'post_test') {
      return 'Choix simple corrigé';
    }
    if (questionnaire.stage === 'follow_up') {
      return 'Question de transfert';
    }
    return 'Choix simple';
  };

  const getAudienceLabel = (question: CandidateQuestionnaireDefinition['questions'][number]) => {
    if (
      (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
      question.evaluationMode === 'knowledge_check'
    ) {
      if (question.audience === 'medical') {
        return 'Médical';
      }
      if (question.audience === 'paramedical') {
        return 'Paramédical';
      }
    }

    return 'Tous les publics';
  };

  const printableQuestions =
    options.showCorrections === true
      ? questionnaire.questions.filter(
          (question) =>
            (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
            question.evaluationMode === 'knowledge_check'
        )
      : questionnaire.questions;

  const questionCards = printableQuestions
    .map((question, index) => {
      const typeLabel =
        question.kind === 'text'
          ? 'Réponse libre'
          : question.kind === 'multiple_choice'
            ? question.evaluationMode === 'knowledge_check'
              ? getKnowledgeQuestionLabel(question.kind)
              : 'Choix multiples'
          : question.evaluationMode === 'knowledge_check'
            ? getKnowledgeQuestionLabel(question.kind)
            : 'Auto-positionnement';
      const audienceLabel = getAudienceLabel(question);
      const optionsHtml =
        question.kind === 'single_choice' || question.kind === 'multiple_choice'
          ? `<ul class="question-options">${question.options
              .map((option) => {
                const isCorrect =
                  options.showCorrections === true &&
                  question.evaluationMode === 'knowledge_check' &&
                  (question.kind === 'multiple_choice'
                    ? (question.correctOptionValues ?? []).includes(option.value)
                    : option.value === question.correctOptionValue);

                return `<li class="question-option${isCorrect ? ' question-option--correct' : ''}">
                  <span>${escapeHtml(option.label)}</span>
                  ${isCorrect ? `<span class="question-option-badge">${question.kind === 'multiple_choice' ? 'Réponse juste' : 'Bonne réponse'}</span>` : ''}
                </li>`;
              })
              .join('')}</ul>`
          : '';
      const correctionHtml =
        options.showCorrections === true &&
        (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
        question.evaluationMode === 'knowledge_check'
          ? `<div class="question-correction">
              <p class="question-correction-title">Corrigé candidat</p>
              <p><strong>Réponse attendue :</strong> ${escapeHtml(
                question.kind === 'multiple_choice'
                  ? question.options
                      .filter((option) => (question.correctOptionValues ?? []).includes(option.value))
                      .map((option) => option.label)
                      .join(', ') || 'Non définie'
                  : question.options.find((option) => option.value === question.correctOptionValue)?.label ||
                  'Non définie'
              )}</p>
              ${
                question.correctionExplanation
                  ? `<p><strong>Pourquoi :</strong> ${escapeHtml(question.correctionExplanation)}</p>`
                  : ''
              }
            </div>`
          : '';

      return `<article class="question-card">
        <div class="question-card-head">
          <p class="question-index">Question ${index + 1}</p>
          <div class="question-meta-group">
            <span class="question-type">${escapeHtml(typeLabel)}</span>
            <span class="question-type">${escapeHtml(audienceLabel)}</span>
          </div>
        </div>
        <h2 class="question-prompt">${escapeHtml(question.prompt)}</h2>
        ${optionsHtml}
        ${correctionHtml}
      </article>`;
    })
    .join('');

  previewWindow.document.open();
  previewWindow.document.write(`<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      :root {
        color-scheme: light;
        font-family: "Inter", "Aptos", "Helvetica Neue", Arial, sans-serif;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        background: #eef2f8;
        color: #132238;
      }

      .shell {
        max-width: 1040px;
        margin: 0 auto;
        padding: 40px 24px 56px;
      }

      .hero {
        border-radius: 28px;
        padding: 28px 30px;
        background: linear-gradient(135deg, #0f172a, #1e293b 45%, #312e81);
        color: #f8fafc;
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.26);
      }

      .hero-kicker {
        margin: 0;
        font-size: 12px;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: rgba(224, 231, 255, 0.82);
      }

      .hero-title {
        margin: 12px 0 0;
        font-size: 32px;
        line-height: 1.15;
      }

      .hero-description {
        margin: 14px 0 0;
        max-width: 72ch;
        font-size: 15px;
        line-height: 1.7;
        color: rgba(226, 232, 240, 0.9);
      }

      .question-grid {
        display: grid;
        gap: 18px;
        margin-top: 26px;
      }

      .question-card {
        border-radius: 24px;
        padding: 22px 22px 20px;
        background: #ffffff;
        border: 1px solid rgba(148, 163, 184, 0.28);
        box-shadow: 0 18px 44px rgba(15, 23, 42, 0.08);
      }

      .question-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }

      .question-meta-group {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 8px;
      }

      .question-index {
        margin: 0;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: #6d28d9;
      }

      .question-type {
        border-radius: 999px;
        padding: 6px 10px;
        background: rgba(99, 102, 241, 0.1);
        font-size: 12px;
        font-weight: 700;
        color: #4338ca;
      }

      .question-prompt {
        margin: 12px 0 0;
        font-size: 19px;
        line-height: 1.4;
      }

      .question-options {
        margin: 16px 0 0;
        padding: 0;
        list-style: none;
        display: grid;
        gap: 10px;
      }

      .question-option {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        border-radius: 16px;
        padding: 12px 14px;
        background: #f8fafc;
        border: 1px solid rgba(148, 163, 184, 0.24);
        font-size: 14px;
        line-height: 1.5;
      }

      .question-option--correct {
        background: rgba(16, 185, 129, 0.12);
        border-color: rgba(16, 185, 129, 0.3);
      }

      .question-option-badge {
        border-radius: 999px;
        padding: 4px 8px;
        background: rgba(16, 185, 129, 0.18);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #047857;
      }

      .question-correction {
        margin-top: 14px;
        border-radius: 18px;
        padding: 14px 16px;
        background: rgba(79, 70, 229, 0.08);
        border: 1px solid rgba(99, 102, 241, 0.18);
      }

      .question-correction-title {
        margin: 0 0 8px;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: #4338ca;
      }

      .question-correction p {
        margin: 0;
        font-size: 14px;
        line-height: 1.65;
      }

      .question-correction p + p {
        margin-top: 8px;
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <section class="hero">
        <p class="hero-kicker">${escapeHtml(options.heading || 'Questionnaire généré')}</p>
        <h1 class="hero-title">${escapeHtml(questionnaire.title || title)}</h1>
        <p class="hero-description">${escapeHtml(
          options.helperText ||
            questionnaire.description ||
            'Aucun texte d’introduction n’est actuellement défini pour ce questionnaire.'
        )}</p>
      </section>
      <section class="question-grid">
        ${questionCards}
      </section>
    </main>
  </body>
</html>`);
  previewWindow.document.close();

  return true;
}

const AI_REPORT_CHART_COLORS = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

function buildAiReportChartColor(index: number) {
  return AI_REPORT_CHART_COLORS[index % AI_REPORT_CHART_COLORS.length];
}

function renderAiReportBarChart(chart: AiInsightsChart) {
  const maxValue = Math.max(1, ...chart.data.map((item) => item.secondaryValue ?? item.value ?? 0));

  return `<div class="ai-chart-bars">
    ${chart.data
      .map((item, index) => {
        const ratio = Math.max(0, Math.min(100, ((item.value ?? 0) / maxValue) * 100));
        return `<div class="ai-chart-row">
          <div class="ai-chart-row-head">
            <span>${escapeHtml(item.label)}</span>
            <strong>${escapeHtml(String(item.value))}${item.note ? ` <span>${escapeHtml(item.note)}</span>` : ''}</strong>
          </div>
          <div class="ai-chart-track">
            <div class="ai-chart-fill" style="width:${ratio}%; background:${buildAiReportChartColor(index)};"></div>
          </div>
        </div>`;
      })
      .join('')}
  </div>`;
}

function renderAiReportDonutChart(chart: AiInsightsChart) {
  const total = chart.data.reduce((sum, item) => sum + Math.max(0, item.value ?? 0), 0) || 1;
  let cursor = 0;
  const segments = chart.data
    .map((item, index) => {
      const start = cursor;
      const share = Math.max(0, item.value ?? 0) / total;
      cursor += share;
      return `${buildAiReportChartColor(index)} ${Math.round(start * 100)}% ${Math.round(cursor * 100)}%`;
    })
    .join(', ');

  return `<div class="ai-donut-shell">
    <div class="ai-donut" style="background:conic-gradient(${segments});">
      <div class="ai-donut-center">
        <strong>${escapeHtml(String(total))}</strong>
        <span>Total</span>
      </div>
    </div>
    <div class="ai-donut-legend">
      ${chart.data
        .map(
          (item, index) => `<div class="ai-donut-legend-item">
            <span class="ai-donut-dot" style="background:${buildAiReportChartColor(index)};"></span>
            <span>${escapeHtml(item.label)}</span>
            <strong>${escapeHtml(String(item.value))}</strong>
          </div>`
        )
        .join('')}
    </div>
  </div>`;
}

function renderAiReportLineChart(chart: AiInsightsChart) {
  if (chart.data.length === 0) {
    return '<p class="ai-empty-state">Aucune donnée disponible pour cette courbe.</p>';
  }

  const maxValue = Math.max(1, ...chart.data.map((item) => item.secondaryValue ?? item.value ?? 0));
  const width = 720;
  const height = 240;
  const paddingX = 36;
  const paddingY = 24;
  const usableWidth = width - paddingX * 2;
  const usableHeight = height - paddingY * 2;

  const points = chart.data.map((item, index) => {
    const x = paddingX + (chart.data.length === 1 ? usableWidth / 2 : (usableWidth / Math.max(1, chart.data.length - 1)) * index);
    const y = paddingY + usableHeight - ((item.value ?? 0) / maxValue) * usableHeight;
    return { ...item, x, y };
  });

  return `<div class="ai-line-shell">
    <svg viewBox="0 0 ${width} ${height}" class="ai-line-chart" role="img" aria-label="${escapeHtml(chart.title)}">
      <path d="M ${points.map((point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' L ')}" fill="none" stroke="#4f46e5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path>
      ${points
        .map(
          (point) => `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4.5" fill="#06b6d4" stroke="#ffffff" stroke-width="2"></circle>`
        )
        .join('')}
    </svg>
    <div class="ai-line-labels">
      ${chart.data
        .map(
          (item) => `<div class="ai-line-label">
            <span>${escapeHtml(item.label)}</span>
            <strong>${escapeHtml(String(item.value))}</strong>
          </div>`
        )
        .join('')}
    </div>
  </div>`;
}

function renderAiReportChart(chart: AiInsightsChart) {
  const body =
    chart.type === 'donut'
      ? renderAiReportDonutChart(chart)
      : chart.type === 'line'
        ? renderAiReportLineChart(chart)
        : renderAiReportBarChart(chart);

  return `<article class="ai-chart-card">
    <div class="ai-chart-head">
      <h4>${escapeHtml(chart.title)}</h4>
      ${chart.unit ? `<span>${escapeHtml(chart.unit)}</span>` : ''}
    </div>
    ${chart.description ? `<p class="ai-chart-description">${escapeHtml(chart.description)}</p>` : ''}
    ${body}
  </article>`;
}

export function openAiInsightsReportWindow(report: AiInsightsReport) {
  if (typeof window === 'undefined') {
    return false;
  }

  const previewWindow = window.open('', '_blank');
  if (!previewWindow) {
    return false;
  }

  const sectionsHtml = report.sections
    .map((section) => {
      const chartsHtml =
        section.charts.length > 0
          ? `<div class="ai-chart-grid">${section.charts.map(renderAiReportChart).join('')}</div>`
          : '';
      const findingsHtml =
        section.keyFindings.length > 0
          ? `<ul class="ai-list">${section.keyFindings.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
          : '';
      const insightsHtml =
        section.textInsights.length > 0
          ? `<div class="ai-text-block">${section.textInsights.map((item) => `<p>${escapeHtml(item)}</p>`).join('')}</div>`
          : '';
      const suggestionsHtml =
        Array.isArray(section.suggestions) && section.suggestions.length > 0
          ? `<div class="ai-suggestion-grid">
              ${section.suggestions
                .map(
                  (suggestion) => `<article class="ai-suggestion-card">
                    <div class="ai-suggestion-meta">
                      <span>${escapeHtml(suggestion.criterionId)}</span>
                      <span>${escapeHtml(suggestion.indicatorId)}</span>
                      <span>${escapeHtml(suggestion.confidence === 'high' ? 'Confiance élevée' : 'Confiance moyenne')}</span>
                    </div>
                    <h5>${escapeHtml(suggestion.title)}</h5>
                    <p>${escapeHtml(suggestion.expectedEvidence)}</p>
                    <p class="ai-muted"><strong>Responsable proposé :</strong> ${escapeHtml(suggestion.owner || 'À définir')}</p>
                    ${suggestion.relatedDocumentTitle ? `<p class="ai-muted"><strong>Document lié :</strong> ${escapeHtml(suggestion.relatedDocumentTitle)}</p>` : ''}
                    ${suggestion.relatedProgramId ? `<p class="ai-muted"><strong>Programme lié :</strong> ${escapeHtml(suggestion.relatedProgramId)}</p>` : ''}
                    ${suggestion.reminderNote ? `<p class="ai-muted"><strong>Rappel :</strong> ${escapeHtml(suggestion.reminderNote)}</p>` : ''}
                    ${suggestion.rationale ? `<p class="ai-muted"><strong>Pourquoi :</strong> ${escapeHtml(suggestion.rationale)}</p>` : ''}
                    ${
                      suggestion.sourceLabels.length > 0
                        ? `<div class="ai-pill-wrap">${suggestion.sourceLabels
                            .map((label) => `<span class="ai-pill">${escapeHtml(label)}</span>`)
                            .join('')}</div>`
                        : ''
                    }
                  </article>`
                )
                .join('')}
            </div>`
          : '';

      return `<section class="ai-section">
        <div class="ai-section-head">
          <h2>${escapeHtml(section.title)}</h2>
        </div>
        <p class="ai-section-summary">${escapeHtml(section.summary)}</p>
        ${findingsHtml}
        ${chartsHtml}
        ${insightsHtml}
        ${suggestionsHtml}
      </section>`;
    })
    .join('');

  previewWindow.document.open();
  previewWindow.document.write(`<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(report.title)}</title>
    <style>
      :root {
        color-scheme: light;
        font-family: "Inter", "Aptos", "Helvetica Neue", Arial, sans-serif;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        background: linear-gradient(180deg, #eff4fb 0%, #f8fbff 100%);
        color: #132238;
      }
      .shell {
        width: min(1160px, calc(100vw - 32px));
        margin: 28px auto 48px;
      }
      .hero, .ai-section {
        border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 28px;
        background: rgba(255,255,255,0.97);
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.08);
      }
      .hero {
        padding: 30px;
      }
      .hero-meta {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 16px;
      }
      .hero-kicker {
        margin: 0;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: #4f46e5;
      }
      .hero-title {
        margin: 10px 0 0;
        font-size: 34px;
        line-height: 1.15;
      }
      .hero-subtitle {
        margin: 10px 0 0;
        max-width: 70ch;
        color: #475569;
        font-size: 15px;
        line-height: 1.7;
      }
      .hero-panel {
        border-radius: 20px;
        padding: 16px 18px;
        background: linear-gradient(135deg, rgba(79,70,229,0.12), rgba(6,182,212,0.12));
      }
      .hero-panel p {
        margin: 0;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: #4f46e5;
      }
      .hero-panel strong {
        display: block;
        margin-top: 8px;
        font-size: 14px;
        color: #132238;
      }
      .toolbar {
        display: flex;
        justify-content: flex-end;
        margin-top: 18px;
      }
      .toolbar button {
        border: none;
        border-radius: 14px;
        background: #132238;
        color: #ffffff;
        padding: 12px 16px;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      .summary-grid {
        display: grid;
        gap: 16px;
        margin-top: 22px;
        grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
      }
      .hero-box {
        border-radius: 22px;
        padding: 18px 20px;
        background: #f8fbff;
        border: 1px solid rgba(148, 163, 184, 0.18);
      }
      .hero-box h3 {
        margin: 0 0 10px;
        font-size: 14px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #475569;
      }
      .hero-box p {
        margin: 0;
        font-size: 15px;
        line-height: 1.75;
      }
      .ai-list {
        margin: 14px 0 0;
        padding-left: 20px;
      }
      .ai-list li + li { margin-top: 8px; }
      .ai-section {
        margin-top: 20px;
        padding: 26px;
      }
      .ai-section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .ai-section-head h2 {
        margin: 0;
        font-size: 25px;
      }
      .ai-section-summary {
        margin: 12px 0 0;
        color: #475569;
        font-size: 15px;
        line-height: 1.75;
      }
      .ai-chart-grid {
        display: grid;
        gap: 16px;
        margin-top: 18px;
      }
      .ai-chart-card {
        border-radius: 20px;
        border: 1px solid rgba(148, 163, 184, 0.18);
        background: #f8fbff;
        padding: 16px;
      }
      .ai-chart-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }
      .ai-chart-head h4 {
        margin: 0;
        font-size: 18px;
      }
      .ai-chart-head span {
        color: #64748b;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
      }
      .ai-chart-description {
        margin: 10px 0 0;
        color: #64748b;
        font-size: 13px;
        line-height: 1.65;
      }
      .ai-chart-bars { margin-top: 14px; display: grid; gap: 12px; }
      .ai-chart-row-head {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 6px;
        font-size: 13px;
      }
      .ai-chart-row-head strong span {
        color: #64748b;
        font-weight: 600;
      }
      .ai-chart-track {
        height: 10px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.18);
        overflow: hidden;
      }
      .ai-chart-fill {
        height: 100%;
        border-radius: 999px;
      }
      .ai-donut-shell {
        display: grid;
        gap: 18px;
        align-items: center;
        grid-template-columns: minmax(0, 220px) minmax(0, 1fr);
        margin-top: 14px;
      }
      .ai-donut {
        position: relative;
        width: 220px;
        height: 220px;
        border-radius: 999px;
        margin: 0 auto;
      }
      .ai-donut-center {
        position: absolute;
        inset: 22%;
        border-radius: 999px;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
      }
      .ai-donut-center strong {
        font-size: 32px;
      }
      .ai-donut-center span {
        color: #64748b;
        font-size: 12px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
      }
      .ai-donut-legend { display: grid; gap: 10px; }
      .ai-donut-legend-item {
        display: grid;
        grid-template-columns: auto 1fr auto;
        align-items: center;
        gap: 10px;
        border-radius: 14px;
        padding: 10px 12px;
        background: #ffffff;
      }
      .ai-donut-dot {
        width: 12px;
        height: 12px;
        border-radius: 999px;
      }
      .ai-line-shell { margin-top: 14px; }
      .ai-line-chart {
        width: 100%;
        height: auto;
        border-radius: 16px;
        background: #ffffff;
      }
      .ai-line-labels {
        display: grid;
        gap: 10px;
        margin-top: 12px;
        grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      }
      .ai-line-label {
        border-radius: 14px;
        padding: 10px 12px;
        background: #ffffff;
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-size: 13px;
      }
      .ai-text-block {
        display: grid;
        gap: 12px;
        margin-top: 18px;
      }
      .ai-text-block p {
        margin: 0;
        padding: 14px 16px;
        border-radius: 18px;
        background: rgba(79, 70, 229, 0.06);
        line-height: 1.75;
      }
      .ai-suggestion-grid {
        display: grid;
        gap: 14px;
        margin-top: 18px;
      }
      .ai-suggestion-card {
        border-radius: 20px;
        border: 1px solid rgba(148, 163, 184, 0.18);
        background: #f8fbff;
        padding: 16px;
      }
      .ai-suggestion-meta, .ai-pill-wrap {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .ai-suggestion-meta span, .ai-pill {
        border-radius: 999px;
        padding: 5px 10px;
        font-size: 11px;
        font-weight: 700;
      }
      .ai-suggestion-meta span {
        background: rgba(79, 70, 229, 0.1);
        color: #4338ca;
      }
      .ai-pill {
        background: rgba(6, 182, 212, 0.1);
        color: #0f766e;
      }
      .ai-suggestion-card h5 {
        margin: 12px 0 8px;
        font-size: 18px;
      }
      .ai-suggestion-card p {
        margin: 0;
        line-height: 1.7;
      }
      .ai-muted {
        margin-top: 8px !important;
        color: #64748b;
        font-size: 13px;
      }
      .ai-empty-state {
        color: #64748b;
        font-size: 14px;
      }
      @media print {
        body {
          background: #ffffff;
        }
        .shell {
          width: auto;
          margin: 0;
        }
        .toolbar {
          display: none;
        }
        .hero, .ai-section {
          box-shadow: none;
          break-inside: avoid;
        }
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <section class="hero">
        <div class="hero-meta">
          <div>
            <p class="hero-kicker">${escapeHtml(report.mode === 'qualiopi_suggestions' ? 'Suggestions Qualiopi' : 'Résultats Qualiopi')}</p>
            <h1 class="hero-title">${escapeHtml(report.title)}</h1>
            <p class="hero-subtitle">${escapeHtml(report.subtitle)}</p>
          </div>
          <div class="hero-panel">
            <p>Moteur</p>
            <strong>${escapeHtml(report.generator === 'gemini' ? 'Gemini' : report.generator === 'openai' ? 'OpenAI' : 'Analyse locale')}</strong>
            <strong>${escapeHtml(report.model || 'Sans modèle distant')}</strong>
          </div>
        </div>
        <div class="toolbar">
          <button type="button" onclick="window.print()">Imprimer / Enregistrer en PDF</button>
        </div>
        <div class="summary-grid">
          <div class="hero-box">
            <h3>Synthèse</h3>
            <p>${escapeHtml(report.summary)}</p>
          </div>
          <div class="hero-box">
            <h3>À retenir</h3>
            ${report.keyFindings.length > 0 ? `<ul class="ai-list">${report.keyFindings.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '<p>Aucun point-clé supplémentaire.</p>'}
          </div>
        </div>
        <div class="summary-grid">
          <div class="hero-box">
            <h3>Recommandations</h3>
            ${report.recommendations.length > 0 ? `<ul class="ai-list">${report.recommendations.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '<p>Aucune recommandation complémentaire.</p>'}
          </div>
          <div class="hero-box">
            <h3>Généré le</h3>
            <p>${escapeHtml(new Date(report.generatedAt).toLocaleString('fr-FR'))}</p>
          </div>
        </div>
      </section>
      ${sectionsHtml}
    </main>
  </body>
</html>`);
  previewWindow.document.close();

  return true;
}
