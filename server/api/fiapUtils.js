function hasNonEmptyCheckInAnswer(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeFiapObjectiveLabel(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeFiapObjectiveList(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

function isFiapObjectiveStatus(value) {
  return value === 'achieved' || value === 'partially_achieved' || value === 'not_achieved';
}

function normalizeFiapObjectiveResults(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }

      const label = normalizeFiapObjectiveLabel(item.label);
      const status = item.status;
      if (!label || !isFiapObjectiveStatus(status)) {
        return null;
      }

      return { label, status };
    })
    .filter(Boolean);
}

function hasRequiredCheckInAnswers(answers, requiredKeys) {
  return requiredKeys.every((key) => hasNonEmptyCheckInAnswer(answers?.[key]));
}

function areFiapObjectiveResultsComplete(expectedObjectives, results) {
  if (!Array.isArray(expectedObjectives) || expectedObjectives.length === 0) {
    return true;
  }

  return expectedObjectives.every((objective) =>
    results.some((result) => result.label === objective && isFiapObjectiveStatus(result.status))
  );
}

export function normalizeFiapStartAnswers(value) {
  const candidate = value && typeof value === 'object' ? value : {};

  return {
    completed: typeof candidate.completed === 'string' ? candidate.completed : undefined,
    programObjectives: normalizeFiapObjectiveList(candidate.programObjectives),
    personalObjectives: normalizeFiapObjectiveList(candidate.personalObjectives),
  };
}

export function normalizeFiapEndAnswers(value) {
  const candidate = value && typeof value === 'object' ? value : {};

  return {
    completed: typeof candidate.completed === 'string' ? candidate.completed : undefined,
    programObjectiveResults: normalizeFiapObjectiveResults(candidate.programObjectiveResults),
    personalObjectiveResults: normalizeFiapObjectiveResults(candidate.personalObjectiveResults),
    comments: typeof candidate.comments === 'string' ? candidate.comments : undefined,
  };
}

export function isFiapStartComplete(answers) {
  return hasRequiredCheckInAnswers(normalizeFiapStartAnswers(answers), ['completed']);
}

export function isFiapEndComplete(startAnswers, endAnswers) {
  const normalizedStart = normalizeFiapStartAnswers(startAnswers);
  const normalizedEnd = normalizeFiapEndAnswers(endAnswers);

  if (!hasRequiredCheckInAnswers(normalizedEnd, ['completed'])) {
    return false;
  }

  return (
    areFiapObjectiveResultsComplete(normalizedStart.programObjectives, normalizedEnd.programObjectiveResults) &&
    areFiapObjectiveResultsComplete(normalizedStart.personalObjectives, normalizedEnd.personalObjectiveResults)
  );
}

export { hasNonEmptyCheckInAnswer, hasRequiredCheckInAnswers };
