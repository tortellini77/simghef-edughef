import { parseSessionCandidateBuffer } from './sessionCandidateImportParser';
self.onmessage = (event: MessageEvent<ArrayBuffer>) => {
  try { self.postMessage({ entries: parseSessionCandidateBuffer(event.data) }); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'Fichier illisible.' }); }
};
