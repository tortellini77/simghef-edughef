import { inspectTechnicalRetention, purgeTechnicalRetention } from '../retentionService.js';
export default function registerRetentionRoutes(app, { asyncRoute, pool, requireAdminSessionContext, verifyPassword, appendActivityLog }) {
  app.get('/admin/retention', asyncRoute(async (req, res) => {
    const context = await requireAdminSessionContext(req, res);
    if (!context) return;
    if (context.session.role !== 'admin') { res.status(403).json({ ok: false, error: 'forbidden' }); return; }
    res.json({ ok: true, candidates: await inspectTechnicalRetention(pool), mode: 'preview' });
  }));
  app.post('/admin/retention/cleanup', asyncRoute(async (req, res) => {
    const context = await requireAdminSessionContext(req, res);
    if (!context) return;
    if (context.session.role !== 'admin') { res.status(403).json({ ok: false, error: 'forbidden' }); return; }
    const account = await pool.query('select password_hash from admin_accounts where username=$1', [context.session.username]);
    if (typeof req.body?.currentPassword !== 'string' || !account.rows[0]
        || !verifyPassword(req.body.currentPassword, account.rows[0].password_hash)) {
      res.status(403).json({ ok: false, error: 'password_confirmation_required' }); return;
    }
    if (req.body.confirm !== 'PURGE_TECHNICAL_RETENTION') { res.status(400).json({ ok: false, error: 'confirmation_required' }); return; }
    const deleted = await purgeTechnicalRetention(pool);
    await appendActivityLog(pool, { actorRole: 'admin', actorLabel: context.session.username, actionKey: 'technical_retention_purged', targetType: 'retention', targetId: 'technical', targetLabel: 'Conservation technique', details: deleted });
    res.json({ ok: true, deleted });
  }));
}
