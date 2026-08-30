function normalizeOriginValue(value) {
  if (typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }

  try {
    return new URL(trimmed).origin;
  } catch {
    return '';
  }
}

export function parseBooleanEnv(value, fallback = false) {
  if (typeof value !== 'string') {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false;
  }

  return fallback;
}

export function parseIntegerEnv(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getCurrentDateInTimeZone(timeZone = 'Europe/Paris') {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(new Date());
  const year = parts.find((part) => part.type === 'year')?.value ?? '0000';
  const month = parts.find((part) => part.type === 'month')?.value ?? '00';
  const day = parts.find((part) => part.type === 'day')?.value ?? '00';
  return `${year}-${month}-${day}`;
}

export function getCurrentHourInTimeZone(timeZone = 'Europe/Paris') {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date());
  const hour = Number.parseInt(parts.find((part) => part.type === 'hour')?.value ?? '0', 10);
  return Number.isFinite(hour) ? hour : 0;
}

export function formatLongDateLabel(dateValue, timeZone = 'Europe/Paris') {
  if (!dateValue) {
    return '';
  }

  const parsed =
    typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
      ? new Date(`${dateValue}T12:00:00Z`)
      : new Date(dateValue);

  if (Number.isNaN(parsed.getTime())) {
    return String(dateValue);
  }

  return new Intl.DateTimeFormat('fr-FR', {
    timeZone,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export function buildAllowedOriginSet({
  configuredOrigins = process.env.CORS_ALLOWED_ORIGINS || process.env.APP_ALLOWED_ORIGINS || '',
  publicBaseUrl = process.env.APP_PUBLIC_BASE_URL || '',
  includeLocalDefaults = true,
} = {}) {
  const allowedOrigins = new Set();

  if (includeLocalDefaults) {
    [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:4173',
      'http://127.0.0.1:4173',
      'http://localhost:8080',
      'http://127.0.0.1:8080',
    ].forEach((origin) => allowedOrigins.add(origin));
  }

  const configuredValues = String(configuredOrigins)
    .split(/[\n,;]+/g)
    .map(normalizeOriginValue)
    .filter(Boolean);

  configuredValues.forEach((origin) => allowedOrigins.add(origin));

  const publicOrigin = normalizeOriginValue(publicBaseUrl);
  if (publicOrigin) {
    allowedOrigins.add(publicOrigin);
  }

  return allowedOrigins;
}
