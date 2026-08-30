import { CancellationStatus, RegistrationParticipant, RegistrationRecord } from '../types';

function normalizeParticipantCancellationStatus(value: unknown): CancellationStatus | undefined {
  return value === 'requested' || value === 'approved' || value === 'refused' ? value : undefined;
}

export function getRegistrationParticipantCancellationStatus(
  participant: RegistrationParticipant | null | undefined
): CancellationStatus | undefined {
  return normalizeParticipantCancellationStatus(participant?.cancellationStatus);
}

export function isRegistrationParticipantCancelled(
  participant: RegistrationParticipant | null | undefined
): boolean {
  return getRegistrationParticipantCancellationStatus(participant) === 'approved';
}

export function getActiveRegistrationParticipants(
  registration: Pick<RegistrationRecord, 'participants'>
): RegistrationParticipant[] {
  return (registration.participants ?? []).filter((participant) => !isRegistrationParticipantCancelled(participant));
}

export function countActiveRegistrationParticipants(
  registration: Pick<RegistrationRecord, 'participants'>
): number {
  return getActiveRegistrationParticipants(registration).length;
}

export function countRequestedRegistrationParticipants(
  registration: Pick<RegistrationRecord, 'participants'>
): number {
  return (registration.participants ?? []).filter(
    (participant) => getRegistrationParticipantCancellationStatus(participant) === 'requested'
  ).length;
}

export function getRequestedRegistrationParticipants(
  registration: Pick<RegistrationRecord, 'participants'>
): RegistrationParticipant[] {
  return (registration.participants ?? []).filter(
    (participant) => getRegistrationParticipantCancellationStatus(participant) === 'requested'
  );
}

export function getRegistrationParticipantLabel(
  participant: Pick<RegistrationParticipant, 'firstName' | 'lastName' | 'email'>
): string {
  const fullName = `${participant.firstName ?? ''} ${participant.lastName ?? ''}`.trim().replace(/\s+/g, ' ');
  return fullName || participant.email?.trim() || 'Participant non renseigné';
}
