import {
  TRAINING_CATEGORY_LABELS,
  TRAINING_SUBCATEGORY_LABELS,
  TrainingCategory,
  TrainingProgram,
  TrainingSubcategory,
} from '../types';

export interface ClassificationStyle {
  label: string;
  badgeClassName: string;
  dotClassName: string;
  rowHoverClassName: string;
  titleClassName: string;
  heroClassName: string;
  heroTextClassName: string;
  heroMutedTextClassName: string;
  heroImageClassName: string;
}

const CATEGORY_STYLES: Record<TrainingCategory, ClassificationStyle> = {
  crisis: {
    label: TRAINING_CATEGORY_LABELS.crisis,
    badgeClassName: 'badge badge-err',
    dotClassName: 'bg-rose-500',
    rowHoverClassName: 'hover:bg-[var(--badge-err-bg)]',
    titleClassName: 'text-[var(--badge-err-tx)]',
    heroClassName: 'bg-[var(--badge-err-bg)] border border-[var(--badge-err-bd)]',
    heroTextClassName: 'text-[var(--tx-1)]',
    heroMutedTextClassName: 'text-[var(--tx-2)]',
    heroImageClassName: 'bg-[var(--badge-err-bg)] ring-[var(--badge-err-bd)]',
  },
  human_factors: {
    label: TRAINING_CATEGORY_LABELS.human_factors,
    badgeClassName: 'badge badge-off',
    dotClassName: 'bg-[var(--badge-off-tx)]',
    rowHoverClassName: 'hover:bg-[var(--card-bg)]',
    titleClassName: 'text-[var(--tx-1)]',
    heroClassName: 'bg-[var(--bg-raised)] border border-[var(--bd)]',
    heroTextClassName: 'text-[var(--tx-1)]',
    heroMutedTextClassName: 'text-[var(--tx-2)]',
    heroImageClassName: 'bg-[var(--bg-raised)] ring-[var(--bd)]',
  },
  procedures: {
    label: TRAINING_CATEGORY_LABELS.procedures,
    badgeClassName: 'badge badge-ok',
    dotClassName: 'bg-emerald-500',
    rowHoverClassName: 'hover:bg-[var(--badge-ok-bg)]',
    titleClassName: 'text-[var(--badge-ok-tx)]',
    heroClassName: 'bg-[var(--badge-ok-bg)] border border-[var(--badge-ok-bd)]',
    heroTextClassName: 'text-[var(--tx-1)]',
    heroMutedTextClassName: 'text-[var(--tx-2)]',
    heroImageClassName: 'bg-[var(--badge-ok-bg)] ring-[var(--badge-ok-bd)]',
  },
  regulatory: {
    label: TRAINING_CATEGORY_LABELS.regulatory,
    badgeClassName: 'badge badge-warn',
    dotClassName: 'bg-orange-500',
    rowHoverClassName: 'hover:bg-[var(--badge-warn-bg)]',
    titleClassName: 'text-[var(--badge-warn-tx)]',
    heroClassName: 'bg-[var(--badge-warn-bg)] border border-[var(--badge-warn-bd)]',
    heroTextClassName: 'text-[var(--tx-1)]',
    heroMutedTextClassName: 'text-[var(--tx-2)]',
    heroImageClassName: 'bg-orange-100/70 ring-orange-100',
  },
};

