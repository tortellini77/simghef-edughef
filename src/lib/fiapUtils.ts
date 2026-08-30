import { FiapEndAnswers, FiapObjectiveResult, FiapObjectiveStatus, FiapStartAnswers } from '../types';

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asString(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeFiapObjectiveLabel(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function isFiapObjectiveStatus(value: unknown): value is FiapObjectiveStatus {
  return value === 'achieved' || value === 'partially_achieved' || value === 'not_achieved';
}

function normalizeFiapObjectiveResults(value: unknown): FiapObjectiveResult[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!isObjectRecord(item)) {
        return null;
      }

      const label = normalizeFiapObjectiveLabel(item.label);
      const status = item.status;
      if (!label || !isFiapObjectiveStatus(status)) {
        return null;
      }

      return { label, status };
    })
    .filter((item): item is FiapObjectiveResult => Boolean(item));
}

export function normalizeFiapStartAnswers(value: unknown): FiapStartAnswers {
  if (!isObjectRecord(value)) {
    return {
      programObjectives: [],
      personalObjectives: [],
    };
  }

  return {
    completed: asString(value.completed) || undefined,
    programObjectives: Array.isArray(value.programObjectives)
      ? value.programObjectives
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [],
    personalObjectives: Array.isArray(value.personalObjectives)
      ? value.personalObjectives
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [],
  };
}

export function normalizeFiapEndAnswers(value: unknown): FiapEndAnswers {
  if (!isObjectRecord(value)) {
    return {
      programObjectiveResults: [],
      personalObjectiveResults: [],
    };
  }

  return {
    completed: asString(value.completed) || undefined,
    programObjectiveResults: normalizeFiapObjectiveResults(value.programObjectiveResults),
    personalObjectiveResults: normalizeFiapObjectiveResults(value.personalObjectiveResults),
    comments: asString(value.comments) || undefined,
  };
}
