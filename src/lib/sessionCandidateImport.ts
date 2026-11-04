import type { ParsedSessionCandidateImportEntry } from './sessionCandidateImportParser';
export type { ParsedSessionCandidateImportEntry } from './sessionCandidateImportParser';

export async function parseSessionCandidateImportFile(file: File): Promise<ParsedSessionCandidateImportEntry[]> {
  if (file.size > 5 * 1024 * 1024) throw new Error('Le fichier dépasse la limite de 5 Mo.');
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!['xlsx', 'xls', 'csv'].includes(extension || '')) throw new Error('Utilisez un fichier XLSX, XLS ou CSV.');
  if (extension === 'xlsx' && !(bytes[0] === 0x50 && bytes[1] === 0x4b)) throw new Error('Le fichier XLSX est corrompu ou invalide.');
  if (extension === 'xls' && !(bytes[0] === 0xd0 && bytes[1] === 0xcf)) throw new Error('Le fichier XLS est corrompu ou invalide.');
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./sessionCandidateImport.worker.ts', import.meta.url), { type: 'module' });
    const finish = () => { clearTimeout(timer); worker.terminate(); };
    const timer = setTimeout(() => { finish(); reject(new Error('Lecture trop longue. Vérifiez le fichier ou réduisez sa taille.')); }, 10000);
    worker.onmessage = (event: MessageEvent<{ entries?: ParsedSessionCandidateImportEntry[]; error?: string }>) => {
      finish();
      if (event.data.entries) resolve(event.data.entries);
      else reject(new Error(event.data.error || 'Fichier illisible.'));
    };
    worker.onerror = () => { finish(); reject(new Error('Impossible de lire ce fichier.')); };
    worker.postMessage(buffer, [buffer]);
  });
}
