import { useEffect, useState } from 'react';
import { FileText, RefreshCw } from 'lucide-react';
import type { TrainerMissionOrder } from '../../types';
import {
  fetchAdminMissionOrders,
  generateAdminMissionOrder,
  missionOrderStatus,
  resolveAdminMissionDelivery,
} from '../../lib/trainerDocumentsApi';

export default function TrainerMissionOrdersPanel() {
  const [orders, setOrders] = useState<TrainerMissionOrder[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [pendingId, setPendingId] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    void fetchAdminMissionOrders(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setOrders(result.orders);
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [revision]);
  const generate = async (id: string, resolution?: 'sent' | 'not_sent') => {
    setPendingId(id);
    setError('');
    try {
      if (resolution) await resolveAdminMissionDelivery(id, resolution);
      else await generateAdminMissionOrder(id);
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Génération impossible. Réessayez.');
    } finally {
      setPendingId('');
    }
  };
  return (
    <section className="zone-panel zone-panel-amber space-y-4" aria-labelledby="admin-mission-orders">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--bd)] pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="rounded-xl bg-[var(--badge-warn-bg)] p-2.5 text-[var(--badge-warn-tx)] ring-1 ring-inset ring-[var(--badge-warn-bd)]">
            <FileText aria-hidden="true" className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--badge-warn-tx)]">Missions formateurs</p>
            <h2 id="admin-mission-orders" className="mt-1 text-xl font-bold text-[var(--tx-1)]">
              Ordres de mission formateurs
            </h2>
          </div>
        </div>
        <button
          type="button"
          className="btn-secondary inline-flex items-center gap-2 px-3 py-2"
          disabled={isLoading || Boolean(pendingId)}
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Actualiser les ordres
        </button>
      </div>
      <p className="text-sm text-[var(--tx-3)]">
        Les nouvelles affectations déclenchent la préparation et l’envoi. Pour une affectation antérieure, «
        Générer et préparer l’envoi » déclenche cet envoi explicitement.
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {isLoading ? (
        <p role="status">Chargement des ordres…</p>
      ) : (
          <ul className="divide-y divide-[var(--bd)]">
          {orders.map((order) => (
            <li key={order.id} className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold">
                  {order.snapshot.trainerName} · {order.snapshot.programTitle}
                </p>
                <p className="text-sm">
                  {order.snapshot.date} · Version {order.version} · {missionOrderStatus(order)}
                </p>
                {order.confirmedAt ? (
                  <p className="text-sm text-[var(--tx-3)]">
                    Confirmation le{' '}
                    {new Date(order.confirmedAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}
                  </p>
                ) : null}
                {order.errorMessage || order.mailError ? (
                  <p className="break-words text-sm text-[var(--tx-2)]">
                    {order.errorMessage || order.mailError}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-3">
                {order.assetId ? (
                  <a
                    className="font-medium text-[var(--accent)] underline underline-offset-4"
                    href={'/api/uploads/' + encodeURIComponent(order.assetId)}
                  >
                    PDF v{order.version}
                  </a>
                ) : null}
                {order.deliveryUncertain ? (
                  <div className="max-w-lg space-y-3">
                    <p className="text-sm text-[var(--tx-2)]">
                      Vérifiez le dossier Envoyés de la messagerie avant de choisir.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2"
                        disabled={Boolean(pendingId)}
                        onClick={() => void generate(order.id, 'sent')}
                      >
                        Envoi vérifié dans la messagerie
                      </button>
                      {!order.revokedAt ? (
                        <button
                          type="button"
                          className="btn-secondary px-3 py-2"
                          disabled={Boolean(pendingId)}
                          onClick={() => void generate(order.id, 'not_sent')}
                        >
                          Absence d’envoi vérifiée — reprendre
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : !order.revokedAt && (!order.generatedAt || order.mailStatus === 'failed') ? (
                  <button
                    type="button"
                    disabled={Boolean(pendingId)}
                    className="btn-secondary px-3 py-2"
                    onClick={() => void generate(order.id)}
                  >
                    {pendingId === order.id
                      ? 'Préparation…'
                      : order.mailStatus === 'failed'
                        ? 'Reprendre l’envoi'
                        : 'Générer et préparer l’envoi'}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {!isLoading && !orders.length ? (
        <p className="text-sm text-[var(--tx-3)]">Aucune affectation enregistrée.</p>
      ) : null}
      {orders.length === 200 ? (
        <p className="text-sm text-[var(--tx-3)]">Les 200 versions les plus récentes sont affichées.</p>
      ) : null}
    </section>
  );
}
