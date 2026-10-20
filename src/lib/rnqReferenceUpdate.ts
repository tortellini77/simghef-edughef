import type { QualiopiCriterionId, QualiopiEvidenceItem } from '../types';

const QUALIOPI_CRITERION_IDS = new Set<string>([
  'criterion_1',
  'criterion_2',
  'criterion_3',
  'criterion_4',
  'criterion_5',
  'criterion_6',
  'criterion_7',
]);

function isQualiopiCriterionId(value: string): value is QualiopiCriterionId {
  return QUALIOPI_CRITERION_IDS.has(value);
}

export interface RnqReferenceImport {
  version: string;
  effectiveDate?: string;
  sourceUrl?: string;
  indicators: Array<{ id: string; number: number; criterionId: string; title: string; replaces?: string[] }>;
}

export interface RnqMigrationProposal {
  evidenceId: string;
  title: string;
  fromIndicatorId: string;
  toIndicatorId?: string;
  toCriterionId?: string;
  confidence: 'certain' | 'review';
  reason: string;
}

export function parseRnqReferenceImport(value: unknown): RnqReferenceImport | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  const version = typeof candidate.version === 'string' ? candidate.version.trim() : '';
  const indicators = Array.isArray(candidate.indicators)
    ? candidate.indicators
        .map((item) => {
          const row = item && typeof item === 'object' ? item as Record<string, unknown> : {};
          return {
            id: typeof row.id === 'string' ? row.id.trim() : '',
            number: typeof row.number === 'number' ? row.number : Number(row.number),
            criterionId: typeof row.criterionId === 'string' ? row.criterionId.trim() : '',
            title: typeof row.title === 'string' ? row.title.trim() : '',
            replaces: Array.isArray(row.replaces) ? row.replaces.filter((id): id is string => typeof id === 'string') : [],
          };
        })
        .filter((item) => item.id && item.criterionId && item.title && Number.isFinite(item.number))
    : [];
  return version && indicators.length > 0
    ? { version, effectiveDate: typeof candidate.effectiveDate === 'string' ? candidate.effectiveDate : undefined, sourceUrl: typeof candidate.sourceUrl === 'string' ? candidate.sourceUrl : undefined, indicators }
    : null;
}

export function buildRnqMigrationProposals(items: QualiopiEvidenceItem[], reference: RnqReferenceImport): RnqMigrationProposal[] {
  return items.map((item) => {
    const direct = reference.indicators.find((indicator) => indicator.id === item.indicatorId);
    const replacement = reference.indicators.find((indicator) => indicator.replaces?.includes(item.indicatorId));
    const target = direct ?? replacement;
    return {
      evidenceId: item.id,
      title: item.title,
      fromIndicatorId: item.indicatorId,
      toIndicatorId: target?.id,
      toCriterionId: target?.criterionId,
      confidence: direct || replacement ? 'certain' : 'review',
      reason: direct ? 'Identifiant conservé dans le nouveau référentiel.' : replacement ? 'Correspondance explicitement déclarée dans replaces.' : 'Aucune correspondance structurée : validation humaine requise.',
    };
  });
}

export function applyCertainRnqMigration(
  items: QualiopiEvidenceItem[],
  proposals: RnqMigrationProposal[]
): QualiopiEvidenceItem[] {
  const proposalByEvidence = new Map(proposals.map((proposal) => [proposal.evidenceId, proposal]));
  return items.map((item) => {
    const proposal = proposalByEvidence.get(item.id);
    return proposal?.confidence === 'certain' &&
      proposal.toIndicatorId &&
      proposal.toCriterionId &&
      isQualiopiCriterionId(proposal.toCriterionId)
      ? { ...item, indicatorId: proposal.toIndicatorId, criterionId: proposal.toCriterionId }
      : item;
  });
}
