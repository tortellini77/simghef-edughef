import * as XLSX from 'xlsx';

export interface ParsedSessionCandidateImportEntry {
  firstName: string;
  lastName: string;
  role: string;
  site: string;
  service: string;
  sortOrder: number;
}

function normalizeCellValue(value: unknown) {
  return String(value ?? '').trim();
}

function normalizeHeaderValue(value: unknown) {
  return normalizeCellValue(value)
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function looksLikeHeaderRow(row: unknown[]) {
  const [colA, colB, colC, colD, colE] = row;
  const values = [colA, colB, colC, colD, colE].map(normalizeHeaderValue);
  return (
    values[0] === 'nom' &&
    (values[1] === 'prenom' || values[1] === 'prenoms') &&
    ['profession', 'fonction', 'role'].includes(values[2]) &&
    values[3] === 'site' &&
    values[4] === 'service'
  );
}

export function parseSessionCandidateBuffer(buffer: ArrayBuffer) {
  const workbook = XLSX.read(buffer, { type: 'array', sheetRows: 10002 });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    throw new Error('Le fichier Excel ne contient aucune feuille exploitable.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  if (workbook.SheetNames.length > 20 || (sheet['!ref'] && XLSX.utils.decode_range(sheet['!ref']).e.r > 10000)) {
    throw new Error('Le fichier dépasse la limite de 10 000 lignes ou 20 feuilles.');
  }
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
    blankrows: false,
  });

  const dataRows = looksLikeHeaderRow(rows[0] ?? []) ? rows.slice(1) : rows;
  const entries = dataRows
    .map((row, index) => {
      const [lastName, firstName, role, site, service] = Array.isArray(row) ? row : [];
      return {
        firstName: normalizeCellValue(firstName),
        lastName: normalizeCellValue(lastName),
        role: normalizeCellValue(role),
        site: normalizeCellValue(site),
        service: normalizeCellValue(service),
        sortOrder: index,
      };
    })
    .filter((entry) => entry.firstName || entry.lastName || entry.role || entry.site || entry.service)
    .filter((entry) => entry.firstName || entry.lastName);

  if (entries.length === 0) {
    throw new Error(
      'Aucune ligne candidat exploitable n’a été trouvée. Vérifiez les colonnes A à E : Nom, Prénom, profession, site, service.'
    );
  }

  return entries;
}
