import { AdminTemplates, CatalogSiteVariant, DocumentTemplate, TrainingProgram } from '../types';
import {
  isHistoricalCatalogSiteVariant,
  isSoireesVariant,
  normalizeCatalogSiteVariant,
} from './siteVariant';

const DEMO_FLYERS: DocumentTemplate[] = [
  {
    id: 'demo-flyer-certification-ia',
    title: 'Flyer - IA clinique et certification périodique',
    category: 'participant_information',
    family: 'administrative',
    subcategory: 'flyer',
    description: 'Affiche de démonstration pour la conférence scientifique sur l IA clinique.',
    content: '',
    sourceFile: {
      kind: 'static_pdf',
      url: '/site-media/soiree-ia-clinique.svg',
      fileName: 'soiree-ia-clinique.svg',
      mimeType: 'image/svg+xml',
    },
  },
  {
    id: 'demo-flyer-parcours-complexes',
    title: 'Flyer - Parcours complexes et coordination',
    category: 'participant_information',
    family: 'administrative',
    subcategory: 'flyer',
    description: 'Affiche de démonstration pour la conférence scientifique sur la coordination.',
    content: '',
    sourceFile: {
      kind: 'static_pdf',
      url: '/site-media/soiree-parcours-complexes.svg',
      fileName: 'soiree-parcours-complexes.svg',
      mimeType: 'image/svg+xml',
    },
  },
  {
    id: 'demo-flyer-securisation-decision',
    title: 'Flyer - Sécurisation de la décision clinique',
    category: 'participant_information',
    family: 'administrative',
    subcategory: 'flyer',
    description: 'Affiche de démonstration pour la conférence scientifique sur la décision clinique.',
    content: '',
    sourceFile: {
      kind: 'static_pdf',
      url: '/site-media/soiree-decision-clinique.svg',
      fileName: 'soiree-decision-clinique.svg',
      mimeType: 'image/svg+xml',
    },
  },
  {
    id: 'demo-flyer-ambulatoire',
    title: 'Flyer - Sécurisation des parcours ambulatoires',
    category: 'participant_information',
    family: 'administrative',
    subcategory: 'flyer',
    description: 'Affiche de démonstration pour une conférence sur les parcours ambulatoires.',
    content: '',
    sourceFile: {
      kind: 'static_pdf',
      url: '/site-media/soiree-ambulatoire.svg',
      fileName: 'soiree-ambulatoire.svg',
      mimeType: 'image/svg+xml',
    },
  },
  {
    id: 'demo-flyer-retours-experience',
    title: 'Flyer - Retours d expérience pluriprofessionnels',
    category: 'participant_information',
    family: 'administrative',
    subcategory: 'flyer',
    description: 'Affiche de démonstration pour une conférence de retours d expérience.',
    content: '',
    sourceFile: {
      kind: 'static_pdf',
      url: '/site-media/soiree-retours-experience.svg',
      fileName: 'soiree-retours-experience.svg',
      mimeType: 'image/svg+xml',
    },
  },
];

