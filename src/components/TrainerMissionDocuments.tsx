import { useEffect, useState } from 'react';
import type { TrainerMissionOrder, TrainerResource } from '../types';
import {
  confirmMissionOrder,
  fetchMissionOrders,
  fetchTrainerResources,
  missionOrderStatus,
} from '../lib/trainerDocumentsApi';
import { BadgeCheck, Download, FileText, RefreshCw } from 'lucide-react';

export default function TrainerMissionDocuments({ sessionId }: { sessionId: string }) {
  const [resources, setResources] = useState<TrainerResource[]>([]);
  const [orders, setOrders] = useState<TrainerMissionOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    void Promise.all([
      fetchTrainerResources(sessionId, controller.signal),
      fetchMissionOrders(sessionId, controller.signal),
    ])
      .then(([documents, missions]) => {
        if (controller.signal.aborted) return;
        setResources(documents.resources);
        setOrders(missions.orders);
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [sessionId, revision]);
  const currentOrder = orders.find((order) => !order.revokedAt && order.version > 0);
  const confirm = async () => {
    if (!currentOrder) return;
    setIsConfirming(true);
    setError('');
    try {
      await confirmMissionOrder(sessionId, currentOrder.id);
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Confirmation impossible. Réessayez.');
    } finally {
      setIsConfirming(false);
    }
  };
  return (
    <section className="mt-10 border-t border-[var(--bd)] pt-7" aria-labelledby="mission-documents-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--bd)] pb-4">
        <div>
          <h2 id="mission-documents-title" className="text-xl font-bold text-[var(--tx-1)]">Documents de mission</h2>
          <p className="mt-1 text-sm text-[var(--tx-3)]">Retrouvez l’ordre de mission et les supports utiles à votre intervention.</p>
        </div>
        <button
          type="button"
          className="btn-secondary inline-flex items-center gap-2 px-3 py-2"
          onClick={() => setRevision((value) => value + 1)}
          disabled={isLoading || isConfirming}
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4" />Actualiser
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-[var(--tx-2)]">
          {error}
        </p>
      ) : null}
      {isLoading ? (
        <p role="status" className="mt-5 text-sm text-[var(--tx-3)]">Chargement des documents…</p>
      ) : !error ? (
        <>
          <section aria-labelledby="mission-order-title" className="mt-6 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
            <div className="flex items-start gap-3">
              <FileText aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
              <div>
                <h3 id="mission-order-title" className="font-semibold text-[var(--tx-1)]">Ordre de mission</h3>
                <p className="mt-1 text-sm text-[var(--tx-3)]">Document individuel à conserver pour votre intervention.</p>
              </div>
            </div>
            {currentOrder ? (
              <div className="mt-5 space-y-4">
                <p className="text-sm font-medium text-[var(--tx-2)]">
                  Version {currentOrder.version} · {missionOrderStatus(currentOrder)}
                </p>
                {currentOrder.assetId ? (
                  <a
                    className="btn-secondary inline-flex items-center gap-2 px-3 py-2"
                    aria-label="Télécharger mon ordre de mission PDF"
                    href={'/api/uploads/' + encodeURIComponent(currentOrder.assetId)}
                  >
                    <Download aria-hidden="true" className="h-4 w-4" />Télécharger le PDF
                  </a>
                ) : null}
                {currentOrder.confirmedAt ? (
                  <p className="flex items-center gap-2 text-sm text-[var(--tx-3)]">
                    <BadgeCheck aria-hidden="true" className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
                    Confirmation enregistrée le{' '}
                    {new Date(currentOrder.confirmedAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}
                    .
                  </p>
                ) : currentOrder.generatedAt ? (
                  <div className="border-t border-[var(--bd)] pt-4">
                    <button
                      className="btn-primary px-4 py-3"
                      type="button"
                      disabled={isConfirming}
                      onClick={() => void confirm()}
                    >
                      {isConfirming ? 'Enregistrement…' : 'J’ai pris connaissance et je confirme ma mission'}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--tx-3)]">
                    Le PDF sera disponible après sa génération. Actualisez les documents pour vérifier.
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--tx-3)]">
                Aucun ordre de mission disponible. Les affectations antérieures sont traitées sur demande par
                l’administration.
              </p>
            )}
            {orders.length > 1 ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium">Historique des versions</summary>
                <ul className="mt-3 space-y-2 text-sm">
                  {orders.map((order) => (
                    <li key={order.id}>
                      Version {order.version} · {missionOrderStatus(order)}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>
          <section aria-labelledby="mission-resources-title" className="mt-5 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-5">
            <div className="flex items-start gap-3">
              <FileText aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
              <div>
                <h3 id="mission-resources-title" className="font-semibold text-[var(--tx-1)]">Supports pédagogiques</h3>
                <p className="mt-1 text-sm text-[var(--tx-3)]">Documents partagés pour préparer et animer la session.</p>
              </div>
            </div>
            {resources.length ? (
              <ul className="mt-4 divide-y divide-[var(--bd)] border-t border-[var(--bd)]">
                {resources.map((document) => (
                  <li key={document.id} className="py-3">
                    <a
                      className="font-semibold text-[var(--accent)] underline underline-offset-4"
                      href={`/api/trainer/missions/${encodeURIComponent(sessionId)}/resources/${encodeURIComponent(document.id)}`}
                    >
                      {document.title}
                    </a>
                    {document.fileName ? (
                      <p className="mt-1 break-words text-sm text-[var(--tx-3)]">{document.fileName}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-[var(--tx-3)]">
                Aucun support pédagogique n’est encore partagé pour cette formation.
              </p>
            )}
          </section>
        </>
      ) : null}
    </section>
  );
}
