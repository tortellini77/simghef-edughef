import type { TrainerMissionOrder, TrainerResource } from '../types';
import { createTimedRequestSignal } from './api';

export async function portalRequest<T>(path: string, signal?: AbortSignal, method = 'GET', body?: unknown): Promise<T> {
  const timedRequest = createTimedRequestSignal(signal);
  try {
    const response = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      signal: timedRequest.signal,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) throw new Error(payload.message || 'Chargement impossible. Réessayez.');
    return payload;
  } catch (error) {
    if (!signal?.aborted && (timedRequest.signal.aborted || error instanceof TypeError)) {
      throw Object.assign(new Error('Le serveur ne répond pas. Vérifiez votre connexion puis réessayez.'), {
        cause: error,
      });
    }
    throw error;
  } finally {
    timedRequest.clear();
  }
}

export function fetchTrainerResources(sessionId: string, signal?: AbortSignal) {
  return portalRequest<{ resources: TrainerResource[] }>(
    `/trainer/missions/${encodeURIComponent(sessionId)}/resources`,
    signal,
  );
}
export function fetchMissionOrders(sessionId: string, signal?: AbortSignal) {
  return portalRequest<{ orders: TrainerMissionOrder[] }>(
    `/trainer/missions/${encodeURIComponent(sessionId)}/orders`,
    signal,
  );
}
export function confirmMissionOrder(sessionId: string, orderId: string) {
  return portalRequest(
    `/trainer/missions/${encodeURIComponent(sessionId)}/orders/${encodeURIComponent(orderId)}/confirm`,
    undefined,
    'POST',
  );
}
export function fetchAdminMissionOrders(signal?: AbortSignal) {
  return portalRequest<{ orders: TrainerMissionOrder[] }>('/admin/trainer-mission-orders', signal);
}
export function generateAdminMissionOrder(orderId: string) {
  return portalRequest(`/admin/trainer-mission-orders/${encodeURIComponent(orderId)}/generate`, undefined, 'POST');
}

export function missionOrderStatus(order: TrainerMissionOrder) {
  if (order.revokedAt) return 'Remplacé ou retiré';
  if (order.version === 0) return 'Affectation antérieure — aucun envoi automatique';
  if (order.deliveryUncertain) return 'Envoi à vérifier';
  if (order.confirmedAt) return 'Mission confirmée';
  if (order.errorMessage || order.mailStatus === 'failed') return 'Échec à reprendre';
  if (!order.generatedAt) return 'PDF en préparation';
  if (order.mailStatus === 'sent') return 'Envoyé — confirmation attendue';
  return 'En attente d’envoi';
}

export function resolveAdminMissionDelivery(orderId: string, resolution: 'sent' | 'not_sent') {
  return portalRequest(
    `/admin/trainer-mission-orders/${encodeURIComponent(orderId)}/resolve-delivery`,
    undefined,
    'POST',
    { resolution },
  );
}
