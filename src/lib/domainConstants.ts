export const DOCUMENT_CATEGORIES = new Set([
  'participant_information',
  'pedagogical_support',
  'image_rights',
  'remote_evaluation',
  'questionnaire_link',
] as const);

export const DOCUMENT_SUBCATEGORIES = new Set([
  'teaching_booklet',
  'take_home_messages',
  'fiap_start',
  'fiap_end',
  'additional_pedagogical_support',
  'pre_test',
  'post_test',
  'satisfaction',
  'remote_evaluation',
  'participant_convocation',
  'flyer',
  'certificates',
  'day_of_candidate_forms',
  'additional_administrative_support',
] as const);

export const QUALIOPI_CRITERION_IDS = new Set([
  'criterion_1',
  'criterion_2',
  'criterion_3',
  'criterion_4',
  'criterion_5',
  'criterion_6',
  'criterion_7',
] as const);

export const QUALIOPI_EVIDENCE_STATUSES = new Set([
  'missing',
  'in_progress',
  'ready',
  'to_review',
] as const);

export const QUALIOPI_AUDIT_WORKFLOW_STATUSES = new Set([
  'draft',
  'to_verify',
  'validated',
  'archived',
] as const);
