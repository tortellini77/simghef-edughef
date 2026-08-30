import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Download, Loader2 } from 'lucide-react';
import CandidateQuestionnaireBlock from '../components/CandidateQuestionnaireBlock';
import PrivacyNoticePanel from '../components/PrivacyNoticePanel';
import {
  fetchPublicFollowUpQuestionnaire,
  savePublicFollowUpQuestionnaireResponse,
} from '../lib/api';
import {
  buildQuestionnaireAnswersPayload,
  filterQuestionnaireDefinitionForDiscipline,
} from '../lib/questionnaires';
import { AdminTemplates, FollowUpQuestionnaireResponse, PublicFollowUpQuestionnaireContext } from '../types';
import { useParams } from 'react-router-dom';

interface PublicFollowUpQuestionnairePageProps {
  templates?: AdminTemplates | null;
}

function formatLongDate(value: string) {
  if (!value) {
    return '';
  }

  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export default function PublicFollowUpQuestionnairePage({ templates }: PublicFollowUpQuestionnairePageProps) {
  const { token = '' } = useParams();
  const [context, setContext] = useState<PublicFollowUpQuestionnaireContext | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [response, setResponse] = useState<FollowUpQuestionnaireResponse | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setFeedback(null);

    void fetchPublicFollowUpQuestionnaire(token).then((result) => {
      if (!isMounted) {
        return;
      }

      if (!result.ok) {
        setContext(null);
        setResponse(null);
        setAnswers({});
        setFeedback({ tone: 'error', message: result.message });
        setIsLoading(false);
        return;
      }

      setContext(result.context);
      setResponse(result.context.response ?? null);
      setAnswers(result.context.response?.answers ?? {});
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
    };
  }, [token]);

  const sessionSummary = useMemo(() => {
    if (!context) {
      return '';
    }

    return [formatLongDate(context.sessionDate), context.sessionSite, context.sessionRoom]
      .filter(Boolean)
      .join(' · ');
  }, [context]);

  const effectiveDefinition = useMemo(() => {
    if (!context?.definition) {
      return null;
    }

    return filterQuestionnaireDefinitionForDiscipline(context.definition, context.respondentDiscipline);
  }, [context]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!context || !effectiveDefinition || effectiveDefinition.questions.length === 0 || context.sourceMode === 'url') {
      return;
    }

    const payload = buildQuestionnaireAnswersPayload(effectiveDefinition, answers, true);
    setIsSaving(true);
    setFeedback(null);

    try {
      const result = await savePublicFollowUpQuestionnaireResponse(token, { answers: payload });
      setFeedback({
        tone: result.ok ? 'success' : 'error',
        message: result.message,
      });

      if (result.ok) {
        setResponse(result.response);
        setAnswers(result.response.answers);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="public-site-shell public-site-shell--tinted-cards min-h-screen page-bg-gradient text-[var(--tx-1)]">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <section className="site-content-swap overflow-hidden rounded-[2rem] border border-[var(--bd)] bg-[var(--bg-surface)] p-6 shadow-[0_24px_64px_rgba(2,6,23,0.18)] sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--accent)]">
                Questionnaire à distance
              </p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--tx-1)]">
                Retour d&apos;expérience à 3 mois
              </h1>
              <p className="mt-4 text-base leading-7 text-[var(--tx-2)]">
                Merci de prendre quelques minutes pour nous aider à mesurer ce que la formation a réellement apporté à
                votre pratique.
              </p>
            </div>
            {response?.completedAt ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-[var(--badge-ok-bg)] px-4 py-2 text-sm font-semibold text-[var(--badge-ok-tx)]">
                <CheckCircle2 className="h-4 w-4" />
                Répondu le {formatLongDate(response.completedAt)}
              </span>
            ) : null}
          </div>

          {isLoading ? (
            <div className="mt-8 flex items-center gap-3 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-4 py-5 text-sm text-[var(--tx-2)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Chargement du questionnaire...
            </div>
          ) : !context ? (
            <div className="mt-8 rounded-xl border border-[var(--bd)] bg-[var(--card-bg)] px-5 py-5">
              <p className="text-sm font-semibold text-[var(--tx-1)]">Lien indisponible</p>
              <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
                {feedback?.message || "Le lien de questionnaire n'est plus valide."}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <section className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--card-bg)] p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-3xl">
                    <p className="text-sm font-semibold text-[var(--tx-1)]">{context.programTitle}</p>
                    <p className="mt-2 flex items-center gap-2 text-sm text-[var(--tx-3)]">
                      <CalendarDays className="h-4 w-4 text-[var(--accent)]" />
                      {sessionSummary}
                    </p>
                    <p className="mt-4 text-sm leading-7 text-[var(--tx-2)]">{context.introductionText}</p>
                  </div>
                  {context.supportUrl ? (
                    <a
                      href={context.supportUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--card-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--badge-info-bg)]"
                    >
                      <Download className="h-4 w-4" />
                      {context.supportLabel || 'Support complémentaire'}
                    </a>
                  ) : null}
                </div>
              </section>

              <PrivacyNoticePanel variant="questionnaire" templates={templates} />

              {feedback ? (
                <div
                  className={`rounded-xl px-4 py-3 text-sm ${
                    feedback.tone === 'success'
                      ? 'border border-green-100 bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]'
                      : 'border border-red-100 bg-[var(--badge-err-bg)] text-[var(--badge-err-tx)]'
                  }`}
                >
                  {feedback.message}
                </div>
              ) : null}

              {context.sourceMode === 'url' && context.primaryExternalUrl ? (
                <section className="overflow-hidden rounded-[1.35rem] border border-[var(--bd)] bg-[var(--card-bg)] shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bd)] px-5 py-4">
                    <div>
                      <p className="text-sm font-semibold text-[var(--tx-1)]">Questionnaire externe</p>
                      <p className="mt-1 text-sm text-[var(--tx-2)]">
                        Le questionnaire J+90 de cette formation est diffusé via un lien externe.
                      </p>
                    </div>
                    <a
                      href={context.primaryExternalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)]"
                    >
                      <Download className="h-4 w-4" />
                      Ouvrir le questionnaire externe
                    </a>
                  </div>
                  <div className="h-[70vh] min-h-[28rem] bg-[var(--bg)]">
                    <iframe
                      src={context.primaryExternalUrl}
                      title={`Questionnaire J+90 - ${context.programTitle}`}
                      className="h-full w-full border-0 bg-white"
                    />
                  </div>
                </section>
              ) : effectiveDefinition && effectiveDefinition.questions.length > 0 ? (
                <>
                  <CandidateQuestionnaireBlock
                    definition={effectiveDefinition}
                    answers={answers}
                    onAnswerChange={(questionId, value) =>
                      setAnswers((current) => ({
                        ...current,
                        [questionId]: value,
                      }))
                    }
                  />

                  <div className="flex flex-wrap items-center justify-end gap-3">
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-hover)] disabled:cursor-wait disabled:bg-blue-400"
                    >
                      {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                      {isSaving ? 'Enregistrement...' : 'Enregistrer mes réponses'}
                    </button>
                  </div>
                </>
              ) : effectiveDefinition ? (
                <section className="rounded-[1.35rem] border border-[var(--bd)] bg-[var(--card-bg)] p-5 shadow-sm">
                  <p className="text-sm font-semibold text-[var(--tx-1)]">Aucune question ciblée pour ce profil</p>
                  <p className="mt-2 text-sm leading-7 text-[var(--tx-2)]">
                    Ce questionnaire ne comporte pas encore de questions visibles pour votre profil professionnel.
                  </p>
                </section>
              ) : null}
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
