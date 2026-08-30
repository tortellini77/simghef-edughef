import { DocumentTemplate, TrainingProgram, TrainingSession } from '../types';
import { downloadTextFile, triggerDownloadFromUrl } from './storage';

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function getFileExtension(fileName: string, mimeType?: string) {
  const explicit = fileName.split('.').pop();
  if (explicit && explicit !== fileName) {
    return explicit;
  }

  if (mimeType?.includes('pdf')) {
    return 'pdf';
  }

  return 'txt';
}

function buildTextDocumentContent(document: DocumentTemplate, program: TrainingProgram, session: TrainingSession) {
  return [
    document.title,
    '',
    `Formation : ${program.title}`,
    `Date : ${session.date}`,
    `Lieu : ${session.site} - ${session.room}`,
    '',
    document.description,
    '',
    document.content,
  ]
    .filter(Boolean)
    .join('\n');
}

export function downloadUserDocument(document: DocumentTemplate, program: TrainingProgram, session: TrainingSession) {
  if (document.sourceFile?.url) {
    const extension = getFileExtension(document.sourceFile.fileName, document.sourceFile.mimeType);
    const filename = `${slugify(document.title || program.title)}-${slugify(session.date)}.${extension}`;
    triggerDownloadFromUrl(document.sourceFile.url, filename);
    return {
      ok: true as const,
      message: 'Document téléchargé.',
      channel: 'pdf' as const,
    };
  }

  if (document.externalUrl) {
    triggerDownloadFromUrl(document.externalUrl);
    return {
      ok: true as const,
      message: 'Lien documentaire ouvert.',
      channel: 'tablet' as const,
    };
  }

  const filename = `${slugify(document.title || program.title)}-${slugify(session.date)}.txt`;
  downloadTextFile(filename, buildTextDocumentContent(document, program, session), 'text/plain;charset=utf-8');
  return {
    ok: true as const,
    message: 'Contenu documentaire téléchargé.',
    channel: 'pdf' as const,
  };
}
