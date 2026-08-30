import { QualiopiCriterion, QualiopiEvidenceItem, QualiopiIndicator, QualiopiScope } from '../types';

const BASE_CREATED_AT = '2026-04-22T00:00:00.000Z';

export const QUALIOPI_CRITERIA: QualiopiCriterion[] = [
  {
    id: 'criterion_1',
    number: 1,
    shortTitle: 'Information du public',
    title: 'Information du public sur les prestations, les délais d’accès et les résultats obtenus',
  },
  {
    id: 'criterion_2',
    number: 2,
    shortTitle: 'Objectifs et adaptation',
    title: 'Identification des objectifs des prestations et adaptation aux publics bénéficiaires',
  },
  {
    id: 'criterion_3',
    number: 3,
    shortTitle: 'Accueil et suivi',
    title: 'Adaptation de l’accueil, de l’accompagnement, du suivi et de l’évaluation aux publics bénéficiaires',
  },
  {
    id: 'criterion_4',
    number: 4,
    shortTitle: 'Moyens mobilisés',
    title: 'Adéquation des moyens pédagogiques, techniques et d’encadrement aux prestations',
  },
  {
    id: 'criterion_5',
    number: 5,
    shortTitle: 'Compétences équipe',
    title: 'Qualification et développement des compétences des personnels chargés des prestations',
  },
  {
    id: 'criterion_6',
    number: 6,
    shortTitle: 'Environnement professionnel',
    title: 'Inscription et investissement du prestataire dans son environnement professionnel',
  },
  {
    id: 'criterion_7',
    number: 7,
    shortTitle: 'Appréciations et réclamations',
    title: 'Recueil et prise en compte des appréciations et réclamations des parties prenantes',
  },
];

export const QUALIOPI_SCOPE_OPTIONS: Array<{ value: QualiopiScope; label: string }> = [
  { value: 'continuous_training', label: 'Action de formation - formation continue' },
  { value: 'initial_training_internal', label: 'Formation initiale suivie en qualité interne' },
  { value: 'certifying_training', label: 'Formation certifiante' },
  { value: 'out_of_scope', label: 'Hors périmètre Qualiopi' },
];

