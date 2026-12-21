export const FLYER_CANVAS_CONTENT_PREFIX = '__EDUGHEF_FLYER_CANVAS__';
export const DEFAULT_FLYER_HEADER = 'EduGHEF · Conférences thématiques';
export type FlyerCanvasThemeId = 'aurora' | 'horizon' | 'canopee' | 'braise' | 'noctis' | 'opaline';

export const FLYER_CANVAS_THEME_OPTIONS: Array<{ value: FlyerCanvasThemeId; label: string }> = [
  { value: 'aurora', label: 'Aurora clinique' },
  { value: 'horizon', label: 'Horizon océan' },
  { value: 'canopee', label: 'Canopée médicale' },
  { value: 'braise', label: 'Braise institutionnelle' },
  { value: 'noctis', label: 'Noctis premium' },
  { value: 'opaline', label: 'Opaline premium' },
];

export interface FlyerCanvasData {
  header: string;
  mode: 'canvas' | 'upload';
  headline: string;
  speakers: string;
  body: string;
  dateLabel: string;
  location: string;
  topics: string[];
  theme: FlyerCanvasThemeId;
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function splitFlyerTopicsValue(value: string) {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean);
}

function wrapSvgText(text: string, maxCharsPerLine: number) {
  const normalized = text.trim().replace(/\s+/g, ' ');

  if (!normalized) {
    return [];
  }

  const words = normalized.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  words.forEach((word) => {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || !currentLine) {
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

function wrapFlyerParagraphs(text: string, maxCharsPerLine: number) {
  return text
    .trim()
    .split(/\r?\n/)
    .flatMap((paragraph) => wrapSvgText(paragraph, maxCharsPerLine));
}

function fitFontSize(base: number, lineCount: number, minimum: number) {
  return Math.max(minimum, base - Math.max(0, lineCount - 1) * 4);
}

function getFlyerCanvasTheme(theme: FlyerCanvasThemeId) {
  switch (theme) {
    case 'noctis':
      return {
        id: theme,
        outer: '#0B1020',
        bgStops: ['#F8FBFF', '#DEE5FB', '#C8D0EE'],
        frameStops: ['#5FD4FF', '#7567FF'],
        textPrimary: '#14203E',
        textSecondary: '#475EE1',
        textMuted: '#42527B',
        headerBg: '#EDF1FF',
        headerStroke: '#AAB1F2',
        headerText: '#4B56C7',
        bodyBg: 'rgba(255,255,255,0.80)',
        bodyStroke: '#CCD4F0',
        dateBg: '#E7EBFF',
        dateStroke: '#A7B0EF',
        dateText: '#4B56C7',
        topicsBg: 'rgba(248,250,255,0.96)',
        topicsStroke: '#CBD2EE',
        topicsLabel: '#5362DA',
        bullet: '#59C3FF',
        fallbackStops: ['#D9E6FF', '#F5F8FF'],
        orbA: '#5DD8FF',
        orbB: '#6F7DFF',
        orbC: '#B67BFF',
        orbOpacity: '0.78',
        titleFont: 'Georgia, serif',
        titleLetterSpacing: '-1.2',
        speakerLetterSpacing: '0',
        bodyFont: 'Arial, sans-serif',
        bodyWeight: '700',
      };
    case 'opaline':
      return {
        id: theme,
        outer: '#101F1E',
        bgStops: ['#FBFFFE', '#E1F2EE', '#D4EBDD'],
        frameStops: ['#5BC7B0', '#78B8F4'],
        textPrimary: '#173031',
        textSecondary: '#2E8B82',
        textMuted: '#45686B',
        headerBg: '#EAF8F4',
        headerStroke: '#A8D8CE',
        headerText: '#2E8B82',
        bodyBg: 'rgba(255,255,255,0.82)',
        bodyStroke: '#CCE2DC',
        dateBg: '#E5F5F0',
        dateStroke: '#A8D7CB',
        dateText: '#2D7B78',
        topicsBg: 'rgba(249,254,252,0.96)',
        topicsStroke: '#C8DDD7',
        topicsLabel: '#33867E',
        bullet: '#48B7B1',
        fallbackStops: ['#D6F0EA', '#F5FCFA'],
        orbA: '#79E3D3',
        orbB: '#62C6FF',
        orbC: '#B5EAA2',
        orbOpacity: '0.70',
        titleFont: 'Georgia, serif',
        titleLetterSpacing: '-0.8',
        speakerLetterSpacing: '0.2',
        bodyFont: 'Arial, sans-serif',
        bodyWeight: '700',
      };
    case 'horizon':
      return {
        id: theme,
        outer: '#0E1A2B',
        bgStops: ['#F7FBFF', '#DBECF8', '#C7E0EF'],
        frameStops: ['#49A9D6', '#7BC8E9'],
        textPrimary: '#10243C',
        textSecondary: '#23607D',
        textMuted: '#47647C',
        headerBg: '#E7F6FE',
        headerStroke: '#8FCBE4',
        headerText: '#1B6F95',
        bodyBg: 'rgba(255,255,255,0.76)',
        bodyStroke: '#C7DAE6',
        dateBg: '#DDF3FB',
        dateStroke: '#8BC7DE',
        dateText: '#115A7C',
        topicsBg: 'rgba(247,251,255,0.94)',
        topicsStroke: '#B9D5E5',
        topicsLabel: '#1A7198',
        bullet: '#2290C3',
        fallbackStops: ['#D5EEF9', '#F0FAFF'],
        orbA: '#64D3FF',
        orbB: '#7DB7FF',
        orbC: '#A1F0F2',
        orbOpacity: '0.72',
        titleFont: 'Arial, sans-serif',
        titleLetterSpacing: '-0.8',
        speakerLetterSpacing: '0.1',
        bodyFont: 'Arial, sans-serif',
        bodyWeight: '700',
      };
    case 'canopee':
      return {
        id: theme,
        outer: '#142417',
        bgStops: ['#F6FBF6', '#DFEEE1', '#CDE2C8'],
        frameStops: ['#5DA37A', '#A8C98A'],
        textPrimary: '#162C1C',
        textSecondary: '#487555',
        textMuted: '#496250',
        headerBg: '#E7F4E7',
        headerStroke: '#A7CCAD',
        headerText: '#41724D',
        bodyBg: 'rgba(255,255,255,0.78)',
        bodyStroke: '#C6DAC8',
        dateBg: '#E5F1DF',
        dateStroke: '#B8CEAA',
        dateText: '#4E7248',
        topicsBg: 'rgba(249,252,247,0.95)',
        topicsStroke: '#C6D7C1',
        topicsLabel: '#557951',
        bullet: '#699B5F',
        fallbackStops: ['#D7ECD3', '#F3F9EF'],
        orbA: '#86D38F',
        orbB: '#67B59B',
        orbC: '#C4E06A',
        orbOpacity: '0.64',
        titleFont: 'Georgia, serif',
        titleLetterSpacing: '-0.7',
        speakerLetterSpacing: '0.1',
        bodyFont: 'Arial, sans-serif',
        bodyWeight: '700',
      };
    case 'braise':
      return {
        id: theme,
        outer: '#2A140E',
        bgStops: ['#FFF7F2', '#F3DDD2', '#EAC7B4'],
        frameStops: ['#D77A45', '#C84747'],
        textPrimary: '#35170F',
        textSecondary: '#8B4F31',
        textMuted: '#70524A',
        headerBg: '#FFE8DD',
        headerStroke: '#E7B291',
        headerText: '#A14C1F',
        bodyBg: 'rgba(255,255,255,0.76)',
        bodyStroke: '#E2CBBE',
        dateBg: '#F7E0D0',
        dateStroke: '#DFA982',
        dateText: '#9E4C1F',
        topicsBg: 'rgba(255,249,245,0.95)',
        topicsStroke: '#D8C0B1',
        topicsLabel: '#A1502A',
        bullet: '#D56A37',
        fallbackStops: ['#F8D6C8', '#FFF3EA'],
        orbA: '#FF8C52',
        orbB: '#F4B16B',
        orbC: '#D85D74',
        orbOpacity: '0.62',
        titleFont: 'Georgia, serif',
        titleLetterSpacing: '-1.0',
        speakerLetterSpacing: '0.15',
        bodyFont: 'Arial, sans-serif',
        bodyWeight: '700',
      };
    case 'aurora':
    default:
      return {
        id: theme,
        outer: '#0F1320',
        bgStops: ['#F7FAFF', '#E6EEFB', '#D8DEF6'],
        frameStops: ['#55B8F5', '#8A73F8'],
        textPrimary: '#16243F',
        textSecondary: '#355D97',
        textMuted: '#4D5F84',
        headerBg: '#ECF3FF',
        headerStroke: '#AAB8F0',
        headerText: '#415FAD',
        bodyBg: 'rgba(255,255,255,0.78)',
        bodyStroke: '#D0D8F0',
        dateBg: '#E4ECFF',
        dateStroke: '#A9B7EE',
        dateText: '#395BA4',
        topicsBg: 'rgba(248,250,255,0.95)',
        topicsStroke: '#CBD4EE',
        topicsLabel: '#4B69BF',
        bullet: '#55A9F7',
        fallbackStops: ['#DDE8FF', '#F5F8FF'],
        orbA: '#7AE2FF',
        orbB: '#6D8CFF',
        orbC: '#9D8EFF',
        orbOpacity: '0.66',
        titleFont: 'Arial, sans-serif',
        titleLetterSpacing: '-0.9',
        speakerLetterSpacing: '0',
        bodyFont: 'Arial, sans-serif',
        bodyWeight: '700',
      };
  }
}

function getFlyerThemeDecoration(theme: ReturnType<typeof getFlyerCanvasTheme>, imageY: number, imageHeight: number) {
  switch (theme.id) {
    case 'noctis':
      return `
  <path d="M734 140C830 164 902 226 940 314" stroke="${theme.frameStops[1]}" stroke-width="8" stroke-linecap="round" opacity="0.45"/>
  <path d="M706 172C802 196 870 254 910 344" stroke="${theme.frameStops[0]}" stroke-width="3" stroke-linecap="round" opacity="0.55"/>
  <circle cx="860" cy="178" r="10" fill="${theme.orbA}" opacity="0.9"/>
  <circle cx="898" cy="216" r="6" fill="${theme.orbC}" opacity="0.85"/>
  <rect x="140" y="${imageY + imageHeight - 24}" width="236" height="14" rx="7" fill="${theme.frameStops[0]}" opacity="0.48"/>
      `;
    case 'opaline':
      return `
  <path d="M132 152C250 122 370 126 500 170" stroke="${theme.frameStops[0]}" stroke-width="4" stroke-linecap="round" opacity="0.28"/>
  <path d="M580 140C700 116 806 126 930 198" stroke="${theme.frameStops[1]}" stroke-width="4" stroke-linecap="round" opacity="0.22"/>
  <circle cx="188" cy="170" r="18" fill="${theme.orbA}" opacity="0.38"/>
  <circle cx="886" cy="190" r="12" fill="${theme.orbB}" opacity="0.32"/>
  <rect x="706" y="${imageY + imageHeight - 22}" width="234" height="12" rx="6" fill="${theme.frameStops[1]}" opacity="0.34"/>
      `;
    case 'horizon':
      return `
  <path d="M140 166H940" stroke="${theme.frameStops[0]}" stroke-width="2" opacity="0.18"/>
  <path d="M140 182H860" stroke="${theme.frameStops[1]}" stroke-width="2" opacity="0.14"/>
  <circle cx="860" cy="160" r="20" fill="${theme.orbA}" opacity="0.24"/>
  <rect x="140" y="${imageY - 18}" width="800" height="10" rx="5" fill="${theme.frameStops[0]}" opacity="0.24"/>
      `;
    case 'canopee':
      return `
  <path d="M156 166C260 112 350 114 472 174" stroke="${theme.frameStops[0]}" stroke-width="4" stroke-linecap="round" opacity="0.20"/>
  <path d="M602 166C708 120 812 124 922 198" stroke="${theme.frameStops[1]}" stroke-width="4" stroke-linecap="round" opacity="0.18"/>
  <circle cx="222" cy="170" r="16" fill="${theme.orbC}" opacity="0.30"/>
  <circle cx="852" cy="194" r="10" fill="${theme.orbA}" opacity="0.32"/>
      `;
    case 'braise':
      return `
  <path d="M754 142C860 158 926 214 952 286" stroke="${theme.frameStops[0]}" stroke-width="8" stroke-linecap="round" opacity="0.26"/>
  <path d="M150 176C282 128 414 138 530 202" stroke="${theme.frameStops[1]}" stroke-width="4" stroke-linecap="round" opacity="0.16"/>
  <circle cx="838" cy="174" r="22" fill="${theme.orbA}" opacity="0.24"/>
  <circle cx="886" cy="220" r="12" fill="${theme.orbC}" opacity="0.34"/>
  <rect x="140" y="${imageY + imageHeight - 18}" width="800" height="10" rx="5" fill="${theme.frameStops[0]}" opacity="0.20"/>
      `;
    case 'aurora':
    default:
      return `
  <path d="M148 154C292 120 454 138 596 210" stroke="${theme.frameStops[0]}" stroke-width="4" stroke-linecap="round" opacity="0.22"/>
  <path d="M658 150C756 118 844 126 938 194" stroke="${theme.frameStops[1]}" stroke-width="4" stroke-linecap="round" opacity="0.20"/>
  <circle cx="870" cy="168" r="18" fill="${theme.orbC}" opacity="0.28"/>
  <rect x="140" y="${imageY - 20}" width="282" height="12" rx="6" fill="${theme.frameStops[1]}" opacity="0.22"/>
      `;
  }
}

export function parseFlyerCanvasContent(content: string) {
  const normalizedContent = content.trim();

  if (!normalizedContent.startsWith(FLYER_CANVAS_CONTENT_PREFIX)) {
    return null;
  }

  const payload = normalizedContent.slice(FLYER_CANVAS_CONTENT_PREFIX.length).trim();

  if (!payload) {
    return null;
  }

  try {
    const parsed = JSON.parse(payload) as Record<string, unknown>;

    return {
      header: typeof parsed.header === 'string' ? parsed.header : DEFAULT_FLYER_HEADER,
      mode: parsed.mode === 'upload' ? 'upload' : 'canvas',
      headline: typeof parsed.headline === 'string' ? parsed.headline : '',
      speakers: typeof parsed.speakers === 'string' ? parsed.speakers : '',
      body: typeof parsed.body === 'string' ? parsed.body : '',
      dateLabel: typeof parsed.dateLabel === 'string' ? parsed.dateLabel : '',
      location: typeof parsed.location === 'string' ? parsed.location : '',
      topics: Array.isArray(parsed.topics)
        ? parsed.topics.filter((item): item is string => typeof item === 'string')
        : [],
      theme:
        parsed.theme === 'aurora' ||
        parsed.theme === 'horizon' ||
        parsed.theme === 'canopee' ||
        parsed.theme === 'braise' ||
        parsed.theme === 'noctis' ||
        parsed.theme === 'opaline'
          ? parsed.theme
          : 'aurora',
    } satisfies FlyerCanvasData;
  } catch {
    return null;
  }
}

export function serializeFlyerCanvasContent(input: {
  flyerHeader: string;
  flyerMode: FlyerCanvasData['mode'];
  flyerHeadline: string;
  flyerSpeakers: string;
  flyerBody: string;
  flyerDateLabel: string;
  flyerLocation: string;
  flyerTopics: string;
  flyerTheme: FlyerCanvasThemeId;
}) {
  return [
    FLYER_CANVAS_CONTENT_PREFIX,
    JSON.stringify({
      header: input.flyerHeader.trim() || DEFAULT_FLYER_HEADER,
      mode: input.flyerMode,
      headline: input.flyerHeadline.trim(),
      speakers: input.flyerSpeakers.trim(),
      body: input.flyerBody.trim(),
      dateLabel: input.flyerDateLabel.trim(),
      location: input.flyerLocation.trim(),
      topics: splitFlyerTopicsValue(input.flyerTopics),
      theme: input.flyerTheme,
    }),
  ].join('\n');
}

export function buildFlyerDescriptionFromForm(input: { flyerBody: string; description: string }) {
  const body = input.flyerBody.trim();

  if (!body) {
    return input.description.trim();
  }

  if (body.length <= 220) {
    return body;
  }

  return `${body.slice(0, 217).trimEnd()}...`;
}

export function buildFlyerPosterSvg(
  flyer: FlyerCanvasData,
  options?: {
    illustrationUrl?: string;
  }
) {
  const theme = getFlyerCanvasTheme(flyer.theme || 'aurora');
  const header = flyer.header.trim() || DEFAULT_FLYER_HEADER;
  const headlineLines = wrapSvgText(flyer.headline || 'Titre de la conférence', 22).slice(0, 4);
  const speakersLines = wrapSvgText(flyer.speakers || 'Auteurs / conférenciers', 36).slice(0, 3);
  const bodyLines = wrapFlyerParagraphs(
    flyer.body || 'Texte de présentation de la conférence, bénéfice pour la pratique et angle retenu.',
    44
  ).slice(0, 6);
  const topics =
    flyer.topics.length > 0
      ? flyer.topics.slice(0, 5)
      : ['Premier sujet abordé', 'Deuxième sujet abordé', 'Troisième sujet abordé'];
  const illustrationUrl = options?.illustrationUrl?.trim() || '';

  const headlineY = 176;
  const headlineFontSize = fitFontSize(58, headlineLines.length, 44);
  const headlineLineGap = Math.round(headlineFontSize * 0.98);
  const speakersY = headlineY + headlineLines.length * headlineLineGap + 22;
  const speakersFontSize = fitFontSize(30, speakersLines.length, 23);
  const speakersLineGap = Math.round(speakersFontSize * 1.05);
  const imageY = speakersY + speakersLines.length * speakersLineGap + 40;
  const imageHeight = 228;
  const bodyBoxY = imageY + imageHeight + 28;
  const topicsHeight = 350;
  const ctaHeight = 58;
  const ctaY = 1500 - 74 - ctaHeight;
  const topicsY = ctaY - 18 - topicsHeight;
  const dateY = topicsY - 92;
  const bodyBoxHeight = Math.max(250, dateY - 26 - bodyBoxY);
  const bodyY = bodyBoxY + 62;
  const bodyFontSize = fitFontSize(38, bodyLines.length, 29);
  const bodyLineGap = Math.round(bodyFontSize * 1.05);
  const topicLineGap = 40;
  const topicWrapGap = 20;
  const topicWrapLimit = 44;
  const decorationSvg = getFlyerThemeDecoration(theme, imageY, imageHeight);

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1500" viewBox="0 0 1080 1500" fill="none">
  <defs>
    <linearGradient id="flyerBg" x1="130" y1="70" x2="930" y2="1420" gradientUnits="userSpaceOnUse">
      <stop stop-color="${theme.bgStops[0]}"/>
      <stop offset="0.46" stop-color="${theme.bgStops[1]}"/>
      <stop offset="1" stop-color="${theme.bgStops[2]}"/>
    </linearGradient>
    <linearGradient id="flyerFrame" x1="160" y1="120" x2="900" y2="1380" gradientUnits="userSpaceOnUse">
      <stop stop-color="${theme.frameStops[0]}" stop-opacity="0.22"/>
      <stop offset="1" stop-color="${theme.frameStops[1]}" stop-opacity="0.28"/>
    </linearGradient>
    <linearGradient id="imageFallback" x1="220" y1="${imageY}" x2="860" y2="${imageY + imageHeight}" gradientUnits="userSpaceOnUse">
      <stop stop-color="${theme.fallbackStops[0]}"/>
      <stop offset="1" stop-color="${theme.fallbackStops[1]}"/>
    </linearGradient>
    <filter id="flyerBlur" x="0" y="0" width="1080" height="1500" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="56"/>
    </filter>
  </defs>
  <rect width="1080" height="1500" rx="44" fill="${theme.outer}"/>
  <g filter="url(#flyerBlur)" opacity="${theme.orbOpacity}">
    <circle cx="824" cy="224" r="138" fill="${theme.orbA}"/>
    <circle cx="252" cy="1122" r="168" fill="${theme.orbB}"/>
    <circle cx="786" cy="1180" r="146" fill="${theme.orbC}"/>
  </g>
  <rect x="44" y="44" width="992" height="1412" rx="38" fill="url(#flyerBg)"/>
  <rect x="62" y="62" width="956" height="1376" rx="30" fill="url(#flyerFrame)" opacity="0.28"/>
  <rect x="116" y="76" width="848" height="54" rx="24" fill="${theme.headerBg}" stroke="${theme.headerStroke}"/>
  <text x="540" y="110" text-anchor="middle" fill="${theme.headerText}" font-size="22" font-family="Arial, sans-serif" font-weight="700" letter-spacing="3.9">${escapeXml(header)}</text>
  ${decorationSvg}
  ${headlineLines
    .map(
      (line, index) =>
        `<text x="140" y="${headlineY + index * headlineLineGap}" fill="${theme.textPrimary}" font-size="${headlineFontSize}" font-family="${theme.titleFont}" font-weight="800" letter-spacing="${theme.titleLetterSpacing}">${escapeXml(line)}</text>`
    )
    .join('')}
  ${speakersLines
    .map(
      (line, index) =>
        `<text x="140" y="${speakersY + index * speakersLineGap}" fill="${theme.textSecondary}" font-size="${speakersFontSize}" font-family="Arial, sans-serif" font-weight="600" letter-spacing="${theme.speakerLetterSpacing}">${escapeXml(line)}</text>`
    )
    .join('')}
  <rect x="140" y="${imageY}" width="800" height="${imageHeight}" rx="36" fill="url(#imageFallback)" stroke="${theme.headerStroke}"/>
  ${
    illustrationUrl
      ? `<image href="${escapeXml(illustrationUrl)}" x="140" y="${imageY}" width="800" height="${imageHeight}" preserveAspectRatio="xMidYMid slice" clip-path="inset(0 round 36px)"/>`
      : `<g>
          <circle cx="540" cy="${imageY + 114}" r="86" fill="url(#flyerFrame)" opacity="0.9"/>
          <circle cx="540" cy="${imageY + 114}" r="48" fill="${theme.outer}" opacity="0.88"/>
          <circle cx="540" cy="${imageY + 114}" r="18" fill="${theme.bgStops[0]}"/>
          <circle cx="426" cy="${imageY + 64}" r="14" fill="${theme.orbA}"/>
          <circle cx="654" cy="${imageY + 64}" r="14" fill="${theme.orbC}"/>
          <circle cx="674" cy="${imageY + 164}" r="14" fill="${theme.orbB}"/>
          <circle cx="406" cy="${imageY + 174}" r="14" fill="${theme.orbB}"/>
          <path d="M446 ${imageY + 76}L498 ${imageY + 96}" stroke="${theme.bodyBg}" stroke-width="6" stroke-linecap="round"/>
          <path d="M582 ${imageY + 96}L636 ${imageY + 74}" stroke="${theme.bodyBg}" stroke-width="6" stroke-linecap="round"/>
          <path d="M584 ${imageY + 146}L648 ${imageY + 160}" stroke="${theme.bodyBg}" stroke-width="6" stroke-linecap="round"/>
          <path d="M496 ${imageY + 146}L426 ${imageY + 168}" stroke="${theme.bodyBg}" stroke-width="6" stroke-linecap="round"/>
          <text x="540" y="${imageY + 208}" text-anchor="middle" fill="${theme.textMuted}" font-size="24" font-family="Arial, sans-serif" font-weight="600">Illustration de la conférence</text>
        </g>`
  }
  <rect x="140" y="${bodyBoxY}" width="800" height="${bodyBoxHeight}" rx="28" fill="${theme.bodyBg}" stroke="${theme.bodyStroke}"/>
  <rect x="172" y="${bodyBoxY + 26}" width="140" height="8" rx="4" fill="${theme.frameStops[0]}" opacity="0.42"/>
  ${bodyLines
    .map(
      (line, index) =>
        `<text x="172" y="${bodyY + index * bodyLineGap}" fill="${theme.textPrimary}" font-size="${bodyFontSize}" font-family="${theme.bodyFont}" font-weight="${theme.bodyWeight}">${escapeXml(line)}</text>`
    )
    .join('')}
  <rect x="140" y="${dateY}" width="800" height="66" rx="24" fill="${theme.dateBg}" stroke="${theme.dateStroke}"/>
  <text x="172" y="${dateY + 29}" fill="${theme.dateText}" font-size="25" font-family="Arial, sans-serif" font-weight="700">${escapeXml(
    flyer.dateLabel || 'Date de la conférence'
  )}</text>
  <text x="172" y="${dateY + 52}" fill="${theme.textMuted}" font-size="20" font-family="Arial, sans-serif" font-weight="600">${escapeXml(flyer.location || 'Lieu à préciser')}</text>
  <rect x="140" y="${topicsY}" width="800" height="${topicsHeight}" rx="32" fill="${theme.topicsBg}" stroke="${theme.topicsStroke}"/>
  <text x="172" y="${topicsY + 34}" fill="${theme.topicsLabel}" font-size="20" font-family="Arial, sans-serif" font-weight="700" letter-spacing="3">SUJETS ABORDÉS</text>
  ${(() => {
    let currentY = topicsY + 72;
    return topics
      .map((topic) => {
        const wrapped = wrapSvgText(topic, topicWrapLimit).slice(0, 2);
        const block = `
      <circle cx="188" cy="${currentY - 8}" r="6" fill="${theme.bullet}"/>
      ${wrapped
        .map(
          (line, wrappedIndex) =>
            `<text x="208" y="${currentY + wrappedIndex * topicWrapGap}" fill="${theme.textMuted}" font-size="21" font-family="Arial, sans-serif">${escapeXml(line)}</text>`
        )
        .join('')}
      `;
        currentY += Math.max(1, wrapped.length) * topicLineGap;
        return block;
      })
      .join('');
  })()}
  <rect x="140" y="${ctaY}" width="800" height="${ctaHeight}" rx="25" fill="${theme.textPrimary}"/>
  <text x="540" y="${ctaY + 37}" text-anchor="middle" fill="#ffffff" font-size="24" font-family="Arial, sans-serif" font-weight="700" letter-spacing="1.2">S’INSCRIRE À LA CONFÉRENCE</text>
</svg>`.trim();
}

export function buildFlyerPosterDataUrl(
  flyer: FlyerCanvasData,
  options?: {
    illustrationUrl?: string;
  }
) {
  const svg = buildFlyerPosterSvg(flyer, options);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
