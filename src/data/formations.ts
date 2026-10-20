import {
  AdminTemplates,
  CheckInNonTechnicalCompetency,
  SeatMatrix,
  SiteEventSettings,
  SiteHomeSettings,
  SiteMediaSettings,
  SiteResultsSettings,
  TrainingProgram,
} from '../types';
import {
  defaultAdminTemplates as sharedDefaultAdminTemplates,
  defaultCheckInNonTechnicalCompetencies as sharedDefaultCheckInNonTechnicalCompetencies,
  defaultSiteEvent as sharedDefaultSiteEvent,
  defaultSiteHome as sharedDefaultSiteHome,
  defaultSiteMedia as sharedDefaultSiteMedia,
  defaultSiteResults as sharedDefaultSiteResults,
} from '../../server/api/defaultAdminTemplates.js';

function createSeats(
  ghefMedical: [number, number],
  ghefParamedical: [number, number],
  externalMedical: [number, number],
  externalParamedical: [number, number]
): SeatMatrix {
  return {
    ghef_medical: { total: ghefMedical[0], available: ghefMedical[1] },
    ghef_paramedical: { total: ghefParamedical[0], available: ghefParamedical[1] },
    external_medical: { total: externalMedical[0], available: externalMedical[1] },
    external_paramedical: { total: externalParamedical[0], available: externalParamedical[1] },
  };
}

const standardSeats = createSeats([4, 4], [7, 7], [1, 1], [1, 1]);

export const defaultCheckInNonTechnicalCompetencies: CheckInNonTechnicalCompetency[] =
  sharedDefaultCheckInNonTechnicalCompetencies;

export const defaultSiteMedia: SiteMediaSettings = sharedDefaultSiteMedia;

export const defaultSiteHome: SiteHomeSettings = sharedDefaultSiteHome;

export const defaultSiteResults: SiteResultsSettings = sharedDefaultSiteResults;

export const defaultSiteEvent: SiteEventSettings = sharedDefaultSiteEvent;

const HERO_IMAGES = {
  emergencyAdult:
    'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&q=80&w=1200',
  pediatrics:
    'https://images.unsplash.com/photo-1555252333-9f8e92e65df9?auto=format&fit=crop&q=80&w=1200',
  criticalCare:
    'https://images.unsplash.com/photo-1581594693702-fbdc51b2763b?auto=format&fit=crop&q=80&w=1200',
  imaging:
    'https://images.unsplash.com/photo-1583912267550-d44c1b007c6b?auto=format&fit=crop&q=80&w=1200',
  resuscitation:
    'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&q=80&w=1200',
  top:
    'https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&q=80&w=1200',
};

const emergencyPracticalDetails = {
  qualiopiScope: 'continuous_training' as const,
  reference: 'U-01',
  price: '450 EUR en centre SIMGHEF',
  inSituPricing: 'In situ : nous contacter',
  location: 'SIMGHEF (IFSI), 77700 Magny-le-Hongre',
  contactPhone: '0164184980',
  contactEmail: 'simghef@ghef.fr',
  participantMin: 6,
  participantMax: 13,
  registrationDeadline: 'Maximum 8 jours avant la date de formation',
  registrationInstructions: [
    'Paramédicaux et non soignants : auprès du service de la formation continue et de l’encadrement.',
    'Médicaux : auprès des affaires médicales et du chef de pôle.',
  ],
  trainers: ['Equipe de formateurs SIMGHEF'],
  pedagogicalManagers: ['Dr Ly Van Phach VONG', 'Damien GOUILLON'],
  accessibility:
    "Nos locaux sont accessibles aux personnes à mobilité réduite ; quelle que soit votre situation ou votre handicap, contactez le référent handicap pour une analyse de vos besoins.",
  handicapContact: 'Mme Hafida TAHRI - htahri@ghef.fr',
};

