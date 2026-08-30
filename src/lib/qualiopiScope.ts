import type { QualiopiIndicator, QualiopiScope, TrainingProgram } from '../types';

const CERTIFICATION_SCOPES = new Set<QualiopiScope>(['certifying_training', 'apprenticeship_cfa']);
const CERTIFICATION_ONLY_INDICATOR_IDS = new Set([
  'indicator_21',
  'indicator_22',
  'indicator_23',
  'indicator_24',
  'indicator_25',
  'indicator_27',
]);

function hasCertificationScope(scopes: ReadonlySet<QualiopiScope>) {
  return Array.from(CERTIFICATION_SCOPES).some((scope) => scopes.has(scope));
}

export function getActiveQualiopiScopes(programs: TrainingProgram[]) {
  const scopes = new Set<QualiopiScope>();

  programs.forEach((program) => {
    if (program.isActive === false || program.qualiopiScope === 'out_of_scope') {
      return;
    }

    scopes.add(program.qualiopiScope);
  });

  return scopes;
}

export function isQualiopiIndicatorApplicableToScopes(
  indicator: Pick<QualiopiIndicator, 'id' | 'applicability'>,
  scopes: ReadonlySet<QualiopiScope>
) {
  const certificationScope = hasCertificationScope(scopes);

  if (CERTIFICATION_ONLY_INDICATOR_IDS.has(indicator.id)) {
    return certificationScope;
  }

  if (indicator.applicability === 'cfa_only') {
    return scopes.has('apprenticeship_cfa');
  }

  if (indicator.applicability === 'certifying_only') {
    return certificationScope;
  }

  return true;
}

export function filterApplicableQualiopiIndicators<T extends Pick<QualiopiIndicator, 'id' | 'applicability'>>(
  indicators: T[],
  scopes: ReadonlySet<QualiopiScope>
) {
  return indicators.filter((indicator) => isQualiopiIndicatorApplicableToScopes(indicator, scopes));
}
