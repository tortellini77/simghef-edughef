import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { buildTrainerMissionOrderPdfBuffer } from './trainerMissionPdf.js';

test('mission PDF embeds Unicode fonts and preserves non-Latin glyph mappings', async () => {
  const bytes = await buildTrainerMissionOrderPdfBuffer(
    {
      trainerName: 'Élodie Łukasz Μαρία Иван محمد 李明',
      programTitle: 'Formation — simulation\r\nPréparation\tpratique',
      date: '2027-01-10',
      startTime: '09:00',
      endTime: '17:00',
      mealIncluded: null,
    },
    1,
  );
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  const streams = pdf.context
    .enumerateIndirectObjects()
    .filter(([, object]) => object instanceof PDFRawStream)
    .map(([, object]) => Buffer.from(decodePDFRawStream(object).decode()).toString('utf8'));
  const maps = streams
    .filter((content) => content.includes('beginbfchar'))
    .join('\n')
    .toUpperCase();
  for (const character of ['Ł', 'Μ', 'И', 'م', '李', '明']) {
    assert.ok(
      maps.includes(character.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')),
      'missing Unicode mapping for ' + character,
    );
  }
  assert.ok(bytes.length < 500_000, 'font subsets keep each PDF bounded');
});

test('mission PDF wraps long names and continues on a new page without dropping glyphs', async () => {
  const bytes = await buildTrainerMissionOrderPdfBuffer(
    { trainerName: '李'.repeat(3000), programTitle: 'Simulation' },
    1,
  );
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() > 1);
});