export const QUALIOPI_INDICATORS: QualiopiIndicator[] = [
  {
    id: 'indicator_1',
    criterionId: 'criterion_1',
    number: 1,
    title: 'Information accessible, détaillée et vérifiable sur les prestations',
    applicability: 'common',
  },
  {
    id: 'indicator_2',
    criterionId: 'criterion_1',
    number: 2,
    title: 'Diffusion d’indicateurs de résultats adaptés',
    applicability: 'common',
  },
  {
    id: 'indicator_3',
    criterionId: 'criterion_1',
    number: 3,
    title: 'Information sur les certifications, passerelles et débouchés',
    applicability: 'certifying_only',
  },
  {
    id: 'indicator_4',
    criterionId: 'criterion_2',
    number: 4,
    title: 'Analyse du besoin du bénéficiaire',
    applicability: 'common',
  },
  {
    id: 'indicator_5',
    criterionId: 'criterion_2',
    number: 5,
    title: 'Objectifs opérationnels et évaluables',
    applicability: 'common',
  },
  {
    id: 'indicator_6',
    criterionId: 'criterion_2',
    number: 6,
    title: 'Adaptation des contenus, méthodes et modalités',
    applicability: 'common',
  },
  {
    id: 'indicator_7',
    criterionId: 'criterion_2',
    number: 7,
    title: 'Adéquation du contenu aux exigences de la certification visée',
    applicability: 'certifying_only',
  },
  {
    id: 'indicator_8',
    criterionId: 'criterion_2',
    number: 8,
    title: 'Positionnement et évaluation des acquis à l’entrée',
    applicability: 'common',
  },
  {
    id: 'indicator_9',
    criterionId: 'criterion_3',
    number: 9,
    title: 'Information sur les conditions de déroulement',
    applicability: 'common',
  },
  {
    id: 'indicator_10',
    criterionId: 'criterion_3',
    number: 10,
    title: 'Adaptation de la prestation, de l’accompagnement et du suivi',
    applicability: 'common',
  },
  {
    id: 'indicator_11',
    criterionId: 'criterion_3',
    number: 11,
    title: 'Évaluation de l’atteinte des objectifs',
    applicability: 'common',
  },
  {
    id: 'indicator_12',
    criterionId: 'criterion_3',
    number: 12,
    title: 'Engagement des bénéficiaires et prévention des ruptures de parcours',
    applicability: 'common',
  },
  {
    id: 'indicator_16',
    criterionId: 'criterion_3',
    number: 16,
    title: 'Présentation des bénéficiaires à la certification visée',
    applicability: 'certifying_only',
  },
  {
    id: 'indicator_17',
    criterionId: 'criterion_4',
    number: 17,
    title: 'Moyens humains, techniques et environnement approprié',
    applicability: 'common',
  },
  {
    id: 'indicator_18',
    criterionId: 'criterion_4',
    number: 18,
    title: 'Mobilisation et coordination des intervenants',
    applicability: 'common',
  },
  {
    id: 'indicator_19',
    criterionId: 'criterion_4',
    number: 19,
    title: 'Ressources pédagogiques mises à disposition du bénéficiaire',
    applicability: 'common',
  },
  {
    id: 'indicator_21',
    criterionId: 'criterion_5',
    number: 21,
    title: 'Détermination, mobilisation et évaluation des compétences des intervenants',
    applicability: 'common',
  },
  {
    id: 'indicator_22',
    criterionId: 'criterion_5',
    number: 22,
    title: 'Entretien et développement des compétences des salariés',
    applicability: 'common',
  },
  {
    id: 'indicator_23',
    criterionId: 'criterion_6',
    number: 23,
    title: 'Veille légale et réglementaire',
    applicability: 'common',
  },
  {
    id: 'indicator_24',
    criterionId: 'criterion_6',
    number: 24,
    title: 'Veille sur les compétences, métiers et emplois',
    applicability: 'common',
  },
  {
    id: 'indicator_25',
    criterionId: 'criterion_6',
    number: 25,
    title: 'Veille sur les innovations pédagogiques et technologiques',
    applicability: 'common',
  },
  {
    id: 'indicator_26',
    criterionId: 'criterion_6',
    number: 26,
    title: 'Accueil, accompagnement et orientation des publics en situation de handicap',
    applicability: 'common',
  },
  {
    id: 'indicator_27',
    criterionId: 'criterion_6',
    number: 27,
    title: 'Pilotage de la sous-traitance ou du portage salarial',
    applicability: 'common',
  },
  {
    id: 'indicator_30',
    criterionId: 'criterion_7',
    number: 30,
    title: 'Recueil des appréciations des parties prenantes',
    applicability: 'common',
  },
  {
    id: 'indicator_31',
    criterionId: 'criterion_7',
    number: 31,
    title: 'Traitement des difficultés, réclamations et aléas',
    applicability: 'common',
  },
  {
    id: 'indicator_32',
    criterionId: 'criterion_7',
    number: 32,
    title: 'Mesures d’amélioration à partir des appréciations et réclamations',
    applicability: 'common',
  },
];

export const QUALIOPI_INDICATORS_BY_CRITERION: Record<string, QualiopiIndicator[]> = QUALIOPI_CRITERIA.reduce(
  (accumulator, criterion) => {
    accumulator[criterion.id] = QUALIOPI_INDICATORS.filter((indicator) => indicator.criterionId === criterion.id);
    return accumulator;
  },
  {} as Record<string, QualiopiIndicator[]>
);

export function getDefaultQualiopiIndicatorId(criterionId: string) {
  return QUALIOPI_INDICATORS_BY_CRITERION[criterionId]?.[0]?.id ?? '';
}

