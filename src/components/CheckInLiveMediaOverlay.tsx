import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Presentation, X } from 'lucide-react';
import { fetchCheckInLiveMedia, getCheckInLiveMediaStreamUrl } from '../lib/api';
import { CheckInLiveMedia } from '../types';

interface CheckInLiveMediaOverlayProps {
  sessionId?: string;
  participantEmail?: string;
  participantDiscipline?: CheckInLiveMedia['audience']['discipline'];
}

function getMediaUrl(media: CheckInLiveMedia | null) {
  return media?.assetUrl || media?.sourceUrl || '';
}

function getDismissKey(media: CheckInLiveMedia | null) {
  return media ? `${media.id}:${media.updatedAt}` : '';
}

function isPdfMedia(media: CheckInLiveMedia | null) {
  if (!media) {
    return false;
  }

  return media.mediaType === 'pdf' || media.mimeType === 'application/pdf';
}

function normalizeAudienceValue(value?: string) {
  return value?.trim().toLocaleLowerCase('fr') ?? '';
}

function matchesAudience(
  media: CheckInLiveMedia | null,
  participantEmail?: string,
  participantDiscipline?: CheckInLiveMedia['audience']['discipline']
) {
  if (!media) {
    return false;
  }

  if (media.audience.mode === 'discipline') {
    return media.audience.discipline === participantDiscipline;
  }

  if (media.audience.mode === 'participant') {
    const currentEmail = normalizeAudienceValue(participantEmail);
    const targetEmails =
      media.audience.participantEmails && media.audience.participantEmails.length > 0
        ? media.audience.participantEmails
        : media.audience.participantEmail
          ? [media.audience.participantEmail]
          : [];
    return Boolean(
      currentEmail &&
        targetEmails.some((email) => normalizeAudienceValue(email) === currentEmail)
    );
  }

  return true;
}

