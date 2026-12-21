// Server-side permissions; navigation visibility never grants access.
export function requiredAdminSection(req) {
  const path = String(req.originalUrl || req.path || '').split('?')[0].replace(/^\/api(?=\/)/, '');
  if (/^\/formations(?:\/|$)/.test(path)) return 'formations';
  if (/^\/registrations(?:\/|$)/.test(path)) return 'inscriptions';
  if (/^\/document-deliveries(?:\/|$)|^\/uploads(?:\/|$)/.test(path)) return 'documents';
  if (/^\/check-in/.test(path)) return 'presences';
  if (/^\/admin\/(?:user|account|access-profile)/.test(path)) return 'users';
  if (/^\/admin\/(?:qualiopi|candidate-improvement)/.test(path)) return 'qualiopi';
  if (/^\/admin\/program-questionnaire/.test(path)) return 'formations';
  if (/^\/admin\/trainer-development/.test(path)) return 'users';
  if (/^\/admin\/trainer-mission-orders/.test(path)) return 'documents';
  if (/^\/admin\/(?:session-generated-document|generated-document-preview|upload|template-document|template-source)/.test(path)) return 'documents';
  if (/^\/admin\/ai-insights/.test(path)) return 'dashboard';
  if (/^\/admin\/(?:mail-job|follow-up-campaign)/.test(path)) return 'inscriptions';
  if (/^\/admin\/activity-log/.test(path)) return 'dashboard';
  if (/^\/admin\/templates/.test(path)) return req.method === 'GET' ? null : 'content';
  return /^\/admin\//.test(path) ? 'settings' : null;
}
export function hasAdminRequestPermission(session, req) {
  const section = requiredAdminSection(req);
  return !section || (Array.isArray(session?.permissions?.sections) && session.permissions.sections.includes(section));
}
