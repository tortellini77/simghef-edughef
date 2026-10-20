import {
  defaultSiteEvent,
  defaultSiteHome,
  defaultSiteMedia,
  defaultSiteResults,
} from '../data/formations';
import {
  AdminTemplates,
  SiteEventSettings,
  SiteHomeSettings,
  SiteMediaSettings,
  SiteResultsSettings,
} from '../types';
import { isSoireesVariant } from './siteVariant';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function getObjectKeys<T extends object>(value: T): Array<keyof T> {
  return Object.keys(value) as Array<keyof T>;
}

function mergeUncustomizedFields<T extends object>(current: T, baseline: T, variant: T): T {
  const next = { ...current };

  for (const key of getObjectKeys(variant)) {
    if (JSON.stringify(current[key]) === JSON.stringify(baseline[key])) {
      next[key] = clone(variant[key]);
    }
  }

  return next;
}

function normalizeComparableText(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

function containsConferenceMarkers(value: string) {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return (
    normalized.includes('conference') ||
    normalized.includes('edughef') ||
    normalized.includes('certification periodique') ||
    normalized.includes('thematique a venir')
  );
}

type SiteHomeTextField = {
  [Field in keyof SiteHomeSettings]: SiteHomeSettings[Field] extends string ? Field : never;
}[keyof SiteHomeSettings];

const HISTORICAL_SITE_HOME_MARKER_FIELDS: SiteHomeTextField[] = [
  'heroBadge',
  'heroTitle',
  'heroTitleLine1',
  'heroTitleLine2',
  'heroSubtitle',
  'domainsTitle',
  'whyTitle',
  'whyDescription',
  'experienceTitle',
  'experienceDescription',
  'experienceDescriptionSecondary',
  'experienceBadgeText',
  'contactTitle',
  'contactDescription',
  'legalEntityName',
];

const SITE_HOME_TEXT_FIELDS: SiteHomeTextField[] = [
  'heroBadge',
  'heroTitle',
  'heroTitleLine1',
  'heroTitleLine1Highlight',
  'heroTitleLine2',
  'heroTitleLine2Highlight',
  'heroSubtitle',
  'domainsEyebrow',
  'domainsTitle',
  'whyEyebrow',
  'whyTitle',
  'whyDescription',
  'experienceEyebrow',
  'experienceTitle',
  'experienceDescription',
  'experienceDescriptionSecondary',
  'experienceBadgeEyebrow',
  'experienceBadgeText',
  'contactEyebrow',
  'contactTitle',
  'contactDescription',
  'contactEmail',
  'contactPhone',
  'legalEntityName',
  'legalEntityAddress',
  'legalPublicationDirector',
  'legalHostingProvider',
  'legalHostingAddress',
  'legalHostingPhone',
  'legalPrivacyEmail',
];

function buildConferencesSiteHomeDefault(): SiteHomeSettings {
  const next = clone(defaultSiteHome);
  next.heroBadge = 'Certification périodique des professionnels';
  next.heroTitle = 'Des conférences scientifiques\npour actualiser les pratiques et satisfaire à la certification périodique.';
  next.heroTitleHighlights = [{ text: 'satisfaire à la certification périodique.', tone: 'blue' }];
  next.heroTitleLine1 = 'Des conférences scientifiques';
  next.heroTitleLine2 = 'pour actualiser les pratiques et satisfaire à la certification périodique.';
  next.heroTitleLine2Highlight = 'satisfaire à la certification périodique.';
  next.heroTitleLine2Highlights = [{ text: 'satisfaire à la certification périodique.', tone: 'blue' }];
  next.heroSubtitle =
    "Les conférences scientifiques EduGHEF réunissent les praticiens autour de thématiques ciblées, utiles à l'exercice quotidien et pensées pour répondre aux exigences de la certification périodique. Un format court, exigeant et accessible pour actualiser les connaissances, confronter les pratiques et faire circuler l'expertise.";
  next.domainsEyebrow = 'Nos thématiques';
  next.domainsTitle = 'Des conférences construites autour des enjeux cliniques et professionnels du terrain';
  next.whyEyebrow = 'Pourquoi EduGHEF';
  next.whyTitle = 'Un format scientifique court, utile et aligné avec la certification périodique.';
  next.whyDescription =
    "Les conférences scientifiques EduGHEF ont été conçues pour offrir un temps de formation ciblé, compatible avec les contraintes des équipes. Elles valorisent l'expertise de terrain, favorisent les échanges entre professionnels et contribuent à une actualisation des connaissances utile à la certification périodique.";
  next.experienceEyebrow = 'Une communauté qui apprend';
  next.experienceTitle = 'Des rencontres pour partager, questionner et faire évoluer les pratiques professionnelles.';
  next.experienceDescription =
    "Au-delà du contenu scientifique, ces conférences sont aussi des temps d'échange entre praticiens. Elles permettent de croiser les regards, d'ouvrir la discussion sur les conduites à tenir et de renforcer une culture commune au service de la qualité des soins.";
  next.experienceDescriptionSecondary =
    "Chaque conférence peut associer actualités scientifiques, retours d'expérience, analyse de cas, échanges pluriprofessionnels et mise en perspective des attendus de certification périodique.";
  next.experienceBadgeEyebrow = 'Ce que permettent les conférences';
  next.experienceBadgeText = 'Former les praticiens sur une thématique ciblée, partager les expériences et répondre à la certification périodique.';
  next.contactEyebrow = 'Nous contacter';
  next.contactTitle = 'Une question sur une conférence, une inscription ou une thématique à venir ?';
  next.contactDescription =
    "L'équipe EduGHEF peut vous orienter vers la conférence la plus adaptée à votre pratique, vous renseigner sur l'organisation et vous accompagner dans vos inscriptions.";
  next.contactEmail = 'edughef@ghef.fr';
  next.legalEntityName = 'EduGHEF - Conférences scientifiques du GHEF';
  next.legalEntityAddress = 'GHEF, 77700 Magny-le-Hongre';
  next.legalPublicationDirector = 'Coordination EduGHEF - GHEF';
  next.legalHostingAddress = 'GHEF, 77700 Magny-le-Hongre';
  next.legalPrivacyEmail = 'edughef@ghef.fr';
  return next;
}

export function getDefaultSiteHomeForVariant(): SiteHomeSettings {
  if (!isSoireesVariant()) {
    return defaultSiteHome;
  }

  return buildConferencesSiteHomeDefault();
}

export function resolveSiteHomeForCurrentVariant(siteHome?: SiteHomeSettings | null): SiteHomeSettings {
  const fallback = getDefaultSiteHomeForVariant();
  if (!siteHome) {
    return fallback;
  }

  if (isSoireesVariant()) {
    return siteHome;
  }

  return clone(defaultSiteHome);

  // Historical migration intentionally remains unreachable to preserve the current runtime behavior.
  const historicalSiteHome = siteHome ?? fallback;

  if (
    HISTORICAL_SITE_HOME_MARKER_FIELDS.some((field) => {
      const value = historicalSiteHome[field];
      return typeof value === 'string' && containsConferenceMarkers(value);
    })
  ) {
    return clone(defaultSiteHome);
  }

  const conferencesDefault = buildConferencesSiteHomeDefault();
  const next = clone(historicalSiteHome);

  for (const field of SITE_HOME_TEXT_FIELDS) {
    const currentValue = next[field];
    const conferenceValue = conferencesDefault[field];
    const defaultValue = defaultSiteHome[field];
    if (
      typeof currentValue === 'string' &&
      typeof conferenceValue === 'string' &&
      typeof defaultValue === 'string' &&
      normalizeComparableText(currentValue) === normalizeComparableText(conferenceValue)
    ) {
      next[field] = defaultValue;
    }
  }

  if (JSON.stringify(next.heroTitleHighlights) === JSON.stringify(conferencesDefault.heroTitleHighlights)) {
    next.heroTitleHighlights = clone(defaultSiteHome.heroTitleHighlights);
  }

  if (JSON.stringify(next.heroTitleLine1Highlights) === JSON.stringify(conferencesDefault.heroTitleLine1Highlights)) {
    next.heroTitleLine1Highlights = clone(defaultSiteHome.heroTitleLine1Highlights);
  }

  if (JSON.stringify(next.heroTitleLine2Highlights) === JSON.stringify(conferencesDefault.heroTitleLine2Highlights)) {
    next.heroTitleLine2Highlights = clone(defaultSiteHome.heroTitleLine2Highlights);
  }

  if (JSON.stringify(next.contactTitleHighlights) === JSON.stringify(conferencesDefault.contactTitleHighlights)) {
    next.contactTitleHighlights = clone(defaultSiteHome.contactTitleHighlights);
  }

  return next;
}

export function resolveSiteEventForCurrentVariant(siteEvent?: SiteEventSettings | null): SiteEventSettings {
  const fallback = getDefaultSiteEventForVariant();
  if (!siteEvent) {
    return fallback;
  }

  if (isSoireesVariant()) {
    return siteEvent;
  }

  const suspectValues = [
    siteEvent.title,
    siteEvent.contextLabel,
    siteEvent.description,
    siteEvent.featuredText,
    siteEvent.linkLabel,
    ...siteEvent.historyItems.flatMap((item) => [item.title, item.contextLabel, item.description, item.linkLabel]),
  ];

  if (suspectValues.some((value) => typeof value === 'string' && containsConferenceMarkers(value))) {
    return clone(defaultSiteEvent);
  }

  return siteEvent;
}

export function resolveSiteResultsForCurrentVariant(siteResults?: SiteResultsSettings | null): SiteResultsSettings {
  const fallback = getDefaultSiteResultsForVariant();
  if (!siteResults) {
    return fallback;
  }

  if (isSoireesVariant()) {
    return siteResults;
  }

  const suspectValues = [
    siteResults.title,
    siteResults.description,
    siteResults.updateLabel,
    siteResults.qualityStatement,
    ...siteResults.qualityHighlights,
    ...siteResults.testimonials.flatMap((item) => [item.quote, item.author, item.role]),
  ];

  if (suspectValues.some((value) => typeof value === 'string' && containsConferenceMarkers(value))) {
    return clone(defaultSiteResults);
  }

  return siteResults;
}

export function getDefaultSiteMediaForVariant(): SiteMediaSettings {
  if (!isSoireesVariant()) {
    return defaultSiteMedia;
  }

  const next = clone(defaultSiteMedia);
  next.headerLogoAlt = 'Logo EduGHEF Conférences scientifiques';
  next.landingCarouselImages = [
    {
      url: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&q=80&w=1200',
      alt: 'Conférence médicale et échanges professionnels',
      eyebrow: 'Actualités cliniques',
      caption: 'Des conférences conçues pour partager des repères utiles et directement mobilisables dans la pratique.',
    },
    {
      url: 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&q=80&w=1200',
      alt: 'Discussion scientifique entre professionnels de santé',
      eyebrow: 'Échanges pluriprofessionnels',
      caption: 'Un temps pour confronter les expériences, clarifier les conduites à tenir et renforcer la coordination.',
    },
    {
      url: 'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&q=80&w=1200',
      alt: 'Présentation thématique face à un auditoire',
      eyebrow: 'Certification périodique',
      caption: 'Des contenus alignés avec l’actualisation des connaissances et le développement professionnel continu.',
    },
  ];
  next.experiencePrimaryImage = {
    url: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&q=80&w=900',
    alt: 'Intervenant face à un groupe de professionnels',
  };
  next.experienceSecondaryImage = {
    url: 'https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&q=80&w=900',
    alt: 'Échanges scientifiques en petit groupe',
  };
  return next;
}

export function getDefaultSiteEventForVariant(): SiteEventSettings {
  if (!isSoireesVariant()) {
    return defaultSiteEvent;
  }

  const next = clone(defaultSiteEvent);
  next.title = 'Les conférences scientifiques au coeur de la formation des praticiens.';
  next.description =
    "EduGHEF valorise ici les conférences, les rencontres professionnelles et les temps forts utiles à l'actualisation des connaissances. Cet espace permet de partager le contexte, les intervenants, les flyers et les ressources associées à chaque conférence répondant à la certification périodique.";
  next.featuredText =
    "Chaque mise en avant peut présenter la problématique traitée, les apports attendus pour la pratique, les échanges marquants de la conférence et, si besoin, le flyer ou les ressources documentaires associés.";
  next.historyItems = [
    {
      title: 'Conférence autour de la coordination des situations cliniques complexes',
      dateLabel: 'Octobre 2026',
      contextLabel: 'Conférence scientifique',
      description:
        'Une rencontre centrée sur le partage d’expérience, les points de vigilance et la circulation de l’information entre professionnels.',
      linkLabel: 'Voir la ressource liée',
      linkUrl: '',
      image: {
        url: 'https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&q=80&w=900',
        alt: 'Échanges autour d une table ronde scientifique',
      },
    },
    {
      title: 'Point d’actualisation sur les recommandations et les pratiques',
      dateLabel: 'Septembre 2026',
      contextLabel: 'Actualités scientifiques',
      description:
        'Une conférence consacrée à l’actualisation des connaissances et à la mise en perspective des conduites à tenir.',
      linkLabel: 'Consulter les documents',
      linkUrl: '',
      image: {
        url: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&q=80&w=900',
        alt: 'Présentation scientifique avec support visuel',
      },
    },
  ];
  return next;
}

export function getDefaultSiteResultsForVariant(): SiteResultsSettings {
  if (!isSoireesVariant()) {
    return defaultSiteResults;
  }

  const next = clone(defaultSiteResults);
  next.title = 'Des conférences suivies pour faire progresser les pratiques et la qualité des contenus.';
  next.description =
    "EduGHEF suit la satisfaction, la pertinence des thèmes et la qualité perçue des conférences pour garantir des rendez-vous utiles, lisibles et réellement formateurs pour les praticiens.";
  next.updateLabel = 'Données et retours publiés par EduGHEF';
  next.qualityStatement =
    "Les participants apprécient le format accessible, le niveau scientifique, la qualité des échanges et l'utilité immédiate des contenus pour la pratique quotidienne et la certification périodique.";
  next.testimonials = [
    {
      quote: "Une conférence dense, claire et très utile. J'en suis reparti avec des repères immédiatement applicables.",
      author: 'Praticien hospitalier',
      role: '',
    },
    {
      quote: 'Le format est accessible, les échanges sont de qualité et le niveau scientifique est au rendez-vous.',
      author: 'Cadre de santé',
      role: '',
    },
    {
      quote: "C'est un vrai plus pour actualiser ses connaissances sans alourdir l'organisation du quotidien.",
      author: 'Professionnel paramédical',
      role: '',
    },
  ];
  return next;
}

export function applyVariantAdminTemplates(templates: AdminTemplates): AdminTemplates {
  if (!isSoireesVariant()) {
    return templates;
  }

  return {
    ...templates,
    siteHome: mergeUncustomizedFields(templates.siteHome, defaultSiteHome, getDefaultSiteHomeForVariant()),
    siteMedia: mergeUncustomizedFields(templates.siteMedia, defaultSiteMedia, getDefaultSiteMediaForVariant()),
    siteEvent: mergeUncustomizedFields(templates.siteEvent, defaultSiteEvent, getDefaultSiteEventForVariant()),
    siteResults: mergeUncustomizedFields(templates.siteResults, defaultSiteResults, getDefaultSiteResultsForVariant()),
  };
}
