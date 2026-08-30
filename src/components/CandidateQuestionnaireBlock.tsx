import type { ReactNode } from 'react';
import { Heart, Star } from 'lucide-react';
import { AdminTemplates, CandidateQuestionnaireChoice, CandidateQuestionnaireQuestion } from '../types';
import {
  countAnsweredQuestionnaireItems,
  getQuestionnaireSelectedValues,
  serializeMultipleChoiceAnswer,
} from '../lib/questionnaires';

interface CandidateQuestionnaireBlockProps {
  definition: AdminTemplates['candidateQuestionnaires'][keyof AdminTemplates['candidateQuestionnaires']];
  answers: Record<string, string>;
  onAnswerChange: (questionId: string, value: string) => void;
}

function getKnowledgeQuestionLabel(
  stage: CandidateQuestionnaireBlockProps['definition']['stage'],
  kind: CandidateQuestionnaireQuestion['kind']
) {
  if (kind === 'multiple_choice') {
    if (stage === 'post_test') {
      return 'Choix multiples corrigé';
    }
    if (stage === 'follow_up') {
      return 'Choix multiples de transfert';
    }
    return 'Choix multiples';
  }

  if (stage === 'post_test') {
    return 'Choix simple corrigé';
  }
  if (stage === 'follow_up') {
    return 'QCM de transfert';
  }
  return 'Choix simple';
}

function getKnowledgeSummaryLabel(stage: CandidateQuestionnaireBlockProps['definition']['stage']) {
  if (stage === 'post_test') {
    return 'Questions corrigées';
  }
  if (stage === 'follow_up') {
    return 'Questions de transfert';
  }
  return 'Questions de connaissance';
}

function getNonKnowledgeQuestionLabel(
  stage: CandidateQuestionnaireBlockProps['definition']['stage'],
  kind: CandidateQuestionnaireQuestion['kind']
) {
  if (kind === 'text') {
    return 'Réponse libre';
  }

  if (stage === 'satisfaction') {
    return kind === 'multiple_choice' ? 'Choix multiples' : 'Note de satisfaction';
  }

  return kind === 'multiple_choice' ? 'Choix multiples' : 'Auto-positionnement';
}

function getNonKnowledgeSummaryLabel(stage: CandidateQuestionnaireBlockProps['definition']['stage']) {
  return stage === 'satisfaction' ? 'Satisfaction cumulée' : 'Auto-positionnement';
}

function RadioPill({
  checked,
  content,
  onChange,
}: {
  checked: boolean;
  content: ReactNode;
  onChange: () => void;
}) {
  return (
    <label
      className={`inline-flex w-full items-start gap-3 rounded-[1.2rem] border px-4 py-3 text-sm shadow-sm transition sm:w-auto sm:items-center ${
        checked
          ? 'border-blue-300 bg-[var(--badge-info-bg)] text-[var(--badge-info-tx)]'
          : 'border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-2)] hover:border-[var(--accent-border)] hover:bg-[var(--badge-info-bg)]/40'
      }`}
    >
      <input type="radio" checked={checked} onChange={onChange} className="mt-0.5 sm:mt-0" />
      {content}
    </label>
  );
}

function CheckboxPill({
  checked,
  content,
  onChange,
}: {
  checked: boolean;
  content: ReactNode;
  onChange: () => void;
}) {
  return (
    <label
      className={`inline-flex w-full items-start gap-3 rounded-[1.2rem] border px-4 py-3 text-sm shadow-sm transition sm:w-auto sm:items-center ${
        checked
          ? 'border-emerald-300 bg-[var(--badge-ok-bg)] text-[var(--badge-ok-tx)]'
          : 'border-[var(--bd)] bg-[var(--card-bg)] text-[var(--tx-2)] hover:border-[var(--accent-border)] hover:bg-[var(--badge-info-bg)]/40'
      }`}
    >
      <input type="checkbox" checked={checked} onChange={onChange} className="mt-0.5 sm:mt-0" />
      {content}
    </label>
  );
}

