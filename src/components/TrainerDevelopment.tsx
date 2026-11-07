import {
  actionLabels,
  reviewLabels,
  fieldClass,
  buttonClass,
} from '../lib/trainerPortalUi';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { portalRequest } from '../lib/trainerDocumentsApi';
export interface TrainerAction {
  id: string;
  title: string;
  origin: string;
  note: string;
  status: string;
  trainer_agreed_at: string | null;
  manager_agreed_at: string | null;
  history: { at: string; actor: string; status: string; note?: string }[];
}
interface Feedback {
  session_id: string;
  program_title: string;
  session_date: string;
  satisfaction: number;
  self_evaluation: string;
  personal_plus: string;
  personal_delta: string;
  environment_plus: string;
  environment_delta: string;
}
interface Review {
  year: number;
  status: string;
  no_new_diploma: boolean;
  review_note: string;
}
interface AnnualDocument {
  id: string;
  year: number;
  kind: string;
  file_name: string;
  created_at: string;
}
export interface TrainerProfile {
  actions: TrainerAction[];
  feedback: Feedback[];
  reviews: Review[];
  documents: AnnualDocument[];
  actionDocuments: {
    id: string;
    action_id: string;
    file_name: string;
    created_at: string;
  }[];
}
export function TrainerFeedback({ sessionId }: { sessionId: string }) {
  const [feedback, setFeedback] = useState({
    satisfaction: 0,
    selfEvaluation: '',
    personalPlus: '',
    personalDelta: '',
    environmentPlus: '',
    environmentDelta: '',
  });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    portalRequest<TrainerProfile>('/trainer/profile', controller.signal)
      .then((data) => {
        setReady(true);
        const f = data.feedback.find((f) => f.session_id === sessionId);
        if (f)
          setFeedback({
            satisfaction: f.satisfaction,
            selfEvaluation: f.self_evaluation,
            personalPlus: f.personal_plus,
            personalDelta: f.personal_delta,
            environmentPlus: f.environment_plus,
            environmentDelta: f.environment_delta,
          });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage(
            'Le bilan existant n’a pas pu être chargé. Réessayez avant de le modifier.',
          );
      });
    return () => controller.abort();
  }, [sessionId]);
  const labels = {
    selfEvaluation: 'Mon auto-évaluation',
    personalPlus: 'Mes points forts',
    personalDelta: 'Mes pistes d’amélioration',
    environmentPlus: 'Ce qui a facilité la formation',
    environmentDelta: 'Les difficultés d’organisation',
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await portalRequest(
        `/trainer/missions/${encodeURIComponent(sessionId)}/feedback`,
        undefined,
        'POST',
        feedback,
      );
      setMessage('Votre bilan est enregistré.');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-8 border-t border-[var(--bd)] pt-6">
      <h2 className="text-xl font-semibold">Mon bilan de session</h2>
      <p className="mt-2 text-sm text-[var(--tx-3)]">
        Votre retour personnel et les conditions d’organisation. Vous pouvez
        actualiser ce bilan.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <label className="block text-sm font-medium">
          Ma satisfaction
          <select
            className={fieldClass}
            value={feedback.satisfaction}
            onChange={(e) =>
              setFeedback({ ...feedback, satisfaction: Number(e.target.value) })
            }
          >
            <option value={0} disabled>
              Choisir une note
            </option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} / 5
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {Object.entries(labels).map(([key, label]) => (
            <label key={key} className="block text-sm font-medium">
              {label}
              <textarea
                rows={3}
                maxLength={6000}
                className={fieldClass}
                value={feedback[key as keyof typeof labels]}
                onChange={(e) =>
                  setFeedback({ ...feedback, [key]: e.target.value })
                }
              />
            </label>
          ))}
        </div>
        {message ? (
          <p role="status" className="text-sm">
            {message}
          </p>
        ) : null}
        <button disabled={busy || !ready} className={buttonClass}>
          {busy ? 'Enregistrement…' : 'Enregistrer mon bilan'}
        </button>
      </form>
    </section>
  );
}
export function ActionCard({
  action,
  manager,
  onUpdate,
  onUpload,
  documents = [],
  disabled = false,
}: {
  action: TrainerAction;
  manager?: boolean;
  onUpdate: (status: string) => void;
  onUpload?: (file: File) => void;
  documents?: { id: string; file_name: string }[];
  disabled?: boolean;
}) {
  const transitions: Record<string, string[]> = manager
    ? {
        proposed: ['agree', 'abandoned'],
        agreed: ['in_progress', 'abandoned'],
        in_progress: ['reevaluate', 'abandoned'],
        reevaluate: ['in_progress', 'achieved', 'abandoned'],
      }
    : {
        proposed: ['agree', 'abandoned'],
        agreed: ['in_progress', 'abandoned'],
        in_progress: ['reevaluate', 'abandoned'],
        reevaluate: ['in_progress', 'agree', 'abandoned'],
      };
  return (
    <article className="rounded-xl border border-[var(--bd)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold break-words">{action.title}</h3>
        <span className="text-sm text-[var(--accent)]">
          {actionLabels[action.status]}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--tx-3)]">
        {action.note}
      </p>
      {action.status === 'proposed' ? (
        <p className="mt-2 text-xs text-[var(--tx-3)]">
          Accord formateur : {action.trainer_agreed_at ? 'reçu' : 'attendu'} ·
          Accord responsable : {action.manager_agreed_at ? 'reçu' : 'attendu'}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {(transitions[action.status] || [])
          .filter(
            (status) =>
              status !== 'agree' ||
              !(manager ? action.manager_agreed_at : action.trainer_agreed_at),
          )
          .map((status) => (
            <button
              key={status}
              disabled={disabled}
              onClick={() => onUpdate(status)}
              className="rounded-lg border border-[var(--bd)] px-3 py-2 text-sm font-semibold hover:border-[var(--accent)]"
            >
              {
                (
                  {
                    agree: 'Donner mon accord',
                    abandoned: 'Abandonner',
                    in_progress: 'Commencer / reprendre',
                    reevaluate: 'Demander une réévaluation',
                    achieved: 'Marquer atteint',
                  } as Record<string, string>
                )[status]
              }
            </button>
          ))}
      </div>
      {onUpload ? (
        <label className="mt-4 block text-sm font-medium">
          Ajouter un justificatif PDF
          <input
            disabled={disabled}
            type="file"
            accept="application/pdf,.pdf"
            className={fieldClass}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUpload(file);
              event.target.value = '';
            }}
          />
        </label>
      ) : null}
      {documents.length ? (
        <ul className="mt-3 space-y-1">
          {documents.map((doc) => (
            <li key={doc.id}>
              <a
                className="text-sm text-[var(--accent)] underline"
                href={
                  manager
                    ? `/api/admin/trainer-development/action-documents/${doc.id}`
                    : `/api/trainer/development-documents/${doc.id}`
                }
              >
                {doc.file_name}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <details className="mt-3 text-xs text-[var(--tx-3)]">
        <summary className="cursor-pointer">Historique</summary>
        <ul className="mt-2 space-y-1">
          {action.history.map((h, i) => (
            <li key={i}>
              {new Date(h.at).toLocaleDateString('fr-FR')} ·{' '}
              {h.actor === 'trainer' ? 'Formateur' : 'Responsable'} ·{' '}
              {actionLabels[h.status] ||
                (h.status === 'agree' ? 'Accord donné' : h.status)}
            </li>
          ))}
        </ul>
      </details>
    </article>
  );
}
export default function TrainerDevelopment({
  section,
}: {
  section: 'progress' | 'annual';
}) {
  const [data, setData] = useState<TrainerProfile>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [noNew, setNoNew] = useState(false);
  const load = useCallback(async () => {
    const result = await portalRequest<TrainerProfile>('/trainer/profile');
    setData(result);
  }, []);
  useEffect(() => {
    let mounted = true;
    load().catch((e) => {
      if (mounted) setMessage(e.message);
    });
    return () => {
      mounted = false;
    };
  }, [load]);
  async function mutate(path: string, body?: unknown) {
    setBusy(true);
    setMessage('');
    try {
      await portalRequest(path, undefined, 'POST', body || {});
      await load();
      setMessage('Modification enregistrée.');
      return true;
    } catch (e) {
      setMessage((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function uploadAction(actionId: string, file: File) {
    setBusy(true);
    setMessage('');
    try {
      if (file.size > 10 * 1024 * 1024)
        throw new Error('Le fichier doit faire moins de 10 Mo.');
      const response = await fetch(
        `/api/trainer/development-actions/${actionId}/documents`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/pdf' },
          body: file,
          signal: AbortSignal.timeout(30000),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message || 'Téléversement impossible.');
      await load();
      setMessage('Justificatif ajouté.');
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const currentYear = new Date().getFullYear(),
    review = data?.reviews.find((r) => r.year === currentYear),
    editable = review && ['draft', 'changes_requested'].includes(review.status);
  async function upload(kind: string, file: File) {
    setBusy(true);
    setMessage('');
    try {
      if (file.size > 10 * 1024 * 1024)
        throw new Error('Le fichier doit faire moins de 10 Mo.');
      const response = await fetch(
        `/api/trainer/annual-reviews/${currentYear}/documents/${kind}`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/pdf' },
          body: file,
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message || 'Téléversement impossible.');
      await load();
      setMessage('Document ajouté.');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1 className="text-3xl font-bold">
        {section === 'annual' ? 'Mon dossier annuel' : 'Bilan & progression'}
      </h1>
      <p className="mt-2 text-sm text-[var(--tx-3)]">
        {section === 'annual'
          ? 'Vos justificatifs professionnels, suivis et validés par l’administration.'
          : 'Vos bilans et vos objectifs de progression, construits avec le responsable pédagogique.'}
      </p>
      {message ? (
        <p
          role="status"
          className="mt-4 rounded-lg border border-[var(--bd)] p-3 text-sm"
        >
          {message}
        </p>
      ) : null}
      {!data ? (
        <p role="status" className="mt-6">
          {message ? (
            <button
              className="text-[var(--accent)] font-semibold"
              onClick={() => void load().catch((e) => setMessage(e.message))}
            >
              Réessayer le chargement
            </button>
          ) : (
            'Chargement…'
          )}
        </p>
      ) : section === 'progress' ? (
        <div className="mt-6 space-y-6">
          <section>
            <h2 className="text-xl font-semibold">Mes objectifs</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget,
                  values = new FormData(form);
                void mutate('/trainer/development-actions', {
                  title: values.get('title'),
                  origin: values.get('origin'),
                  note: values.get('note'),
                }).then((success) => {
                  if (success) form.reset();
                });
              }}
              className="mt-3 rounded-xl border border-[var(--bd)] p-4 space-y-3"
            >
              <label className="block text-sm font-medium">
                Objectif
                <input
                  required
                  name="title"
                  maxLength={240}
                  className={fieldClass}
                />
              </label>
              <label className="block text-sm font-medium">
                Origine
                <select name="origin" className={fieldClass}>
                  <option value="self">Mon auto-évaluation</option>
                  <option value="participants">Retours des participants</option>
                  <option value="manager">Échange pédagogique</option>
                  <option value="other">Autre constat</option>
                </select>
              </label>
              <label className="block text-sm font-medium">
                Actions et éléments de suivi
                <textarea
                  name="note"
                  maxLength={6000}
                  rows={3}
                  className={fieldClass}
                />
              </label>
              <button disabled={busy} className={buttonClass}>
                Proposer cet objectif
              </button>
            </form>
            <div className="mt-4 space-y-3">
              {data.actions.map((a) => (
                <ActionCard
                  key={a.id}
                  action={a}
                  disabled={busy}
                  documents={data.actionDocuments.filter(
                    (d) => d.action_id === a.id,
                  )}
                  onUpload={(file) => void uploadAction(a.id, file)}
                  onUpdate={(status) =>
                    void mutate(`/trainer/development-actions/${a.id}`, {
                      status,
                    })
                  }
                />
              ))}
            </div>
          </section>
          <section>
            <h2 className="text-xl font-semibold">Mes bilans de session</h2>
            {!data.feedback.length ? (
              <p className="mt-3 text-sm text-[var(--tx-3)]">
                Vos bilans apparaîtront ici après vos interventions.
              </p>
            ) : (
              data.feedback.map((f) => (
                <article
                  key={f.session_id}
                  className="mt-3 rounded-xl border border-[var(--bd)] p-4"
                >
                  <h3 className="font-semibold">{f.program_title}</h3>
                  <p className="mt-1 text-sm text-[var(--tx-3)]">
                    {f.session_date} · Satisfaction personnelle :{' '}
                    {f.satisfaction}/5
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">
                    {f.self_evaluation}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">
                    Points forts : {f.personal_plus || 'Non renseignés'}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">
                    Pistes : {f.personal_delta || 'Non renseignées'}
                  </p>
                </article>
              ))
            )}
          </section>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {!review ? (
            <section className="rounded-xl border border-[var(--bd)] p-5">
              <h2 className="font-semibold">Dossier {currentYear}</h2>
              <p className="mt-2 text-sm text-[var(--tx-3)]">
                La campagne automatique ouvre le 15 janvier. Vous pouvez aussi
                préparer votre dossier dès maintenant.
              </p>
              <button
                disabled={busy}
                onClick={() => void mutate('/trainer/annual-reviews')}
                className={'mt-4 ' + buttonClass}
              >
                Préparer mon dossier {currentYear}
              </button>
            </section>
          ) : (
            <section className="rounded-xl border border-[var(--bd)] p-5">
              <h2 className="text-xl font-semibold">
                {currentYear} · {reviewLabels[review.status]}
              </h2>
              {review.review_note ? (
                <p className="mt-3 whitespace-pre-wrap text-sm">
                  {review.review_note}
                </p>
              ) : null}
              <div className="mt-4 space-y-4">
                {Object.entries({
                  cv: 'CV à jour',
                  authorization: 'Autorisation / cumul d’activité',
                  diploma: 'Nouveaux diplômes ou certificats',
                }).map(([kind, label]) => (
                  <div key={kind}>
                    <label className="block text-sm font-semibold">
                      {label}
                      {kind === 'diploma' && review.no_new_diploma ? (
                        <p className="mt-2 text-sm text-[var(--tx-3)]">
                          Vous avez confirmé ne pas avoir de nouveau diplôme à
                          déclarer.
                        </p>
                      ) : null}
                      {editable ? (
                        <input
                          disabled={busy}
                          type="file"
                          accept="application/pdf,.pdf"
                          className={fieldClass}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) void upload(kind, file);
                            event.target.value = '';
                          }}
                        />
                      ) : null}
                    </label>
                    <ul className="mt-1 space-y-1">
                      {data.documents
                        .filter(
                          (d) => d.year === currentYear && d.kind === kind,
                        )
                        .map((d, i) => (
                          <li key={d.id}>
                            <a
                              className="text-sm text-[var(--accent)] underline underline-offset-2"
                              href={`/api/trainer/annual-documents/${d.id}`}
                            >
                              {d.file_name} ·{' '}
                              {new Date(d.created_at).toLocaleDateString(
                                'fr-FR',
                              )}
                              {i === 0 ? ' · dernière version' : ''}
                            </a>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
              {editable ? (
                <>
                  <label className="mt-5 flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={noNew}
                      onChange={(e) => setNoNew(e.target.checked)}
                    />
                    Je confirme n’avoir aucun nouveau diplôme ou certificat à
                    déclarer.
                  </label>
                  <p className="mt-2 text-xs text-[var(--tx-3)]">
                    PDF uniquement, 10 Mo par document. Les versions précédentes
                    sont conservées.
                  </p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void mutate(
                        `/trainer/annual-reviews/${currentYear}/submit`,
                        { noNewDiploma: noNew },
                      )
                    }
                    className={'mt-4 ' + buttonClass}
                  >
                    Soumettre mon dossier
                  </button>
                </>
              ) : null}
            </section>
          )}
          {data.reviews
            .filter((r) => r.year !== currentYear)
            .map((r) => (
              <section
                key={r.year}
                className="rounded-xl border border-[var(--bd)] p-4"
              >
                <h2 className="font-semibold">
                  {r.year} · {reviewLabels[r.status]}
                </h2>
                {data.documents
                  .filter((d) => d.year === r.year)
                  .map((d) => (
                    <a
                      key={d.id}
                      className="mt-2 block text-sm text-[var(--accent)]"
                      href={`/api/trainer/annual-documents/${d.id}`}
                    >
                      {d.file_name}
                    </a>
                  ))}
              </section>
            ))}
        </div>
      )}
    </>
  );
}
