import {
  SeatAvailability,
  TrainingProgram,
  TrainingSession,
  VisitorProfile,
} from '../types';
import { getSiteVariantConfig, isSoireesVariant } from './siteVariant';
import { getNextSessionForProfile, getSeatForProfile, getSessionTotals } from './storage';

const SOIREES_DEFAULT_PROFILE: VisitorProfile = {
  organization: 'external',
  discipline: 'paramedical',
  isManager: false,
  isIntern: false,
};

export function getEffectiveVisitorProfile(profile: VisitorProfile | null): VisitorProfile | null {
  if (profile) {
    return profile;
  }

  if (isSoireesVariant()) {
    return SOIREES_DEFAULT_PROFILE;
  }

  return null;
}

export function getDisplaySeatAvailability(
  session: TrainingSession,
  profile: VisitorProfile | null
): SeatAvailability | null {
  if (isSoireesVariant()) {
    return getSessionTotals(session);
  }

  return getSeatForProfile(session, profile);
}

export function getAccessibleSessionsForSite(
  program: TrainingProgram,
  profile: VisitorProfile | null
): TrainingSession[] {
  const effectiveProfile = getEffectiveVisitorProfile(profile);

  return [...program.sessions]
    .sort((left, right) => left.date.localeCompare(right.date))
    .filter((session) => {
      const seat = getDisplaySeatAvailability(session, effectiveProfile);
      return Boolean(seat && seat.total > 0);
    });
}

export function getNextSessionForSite(
  program: TrainingProgram,
  profile: VisitorProfile | null
): TrainingSession | null {
  if (isSoireesVariant()) {
    const accessibleSessions = getAccessibleSessionsForSite(program, profile);
    const nextAvailableSession = accessibleSessions.find((session) => {
      const seat = getDisplaySeatAvailability(session, profile);
      return Boolean(seat && seat.available > 0);
    });

    return nextAvailableSession ?? accessibleSessions[0] ?? null;
  }

  return getNextSessionForProfile(program, profile);
}

export function getRegistrationProfileForSite(profile: VisitorProfile | null): VisitorProfile | null {
  return getEffectiveVisitorProfile(profile);
}

export function isVisitorProfileRequiredForSite() {
  return getSiteVariantConfig().requiresVisitorProfile;
}