function getQuestionnaireScaleStyle(definition: CandidateQuestionnaireBlockProps['definition']) {
  if (
    definition.scaleStyle === 'hearts' ||
    definition.scaleStyle === 'stars' ||
    definition.scaleStyle === 'dots' ||
    definition.scaleStyle === 'numbers'
  ) {
    return definition.scaleStyle;
  }

  return definition.stage === 'satisfaction' ? 'hearts' : 'numbers';
}

function getChoiceScore(option: CandidateQuestionnaireChoice, index: number) {
  return Number.isFinite(option.score) ? Math.max(1, Math.min(5, Math.round(option.score))) : index + 1;
}

function stripChoiceScalePrefix(label: string) {
  const normalized = label.trim();
  const match = normalized.match(/^\d+\s*[-–]\s*(.+)$/);
  return match ? match[1] : normalized;
}

function isFivePointRatingQuestion(question: CandidateQuestionnaireQuestion) {
  return (
    question.kind === 'single_choice' &&
    question.evaluationMode !== 'knowledge_check' &&
    question.options.length === 5 &&
    question.options.every((option, index) => getChoiceScore(option, index) === index + 1)
  );
}

function renderScaleMarks(style: 'numbers' | 'hearts' | 'stars' | 'dots', score: number) {
  if (style === 'numbers') {
    return (
      <span className="inline-flex min-w-[3rem] items-center justify-center rounded-full border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)] px-3 py-1 text-sm font-bold text-[var(--accent)]">
        {score}/5
      </span>
    );
  }

  if (style === 'dots') {
    return (
      <span className="inline-flex items-center gap-1">
        {Array.from({ length: 5 }, (_, index) => (
          <span
            key={index}
            className={`h-2.5 w-2.5 rounded-full ${index < score ? 'bg-[var(--accent)]' : 'bg-[var(--bd)]'}`}
          />
        ))}
      </span>
    );
  }

  const Icon = style === 'stars' ? Star : Heart;
  const activeClass =
    style === 'stars' ? 'fill-amber-400 text-amber-400' : 'fill-rose-500 text-rose-500';

  return (
    <span className="inline-flex items-center gap-1">
      {Array.from({ length: 5 }, (_, index) => (
        <Icon
          key={index}
          className={`h-4 w-4 ${index < score ? activeClass : 'text-[var(--tx-4)]'}`}
        />
      ))}
    </span>
  );
}

function buildChoiceContent(
  definition: CandidateQuestionnaireBlockProps['definition'],
  question: CandidateQuestionnaireQuestion,
  option: CandidateQuestionnaireChoice,
  optionIndex: number
) {
  if (!isFivePointRatingQuestion(question)) {
    return option.label;
  }

  const style = getQuestionnaireScaleStyle(definition);
  const score = getChoiceScore(option, optionIndex);
  const helperLabel = stripChoiceScalePrefix(option.label);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {renderScaleMarks(style, score)}
        <span className="font-semibold text-[var(--tx-1)]">{helperLabel}</span>
      </div>
      <span className="text-xs text-[var(--tx-3)]">Note {score} sur 5</span>
    </div>
  );
}

