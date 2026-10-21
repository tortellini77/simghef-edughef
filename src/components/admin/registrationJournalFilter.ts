import type { DocumentTimelineEntry } from '../../lib/adminInsights';
import { DOCUMENT_STAGE_LABELS } from '../../types';

type JournalChannelFilter = 'all' | 'email' | 'pdf' | 'tablet';
type JournalStatusFilter = 'all' | 'planned' | 'generated' | 'sent' | 'opened' | 'failed';
type JournalTimingFilter = 'all' | 'today' | 'past_due' | 'upcoming';

export interface JournalFilters {
  searchTerm: string;
  channel: JournalChannelFilter;
  status: JournalStatusFilter;
  timing: JournalTimingFilter;
}

export function filterDocumentTimelineEntries(
  documentTimelineEntries: DocumentTimelineEntry[],
  { searchTerm, channel, status, timing }: JournalFilters,
  todayIsoDate: string
) {
  const normalizedSearchTerm = searchTerm.trim().toLocaleLowerCase('fr');

  return documentTimelineEntries.filter((entry) => {
    if (normalizedSearchTerm) {
      const haystack = [
        entry.program.title,
        entry.session.site,
        entry.session.room,
        entry.document.title,
        entry.timingLabel,
        DOCUMENT_STAGE_LABELS[entry.assignment.stage],
      ]
        .join(' ')
        .toLocaleLowerCase('fr');

      if (!haystack.includes(normalizedSearchTerm)) {
        return false;
      }
    }

    if (channel !== 'all') {
      const hasMatchingChannel = Object.values(entry.channelStatuses).some(
        (channelStatus) => channelStatus && channelStatus.channel === channel
      );
      if (!hasMatchingChannel) {
        return false;
      }
    }

    if (status !== 'all') {
      const hasMatchingStatus = Object.values(entry.channelStatuses).some((channelStatus) => {
        if (!channelStatus) {
          return false;
        }

        if (status === 'planned') {
          return channelStatus.source === 'planned' || channelStatus.status === 'planned';
        }

        return channelStatus.status === status;
      });

      if (!hasMatchingStatus) {
        return false;
      }
    }

    if (timing !== 'all') {
      const targetDateKey = entry.targetDate ? entry.targetDate.toISOString().slice(0, 10) : '';

      if (timing === 'today' && targetDateKey !== todayIsoDate) {
        return false;
      }

      if (timing === 'past_due' && (!targetDateKey || targetDateKey >= todayIsoDate)) {
        return false;
      }

      if (timing === 'upcoming' && (!targetDateKey || targetDateKey <= todayIsoDate)) {
        return false;
      }
    }

    return true;
  });
}
