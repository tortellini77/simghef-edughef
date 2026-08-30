import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { createSessionAccessHelpers } from './sessionAccessService.js';

function createResponseRecorder() {
  let headerValue;

  return {
    getHeader(name) {
      return name === 'Set-Cookie' ? headerValue : undefined;
    },
    setHeader(name, value) {
      if (name === 'Set-Cookie') {
        headerValue = value;
      }
    },
  };
}

const sessionHelpers = createSessionAccessHelpers({
  pool: { query: async () => ({ rowCount: 0, rows: [] }) },
  crypto,
  asTrimmedString(value) {
    return typeof value === 'string' ? value.trim() : '';
  },
  parseBooleanEnv(value, fallback) {
    if (typeof value !== 'string') {
      return fallback;
    }
    return value.trim().toLowerCase() === 'true';
  },
  parseIntegerEnv(value, fallback) {
    const parsed = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(parsed) ? parsed : fallback;
  },
  normalizeLogin(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
  },
  normalizeProfessionalProfile(value) {
    return value && typeof value === 'object'
      ? value
      : {
          discipline: 'paramedical',
        };
  },
  normalizeUserSessionRow(row) {
    return row;
  },
  normalizeUserAccountRow(row) {
    return row;
  },
  normalizeAdminSessionRow(row) {
    return row;
  },
  normalizeTrainerSessionRow(row) {
    return row;
  },
  defaultSessionLifetimeMs: 86_400_000,
  defaultVisitorContextLifetimeMs: 86_400_000,
  SESSION_COOKIE_NAME: 'simghef_session',
  TRAINER_SESSION_COOKIE_NAME: 'simghef_trainer_session',
  VISITOR_CONTEXT_COOKIE_NAME: 'simghef_visitor_context',
  SESSION_TOKEN_VERSION: 'v1',
});

test('getRequestPublicBaseUrl prefers forwarded public host over local host', () => {
  const baseUrl = sessionHelpers.getRequestPublicBaseUrl({
    headers: {
      'x-forwarded-host': 'simghef.tortellini.ovh',
      'x-forwarded-proto': 'https',
      host: 'localhost:3000',
    },
  });

  assert.equal(baseUrl, 'https://simghef.tortellini.ovh');
});

test('readVisitorContextFromRequest restores a signed visitor context cookie', () => {
  const response = createResponseRecorder();
  const request = {
    headers: {
      host: 'simghef.tortellini.ovh',
      'x-forwarded-proto': 'https',
    },
    secure: true,
  };

  const payload = sessionHelpers.buildVisitorContextCookiePayload(
    {
      organization: 'ghef',
      discipline: 'medical',
      isManager: false,
      isIntern: false,
    },
    true
  );

  sessionHelpers.setVisitorContextCookie(response, request, payload);
  const cookieHeader = response.getHeader('Set-Cookie');
  const serializedCookie = Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader;

  const restoredContext = sessionHelpers.readVisitorContextFromRequest({
    headers: {
      cookie: String(serializedCookie).split(';')[0],
    },
  });

  assert.equal(restoredContext.confirmed, true);
  assert.deepEqual(restoredContext.profile, {
    organization: 'ghef',
    discipline: 'medical',
    isManager: false,
    isIntern: false,
  });
});