export default function CandidateQuestionnaireBlock({
  definition,
  answers,
  onAnswerChange,
}: CandidateQuestionnaireBlockProps) {
  const answeredCount = countAnsweredQuestionnaireItems(definition, answers);
  const knowledgeQuestionCount = definition.questions.filter(
    (question) =>
      (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
      question.evaluationMode === 'knowledge_check'
  ).length;
  const selfAssessmentQuestionCount = definition.questions.filter(
    (question) =>
      (question.kind === 'single_choice' || question.kind === 'multiple_choice') &&
      question.evaluationMode !== 'knowledge_check'
  ).length;
  const knowledgeSummary =
    knowledgeQuestionCount > 0 && answers.knowledgeCorrectCount && answers.knowledgeQuestionCount
      ? `${answers.knowledgeCorrectCount}/${answers.knowledgeQuestionCount}`
      : null;
  const selfAssessmentScoreSummary =
    definition.scoringMode === 'sum' && selfAssessmentQuestionCount > 0 && answers.selfAssessmentScoreTotal && answers.selfAssessmentScoreMax
      ? `${answers.selfAssessmentScoreTotal}/${answers.selfAssessmentScoreMax}`
      : null;

  return (
    <section className="rounded-[1.2rem] border border-[var(--bd)] bg-[var(--card-bg)] p-4 shadow-sm sm:rounded-[1.35rem] sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
        <div>
          <h3 className="text-lg font-bold text-[var(--tx-1)] sm:text-xl">{definition.title}</h3>
          <p className="mt-1 text-xs text-[var(--tx-3)] sm:hidden">{definition.questions.length} question(s) à compléter</p>
          <p className="mt-2 hidden max-w-3xl text-sm leading-7 text-[var(--tx-3)] sm:block">{definition.description}</p>
        </div>
        <div className="w-full rounded-[1rem] border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)]/70 px-4 py-3 text-sm text-[var(--badge-info-tx)] sm:w-auto sm:rounded-[1.1rem]">
          <p className="font-semibold text-[var(--tx-1)]">
            {answeredCount} / {definition.questions.length} réponse(s)
          </p>
          {knowledgeSummary ? (
            <p className="mt-1 text-xs text-[var(--tx-2)]">
              {getKnowledgeSummaryLabel(definition.stage)} : {knowledgeSummary} juste(s)
            </p>
          ) : null}
          {selfAssessmentScoreSummary ? (
            <p className="mt-1 text-xs text-[var(--tx-2)]">
              {getNonKnowledgeSummaryLabel(definition.stage)} : {selfAssessmentScoreSummary}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-5 space-y-4">
        {definition.questions.map((question, index) => (
          <div
            key={question.id}
            className="rounded-[1.1rem] border border-[var(--bd)] bg-[var(--bg-raised)] p-3 shadow-sm sm:rounded-[1.2rem] sm:p-4"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--badge-info-bg)] text-sm font-bold text-[var(--accent)]">
                {index + 1}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start gap-2">
                  <p className="text-sm font-semibold text-[var(--tx-1)]">
                    {question.prompt}
                    {question.required ? <span className="ml-1 text-[var(--accent)]">*</span> : null}
                  </p>
                  <span className="rounded-full border border-[var(--accent-subtle)] bg-[var(--badge-info-bg)]/50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
                    {question.evaluationMode === 'knowledge_check'
                      ? getKnowledgeQuestionLabel(definition.stage, question.kind)
                      : getNonKnowledgeQuestionLabel(definition.stage, question.kind)}
                  </span>
                </div>
                {question.kind === 'single_choice' ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {question.options.map((option, optionIndex) => (
                      <RadioPill
                        key={option.id}
                        checked={answers[question.id] === option.value}
                        content={buildChoiceContent(definition, question, option, optionIndex)}
                        onChange={() => onAnswerChange(question.id, option.value)}
                      />
                    ))}
                  </div>
                ) : question.kind === 'multiple_choice' ? (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--tx-3)]">
                      Plusieurs réponses possibles
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {question.options.map((option, optionIndex) => {
                        const selectedValues = getQuestionnaireSelectedValues(question, answers[question.id]);
                        const checked = selectedValues.includes(option.value);
                        return (
                          <CheckboxPill
                            key={option.id}
                            checked={checked}
                            content={buildChoiceContent(definition, question, option, optionIndex)}
                            onChange={() => {
                              const nextSelectedValues = checked
                                ? selectedValues.filter((value) => value !== option.value)
                                : [...selectedValues, option.value];
                              onAnswerChange(
                                question.id,
                                nextSelectedValues.length > 0 ? serializeMultipleChoiceAnswer(nextSelectedValues) : ''
                              );
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <textarea
                    value={answers[question.id] ?? ''}
                    onChange={(event) => onAnswerChange(question.id, event.target.value)}
                    rows={4}
                    placeholder={question.placeholder || 'Votre réponse'}
                    className="mt-4 block w-full rounded-xl border border-[var(--bd-input)] bg-[var(--bg-input)] px-3.5 py-2.5 text-[var(--tx-1)] shadow-sm transition-all focus:border-[var(--bd-input-focus)] focus:bg-[var(--bg-input-focus)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-subtle)]"
                  />
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