const DEMO_SOIREES: TrainingProgram[] = [
  {
    id: 'demo-soiree-ia-clinique',
    slug: 'demo-soiree-ia-clinique',
    siteVariant: 'conferences',
    title: 'IA clinique, discernement professionnel et certification périodique',
    isActive: true,
    shortDescription:
      'Une conférence de mise à jour pour repérer les usages pertinents de l IA en pratique clinique, sécuriser le discernement et documenter les apports utiles à la certification périodique.',
    heroImageUrl: '/site-media/soiree-ia-clinique.svg',
    reference: 'SOIREE-DEMO-01',
    publicTarget: ['Praticiens hospitaliers', 'Cadres de santé', 'Professionnels paramédicaux'],
    objectives: [
      'Actualiser les connaissances sur les usages cliniques raisonnés de l IA.',
      'Identifier les points de vigilance éthiques, organisationnels et médico-légaux.',
      'Relier les apports de la conférence aux attendus de certification périodique.',
    ],
    content: [
      'Repères sur les outils d aide à la décision clinique.',
      'Cas d usage concrets et limites de l automatisation.',
      'Discussion pluri-professionnelle autour de situations réelles.',
    ],
    methodsAndTools: ['Exposés ciblés', 'Analyse de cas', 'Questions-réponses', 'Retours d expérience'],
    evaluationMethods: ['Questionnaire de satisfaction', 'Auto-positionnement des acquis'],
    prerequisites: ['Aucun prérequis'],
    duration: '2 h 15',
    pricingNote: 'Conférence de démonstration',
    price: 'Accès sur inscription',
    inSituPricing: '',
    location: 'Amphithéâtre EduGHEF - GHEF',
    contactPhone: '01 64 18 49 80',
    contactEmail: 'edughef@ghef.fr',
    participantMin: 20,
    participantMax: 120,
    registrationDeadline: '48 h avant la conférence',
    registrationInstructions: ['Inscription en ligne depuis le site EduGHEF Conférences.'],
    trainers: ['Intervenants GHEF', 'Expert invité'],
    pedagogicalManagers: ['Coordination EduGHEF'],
    accessibility: 'Accueil accessible sur demande selon les besoins identifiés.',
    handicapContact: 'edughef@ghef.fr',
    qualiopiScope: 'continuous_training',
    category: 'regulatory',
    subcategories: ['care_units'],
    documentAssignments: [
      {
        documentId: 'demo-flyer-certification-ia',
        stage: 'before_training',
        deliveryTimings: ['j_minus_15'],
        generatePdf: false,
        sendByEmail: false,
        displayOnTablet: false,
      },
    ],
    sessions: [
      {
        id: 'demo-soiree-ia-clinique-2026-09-17',
        date: '2026-09-17',
        startTime: '19:00',
        endTime: '21:15',
        site: 'EduGHEF',
        room: 'Amphithéâtre central',
        seats: {
          ghef_medical: { total: 40, available: 40 },
          ghef_paramedical: { total: 50, available: 50 },
          external_medical: { total: 15, available: 15 },
          external_paramedical: { total: 15, available: 15 },
        },
      },
    ],
  },
  {
    id: 'demo-soiree-coordination',
    slug: 'demo-soiree-coordination',
    siteVariant: 'conferences',
    title: 'Parcours complexes : coordination interprofessionnelle et retours d expérience',
    isActive: true,
    shortDescription:
      'Une conférence conçue pour partager des situations complexes, renforcer la coordination entre métiers et capitaliser sur des repères immédiatement transposables dans la pratique.',
    heroImageUrl: '/site-media/soiree-parcours-complexes.svg',
    reference: 'SOIREE-DEMO-02',
    publicTarget: ['Praticiens', 'Cadres', 'Équipes de coordination', 'Professionnels de terrain'],
    objectives: [
      'Analyser les points de rupture dans les parcours complexes.',
      'Partager des leviers concrets de coordination interprofessionnelle.',
      'Mettre en perspective les acquis avec la certification périodique.',
    ],
    content: [
      'Études de cas et retours d expérience.',
      'Organisation des relais entre services et métiers.',
      'Temps d échange sur les pratiques transférables.',
    ],
    methodsAndTools: ['Table ronde', 'Décryptage de cas', 'Synthèse opérationnelle'],
    evaluationMethods: ['Questionnaire de satisfaction', 'Bilan des messages clés'],
    prerequisites: ['Aucun prérequis'],
    duration: '2 h 00',
    pricingNote: 'Conférence de démonstration',
    price: 'Accès sur inscription',
    inSituPricing: '',
    location: 'Salle forum EduGHEF - GHEF',
    contactPhone: '01 64 18 49 80',
    contactEmail: 'edughef@ghef.fr',
    participantMin: 20,
    participantMax: 100,
    registrationDeadline: '48 h avant la conférence',
    registrationInstructions: ['Inscription en ligne depuis le site EduGHEF Conférences.'],
    trainers: ['Coordination EduGHEF'],
    pedagogicalManagers: ['Coordination EduGHEF'],
    accessibility: 'Accueil accessible sur demande selon les besoins identifiés.',
    handicapContact: 'edughef@ghef.fr',
    qualiopiScope: 'continuous_training',
    category: 'human_factors',
    subcategories: ['care_units'],
    documentAssignments: [
      {
        documentId: 'demo-flyer-parcours-complexes',
        stage: 'before_training',
        deliveryTimings: ['j_minus_15'],
        generatePdf: false,
        sendByEmail: false,
        displayOnTablet: false,
      },
    ],
    sessions: [
      {
        id: 'demo-soiree-coordination-2026-10-15',
        date: '2026-10-15',
        startTime: '19:00',
        endTime: '21:00',
        site: 'EduGHEF',
        room: 'Salle forum',
        seats: {
          ghef_medical: { total: 35, available: 35 },
          ghef_paramedical: { total: 45, available: 45 },
          external_medical: { total: 10, available: 10 },
          external_paramedical: { total: 10, available: 10 },
        },
      },
    ],
  },
  {
    id: 'demo-soiree-decision-clinique',
    slug: 'demo-soiree-decision-clinique',
    siteVariant: 'conferences',
    title: 'Sécuriser la décision clinique en situation tendue',
    isActive: true,
    shortDescription:
      'Une conférence pour revisiter la prise de décision en contexte incertain, partager les repères collectifs et renforcer la sécurité des pratiques au quotidien.',
    heroImageUrl: '/site-media/soiree-decision-clinique.svg',
    reference: 'SOIREE-DEMO-03',
    publicTarget: ['Praticiens médicaux', 'Professionnels paramédicaux', 'Équipes d encadrement'],
    objectives: [
      'Identifier les biais fréquents en situation tendue.',
      'Partager des stratégies collectives de sécurisation.',
      'Ancrer les messages utiles à la certification périodique.',
    ],
    content: [
      'Décision clinique et environnement contraint.',
      'Facteurs humains et repères de sécurisation.',
      'Synthèse des messages clés mobilisables dès le lendemain.',
    ],
    methodsAndTools: ['Intervention thématique', 'Cas commentés', 'Débriefing collectif'],
    evaluationMethods: ['Questionnaire de satisfaction', 'Auto-positionnement'],
    prerequisites: ['Aucun prérequis'],
    duration: '2 h 30',
    pricingNote: 'Conférence de démonstration',
    price: 'Accès sur inscription',
    inSituPricing: '',
    location: 'Auditorium EduGHEF - GHEF',
    contactPhone: '01 64 18 49 80',
    contactEmail: 'edughef@ghef.fr',
    participantMin: 20,
    participantMax: 120,
    registrationDeadline: '48 h avant la conférence',
    registrationInstructions: ['Inscription en ligne depuis le site EduGHEF Conférences.'],
    trainers: ['Intervenants GHEF'],
    pedagogicalManagers: ['Coordination EduGHEF'],
    accessibility: 'Accueil accessible sur demande selon les besoins identifiés.',
    handicapContact: 'edughef@ghef.fr',
    qualiopiScope: 'continuous_training',
    category: 'crisis',
    subcategories: ['critical_care'],
    documentAssignments: [
      {
        documentId: 'demo-flyer-securisation-decision',
        stage: 'before_training',
        deliveryTimings: ['j_minus_15'],
        generatePdf: false,
        sendByEmail: false,
        displayOnTablet: false,
      },
    ],
    sessions: [
      {
        id: 'demo-soiree-decision-clinique-2026-11-12',
        date: '2026-11-12',
        startTime: '18:45',
        endTime: '21:15',
        site: 'EduGHEF',
        room: 'Auditorium',
        seats: {
          ghef_medical: { total: 35, available: 35 },
          ghef_paramedical: { total: 45, available: 45 },
          external_medical: { total: 10, available: 10 },
          external_paramedical: { total: 10, available: 10 },
        },
      },
    ],
  },
  {
    id: 'demo-soiree-ambulatoire',
    slug: 'demo-soiree-ambulatoire',
    siteVariant: 'conferences',
    title: 'Sécuriser les parcours ambulatoires et la continuité des prises en charge',
    isActive: true,
    shortDescription:
      'Une conférence centrée sur les interfaces critiques des parcours ambulatoires, la coordination et les points de vigilance à haut impact.',
    heroImageUrl: '/site-media/soiree-ambulatoire.svg',
    reference: 'SOIREE-DEMO-04',
    publicTarget: ['Praticiens', 'Équipes ambulatoires', 'Cadres de santé'],
    objectives: [
      'Repérer les points de fragilité des parcours ambulatoires.',
      'Partager des pratiques de continuité et de sécurisation.',
      'Soutenir la certification périodique par des repères transférables.',
    ],
    content: ['Transitions critiques', 'Coordination interservices', 'Messages clés pour le terrain'],
    methodsAndTools: ['Retours d expérience', 'Décryptage de situations', 'Synthèse finale'],
    evaluationMethods: ['Questionnaire de satisfaction'],
    prerequisites: ['Aucun prérequis'],
    duration: '2 h 00',
    pricingNote: 'Conférence de démonstration',
    price: 'Accès sur inscription',
    inSituPricing: '',
    location: 'EduGHEF - Salle de conférence',
    contactPhone: '01 64 18 49 80',
    contactEmail: 'edughef@ghef.fr',
    participantMin: 20,
    participantMax: 100,
    registrationDeadline: '48 h avant la conférence',
    registrationInstructions: ['Inscription en ligne depuis le site EduGHEF Conférences.'],
    trainers: ['Intervenants GHEF'],
    pedagogicalManagers: ['Coordination EduGHEF'],
    accessibility: 'Accueil accessible sur demande selon les besoins identifiés.',
    handicapContact: 'edughef@ghef.fr',
    qualiopiScope: 'continuous_training',
    category: 'procedures',
    subcategories: ['care_units'],
    documentAssignments: [
      {
        documentId: 'demo-flyer-ambulatoire',
        stage: 'before_training',
        deliveryTimings: ['j_minus_15'],
        generatePdf: false,
        sendByEmail: false,
        displayOnTablet: false,
      },
    ],
    sessions: [
      {
        id: 'demo-soiree-ambulatoire-2026-12-03',
        date: '2026-12-03',
        startTime: '19:00',
        endTime: '21:00',
        site: 'EduGHEF',
        room: 'Salle de conférence',
        seats: {
          ghef_medical: { total: 30, available: 30 },
          ghef_paramedical: { total: 40, available: 40 },
          external_medical: { total: 10, available: 10 },
          external_paramedical: { total: 10, available: 10 },
        },
      },
    ],
  },
  {
    id: 'demo-soiree-retours-experience',
    slug: 'demo-soiree-retours-experience',
    siteVariant: 'conferences',
    title: 'Retours d expérience, partage entre pairs et décisions collectives',
    isActive: true,
    shortDescription:
      'Une conférence tournée vers l échange entre praticiens pour faire émerger des repères communs, confronter les expériences et enrichir les pratiques.',
    heroImageUrl: '/site-media/soiree-retours-experience.svg',
    reference: 'SOIREE-DEMO-05',
    publicTarget: ['Praticiens', 'Cadres', 'Professionnels paramédicaux'],
    objectives: [
      'Faire circuler les apprentissages issus du terrain.',
      'Confronter les points de vue entre métiers.',
      'Valoriser les apports utiles à la certification périodique.',
    ],
    content: ['Retours d expérience', 'Points de vigilance partagés', 'Pistes d amélioration immédiates'],
    methodsAndTools: ['Table ronde', 'Questions-réponses', 'Synthèse collective'],
    evaluationMethods: ['Questionnaire de satisfaction'],
    prerequisites: ['Aucun prérequis'],
    duration: '2 h 00',
    pricingNote: 'Conférence de démonstration',
    price: 'Accès sur inscription',
    inSituPricing: '',
    location: 'EduGHEF - Forum',
    contactPhone: '01 64 18 49 80',
    contactEmail: 'edughef@ghef.fr',
    participantMin: 20,
    participantMax: 120,
    registrationDeadline: '48 h avant la conférence',
    registrationInstructions: ['Inscription en ligne depuis le site EduGHEF Conférences.'],
    trainers: ['Coordination EduGHEF'],
    pedagogicalManagers: ['Coordination EduGHEF'],
    accessibility: 'Accueil accessible sur demande selon les besoins identifiés.',
    handicapContact: 'edughef@ghef.fr',
    qualiopiScope: 'continuous_training',
    category: 'human_factors',
    subcategories: ['care_units'],
    documentAssignments: [
      {
        documentId: 'demo-flyer-retours-experience',
        stage: 'before_training',
        deliveryTimings: ['j_minus_15'],
        generatePdf: false,
        sendByEmail: false,
        displayOnTablet: false,
      },
    ],
    sessions: [
      {
        id: 'demo-soiree-retours-experience-2027-01-14',
        date: '2027-01-14',
        startTime: '19:00',
        endTime: '21:00',
        site: 'EduGHEF',
        room: 'Forum',
        seats: {
          ghef_medical: { total: 30, available: 30 },
          ghef_paramedical: { total: 40, available: 40 },
          external_medical: { total: 10, available: 10 },
          external_paramedical: { total: 10, available: 10 },
        },
      },
    ],
  },
];

