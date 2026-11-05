export default function registerCoreRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    resolveUserSessionFromRequest,
    resolveAdminSessionFromRequest,
    resolveTrainerSessionFromRequest,
    readVisitorContextFromRequest,
    getCookieValue,
    SESSION_COOKIE_NAME,
    TRAINER_SESSION_COOKIE_NAME,
    VISITOR_CONTEXT_COOKIE_NAME,
    clearSessionCookie,
    clearTrainerSessionCookie,
    clearVisitorContextCookie,
    normalizeProfessionalProfile,
    setVisitorContextCookie,
    buildVisitorContextCookiePayload,
    isSmtpConfigured,
    isMailWorkerEnabled,
    getRequestPublicBaseUrl,
  } = deps;

  app.get('/health', (req, res) => {
    res.json({
      ok: true,
      service: 'simghef-api',
      mailWorkerEnabled: isMailWorkerEnabled(),
      smtp: isSmtpConfigured() ? 'configured' : 'not_configured',
    });
  });

  app.get('/public/sitemap.xml', asyncRoute(async (req, res) => {
    const base = getRequestPublicBaseUrl(req);
    const variant = new URL(base).hostname.startsWith('edughef.conferences.') ? 'conferences' : 'simghef';
    const portal = new URL(base).hostname === 'edughef.tortellini.ovh';
    const programs = portal ? { rows: [] } : await pool.query('select slug from training_programs where is_active = true and site_variant = $1 order by slug', [variant]);
    const paths = portal ? ['/'] : ['/', variant === 'conferences' ? '/conferences' : '/formations', '/agenda', '/mentions-legales',
      ...programs.rows.map((program) => `${variant === 'conferences' ? '/conference/' : '/formation/'}${encodeURIComponent(program.slug)}`)];
    const escape = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + paths.map((path) => `<url><loc>${escape(base + path)}</loc></url>`).join('') + '</urlset>');
  }));

  app.get('/ready', asyncRoute(async (_req, res) => {
    try {
      await pool.query('select 1');
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, error: 'not_ready' });
    }
  }));

  app.get(
    '/db-health',
    asyncRoute(async (req, res) => {
      const adminContext = await resolveAdminSessionFromRequest(req);
      if (!adminContext) {
        res.status(403).json({ ok: false, error: 'admin_auth_required' });
        return;
      }

      const result = await pool.query('select now() as now');
      res.json({ ok: true, database: 'connected', now: result.rows[0].now });
    })
  );

  app.get(
    '/client-context',
    asyncRoute(async (req, res) => {
      const [userContext, adminContext] = await Promise.all([
        resolveUserSessionFromRequest(req),
        resolveAdminSessionFromRequest(req),
      ]);
      const trainerContext = await resolveTrainerSessionFromRequest(req);
      const visitorContext = readVisitorContextFromRequest(req);

      if (!userContext && !adminContext && getCookieValue(req, SESSION_COOKIE_NAME)) {
        clearSessionCookie(res, req);
      }

      if (!trainerContext && getCookieValue(req, TRAINER_SESSION_COOKIE_NAME)) {
        clearTrainerSessionCookie(res, req);
      }

      if (!visitorContext.confirmed && !visitorContext.profile && getCookieValue(req, VISITOR_CONTEXT_COOKIE_NAME)) {
        clearVisitorContextCookie(res, req);
      }

      res.json({
        ok: true,
        userSession: userContext?.session ?? null,
        userAccount: userContext?.account ?? null,
        adminSession: adminContext?.session ?? null,
        trainerSession: trainerContext?.session ?? null,
        visitorProfile: visitorContext.profile,
        visitorProfileConfirmed: visitorContext.confirmed,
      });
    })
  );

  app.put(
    '/visitor-profile',
    asyncRoute(async (req, res) => {
      const hasProfileField = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'profile');
      const profile = hasProfileField ? normalizeProfessionalProfile(req.body?.profile) : null;
      const confirmed = req.body?.confirmed === true;

      if (!confirmed && !profile) {
        clearVisitorContextCookie(res, req);
        res.json({
          ok: true,
          visitorProfile: null,
          visitorProfileConfirmed: false,
        });
        return;
      }

      setVisitorContextCookie(res, req, buildVisitorContextCookiePayload(profile, confirmed));

      res.json({
        ok: true,
        visitorProfile: profile,
        visitorProfileConfirmed: confirmed,
      });
    })
  );

  app.delete(
    '/visitor-profile',
    asyncRoute(async (req, res) => {
      clearVisitorContextCookie(res, req);
      res.json({
        ok: true,
        visitorProfile: null,
        visitorProfileConfirmed: false,
      });
    })
  );
}
