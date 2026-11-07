import { useEffect, useState } from 'react';
import { portalRequest } from '../../lib/trainerDocumentsApi';
import { ActionCard } from '../TrainerDevelopment';
import type { TrainerProfile } from '../TrainerDevelopment';
import { buttonClass, fieldClass } from '../../lib/trainerPortalUi';
interface Administration extends TrainerProfile {
  trainers: { id: string; full_name: string }[];
  selected?: string;
}
export default function TrainerDevelopmentPanel() {
  const [data, setData] = useState<Administration>();
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    portalRequest<Administration>(
      '/admin/trainer-development' +
        (selected ? '?trainerId=' + encodeURIComponent(selected) : ''),
      controller.signal,
    )
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setMessage(e.message);
      });
    return () => controller.abort();
  }, [selected, revision]);
  async function update(path: string, body: unknown) {
    setBusy(true);
    setMessage('');
    try {
      await portalRequest(path, undefined, 'POST', body);
      setRevision((v) => v + 1);
      setMessage('Décision enregistrée.');
      setNote('');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="trainer-development-title" className="mt-6 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] p-4 sm:p-6">
      <h2 id="trainer-development-title" className="text-xl font-semibold">
        Suivi pédagogique des formateurs
      </h2>
      <p className="mt-2 text-sm text-[var(--tx-3)]">
        Objectifs partagés, bilans et validation des dossiers professionnels.
      </p>
      {message ? (
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      ) : null}
      {data ? (
        <>
          <label className="mt-4 block text-sm font-medium">
            Formateur
            <select
              className={fieldClass}
              value={selected || data.selected || ''}
              onChange={(e) => {
                setSelected(e.target.value);
                setNote('');
              }}
            >
              {data.trainers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </select>
          </label>
          <fieldset
            disabled={busy}
            className="mt-5 space-y-5 disabled:opacity-60"
          >
            <section>
              <h3 className="font-semibold">Objectifs de progression</h3>
              <div className="mt-3 space-y-3">
                {data.actions.length ? (
                  data.actions.map((a) => (
                    <ActionCard
                      key={a.id}
                      action={a}
                      documents={data.actionDocuments.filter(
                        (d) => d.action_id === a.id,
                      )}
                      manager
                      onUpdate={(status) =>
                        void update(
                          `/admin/trainer-development/actions/${a.id}`,
                          { status, note },
                        )
                      }
                    />
                  ))
                ) : (
                  <p className="text-sm text-[var(--tx-3)]">
                    Aucun objectif proposé.
                  </p>
                )}
              </div>
            </section>
            <label className="block text-sm font-medium">
              Note de suivi / modifications demandées
              <textarea
                className={fieldClass}
                value={note}
                maxLength={6000}
                rows={3}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <section>
              <h3 className="font-semibold">Dossiers annuels</h3>
              {data.reviews.length ? (
                data.reviews.map((r) => (
                  <article
                    key={r.year}
                    className="mt-3 rounded-xl border border-[var(--bd)] p-4"
                  >
                    <h4 className="font-semibold">
                      {r.year} ·{' '}
                      {
                        (
                          {
                            draft: 'À compléter',
                            submitted: 'Soumis',
                            validated: 'Validé',
                            changes_requested: 'À corriger',
                          } as Record<string, string>
                        )[r.status]
                      }
                    </h4>
                    <p className="mt-2 text-sm">
                      {r.no_new_diploma
                        ? 'Absence de nouveau diplôme confirmée.'
                        : 'Diplômes : consulter les pièces jointes.'}
                    </p>
                    <ul className="mt-3 space-y-2">
                      {data.documents
                        .filter((d) => d.year === r.year)
                        .map((d) => (
                          <li key={d.id}>
                            <a
                              className="text-sm text-[var(--accent)] underline"
                              href={`/api/admin/trainer-development/documents/${d.id}`}
                            >
                              {d.file_name} ·{' '}
                              {new Date(d.created_at).toLocaleDateString(
                                'fr-FR',
                              )}
                            </a>
                          </li>
                        ))}
                    </ul>
                    {['submitted', 'validated'].includes(r.status) ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {r.status === 'submitted' ? (
                          <button
                            className={buttonClass}
                            type="button"
                            onClick={() =>
                              void update(
                                `/admin/trainer-development/reviews/${data.selected}/${r.year}`,
                                { status: 'validated', note },
                              )
                            }
                          >
                            Valider le dossier
                          </button>
                        ) : null}
                        <button
                          className="rounded-lg border border-[var(--bd)] px-3 py-2 text-sm"
                          type="button"
                          onClick={() =>
                            void update(
                              `/admin/trainer-development/reviews/${data.selected}/${r.year}`,
                              { status: 'changes_requested', note },
                            )
                          }
                        >
                          Demander des corrections
                        </button>
                      </div>
                    ) : null}
                  </article>
                ))
              ) : (
                <p className="mt-2 text-sm text-[var(--tx-3)]">
                  Aucun dossier ouvert.
                </p>
              )}
            </section>
            <section>
              <h3 className="font-semibold">Bilans de session</h3>
              {data.feedback.map((f) => (
                <details
                  key={f.session_id}
                  className="mt-3 rounded-lg border border-[var(--bd)] p-3"
                >
                  <summary className="cursor-pointer text-sm font-semibold">
                    {f.program_title} · {f.session_date} · {f.satisfaction}/5
                  </summary>
                  <div className="mt-3 space-y-2 text-sm whitespace-pre-wrap">
                    <p>Auto-évaluation : {f.self_evaluation}</p>
                    <p>Points forts : {f.personal_plus}</p>
                    <p>Améliorations : {f.personal_delta}</p>
                    <p>Organisation : {f.environment_plus}</p>
                    <p>Difficultés : {f.environment_delta}</p>
                  </div>
                </details>
              ))}
            </section>
          </fieldset>
        </>
      ) : !message ? (
        <p role="status" className="mt-4 text-sm">
          Chargement du suivi…
        </p>
      ) : null}
    </section>
  );
}