function inferProgramSiteVariant(program: TrainingProgram): CatalogSiteVariant {
  if (isHistoricalCatalogSiteVariant(program.siteVariant)) {
    return normalizeCatalogSiteVariant(program.siteVariant);
  }

  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const slug = normalize(program.slug);
  const reference = normalize(program.reference ?? '');
  const location = normalize(program.location ?? '');
  const contactEmail = normalize(program.contactEmail ?? '');
  const registrationInstructions = normalize((program.registrationInstructions ?? []).join(' '));
  const sessionText = normalize(program.sessions.map((session) => `${session.site} ${session.room}`).join(' '));

  if (
    slug.includes('soiree') ||
    reference.startsWith('soiree') ||
    location.includes('edughef') ||
    contactEmail.includes('edughef@') ||
    registrationInstructions.includes('soiree') ||
    sessionText.includes('edughef')
  ) {
    return 'conferences';
  }

  return 'simghef';
}

export function applyVariantPrograms(programs: TrainingProgram[]): TrainingProgram[] {
  if (!isSoireesVariant()) {
    return programs.filter((program) => inferProgramSiteVariant(program) !== 'conferences');
  }

  const soireesPrograms = programs.filter((program) => inferProgramSiteVariant(program) === 'conferences');

  if (soireesPrograms.length > 0) {
    return soireesPrograms;
  }

  return DEMO_SOIREES;
}

export function applyVariantCatalogTemplates(templates: AdminTemplates): AdminTemplates {
  if (!isSoireesVariant()) {
    return templates;
  }

  const hasFlyerDocuments = templates.documents.some((document) => document.subcategory === 'flyer');
  if (hasFlyerDocuments) {
    return templates;
  }

  return {
    ...templates,
    documents: [...templates.documents, ...DEMO_FLYERS],
  };
}
