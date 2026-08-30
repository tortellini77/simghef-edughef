import { getActiveRegistrationParticipants } from './registrationParticipants';
import { RegistrationRecord, SessionCandidateRosterEntry, VisitorDiscipline } from '../types';

export interface SessionCandidateOption {
  optionId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  site: string;
  service: string;
  discipline: VisitorDiscipline;
  sourceKind: 'registration' | 'spreadsheet';
}

function normalizeSessionCandidateValue(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function areSessionCandidatesEquivalent(left: SessionCandidateOption, right: SessionCandidateOption) {
  const leftEmail = normalizeSessionCandidateValue(left.email);
  const rightEmail = normalizeSessionCandidateValue(right.email);

  if (leftEmail && rightEmail && leftEmail === rightEmail) {
    return true;
  }

  if (
    normalizeSessionCandidateValue(left.firstName) !== normalizeSessionCandidateValue(right.firstName) ||
    normalizeSessionCandidateValue(left.lastName) !== normalizeSessionCandidateValue(right.lastName)
  ) {
    return false;
  }

  const fields: Array<keyof Pick<SessionCandidateOption, 'role' | 'site' | 'service'>> = ['role', 'site', 'service'];
  return fields.every((field) => {
    const leftValue = normalizeSessionCandidateValue(left[field]);
    const rightValue = normalizeSessionCandidateValue(right[field]);
    return !leftValue || !rightValue || leftValue === rightValue;
  });
}

export function buildSessionCandidateOptions(
  sessionId: string,
  registrations: RegistrationRecord[],
  rosterEntries: SessionCandidateRosterEntry[]
) {
  if (!sessionId) {
    return [] as SessionCandidateOption[];
  }

  const merged: SessionCandidateOption[] = [];

  const pushIfUnique = (candidate: SessionCandidateOption) => {
    if (!candidate.firstName && !candidate.lastName) {
      return;
    }

    if (merged.some((entry) => areSessionCandidatesEquivalent(entry, candidate))) {
      return;
    }

    merged.push(candidate);
  };

  registrations
    .filter((registration) => registration.sessionId === sessionId && registration.cancellationStatus !== 'approved')
    .forEach((registration) => {
      getActiveRegistrationParticipants(registration).forEach((participant, index) => {
        pushIfUnique({
          optionId: `${registration.id}:${index}`,
          firstName: participant.firstName.trim(),
          lastName: participant.lastName.trim(),
          email: participant.email.trim(),
          role: participant.role.trim(),
          site: participant.site.trim(),
          service: participant.service.trim(),
          discipline: registration.profile?.discipline === 'medical' ? 'medical' : 'paramedical',
          sourceKind: 'registration',
        });
      });
    });

  [...rosterEntries]
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .forEach((entry) => {
      pushIfUnique({
        optionId: `roster:${entry.id}`,
        firstName: entry.firstName.trim(),
        lastName: entry.lastName.trim(),
        email: '',
        role: entry.role.trim(),
        site: entry.site.trim(),
        service: entry.service.trim(),
        discipline: 'paramedical',
        sourceKind: 'spreadsheet',
      });
    });

  return merged.sort((left, right) => {
    const byLastName = left.lastName.localeCompare(right.lastName, 'fr', { sensitivity: 'base' });
    if (byLastName !== 0) {
      return byLastName;
    }

    const byFirstName = left.firstName.localeCompare(right.firstName, 'fr', { sensitivity: 'base' });
    if (byFirstName !== 0) {
      return byFirstName;
    }

    return left.optionId.localeCompare(right.optionId, 'fr', { sensitivity: 'base' });
  });
}