const SUBCATEGORY_STYLES: Record<TrainingSubcategory, ClassificationStyle> = {
  obstetrics: {
    label: TRAINING_SUBCATEGORY_LABELS.obstetrics,
    badgeClassName: 'badge badge-err',
    dotClassName: 'bg-rose-400',
    rowHoverClassName: 'hover:bg-[var(--badge-err-bg)]',
    titleClassName: 'text-rose-700',
    heroClassName: 'bg-[var(--badge-err-bg)] border border-[var(--badge-err-bd)]',
    heroTextClassName: 'text-[var(--tx-1)]',
    heroMutedTextClassName: 'text-[var(--tx-2)]',
    heroImageClassName: 'bg-[var(--badge-err-bg)] ring-[var(--badge-err-bd)]',
  },
  pediatrics_neonatology: {
    label: TRAINING_SUBCATEGORY_LABELS.pediatrics_neonatology,
    badgeClassName: 'bg-[#fff0e8] text-[#c95f3d] ring-1 ring-inset ring-[#f6c0aa]',
    dotClassName: 'bg-[#f29b7a]',
    rowHoverClassName: 'hover:bg-[#fff7f2]',
    titleClassName: 'text-[#b85739]',
    heroClassName: 'bg-[var(--bg-raised)] border border-[var(--bd)]',
    heroTextClassName: 'text-[#6f2f1e]',
    heroMutedTextClassName: 'text-[#9c4e35]',
    heroImageClassName: 'bg-[#fff0e8] ring-[#f6c0aa]',
  },
  critical_care: {
    label: TRAINING_SUBCATEGORY_LABELS.critical_care,
    badgeClassName: 'bg-violet-500/10 text-violet-700 ring-1 ring-inset ring-[var(--accent-border)]',
    dotClassName: 'bg-violet-500/100',
    rowHoverClassName: 'hover:bg-violet-500/10',
    titleClassName: 'text-violet-700',
    heroClassName: 'bg-violet-500/10 border border-violet-500/20',
    heroTextClassName: 'text-[var(--tx-1)]',
    heroMutedTextClassName: 'text-[var(--tx-2)]',
    heroImageClassName: 'bg-[var(--accent-subtle)] ring-[var(--accent-border)]',
  },
  psychiatry: {
    label: TRAINING_SUBCATEGORY_LABELS.psychiatry,
    badgeClassName: 'bg-[var(--badge-warn-bg)] text-amber-700 ring-1 ring-inset ring-[var(--badge-warn-bd)]',
    dotClassName: 'bg-amber-400',
    rowHoverClassName: 'hover:bg-[var(--badge-warn-bg)]',
    titleClassName: 'text-amber-700',
    heroClassName: 'bg-[var(--badge-warn-bg)] border border-[var(--badge-warn-bd)]',
    heroTextClassName: 'text-[var(--tx-1)]',
    heroMutedTextClassName: 'text-[var(--tx-2)]',
    heroImageClassName: 'bg-[var(--badge-warn-bg)] ring-[var(--badge-warn-bd)]',
  },
  care_units: {
    label: TRAINING_SUBCATEGORY_LABELS.care_units,
    badgeClassName: 'badge badge-info',
    dotClassName: 'bg-sky-400',
    rowHoverClassName: 'hover:bg-[var(--badge-info-bg)]',
    titleClassName: 'text-sky-700',
    heroClassName: 'bg-sky-500/10 border border-sky-500/20',
    heroTextClassName: 'text-[var(--tx-1)]',
    heroMutedTextClassName: 'text-[var(--tx-2)]',
    heroImageClassName: 'bg-sky-100/70 ring-sky-100',
  },
};

export const TRAINING_CATEGORY_OPTIONS = (Object.keys(TRAINING_CATEGORY_LABELS) as TrainingCategory[]).map(
  (value) => ({
    value,
    label: TRAINING_CATEGORY_LABELS[value],
  })
);

export const TRAINING_SUBCATEGORY_OPTIONS = (
  Object.keys(TRAINING_SUBCATEGORY_LABELS) as TrainingSubcategory[]
).map((value) => ({
  value,
  label: TRAINING_SUBCATEGORY_LABELS[value],
}));

export function getCategoryStyle(category: TrainingCategory): ClassificationStyle {
  return CATEGORY_STYLES[category];
}

export function getSubcategoryStyle(subcategory: TrainingSubcategory): ClassificationStyle {
  return SUBCATEGORY_STYLES[subcategory];
}

export function getProgramStyleBundle(program: Pick<TrainingProgram, 'category' | 'subcategories'>) {
  const categoryStyle = getCategoryStyle(program.category);
  const subcategoryStyles = program.subcategories.map(getSubcategoryStyle);

  return {
    categoryStyle,
    subcategoryStyles,
    markerStyles: [categoryStyle, ...subcategoryStyles],
    classificationLabel: [categoryStyle.label, ...subcategoryStyles.map((style) => style.label)].join(' · '),
  };
}
