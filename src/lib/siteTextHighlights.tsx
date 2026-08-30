import { Fragment, ReactNode } from 'react';
import { SiteTextHighlight, SiteTextHighlightTone } from '../types';

export const SITE_TEXT_HIGHLIGHT_TONE_OPTIONS: Array<{
  value: SiteTextHighlightTone;
  label: string;
  swatchClassName: string;
}> = [
  {
    value: 'blue',
    label: 'Bleu',
    swatchClassName: 'bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500',
  },
  {
    value: 'fire',
    label: 'Feu / flamme',
    swatchClassName: 'bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500',
  },
  {
    value: 'emerald',
    label: 'Émeraude',
    swatchClassName: 'bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-400',
  },
  {
    value: 'rose',
    label: 'Rose',
    swatchClassName: 'bg-gradient-to-r from-fuchsia-300 via-rose-300 to-pink-500',
  },
];

export function getHighlightToneClass(tone: SiteTextHighlightTone) {
  switch (tone) {
    case 'fire':
      return 'bg-gradient-to-r from-amber-300 via-orange-400 to-rose-500 bg-clip-text text-transparent';
    case 'emerald':
      return 'bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-400 bg-clip-text text-transparent';
    case 'rose':
      return 'bg-gradient-to-r from-fuchsia-300 via-rose-300 to-pink-500 bg-clip-text text-transparent';
    case 'blue':
    default:
      return 'bg-gradient-to-r from-cyan-300 via-sky-300 to-blue-500 bg-clip-text text-transparent';
  }
}

export function resolveLegacyHighlight(
  highlights: SiteTextHighlight[] | undefined,
  legacyHighlight = ''
): SiteTextHighlight[] {
  if (Array.isArray(highlights)) {
    return highlights.filter((item) => item.text.trim().length > 0);
  }

  const normalizedLegacyHighlight = legacyHighlight.trim();
  return normalizedLegacyHighlight ? [{ text: normalizedLegacyHighlight, tone: 'blue' }] : [];
}

export function mergeSiteTextHighlights(...groups: Array<SiteTextHighlight[] | undefined>) {
  const seen = new Set<string>();
  const merged: SiteTextHighlight[] = [];

  groups.forEach((group) => {
    (group ?? []).forEach((item) => {
      const text = item.text.trim();
      if (!text || seen.has(text)) {
        return;
      }

      seen.add(text);
      merged.push(item);
    });
  });

  return merged;
}

export function renderHighlightedText(text: string, highlights: SiteTextHighlight[] | undefined): ReactNode {
  const normalizedText = typeof text === 'string' ? text : '';
  const normalizedHighlights = Array.isArray(highlights)
    ? highlights.filter((item) => item.text.trim().length > 0)
    : [];

  if (!normalizedText || normalizedHighlights.length === 0) {
    return normalizedText;
  }

  const matches = normalizedHighlights.flatMap((highlight, highlightIndex) =>
    findHighlightRanges(normalizedText, highlight.text).map((range, rangeIndex) => ({
      ...range,
      tone: highlight.tone,
      key: `${highlightIndex}-${range.start}-${rangeIndex}`,
    }))
  );

  if (matches.length === 0) {
    return normalizedText;
  }

  const mergedMatches = matches
    .sort((left, right) => left.start - right.start || right.end - left.end)
    .reduce<Array<{ start: number; end: number; tone: SiteTextHighlightTone; key: string }>>((accumulator, match) => {
      const last = accumulator[accumulator.length - 1];
      if (last && match.start < last.end) {
        return accumulator;
      }
      accumulator.push(match);
      return accumulator;
    }, []);

  let cursor = 0;
  const segments: ReactNode[] = [];

  mergedMatches.forEach((match) => {
    if (cursor < match.start) {
      segments.push(
        <Fragment key={`text-${cursor}-${match.start}`}>{normalizedText.slice(cursor, match.start)}</Fragment>
      );
    }

    segments.push(
      <span key={`highlight-${match.key}`} className={getHighlightToneClass(match.tone)}>
        {normalizedText.slice(match.start, match.end)}
      </span>
    );

    cursor = match.end;
  });

  if (cursor < normalizedText.length) {
    segments.push(<Fragment key={`text-${cursor}-end`}>{normalizedText.slice(cursor)}</Fragment>);
  }

  return <>{segments}</>;
}

function findHighlightRanges(text: string, highlightedText: string) {
  const normalizedHighlight = highlightedText.trim();
  if (!normalizedHighlight) {
    return [];
  }

  const ranges: Array<{ start: number; end: number }> = [];
  let searchIndex = 0;

  while (searchIndex < text.length) {
    const matchIndex = text.indexOf(normalizedHighlight, searchIndex);
    if (matchIndex === -1) {
      break;
    }

    ranges.push({
      start: matchIndex,
      end: matchIndex + normalizedHighlight.length,
    });

    searchIndex = matchIndex + normalizedHighlight.length;
  }

  return ranges;
}
