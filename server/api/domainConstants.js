const buildSet = (values) => new Set(values);

export const DOCUMENT_CATEGORIES = buildSet([
  'participant_information',
  'pedagogical_support',
  'image_rights',
  'remote_evaluation',
  'questionnaire_link',
]);

export const DOCUMENT_FAMILIES = buildSet(['pedagogical', 'administrative']);

export const DOCUMENT_SUBCATEGORIES = buildSet([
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
  'certificates',
  'day_of_candidate_forms',
  'additional_administrative_support',
]);

export const QUESTIONNAIRE_STAGES = buildSet(['pre_test', 'post_test', 'satisfaction', 'follow_up']);
export const DOCUMENT_SYSTEM_KINDS = buildSet(['standard', 'attendance_certificate', 'attendance_sheet']);
export const DOCUMENT_SOURCE_KINDS = buildSet(['static_pdf', 'fillable_pdf', 'tablet_candidate_pdf']);
export const DOCUMENT_LIFECYCLE_STAGES = buildSet(['before_training', 'day_of_training', 'after_training']);
export const DOCUMENT_OUTPUT_ACTIONS = buildSet(['generate_pdf', 'export_pdf', 'send_email', 'archive']);
export const TRAINING_CATEGORIES = buildSet(['crisis', 'human_factors', 'procedures', 'regulatory']);
export const QUALIOPI_SCOPES = buildSet([
  'out_of_scope',
  'continuous_training',
  'initial_training_internal',
  'certifying_training',
  'apprenticeship_cfa',
]);
export const QUALIOPI_CRITERION_IDS = buildSet([
  'criterion_1',
  'criterion_2',
  'criterion_3',
  'criterion_4',
  'criterion_5',
  'criterion_6',
  'criterion_7',
]);
export const QUALIOPI_INDICATOR_IDS = buildSet([
  'indicator_1',
  'indicator_2',
  'indicator_3',
  'indicator_4',
  'indicator_5',
  'indicator_6',
  'indicator_7',
  'indicator_8',
  'indicator_9',
  'indicator_10',
  'indicator_11',
  'indicator_12',
  'indicator_16',
  'indicator_17',
  'indicator_18',
  'indicator_19',
  'indicator_21',
  'indicator_22',
  'indicator_23',
  'indicator_24',
  'indicator_25',
  'indicator_26',
  'indicator_27',
  'indicator_30',
  'indicator_31',
  'indicator_32',
]);
export const QUALIOPI_EVIDENCE_STATUSES = buildSet(['missing', 'in_progress', 'ready', 'to_review']);
export const QUALIOPI_AUDIT_WORKFLOW_STATUSES = buildSet(['draft', 'to_verify', 'validated', 'archived']);
export const QUALIOPI_EVIDENCE_SOURCE_KINDS = buildSet(['manual', 'automatic']);
export const TRAINING_SUBCATEGORIES = buildSet([
  'obstetrics',
  'pediatrics_neonatology',
  'critical_care',
  'psychiatry',
  'care_units',
]);
export const DOCUMENT_DELIVERY_TIMINGS = buildSet([
  'on_registration',
  'one_month_before',
  'j_minus_15',
  'j_minus_7',
  'j_minus_3',
  'j_plus_30',
  'j_plus_90',
]);
export const ACTIVITY_LOG_ACTOR_ROLES = buildSet(['admin', 'secretary', 'user', 'system']);
export const SESSION_GENERATED_DOCUMENT_KINDS = buildSet([
  'trainer_mission_order',
  'session_attendance_sheet',
  'candidate_bundle',
  'attendance_certificate',
]);
export const SESSION_GENERATED_DOCUMENT_STATUSES = buildSet([
  'pending',
  'generated',
  'queued',
  'sent',
  'missing',
  'failed',
  'archived',
]);
