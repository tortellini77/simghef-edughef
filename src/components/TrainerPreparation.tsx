import { useEffect, useState } from 'react';
import { portalRequest } from '../lib/trainerDocumentsApi';
interface Preparation {
  state: 'available' | 'expired' | 'end_unconfirmed';
  questionnaireState?: string;
  candidates?: { firstName: string; lastName: string; role: string }[];
  summary?: {
    totalCandidates: number;
    responses: number;
    completed: number;
    partial: number;
    uninterpretable: number;
    knowledgePercent: number | null;
    external: boolean;
    questions: { prompt: string; percent: number }[];
  };
}
export default function TrainerPreparation({
  sessionId,
}: {
  sessionId: string;
}) {
  const [data, setData] = useState<Preparation>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    portalRequest<{ preparation: Preparation }>(
      `/trainer/missions/${encodeURIComponent(sessionId)}/preparation`,
      controller.signal,
    )
      .then((r) => {
        setData(r.preparation);
        setError('');
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [sessionId, attempt]);
  return (
    <section
      className="mt-8 border-t border-[var(--bd)] pt-6"
      aria-labelledby="preparation-title"
    >
      <h2 id="preparation-title" className="text-xl font-semibold">
        Préparer mon intervention
      </h2>
      {error ? (
        <p role="alert" className="mt-3 text-sm">
          {error}{' '}
          <button
            className="font-semibold text-[var(--accent)]"
            onClick={() => setAttempt(attempt + 1)}
          >
            Réessayer
          </button>
        </p>
      ) : !data ? (
        <p role="status" className="mt-3 text-sm">
          Chargement du groupe…
        </p>
      ) : data.state !== 'available' ? (
        <p className="mt-3 text-sm text-[var(--tx-3)]">
          {data.state === 'expired'
            ? 'La période d’accès aux données pédagogiques est terminée (trois mois après la session).'
            : 'La fin de cette session doit être confirmée avant de consulter les données pédagogiques.'}
        </p>
      ) : (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--bd)] p-4">
              <h3 className="font-semibold">
                Le groupe · {data.candidates?.length || 0}
              </h3>
              {data.candidates?.length ? (
                <ul className="mt-3 divide-y divide-[var(--bd)]">
                  {data.candidates.map((p, i) => (
                    <li key={i} className="py-2 text-sm break-words">
                      {p.firstName} {p.lastName}
                      {p.role ? (
                        <span className="block text-[var(--tx-3)]">
                          {p.role}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-[var(--tx-3)]">
                  Aucun candidat inscrit.
                </p>
              )}
            </div>
            <div className="rounded-xl border border-[var(--bd)] p-4">
              <h3 className="font-semibold">Pré-tests du groupe</h3>
              {data.summary ? (
                <div className="mt-3 space-y-2 text-sm text-[var(--tx-2)]">
                  <p>
                    {data.summary.completed} questionnaire(s) terminé(s) sur{' '}
                    {data.summary.totalCandidates} candidats.
                  </p>
                  <p>{data.summary.partial} réponse(s) partielle(s).</p>
                  {data.questionnaireState === 'absent' ? (
                    <p>
                      Aucun questionnaire pré-test actif pour cette formation.
                    </p>
                  ) : null}
                  {!data.summary.responses ? (
                    <p>Aucune réponse enregistrée.</p>
                  ) : null}
                  {data.summary.external ? (
                    <p>
                      Questionnaire externe : résultats non calculables ici.
                    </p>
                  ) : null}
                  {data.summary.uninterpretable ? (
                    <p>
                      {data.summary.uninterpretable} réponse(s) non
                      calculable(s) : version historique ou identité à vérifier.
                    </p>
                  ) : null}
                  {data.summary.knowledgePercent !== null ? (
                    <p className="font-semibold">
                      Connaissances : {data.summary.knowledgePercent} % de
                      bonnes réponses.
                    </p>
                  ) : (
                    <p>Aucun résultat de connaissances calculable.</p>
                  )}
                  {data.summary.questions.map((q, i) => (
                    <p
                      key={i}
                      className="border-t border-[var(--bd)] pt-2 break-words"
                    >
                      {q.prompt} <strong>{q.percent} %</strong>
                    </p>
                  ))}
                  <p className="pt-2 text-xs text-[var(--tx-3)]">
                    Synthèse collective des connaissances. Les auto-évaluations
                    ne sont pas des scores de compétence.
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
