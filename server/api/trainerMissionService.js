function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function normalizeTime(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}(?::\d{2})?$/.test(value)) {
    return null;
  }

  const [hours, minutes, seconds = '00'] = value.split(':');
  if (Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59) {
    return null;
  }

  return `${hours}:${minutes}:${seconds}`;
}

function getLocalDateTime(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}`;
}

function getUniqueInstant(localDateTime, timeZone) {
  const localEpoch = Date.parse(`${localDateTime}Z`);
  const possibleOffsets = new Set();

  for (let hours = -48; hours <= 48; hours += 6) {
    const sample = new Date(localEpoch + hours * 60 * 60 * 1000);
    const sampleLocal = getLocalDateTime(sample, timeZone);
    const offset = Date.parse(`${sampleLocal}Z`) - sample.getTime();
    possibleOffsets.add(offset);
  }

  const matches = [...possibleOffsets]
    .map((offset) => new Date(localEpoch - offset))
    .filter((candidate) => getLocalDateTime(candidate, timeZone) === localDateTime);

  return matches.length === 1 ? matches[0] : null;
}

export function getTrainerMissionState(session, { now = new Date(), timeZone = 'Europe/Paris' } = {}) {
  const startTime = normalizeTime(session?.startTime);
  const endTime = normalizeTime(session?.endTime);
  const endDate=session?.endDate || session?.date;
  if (!isValidDate(endDate) || endDate < session?.date || !isValidDate(session?.date) || !startTime || !endTime || (endDate === session?.date && startTime >= endTime) || !(now instanceof Date) || !Number.isFinite(now.getTime())) {
    return 'unknown';
  }

  try {
    const start = getUniqueInstant(`${session.date}T${startTime}`, timeZone);
    const end = getUniqueInstant(`${endDate}T${endTime}`, timeZone);
    if (!start || !end) {
      return 'unknown';
    }

    if (now.getTime() < start.getTime()) {
      return 'upcoming';
    }
    if (now.getTime() >= end.getTime()) {
      return 'past';
    }
    return 'ongoing';
  } catch {
    return 'unknown';
  }
}