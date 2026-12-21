import crypto from 'node:crypto';

function reject(statusCode, errorCode) {
  return Object.assign(new Error(errorCode), { statusCode, errorCode });
}

// Only the server assigns account ownership, timestamps and workflow state.
export function prepareRegistration(input, { user, admin, program }) {
  if (!program || program.is_active === false) throw reject(404, 'formation_not_found');
  const guest = !user && !admin;
  if (guest && program.site_variant !== 'conferences') throw reject(401, 'authentication_required');
  const profile = admin ? input.profile : user?.account?.professionalProfile ?? input.profile;
  if (!profile || !['ghef', 'external'].includes(profile.organization)
      || !['medical', 'paramedical'].includes(profile.discipline)) throw reject(400, 'profile_invalid');
  const participants = input.participants;
  if (!Array.isArray(participants) || participants.length < 1 || participants.length > 100
      || participants.some((p) => !p || typeof p.firstName !== 'string' || !p.firstName.trim()
        || typeof p.lastName !== 'string' || !p.lastName.trim())) throw reject(400, 'participants_invalid');
  const names = new Set(); const emails = new Set();
  for (const participant of participants) {
    const name = `${participant.firstName.trim()} ${participant.lastName.trim()}`.toLocaleLowerCase('fr');
    const email = String(participant.email || '').trim().toLowerCase();
    if (names.has(name) || (email && emails.has(email))) throw reject(409, 'duplicate_participant_in_session');
    names.add(name); if (email) emails.add(email);
  }
  if (!admin && !(profile.discipline === 'paramedical' && profile.isManager) && participants.length !== 1) {
    throw reject(403, 'group_registration_not_allowed');
  }
  const managerApproval = profile.organization === 'ghef' && profile.discipline === 'paramedical' && !profile.isManager;
  if (managerApproval && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.managerEmail || '')) {
    throw reject(400, 'manager_email_required');
  }
  const medicalAcknowledgement = profile.organization === 'ghef' && profile.discipline === 'medical';
  if (medicalAcknowledgement && input.headValidationConfirmed !== true) throw reject(400, 'medical_acknowledgement_required');
  if (medicalAcknowledgement && (![input.serviceHeadEmail, input.poleHeadEmail].every((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')))) {
    throw reject(400, 'medical_head_emails_required');
  }
  const requesterEmail = admin ? input.requesterEmail : user?.session?.email ?? input.requesterEmail;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requesterEmail || '')) throw reject(400, 'email_invalid');
  return {
    id: typeof input.id === 'string' && input.id.length <= 200 ? input.id : crypto.randomUUID(),
    programId: program.id, sessionId: input.sessionId, submittedAt: new Date().toISOString(),
    requesterUserId: user?.session?.userId,
    requesterName: admin ? input.requesterName : user?.session?.fullName ?? input.requesterName,
    requesterEmail, requesterPhone: input.requesterPhone || '', requesterService: input.requesterService || '',
    requesterSite: input.requesterSite || '', profile: { ...profile },
    managerName: input.managerName || '', managerEmail: input.managerEmail || '',
    serviceHeadEmail: medicalAcknowledgement ? String(input.serviceHeadEmail || '').trim() : '',
    poleHeadEmail: medicalAcknowledgement ? String(input.poleHeadEmail || '').trim() : '',
    headValidationConfirmed: medicalAcknowledgement && input.headValidationConfirmed === true,
    participants: participants.map(({ firstName, lastName, email, role, site, service }) => ({
      firstName: firstName.trim(), lastName: lastName.trim(), email: email || '', role: role || '', site: site || '', service: service || '',
    })),
    workflowStatus: managerApproval ? 'pending_manager_approval' : 'confirmed',
  };
}

export function canRequestCancellation(registration, user, admin) {
  return Boolean(admin || (user?.session?.userId && registration.requesterUserId === user.session.userId));
}
