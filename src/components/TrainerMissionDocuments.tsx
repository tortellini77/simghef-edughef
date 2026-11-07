import { useEffect, useState } from 'react';
import type { TrainerMissionOrder, TrainerResource } from '../types';
import {
  confirmMissionOrder,
  fetchMissionOrders,
  fetchTrainerResources,
  missionOrderStatus,
} from '../lib/trainerDocumentsApi';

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
    <div className="mt-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Préparer ma mission</h2>
        <button
          type="button"
          className="btn-secondary px-3 py-2"
          onClick={() => setRevision((value) => value + 1)}
          disabled={isLoading || isConfirming}
        >
          Actualiser les documents
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--tx-2)]">
          {error}
        </p>
      ) : null}
      {isLoading ? (
        <p role="status">Chargement des documents…</p>
      ) : !error ? (
        <>
          <section aria-labelledby="mission-order-title">
            <h3 id="mission-order-title" className="text-lg font-semibold">
              Ordre de mission
            </h3>
            {currentOrder ? (
              <div className="mt-3 space-y-3">
                <p>
                  Version {currentOrder.version} · {missionOrderStatus(currentOrder)}
                </p>
                {currentOrder.assetId ? (
                  <a
                    className="inline-block font-semibold text-[var(--accent)] underline underline-offset-4"
                    href={'/api/uploads/' + encodeURIComponent(currentOrder.assetId)}
                  >
                    Télécharger mon ordre de mission PDF
                  </a>
                ) : null}
                {currentOrder.confirmedAt ? (
                  <p className="text-sm text-[var(--tx-3)]">
                    Confirmation enregistrée le{' '}
                    {new Date(currentOrder.confirmedAt).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}
                    .
                  </p>
                ) : currentOrder.generatedAt ? (
                  <div>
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
          <section aria-labelledby="mission-resources-title">
            <h3 id="mission-resources-title" className="text-lg font-semibold">
              Documents pédagogiques
            </h3>
            {resources.length ? (
              <ul className="mt-3 divide-y divide-[var(--bd)]">
                {resources.map((document) => (
                  <li key={document.id} className="py-3">
                    <a
                      className="font-medium text-[var(--accent)] underline underline-offset-4"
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
    </div>
  );
}
