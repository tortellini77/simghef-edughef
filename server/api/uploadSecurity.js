const MAX_FILE_NAME_LENGTH = 200;

// Formats pris en charge par le portail. Les formats interprétables comme du
// code navigateur (HTML, SVG, XML, JavaScript) sont volontairement exclus.
const INLINE_SAFE_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'audio/mpeg',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
]);

const DOWNLOAD_ONLY_MIME_TYPES = new Set([
  'application/octet-stream',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.oasis.opendocument.presentation',
  'application/json',
  'application/zip',
  'text/plain',
  'text/markdown',
  'text/csv',
]);

export function normalizeUploadMimeType(value) {
  return String(value ?? '').split(';')[0].trim().toLowerCase();
}

export function isAllowedUploadMimeType(value) {
  const mimeType = normalizeUploadMimeType(value);
  return INLINE_SAFE_MIME_TYPES.has(mimeType) || DOWNLOAD_ONLY_MIME_TYPES.has(mimeType);
}

export function sanitizeFileName(value, fallback = 'document') {
  const cleaned = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, MAX_FILE_NAME_LENGTH);
  return cleaned || fallback;
}

export function decodeUploadFileName(value, fallback = 'document') {
  let decoded = String(value ?? '').trim();
  if (!decoded) return fallback;
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // A malformed header must not turn an upload request into a 500 response.
  }
  return sanitizeFileName(decoded, fallback);
}

function encodeRfc5987(value) {
  return encodeURIComponent(value).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

export function buildContentDisposition(disposition, fileName) {
  const safeName = sanitizeFileName(fileName);
  const asciiFallback = safeName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\%]/g, '_') || 'document';
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodeRfc5987(safeName)}`;
}

export function resolveServedFileHeaders({ mimeType, fileName }) {
  const storedMimeType = normalizeUploadMimeType(mimeType);
  const inline = INLINE_SAFE_MIME_TYPES.has(storedMimeType);
  const known = inline || DOWNLOAD_ONLY_MIME_TYPES.has(storedMimeType);

  return {
    'Content-Type': known ? storedMimeType : 'application/octet-stream',
    'Content-Disposition': buildContentDisposition(inline ? 'inline' : 'attachment', fileName),
    'X-Content-Type-Options': 'nosniff',
    // PDFs are the sole inline type that needs its browser viewer; all other
    // responses are sandboxed in case legacy data has an unexpected payload.
    ...(storedMimeType === 'application/pdf'
      ? {}
      : { 'Content-Security-Policy': "default-src 'none'; sandbox" }),
  };
}

// Les types déclarés dans du JSON ou une data URL restent une donnée non fiable.
// On ne conserve en base que les formats explicitement admis.
export function toStorableMimeType(value) {
  const mimeType = normalizeUploadMimeType(value);
  return isAllowedUploadMimeType(mimeType) ? mimeType : 'application/octet-stream';
}