export default function CheckInLiveMediaOverlay({
  sessionId,
  participantEmail,
  participantDiscipline,
}: CheckInLiveMediaOverlayProps) {
  const [activeMedia, setActiveMedia] = useState<CheckInLiveMedia | null>(null);
  const [dismissedKey, setDismissedKey] = useState('');
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [pdfLoadError, setPdfLoadError] = useState('');

  useEffect(() => {
    if (!sessionId) {
      setActiveMedia(null);
      return;
    }

    let isMounted = true;
    const source = new EventSource(getCheckInLiveMediaStreamUrl(sessionId));

    void fetchCheckInLiveMedia(sessionId).then((media) => {
      if (!isMounted) {
        return;
      }

      setActiveMedia(media?.isActive ? media : null);
    });

    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { media?: CheckInLiveMedia | null };
        const nextMedia = payload.media && payload.media.isActive ? payload.media : null;
        setActiveMedia(nextMedia);
      } catch (error) {
        console.error('check_in_live_media_event_parse_error', error);
      }
    };

    source.onerror = () => {
      // The browser automatically retries the SSE connection.
    };

    return () => {
      isMounted = false;
      source.close();
    };
  }, [sessionId]);

  const eligibleMedia = useMemo(
    () => (matchesAudience(activeMedia, participantEmail, participantDiscipline) ? activeMedia : null),
    [activeMedia, participantDiscipline, participantEmail]
  );
  const mediaUrl = useMemo(() => getMediaUrl(eligibleMedia), [eligibleMedia]);
  const dismissKey = useMemo(() => getDismissKey(eligibleMedia), [eligibleMedia]);
  const isVisible = Boolean(eligibleMedia && eligibleMedia.isActive && mediaUrl && dismissKey !== dismissedKey);
  const shouldRenderPdf = useMemo(() => isPdfMedia(eligibleMedia), [eligibleMedia]);

  useEffect(() => {
    if (!shouldRenderPdf || !mediaUrl || !isVisible) {
      setPdfPreviewUrl('');
      setIsPdfLoading(false);
      setPdfLoadError('');
      return;
    }

    let isMounted = true;
    let nextObjectUrl = '';
    const abortController = new AbortController();

    setIsPdfLoading(true);
    setPdfLoadError('');
    setPdfPreviewUrl('');

    void fetch(mediaUrl, {
      credentials: 'same-origin',
      signal: abortController.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`pdf_fetch_failed:${response.status}`);
        }

        const blob = await response.blob();
        const normalizedBlob = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
        nextObjectUrl = URL.createObjectURL(normalizedBlob);

        if (!isMounted) {
          URL.revokeObjectURL(nextObjectUrl);
          return;
        }

        setPdfPreviewUrl(nextObjectUrl);
      })
      .catch((error) => {
        if (!isMounted || error?.name === 'AbortError') {
          return;
        }

        console.error('check_in_live_media_pdf_preview_error', error);
        setPdfLoadError("Le navigateur n'a pas pu afficher ce PDF dans la tablette.");
      })
      .finally(() => {
        if (isMounted) {
          setIsPdfLoading(false);
        }
      });

    return () => {
      isMounted = false;
      abortController.abort();
      if (nextObjectUrl) {
        URL.revokeObjectURL(nextObjectUrl);
      }
    };
  }, [isVisible, mediaUrl, shouldRenderPdf]);

  if (!isVisible || !eligibleMedia) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[80] bg-black text-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-slate-950/94 via-slate-950/60 to-transparent px-3 pb-10 pt-[max(0.8rem,env(safe-area-inset-top))] sm:px-5">
        <div className="pointer-events-auto flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-[var(--bg-root)]/72 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)] backdrop-blur">
              <Presentation className="h-3.5 w-3.5" />
              Diffusion formateur
            </div>
            <h2 className="mt-3 line-clamp-2 max-w-3xl text-lg font-black text-white sm:text-2xl">{eligibleMedia.title}</h2>
            <p className="mt-1 max-w-2xl text-xs text-white/65 sm:text-sm">
              Support partagé pendant la formation. Vous pouvez le fermer localement à tout moment.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 pl-2">
            <a
              href={mediaUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[var(--bg-root)]/72 px-3 py-2 text-sm font-semibold text-white/85 backdrop-blur hover:bg-[var(--bg-surface)]/82"
            >
              <ExternalLink className="h-4 w-4" />
              Ouvrir
            </a>
            <button
              type="button"
              onClick={() => setDismissedKey(dismissKey)}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-3 py-2 text-sm font-bold text-[var(--tx-1)] shadow-[0_12px_30px_rgba(34,211,238,0.22)] hover:bg-cyan-300"
            >
              <X className="h-4 w-4" />
              Fermer
            </button>
          </div>
        </div>
      </div>

      <div className="flex h-full w-full items-center justify-center overflow-hidden bg-black">
        {eligibleMedia.mediaType === 'image' ? (
          <img src={mediaUrl} alt={eligibleMedia.title} className="h-full w-full object-contain" />
        ) : eligibleMedia.mediaType === 'video' ? (
          <video src={mediaUrl} controls autoPlay playsInline className="h-full w-full bg-black object-contain" />
        ) : shouldRenderPdf ? (
          isPdfLoading ? (
            <div className="flex h-full w-full items-center justify-center bg-[var(--card-bg)] text-[var(--tx-2)]">Chargement du PDF…</div>
          ) : pdfPreviewUrl ? (
            <object data={pdfPreviewUrl} type="application/pdf" className="h-full w-full bg-[var(--card-bg)]">
              <iframe title={eligibleMedia.title} src={pdfPreviewUrl} className="h-full w-full bg-[var(--card-bg)]" />
            </object>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[var(--card-bg)] px-6 text-center text-[var(--tx-2)]">
              <p className="max-w-xl text-base font-semibold text-[var(--tx-1)]">
                L&apos;aperçu intégré du PDF n&apos;est pas disponible sur cette tablette.
              </p>
              <p className="max-w-xl text-sm leading-6 text-[var(--tx-3)]">
                {pdfLoadError ||
                  "Vous pouvez tout de même ouvrir le document dans un nouvel onglet pour l'afficher correctement."}
              </p>
              <a
                href={mediaUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-[var(--tx-1)] hover:bg-cyan-400"
              >
                <ExternalLink className="h-4 w-4" />
                Ouvrir le PDF
              </a>
            </div>
          )
        ) : (
          <iframe title={eligibleMedia.title} src={mediaUrl} className="h-full w-full bg-[var(--card-bg)]" />
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-slate-950/72 via-slate-950/24 to-transparent px-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-10">
        <div className="text-center text-[11px] font-medium uppercase tracking-[0.08em] text-white/42 sm:text-xs">
          Diffusion locale fermable à tout moment
        </div>
      </div>
    </div>
  );
}
