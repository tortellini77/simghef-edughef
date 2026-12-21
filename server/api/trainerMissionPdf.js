import { readFile } from 'node:fs/promises';
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
const unzip = promisify(gunzip);
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, StandardFonts } from 'pdf-lib';

let fontSources;
const segmenter = new Intl.Segmenter('fr', { granularity: 'grapheme' });

async function loadFonts() {
  fontSources ??= Promise.all(
    ['DejaVuSans.ttf', 'unifont.ttf', 'unifont_upper.ttf'].map(async (name) => {
      const bytes = await unzip(await readFile(new URL('./fonts/' + name + '.gz', import.meta.url)));
      return { bytes, parsed: fontkit.create(bytes) };
    }),
  );
  return fontSources;
}

export async function buildTrainerMissionOrderPdfBuffer(snapshot, version) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const fonts = await Promise.all(
    (await loadFonts()).map(async (source) => ({
      parsed: source.parsed,
      embedded: await pdf.embedFont(source.bytes, { subset: true }),
    })),
  );
  const titleFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const runs = (text) => {
    const result = [];
    for (const { segment } of segmenter.segment(text)) {
      const font = fonts.find(({ parsed }) =>
        Array.from(segment).every((character) => parsed.hasGlyphForCodePoint(character.codePointAt(0))),
      );
      if (!font) {
        throw new Error(
          'Caractère non représentable dans le PDF : ' +
            Array.from(segment)
              .map((character) => 'U+' + character.codePointAt(0).toString(16).toUpperCase())
              .join(' '),
        );
      }
      const previous = result[result.length - 1];
      const script = /\p{Script=Arabic}/u.test(segment)
        ? 'arabic'
        : /\p{Script=Hebrew}/u.test(segment)
          ? 'hebrew'
          : 'other';
      if (previous?.font === font.embedded && previous.script === script) previous.text += segment;
      else result.push({ font: font.embedded, text: segment, script });
    }
    return result;
  };
  const width = (text) => runs(text).reduce((sum, run) => sum + run.font.widthOfTextAtSize(run.text, 12), 0);
  const wrap = (text) => {
    const lines = [];
    let line = [];
    for (const { segment } of segmenter.segment(text)) {
      if (/^[\r\n\u2028\u2029]+$/u.test(segment)) {
        lines.push(line.join(''));
        line = [];
        continue;
      }
      if (line.length && width(line.join('') + segment) > 505) {
        const space = line.findLastIndex((character) => /^\s+$/.test(character));
        if (space >= 0) {
          lines.push(line.slice(0, space).join(''));
          line = line.slice(space + 1);
        } else {
          lines.push(line.join(''));
          line = [];
        }
      }
      if (line.length || !/^\s+$/.test(segment)) line.push(segment);
    }
    if (line.length) lines.push(line.join(''));
    return lines;
  };
  let page = pdf.addPage([595.28, 841.89]);
  let y = 780;
  page.drawText('Ordre de mission', { x: 45, y, size: 22, font: titleFont });
  y -= 40;
  const meal =
    snapshot.mealIncluded === true
      ? 'Repas compris'
      : snapshot.mealIncluded === false
        ? 'Repas non compris'
        : 'Repas non renseigné';
  const fields = [
    ['Version', String(version)],
    ['Formateur', snapshot.trainerName],
    ['Formation', snapshot.programTitle],
    ['Date', snapshot.endDate && snapshot.endDate !== snapshot.date ? `${snapshot.date} au ${snapshot.endDate}` : snapshot.date],
    ['Horaires', [snapshot.startTime, snapshot.endTime].filter(Boolean).join(' - ')],
    ['Lieu', [snapshot.site, snapshot.room, snapshot.location].filter(Boolean).join(' · ')],
    ['Repas', meal],
  ];
  for (const [label, value] of fields) {
    for (const line of wrap((label + ' : ' + (value || 'À confirmer')).normalize('NFC').replace(/[^\S\r\n\u2028\u2029]+/gu,' '))) {
      if (y < 70) {
        page = pdf.addPage([595.28, 841.89]);
        y = 780;
      }
      let x = 45;
      for (const run of runs(line)) {
        page.drawText(run.text, { x, y, size: 12, font: run.font });
        x += run.font.widthOfTextAtSize(run.text, 12);
      }
      y -= 20;
    }
    y -= 12;
  }
  return Buffer.from(await pdf.save());
}
