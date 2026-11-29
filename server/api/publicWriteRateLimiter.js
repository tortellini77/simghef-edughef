import rateLimit from 'express-rate-limit';

// Protège les POST anonymes qui écrivent en base ou déclenchent des e-mails.
export function createPublicWriteRateLimiter({ windowMs = 15 * 60 * 1000, max = 40 } = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method !== 'POST',
    message: {
      ok: false,
      error: 'too_many_requests',
      message: 'Trop de demandes en peu de temps. Merci de réessayer dans quelques minutes.',
    },
  });
}