export const defaultQualiopiEvidenceItems: QualiopiEvidenceItem[] = [
  {
    id: 'q1-fiches-publiques',
    criterionId: 'criterion_1',
    indicatorId: 'indicator_1',
    title: 'Fiches formation publiées et vérifiables',
    expectedEvidence:
      'Chaque fiche doit exposer objectifs, durée, prérequis, tarifs, délais d’accès, contacts, méthodes, évaluation et accessibilité handicap.',
    owner: 'SIMGHEF',
    ownerEmail: '',
    dueDate: '',
    status: 'in_progress',
    auditWorkflowStatus: 'to_verify',
    auditCampaign: '2026',
    relatedProgramId: '',
    relatedDocumentTitle: 'Catalogue public et fiches détaillées du site',
    reminderNote:
      'À contrôler à chaque création de fiche : les champs structurés du back-office doivent rester complets.',
    internalNote: '',
    attachmentItems: [],
    createdAt: BASE_CREATED_AT,
    updatedAt: BASE_CREATED_AT,
  },
  {
    id: 'q2-analyse-besoin',
    criterionId: 'criterion_2',
    indicatorId: 'indicator_4',
    title: 'Analyse du besoin avant inscription ou convention',
    expectedEvidence:
      'Trace de la demande, public visé, contexte du service, objectifs opérationnels et adaptations éventuelles.',
    owner: 'Responsable pédagogique',
    ownerEmail: '',
    dueDate: '',
    status: 'missing',
    auditWorkflowStatus: 'draft',
    auditCampaign: '2026',
    relatedProgramId: '',
    relatedDocumentTitle: 'Formulaire de recueil du besoin à créer',
    reminderNote:
      'Prévoir une trame simple pour les formations intra et les demandes spécifiques de service.',
    internalNote: '',
    attachmentItems: [],
    createdAt: BASE_CREATED_AT,
    updatedAt: BASE_CREATED_AT,
  },
  {
    id: 'q3-suivi-beneficiaires',
    criterionId: 'criterion_3',
    indicatorId: 'indicator_11',
    title: 'Suivi des participants et évaluations',
    expectedEvidence:
      'Émargement, pré-test, post-test, satisfaction à chaud et suivi des demandes d’adaptation.',
    owner: 'Secrétariat / formateurs',
    ownerEmail: '',
    dueDate: '',
    status: 'in_progress',
    auditWorkflowStatus: 'to_verify',
    auditCampaign: '2026',
    relatedProgramId: '',
    relatedDocumentTitle: 'Parcours tablette Jour J et exports pédagogiques',
    reminderNote:
      'La future tablette Jour J constituera une source importante de preuves horodatées.',
    internalNote: '',
    attachmentItems: [],
    createdAt: BASE_CREATED_AT,
    updatedAt: BASE_CREATED_AT,
  },
  {
    id: 'q4-moyens-simulation',
    criterionId: 'criterion_4',
    indicatorId: 'indicator_17',
    title: 'Moyens pédagogiques et techniques',
    expectedEvidence:
      'Liste des salles, mannequins, équipements, supports, modalités de simulation et règles de maintenance.',
    owner: 'SIMGHEF',
    ownerEmail: '',
    dueDate: '',
    status: 'missing',
    auditWorkflowStatus: 'draft',
    auditCampaign: '2026',
    relatedProgramId: '',
    relatedDocumentTitle: 'Inventaire plateau technique à constituer',
    reminderNote:
      'Associer les preuves aux formations : matériel mobilisé, salle, formateurs et supports.',
    internalNote: '',
    attachmentItems: [],
    createdAt: BASE_CREATED_AT,
    updatedAt: BASE_CREATED_AT,
  },
  {
    id: 'q5-competences-formateurs',
    criterionId: 'criterion_5',
    indicatorId: 'indicator_21',
    title: 'Compétences et maintien en compétence des formateurs',
    expectedEvidence:
      'CV, diplômes, attestations, formations de formateurs, journées pédagogiques et veille professionnelle.',
    owner: 'Responsable pédagogique',
    ownerEmail: '',
    dueDate: '',
    status: 'missing',
    auditWorkflowStatus: 'draft',
    auditCampaign: '2026',
    relatedProgramId: '',
    relatedDocumentTitle: 'Dossier formateurs à créer',
    reminderNote:
      'Un rappel annuel sera utile pour mettre à jour CV et justificatifs de formation.',
    internalNote: '',
    attachmentItems: [],
    createdAt: BASE_CREATED_AT,
    updatedAt: BASE_CREATED_AT,
  },
  {
    id: 'q6-veille-reseau',
    criterionId: 'criterion_6',
    indicatorId: 'indicator_23',
    title: 'Veille et environnement professionnel',
    expectedEvidence:
      'Veille réglementaire, pédagogique, handicap, simulation en santé, partenariats et participation à réseaux.',
    owner: 'SIMGHEF',
    ownerEmail: '',
    dueDate: '',
    status: 'missing',
    auditWorkflowStatus: 'draft',
    auditCampaign: '2026',
    relatedProgramId: '',
    relatedDocumentTitle: 'Registre de veille à créer',
    reminderNote:
      'Prévoir un registre daté avec source, synthèse et impact éventuel sur les formations.',
    internalNote: '',
    attachmentItems: [],
    createdAt: BASE_CREATED_AT,
    updatedAt: BASE_CREATED_AT,
  },
  {
    id: 'q7-reclamations-amelioration',
    criterionId: 'criterion_7',
    indicatorId: 'indicator_32',
    title: 'Satisfaction, réclamations et amélioration continue',
    expectedEvidence:
      'Questionnaires de satisfaction, analyse des retours, réclamations, décisions d’amélioration et suivi des actions.',
    owner: 'SIMGHEF',
    ownerEmail: '',
    dueDate: '',
    status: 'in_progress',
    auditWorkflowStatus: 'to_verify',
    auditCampaign: '2026',
    relatedProgramId: '',
    relatedDocumentTitle: 'Questionnaires de satisfaction et tableau d’actions',
    reminderNote:
      'À relier aux questionnaires intégrés du parcours candidat et aux exports qualité associés.',
    internalNote: '',
    attachmentItems: [],
    createdAt: BASE_CREATED_AT,
    updatedAt: BASE_CREATED_AT,
  },
];