const topPracticalDetails = {
  qualiopiScope: 'initial_training_internal' as const,
  price: '725 EUR par candidat',
  inSituPricing: 'Intra-établissement : repas du midi, supports pédagogiques et pauses café inclus',
  location: 'En intra sur site ou dans une salle équipée',
  participantMin: 12,
  participantMax: 13,
  trainers: [
    'Praticien en Techniques d’Optimisation du Potentiel (méthode officielle Edith Perreault-Pierre)',
  ],
  pedagogicalManagers: ['SIMGHEF'],
  accessibility:
    "Formation adaptable selon le site d'accueil ; les besoins spécifiques seront étudiés avant la session.",
  handicapContact: 'Référent handicap à préciser selon le site accueillant la formation',
};

const seedProgramDefinitions: Array<Omit<TrainingProgram, 'isActive'>> = [
  {
    id: 'detresses-vitales-centre-medical-isole',
    slug: 'detresses-vitales-centre-medical-isole',
    title: "Prise en charge des détresses vitales de l'adulte en centre médical isolé",
    shortDescription:
      "Formation par simulation pour sécuriser les premières minutes d'une détresse vitale adulte en milieu médical isolé, en attente de renfort spécialisé.",
    heroImageUrl: HERO_IMAGES.emergencyAdult,
    ...emergencyPracticalDetails,
    publicTarget: [
      'Personnel soignant médical et paramédical',
      'Personnel non soignant exerçant en centre médical isolé',
    ],
    objectives: [
      "Détecter et identifier les situations d'urgence en milieu médical isolé.",
      "Utiliser un algorithme d'évaluation des situations d'urgence.",
      'Connaître les principales détresses vitales survenant en milieu médical isolé.',
      "Pratiquer les premiers gestes de soins en attente des renforts.",
      "Communiquer efficacement et transmettre un message d'alerte.",
      "S'entraîner au travail en équipe lors des situations d'urgence.",
    ],
    content: [
      "Prise en charge des détresses vitales de l'adulte.",
      'Méthode ABCDE appliquée aux situations critiques.',
      "Gestes de mise en sécurité du patient en attente d'un renfort.",
      "Communication en situation de crise et appel à l'aide.",
      "Elaboration de protocoles de soins d'urgence.",
    ],
    methodsAndTools: [
      'Simulation haute fidélité.',
      'Ateliers pratiques.',
      'Rappels de connaissances et des recommandations.',
      'Méthode ABCDE.',
      "Débriefing d'équipe.",
    ],
    evaluationMethods: [
      'Auto-évaluation par questionnaires pré et post-test.',
      'Evaluation de la formation et des formateurs par questionnaire à chaud en fin de session.',
    ],
    prerequisites: ['AFGSU.'],
    duration: '7 h (8h30-17h)',
    pricingNote: 'Session annulée si moins de 6 participants.',
    category: 'crisis',
    subcategories: ['care_units'],
    documentAssignments: [],
    sessions: [
      {
        id: 'detresses-vitales-centre-medical-isole-2026-06-11',
        date: '2026-06-11',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle immersive A',
        seats: standardSeats,
      },
      {
        id: 'detresses-vitales-centre-medical-isole-2026-10-08',
        date: '2026-10-08',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Plateau technique 1',
        seats: standardSeats,
      },
    ],
  },
  {
    id: 'situations-urgence-pediatrie-neonatologie',
    slug: 'situations-urgence-pediatrie-neonatologie',
    title: "Situations d'urgence en pédiatrie et néonatologie",
    shortDescription:
      "Formation immersive pour reconnaître une urgence pédiatrique ou néonatale, réaliser les premiers gestes et organiser la réponse d'équipe.",
    heroImageUrl: HERO_IMAGES.pediatrics,
    ...emergencyPracticalDetails,
    publicTarget: ['Personnel soignant exerçant en pédiatrie, médical et paramédical'],
    objectives: [
      "Reconnaître et identifier une situation d'urgence devant un nouveau-né ou un enfant.",
      'Identifier les particularités néonatologiques et pédiatriques en cas de détresse vitale.',
      'Pratiquer les premiers gestes de soins en situation de détresse vitale en pédiatrie.',
      "Communiquer efficacement avec l'ensemble des intervenants et avec la famille.",
      "Organiser et participer au travail en équipe lors des situations d'urgence.",
    ],
    content: [
      'Quicklook nouveau-né et enfant.',
      'Signes de détresse vitale en pédiatrie.',
      'Ventilation, massage cardiaque, voie intra-osseuse et gestion des voies aériennes.',
      "Transmission d'un message d'alerte en situation de crise.",
      'Travail en équipe pluridisciplinaire.',
    ],
    methodsAndTools: [
      'Simulation haute fidélité et haut réalisme.',
      'Ateliers pratiques et apports procéduraux.',
      'Rappels de connaissances et des recommandations.',
      "Débriefing individuel et d'équipe.",
    ],
    evaluationMethods: [
      'Auto-évaluation par questionnaires pré et post-test.',
      'Evaluation de la formation et des formateurs par questionnaire à chaud en fin de session.',
    ],
    prerequisites: ['Aucun prérequis formalisé dans la fiche source.'],
    duration: '7 h (8h30-17h)',
    pricingNote: 'Session annulée si moins de 6 participants.',
    category: 'crisis',
    subcategories: ['pediatrics_neonatology'],
    documentAssignments: [],
    sessions: [
      {
        id: 'situations-urgence-pediatrie-neonatologie-2026-07-02',
        date: '2026-07-02',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Nursery Lab',
        seats: standardSeats,
      },
      {
        id: 'situations-urgence-pediatrie-neonatologie-2026-11-19',
        date: '2026-11-19',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle naissance simulée',
        seats: standardSeats,
      },
    ],
  },
  {
    id: 'situations-urgence-soins-critiques',
    slug: 'situations-urgence-soins-critiques',
    title: "Situations d'urgence en milieu de soins critiques",
    shortDescription:
      "Formation par simulation centrée sur la reconnaissance des signes de gravité, le traitement des complications et la coordination en soins critiques.",
    heroImageUrl: HERO_IMAGES.criticalCare,
    ...emergencyPracticalDetails,
    publicTarget: ['Personnel soignant exerçant en milieu de soins critiques, médical et paramédical'],
    objectives: [
      'Reconnaître et identifier les signes de gravité en milieu spécialisé.',
      'Identifier les complications pouvant survenir chez les patients de soins critiques.',
      'Traiter les complications survenant en milieu de soins critiques.',
      'Appliquer les algorithmes de service et les recommandations des sociétés savantes.',
      "Communiquer efficacement avec l'ensemble des intervenants dans la prise en charge d'une détresse vitale.",
    ],
    content: [
      'Interprétation des paramètres de monitorage et de surveillance.',
      "Gestes assurant la survie d'un patient en soins critiques.",
      "Communication en situation de crise et sécurisation d'une transmission d'informations.",
      'Travail en équipe pluridisciplinaire.',
      'Ateliers pratiques : gestion des voies aériennes.',
    ],
    methodsAndTools: [
      'Rappels de connaissances et des recommandations.',
      'Mise en situation et simulation sur mannequin moyenne/haute fidélité.',
      "Débriefing d'équipe.",
      'Ateliers pratiques et apports procéduraux.',
      'Take home messages.',
    ],
    evaluationMethods: [
      'Auto-évaluation par questionnaires pré et post-test.',
      'Evaluation de la formation et des formateurs par questionnaire à chaud en fin de session.',
    ],
    prerequisites: ['Pré-test.'],
    duration: '7 h (8h30-17h)',
    pricingNote: 'Session annulée si moins de 6 participants.',
    category: 'crisis',
    subcategories: ['critical_care'],
    documentAssignments: [],
    sessions: [
      {
        id: 'situations-urgence-soins-critiques-2026-06-11',
        date: '2026-06-11',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Plateau technique 2',
        seats: standardSeats,
      },
      {
        id: 'situations-urgence-soins-critiques-2026-09-24',
        date: '2026-09-24',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle immersive B',
        seats: standardSeats,
      },
    ],
  },
  {
    id: 'situations-urgence-imagerie-medicale',
    slug: 'situations-urgence-imagerie-medicale',
    title: "Situations d'urgence en centre d'imageries médicales",
    shortDescription:
      "Formation destinée aux équipes d'imagerie médicale pour reconnaître les détresses vitales, mettre le patient en sécurité et coordonner l'appel à l'aide.",
    heroImageUrl: HERO_IMAGES.imaging,
    ...emergencyPracticalDetails,
    publicTarget: ["Personnel soignant exerçant en centre d'imageries médicales, médical et paramédical"],
    objectives: [
      "Reconnaître et identifier les principales détresses vitales en centre d'imageries médicales.",
      'Mettre en œuvre les premiers gestes de soins en situation de détresse vitale.',
      "Communiquer efficacement pour un appel à l'aide.",
      "Organiser le travail en équipe lors des situations d'urgence.",
    ],
    content: [
      "Situations à risque de détresse vitale en centre d'imageries médicales.",
      "Gestes de mise en sécurité d'un patient en centre d'imageries médicales.",
      "Transmission d'un message d'alerte en situation de crise.",
      'Travail en équipe pluridisciplinaire.',
    ],
    methodsAndTools: [
      'Mise en situation et simulation sur mannequin moyenne/haute fidélité.',
      'Ateliers pratiques et apports procéduraux.',
      'Rappels de connaissances et des recommandations.',
      "Débriefing d'équipe.",
      'Take home messages.',
    ],
    evaluationMethods: [
      'Auto-évaluation par questionnaires pré et post-test.',
      'Evaluation de la formation et des formateurs par questionnaire à chaud en fin de session.',
    ],
    prerequisites: ['Pré-test.'],
    duration: '7 h (8h30-17h)',
    pricingNote: 'Session annulée si moins de 6 participants.',
    category: 'crisis',
    subcategories: ['care_units'],
    documentAssignments: [],
    sessions: [
      {
        id: 'situations-urgence-imagerie-medicale-2026-08-27',
        date: '2026-08-27',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle immersive A',
        seats: standardSeats,
      },
      {
        id: 'situations-urgence-imagerie-medicale-2026-12-10',
        date: '2026-12-10',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Plateau technique 1',
        seats: standardSeats,
      },
    ],
  },
  {
    id: 'competence-reanimation-cardio-pulmonaire-crac',
    slug: 'competence-reanimation-cardio-pulmonaire-crac',
    title: "Compétence en réanimation de l'arrêt cardio-respiratoire (C.R.A.C.)",
    shortDescription:
      "Formation par simulation pour apprendre et consolider les gestes qui sauvent face à un arrêt cardio-respiratoire, seul ou en équipe.",
    heroImageUrl: HERO_IMAGES.resuscitation,
    ...emergencyPracticalDetails,
    publicTarget: [
      'Personnel soignant médical et paramédical',
      'Personnel non soignant exerçant en établissement médico-social',
    ],
    objectives: [
      "Respecter les dernières recommandations sur la prise en charge de l'arrêt cardio-respiratoire.",
      "Participer à la prise en charge en équipe de l'arrêt cardio-respiratoire en milieu hospitalier.",
      'Pratiquer la réanimation cardio-pulmonaire de base et spécialisée en sauveteur isolé et en équipe.',
    ],
    content: [
      "Reconnaissance des signes cliniques et paracliniques de l'arrêt cardio-respiratoire.",
      'Techniques de communication et transmissions sécurisées des informations.',
      "Gestes d'urgence spécifiques à la prise en charge de l'arrêt cardio-respiratoire.",
      'Réanimation basique et avancée.',
      "Mises en pratique des situations d'urgence en équipe pluridisciplinaire.",
    ],
    methodsAndTools: [
      "Retour d'expérience.",
      'Mise en situation sur mannequin moyenne/haute fidélité.',
      'Retransmission audio-vidéo des mises en situation.',
      "Débriefing d'équipe.",
      'Ateliers pratiques et apports procéduraux.',
      'Take home messages.',
    ],
    evaluationMethods: [
      'Auto-évaluation par questionnaires pré et post-test.',
      'Evaluation de la formation et des formateurs par questionnaire à chaud en fin de session.',
    ],
    prerequisites: ['AFGSU.'],
    duration: '7 h (8h30-17h)',
    pricingNote: 'Session annulée si moins de 6 participants.',
    category: 'crisis',
    subcategories: ['critical_care'],
    documentAssignments: [],
    sessions: [
      {
        id: 'competence-reanimation-cardio-pulmonaire-crac-2026-09-10',
        date: '2026-09-10',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Plateau technique 1',
        seats: standardSeats,
      },
      {
        id: 'competence-reanimation-cardio-pulmonaire-crac-2027-01-22',
        date: '2027-01-22',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle immersive B',
        seats: standardSeats,
      },
    ],
  },
  {
    id: 'detresses-vitales-adulte',
    slug: 'detresses-vitales-adulte',
    title: "Prise en charge des détresses vitales de l'adulte",
    shortDescription:
      "Formation par simulation centrée sur les premières mesures de sécurisation d'un patient adulte en détresse vitale et la coordination d'équipe.",
    heroImageUrl: HERO_IMAGES.emergencyAdult,
    ...emergencyPracticalDetails,
    publicTarget: [
      'Personnel soignant médical et paramédical',
      'Personnel non soignant pouvant être confronté à une détresse vitale adulte',
    ],
    objectives: [
      'Reconnaître et identifier les signes compatibles avec une détresse vitale.',
      'Déterminer et mettre en œuvre les premières mesures pour sécuriser un patient en détresse vitale.',
      "Organiser et participer à la prise en charge d'une détresse vitale de l'adulte.",
      "Communiquer efficacement avec l'ensemble des intervenants dans la prise en charge d'une détresse vitale.",
    ],
    content: [
      "Reconnaissance des signes cliniques et paracliniques d'une détresse vitale nécessitant un appel à l'aide.",
      'Techniques de communication et transmissions sécurisées des informations.',
      "Gestes d'urgence assurant la survie d'un patient en détresse vitale.",
      "Mises en pratique des situations d'urgence en équipe pluridisciplinaire.",
    ],
    methodsAndTools: [
      "Retour d'expérience.",
      'Mise en situation sur mannequin moyenne/haute fidélité.',
      'Retransmission audio-vidéo des mises en situation.',
      "Débriefing d'équipe.",
      'Ateliers pratiques et apports procéduraux.',
      'Take home messages.',
    ],
    evaluationMethods: [
      'Auto-évaluation par questionnaires pré et post-test.',
      'Evaluation de la formation et des formateurs par questionnaire à chaud en fin de session.',
    ],
    prerequisites: ['AFGSU.'],
    duration: '7 h (8h30-17h)',
    pricingNote: 'Session annulée si moins de 6 participants.',
    category: 'crisis',
    subcategories: ['critical_care'],
    documentAssignments: [],
    sessions: [
      {
        id: 'detresses-vitales-adulte-2026-10-29',
        date: '2026-10-29',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle immersive A',
        seats: standardSeats,
      },
      {
        id: 'detresses-vitales-adulte-2027-02-12',
        date: '2027-02-12',
        startTime: '08:30',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Plateau technique 2',
        seats: standardSeats,
      },
    ],
  },
  {
    id: 'formation-initiale-techniques-optimisation-potentiel-top',
    slug: 'formation-initiale-techniques-optimisation-potentiel-top',
    title: "Techniques d'Optimisation du Potentiel (T.O.P.)",
    shortDescription:
      'Formation initiale TOP dédiée à la gestion du stress, à la récupération et à la performance en milieu hospitalier.',
    heroImageUrl: HERO_IMAGES.top,
    ...topPracticalDetails,
    publicTarget: [
      'Professionnels de santé exposés au stress : infirmiers, aides-soignants, cadres, médecins.',
      'Personnel administratif, équipes projet et collaborateurs confrontés au travail posté ou aux situations critiques.',
    ],
    objectives: [
      'Identifier ses réactions face au stress et à la fatigue.',
      'Mettre en œuvre des techniques simples de régulation physiologique et cognitive.',
      "Adapter son niveau d'activation selon la situation : calme, récupération ou dynamisation.",
      "Utiliser l'imagerie mentale pour se préparer à des situations complexes.",
      'Préserver son énergie au quotidien pour maintenir sa performance et sa qualité relationnelle.',
    ],
    content: [
      'Comprendre le fonctionnement du corps et du cerveau face au stress.',
      'Activation, régulation et récupération : impacts sur vigilance, concentration et décision.',
      'Techniques respiratoires calmantes, dynamisantes et équilibrantes.',
      'Recentrage express et gestion émotionnelle en temps réel.',
      'Imagerie mentale, anticipation positive, micro-siestes et récupération active.',
      "Mise en situation hospitalière et construction d'un plan d'action personnel.",
    ],
    methodsAndTools: [
      'Approche expérientielle et ludo-pédagogique.',
      'Alternance entre apports neuroscientifiques et mises en pratique immédiates.',
      'Exercices guidés : respiration, relaxation, activation, imagerie mentale et recentrage.',
      "Retours d'expérience et ancrage des acquis via un plan d'action individuel.",
      'Supports pédagogiques, fiches exercices et ressources audio pour l’entraînement post-formation.',
    ],
    evaluationMethods: [
      'Auto-évaluation des compétences en début et fin de formation.',
      'Observation en situation pratique.',
      'Questionnaire de satisfaction.',
      "Evaluation différée à 3 mois pour mesurer l'intégration des techniques.",
    ],
    prerequisites: [
      'Aucun prérequis technique ou théorique.',
      'Etre volontaire pour expérimenter des techniques actives de préparation mentale et physique.',
    ],
    duration: 'Formation initiale : 2 jours puis 1 jour ; modules courts possibles de 1 à 3 h',
    pricingNote: 'Supports pédagogiques, fiches d’exercices et ressources audio fournis.',
    category: 'human_factors',
    subcategories: ['care_units'],
    documentAssignments: [],
    sessions: [
      {
        id: 'formation-initiale-top-2026-09-17',
        date: '2026-09-17',
        startTime: '09:00',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle de briefing 2',
        seats: createSeats([4, 4], [8, 8], [1, 1], [0, 0]),
      },
      {
        id: 'formation-initiale-top-2026-09-18',
        date: '2026-09-18',
        startTime: '09:00',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle de briefing 2',
        seats: createSeats([4, 4], [8, 8], [1, 1], [0, 0]),
      },
      {
        id: 'formation-initiale-top-2026-12-04',
        date: '2026-12-04',
        startTime: '09:00',
        endTime: '17:00',
        site: 'Centre de simulation SIMGHEF',
        room: 'Salle projet',
        seats: createSeats([4, 4], [8, 8], [1, 1], [0, 0]),
      },
    ],
  },
];

export const seedPrograms: TrainingProgram[] = seedProgramDefinitions.map((program) => ({
  ...program,
  isActive: true,
}));

export const defaultAdminTemplates: AdminTemplates = sharedDefaultAdminTemplates;