export const QUALIOPI_EVIDENCE_PRESET_TEMPLATES = [
  {
    id: 'preset-reglement-interieur',
    criterionId: 'criterion_1',
    indicatorId: 'indicator_1',
    title: 'Règlement intérieur et conditions d’accès',
    expectedEvidence:
      'Version en vigueur du règlement intérieur, modalités d’accès, contacts et règles de fonctionnement communiquées aux participants.',
    owner: 'Secrétariat',
    reminderNote: 'Vérifier la version datée et la cohérence avec les informations publiées sur le site.',
  },
  {
    id: 'preset-procedure-handicap',
    criterionId: 'criterion_6',
    indicatorId: 'indicator_26',
    title: 'Procédure handicap et adaptation des parcours',
    expectedEvidence:
      'Procédure interne décrivant le recueil des besoins, l’identification du référent handicap et les adaptations mobilisables.',
    owner: 'Référent handicap',
    reminderNote: 'Ajouter si possible une pièce jointe PDF et un exemple récent d’adaptation de parcours.',
  },
  {
    id: 'preset-dossier-formateurs',
    criterionId: 'criterion_5',
    indicatorId: 'indicator_21',
    title: 'Dossier de compétences des formateurs',
    expectedEvidence:
      'CV, diplômes, attestations, expériences de simulation en santé, entretiens pédagogiques et mises à jour annuelles.',
    owner: 'Responsable pédagogique',
    reminderNote: 'Prévoir une revue annuelle par campagne audit.',
  },
  {
    id: 'preset-veille-reglementaire',
    criterionId: 'criterion_6',
    indicatorId: 'indicator_23',
    title: 'Registre de veille réglementaire',
    expectedEvidence:
      'Tableau daté des veilles, source consultée, synthèse, impact éventuel sur l’offre de formation et décision associée.',
    owner: 'Référent qualité',
    reminderNote: 'Actualiser le registre au minimum à chaque trimestre.',
  },
  {
    id: 'preset-reclamations',
    criterionId: 'criterion_7',
    indicatorId: 'indicator_31',
    title: 'Procédure de traitement des réclamations',
    expectedEvidence:
      'Procédure de recueil, qualification, traitement et clôture des réclamations avec responsable identifié et traçabilité.',
    owner: 'Référent qualité',
    reminderNote: 'Relier la procédure à un journal de suivi ou à un exemple anonymisé.',
  },
  {
    id: 'preset-indicateurs-resultats',
    criterionId: 'criterion_1',
    indicatorId: 'indicator_2',
    title: 'Tableau des indicateurs de résultats publiés',
    expectedEvidence:
      'Tableau des volumes formés, satisfaction, présence, évaluations et période de référence, prêt à publication ou à présentation audit.',
    owner: 'Référent qualité',
    reminderNote: 'Exporter le tableau par campagne annuelle et dater la version retenue.',
  },
] as const;
