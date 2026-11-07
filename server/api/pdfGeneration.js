import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export function createPdfGenerationHelpers(deps) {
  const {
    EMPTY_ADMIN_TEMPLATES,
    asTrimmedString,
    embedOptionalPdfImage,
    normalizeFiapStartAnswers,
    normalizeFiapEndAnswers,
    hasNonEmptyCheckInAnswer,
    formatCheckInMissingItemLabel,
    getCheckInClosureState,
    buildGeneratedDocumentReplacements,
    applyGeneratedTemplateTokens,
    formatAnswerKeyLabel,
    formatAnswerValue,
    buildAnswerEntries,
    resolveProgramDocument,
    formatLongDateLabel,
    getCurrentDateInTimeZone,
  } = deps;

  function wrapPdfText(text, font, fontSize, maxWidth) {
    const paragraphs = String(text ?? '').split(/\n+/);
    const lines = [];

    for (const paragraph of paragraphs) {
      const trimmedParagraph = paragraph.trim();
      if (!trimmedParagraph) {
        lines.push('');
        continue;
      }

      const words = trimmedParagraph.split(/\s+/);
      let currentLine = '';

      for (const word of words) {
        const candidate = currentLine ? `${currentLine} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
          currentLine = candidate;
        } else {
          if (currentLine) {
            lines.push(currentLine);
          }
          currentLine = word;
        }
      }

      if (currentLine) {
        lines.push(currentLine);
      }
    }

    return lines;
  }

  function normalizeAttendanceIdentityValue(value) {
    return asTrimmedString(value)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
  }

  function buildSessionAttendanceParticipantRows(records, registrations) {
    const registeredParticipants = [];

    for (const registration of Array.isArray(registrations) ? registrations : []) {
      if (!Array.isArray(registration?.participants)) {
        continue;
      }

      for (const participant of registration.participants) {
        registeredParticipants.push({
          firstName: asTrimmedString(participant?.firstName),
          lastName: asTrimmedString(participant?.lastName),
          role: asTrimmedString(participant?.role) || '-',
          email: asTrimmedString(participant?.email),
          site: asTrimmedString(participant?.site),
          service: asTrimmedString(participant?.service),
        });
      }
    }

    const dedupedRegisteredParticipants = [];
    const seenParticipants = new Set();
    for (const participant of registeredParticipants) {
      const dedupeKey = [
        normalizeAttendanceIdentityValue(participant.lastName),
        normalizeAttendanceIdentityValue(participant.firstName),
        normalizeAttendanceIdentityValue(participant.email),
        normalizeAttendanceIdentityValue(participant.role),
      ].join('|');

      if (!dedupeKey.replace(/\|/g, '')) {
        continue;
      }

      if (seenParticipants.has(dedupeKey)) {
        continue;
      }

      seenParticipants.add(dedupeKey);
      dedupedRegisteredParticipants.push(participant);
    }

    dedupedRegisteredParticipants.sort((left, right) => {
      const byLastName = left.lastName.localeCompare(right.lastName, 'fr', { sensitivity: 'base' });
      if (byLastName !== 0) {
        return byLastName;
      }

      return left.firstName.localeCompare(right.firstName, 'fr', { sensitivity: 'base' });
    });

    const remainingRecords = [...(Array.isArray(records) ? records : [])];
    const rows = [];

    for (const participant of dedupedRegisteredParticipants) {
      const matchedIndex = remainingRecords.findIndex((record) => {
        const participantEmail = normalizeAttendanceIdentityValue(participant.email);
        const recordEmail = normalizeAttendanceIdentityValue(record?.email);

        if (participantEmail && recordEmail && participantEmail === recordEmail) {
          return true;
        }

        const sameIdentity =
          normalizeAttendanceIdentityValue(participant.firstName) === normalizeAttendanceIdentityValue(record?.firstName) &&
          normalizeAttendanceIdentityValue(participant.lastName) === normalizeAttendanceIdentityValue(record?.lastName);

        if (!sameIdentity) {
          return false;
        }

        const participantRole = normalizeAttendanceIdentityValue(participant.role);
        const recordRole = normalizeAttendanceIdentityValue(record?.role);
        if (participantRole && recordRole) {
          return participantRole === recordRole;
        }

        return true;
      });

      if (matchedIndex >= 0) {
        const matchedRecord = remainingRecords.splice(matchedIndex, 1)[0];
        rows.push({
          lastName: matchedRecord.lastName || participant.lastName || '-',
          firstName: matchedRecord.firstName || participant.firstName || '-',
          role: matchedRecord.role || participant.role || '-',
          signatureDataUrl: matchedRecord.signatureDataUrl || '',
          signatureText: '',
          attendanceStatus: 'present',
        });
        continue;
      }

      rows.push({
        lastName: participant.lastName || '-',
        firstName: participant.firstName || '-',
        role: participant.role || '-',
        signatureDataUrl: '',
        signatureText: 'Absent',
        attendanceStatus: 'absent',
      });
    }

    for (const record of remainingRecords) {
      rows.push({
        lastName: record.lastName || '-',
        firstName: record.firstName || '-',
        role: record.role || '-',
        signatureDataUrl: record.signatureDataUrl || '',
        signatureText: record.signatureDataUrl ? '' : 'Non recueillie',
        attendanceStatus: 'present',
      });
    }

    rows.sort((left, right) => {
      const byLastName = left.lastName.localeCompare(right.lastName, 'fr', { sensitivity: 'base' });
      if (byLastName !== 0) {
        return byLastName;
      }

      return left.firstName.localeCompare(right.firstName, 'fr', { sensitivity: 'base' });
    });

    return {
      rows,
      presentCount: rows.filter((row) => row.attendanceStatus === 'present').length,
      absentCount: rows.filter((row) => row.attendanceStatus === 'absent').length,
    };
  }

  function createPdfPage(pdfDoc) {
    return pdfDoc.addPage([595.28, 841.89]);
  }

  function getGeneratedDocumentAppearanceSettings(templates, documentKind) {
    const defaults =
      EMPTY_ADMIN_TEMPLATES.generatedDocumentSettings[documentKind] ||
      EMPTY_ADMIN_TEMPLATES.generatedDocumentSettings.attendance_certificate;
    const candidate =
      templates?.generatedDocumentSettings && typeof templates.generatedDocumentSettings === 'object'
        ? templates.generatedDocumentSettings[documentKind]
        : null;

    return {
      includeDocumentTitle:
        typeof candidate?.includeDocumentTitle === 'boolean'
          ? candidate.includeDocumentTitle
          : defaults.includeDocumentTitle,
      includeCenterHeader:
        typeof candidate?.includeCenterHeader === 'boolean'
          ? candidate.includeCenterHeader
          : defaults.includeCenterHeader,
      includeCenterLogo:
        typeof candidate?.includeCenterLogo === 'boolean'
          ? candidate.includeCenterLogo
          : defaults.includeCenterLogo,
      includeSignatory:
        typeof candidate?.includeSignatory === 'boolean'
          ? candidate.includeSignatory
          : defaults.includeSignatory,
      includeSignatorySignature:
        typeof candidate?.includeSignatorySignature === 'boolean'
          ? candidate.includeSignatorySignature
          : defaults.includeSignatorySignature,
      includeCenterStamp:
        typeof candidate?.includeCenterStamp === 'boolean'
          ? candidate.includeCenterStamp
          : defaults.includeCenterStamp,
    };
  }

  function getGeneratedDocumentSignoffHeight(appearance) {
    let height = 46;

    if (appearance.includeSignatory) {
      height += 34;
    }
    if (appearance.includeSignatorySignature) {
      height += 86;
    }
    if (appearance.includeCenterStamp) {
      height = Math.max(height, 150);
    }

    return height;
  }

  async function drawGeneratedDocumentSignoffBlock(page, pdfDoc, queryable, templates, startY, options) {
    const {
      regularFont,
      boldFont,
      appearance,
      x = 40,
      width = 505,
      title = 'Validation du centre',
    } = options;

    if (!appearance.includeSignatory && !appearance.includeSignatorySignature && !appearance.includeCenterStamp) {
      return startY;
    }

    const stampColumnWidth = appearance.includeCenterStamp ? 114 : 0;
    const gap = appearance.includeCenterStamp ? 16 : 0;
    const contentWidth = Math.max(170, width - stampColumnWidth - gap);
    let currentY = startY;

    page.drawText(title, {
      x,
      y: currentY,
      size: 11,
      font: boldFont,
      color: rgb(0.07, 0.2, 0.37),
    });
    currentY -= 20;

    if (appearance.includeSignatory) {
      const signatoryText =
        [templates?.signatoryName, templates?.signatoryTitle].filter(Boolean).join('\n') ||
        'Nom et fonction du signataire';
      currentY = drawWrappedParagraph(page, signatoryText, x, currentY, {
        font: regularFont,
        fontSize: 10.5,
        maxWidth: contentWidth,
        lineHeight: 14,
      });
      currentY -= 6;
    }

    if (appearance.includeSignatorySignature) {
      page.drawText('Signature du signataire', {
        x,
        y: currentY,
        size: 10.5,
        font: boldFont,
        color: rgb(0.07, 0.2, 0.37),
      });

      const signatorySignature = await embedOptionalPdfImage(pdfDoc, queryable, templates?.signatorySignatureDataUrl);
      if (signatorySignature) {
        const scaled = signatorySignature.scaleToFit(Math.min(contentWidth, 190), 72);
        page.drawImage(signatorySignature, {
          x,
          y: currentY - 84,
          width: scaled.width,
          height: scaled.height,
        });
      } else {
        page.drawText('Aucune signature importee', {
          x,
          y: currentY - 18,
          size: 10,
          font: regularFont,
          color: rgb(0.45, 0.49, 0.56),
        });
      }
      currentY -= 92;
    }

    if (appearance.includeCenterStamp) {
      const centerStamp = await embedOptionalPdfImage(pdfDoc, queryable, templates?.centerStampDataUrl);
      const stampX = x + width - stampColumnWidth;

      page.drawText('Tampon du centre', {
        x: stampX,
        y: startY,
        size: 10.5,
        font: boldFont,
        color: rgb(0.07, 0.2, 0.37),
      });

      if (centerStamp) {
        const scaled = centerStamp.scaleToFit(stampColumnWidth, 100);
        page.drawImage(centerStamp, {
          x: stampX + Math.max(0, (stampColumnWidth - scaled.width) / 2),
          y: startY - 110,
          width: scaled.width,
          height: scaled.height,
          opacity: 0.85,
        });
      } else {
        page.drawText('Aucun tampon importe', {
          x: stampX,
          y: startY - 18,
          size: 10,
          font: regularFont,
          color: rgb(0.45, 0.49, 0.56),
        });
      }
    }

    return currentY;
  }

  async function drawPdfPageHeader(page, pdfDoc, queryable, templates, title, metaLines = [], options = {}) {
    const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const appearance = {
      includeDocumentTitle: true,
      includeCenterHeader: true,
      includeCenterLogo: true,
      ...options.appearance,
    };
    const logo =
      appearance.includeCenterLogo !== false
        ? await embedOptionalPdfImage(pdfDoc, queryable, templates?.siteMedia?.headerLogoUrl)
        : null;
    const centerHeader =
      appearance.includeCenterHeader !== false
        ? await embedOptionalPdfImage(pdfDoc, queryable, templates?.centerSignatureDataUrl)
        : null;
    const pageWidth = page.getWidth();
    const pageHeight = page.getHeight();
    let topY = pageHeight - 48;
    let titleX = 170;

    if (centerHeader) {
      const headerX = logo ? 136 : 40;
      const availableWidth = pageWidth - headerX - 40;
      const scaled = centerHeader.scaleToFit(availableWidth, 82);
      page.drawImage(centerHeader, {
        x: headerX + (availableWidth - scaled.width) / 2,
        y: pageHeight - scaled.height - 28,
        width: scaled.width,
        height: scaled.height,
      });
      if (logo) {
        const scaledLogo = logo.scaleToFit(88, 46);
        page.drawImage(logo, {
          x: 40,
          y: pageHeight - scaledLogo.height - 32,
          width: scaledLogo.width,
          height: scaledLogo.height,
        });
      }
      topY = pageHeight - scaled.height - 54;
      titleX = 40;
    } else if (logo) {
      const scaled = logo.scaleToFit(110, 46);
      page.drawImage(logo, {
        x: 40,
        y: topY - scaled.height + 6,
        width: scaled.width,
        height: scaled.height,
      });
    } else {
      page.drawText('SIMGHEF', {
        x: 40,
        y: topY - 4,
        size: 16,
        font: boldFont,
        color: rgb(0.07, 0.2, 0.37),
      });
    }

    const shouldDrawTitle = appearance.includeDocumentTitle !== false && asTrimmedString(title);

    if (shouldDrawTitle) {
      page.drawText(title, {
        x: titleX,
        y: topY,
        size: 20,
        font: boldFont,
        color: rgb(0.07, 0.2, 0.37),
      });
    }

    const metaX = shouldDrawTitle ? titleX : 40;
    let metaY = shouldDrawTitle ? topY - 18 : topY;
    for (const line of metaLines) {
      page.drawText(line, {
        x: metaX,
        y: metaY,
        size: 10.5,
        font: regularFont,
        color: rgb(0.35, 0.42, 0.52),
      });
      metaY -= 13;
    }

    page.drawLine({
      start: { x: 40, y: metaY - 4 },
      end: { x: pageWidth - 40, y: metaY - 4 },
      thickness: 1,
      color: rgb(0.82, 0.87, 0.92),
    });

    return {
      regularFont,
      boldFont,
      startY: metaY - 24,
    };
  }

  function drawWrappedParagraph(page, text, x, y, options) {
    const { font, fontSize, maxWidth, color = rgb(0.12, 0.16, 0.22), lineHeight = fontSize + 3 } = options;
    const lines = wrapPdfText(text, font, fontSize, maxWidth);
    let currentY = y;

    for (const line of lines) {
      if (!line) {
        currentY -= lineHeight;
        continue;
      }

      page.drawText(line, {
        x,
        y: currentY,
        size: fontSize,
        font,
        color,
      });
      currentY -= lineHeight;
    }

    return currentY;
  }

  function drawFieldList(page, fields, x, y, options) {
    const { font, boldFont, fontSize = 11, maxWidth = 500, rowGap = 8 } = options;
    let currentY = y;

    for (const field of fields) {
      page.drawText(`${field.label} :`, {
        x,
        y: currentY,
        size: fontSize,
        font: boldFont,
        color: rgb(0.07, 0.2, 0.37),
      });
      currentY = drawWrappedParagraph(page, field.value || '-', x + 120, currentY, {
        font,
        fontSize,
        maxWidth: Math.max(120, maxWidth - 120),
        lineHeight: fontSize + 3,
      });
      currentY -= rowGap;
    }

    return currentY;
  }

  async function buildAttendanceSheetPdfBuffer(queryable, context) {
    const pdfDoc = await PDFDocument.create();
    const sessionDateLabel = formatLongDateLabel(context.session.date);
    const appearance = getGeneratedDocumentAppearanceSettings(context.templates, 'session_attendance_sheet');
    const sessionReplacements = buildGeneratedDocumentReplacements(
      context.program,
      context.session,
      context.records[0] ?? null,
      context.templates
    );
    const attendanceSheetIntro = asTrimmedString(context.templates?.attendanceSheetTemplate)
      ? applyGeneratedTemplateTokens(context.templates.attendanceSheetTemplate, sessionReplacements)
      : '';
    let currentPage = createPdfPage(pdfDoc);
    let header = await drawPdfPageHeader(
      currentPage,
      pdfDoc,
      queryable,
      context.templates,
      'Feuille d emargement generale',
      [context.program.title, `${sessionDateLabel} · ${context.session.site} · ${context.session.room}`],
      { appearance }
    );
    const participantAttendance = buildSessionAttendanceParticipantRows(context.records, context.registrations);
    const trainerRecords = Array.isArray(context.trainerAttendances) ? context.trainerAttendances : [];
    const participantColumnDefs = [
      { key: 'lastName', label: 'Nom', width: 120 },
      { key: 'firstName', label: 'Prenom', width: 120 },
      { key: 'role', label: 'Fonction', width: 145 },
      { key: 'signature', label: 'Signature', width: 120 },
    ];
    const trainerColumnDefs = [
      { key: 'lastName', label: 'Nom', width: 170 },
      { key: 'firstName', label: 'Prenom', width: 170 },
      { key: 'signature', label: 'Signature', width: 165 },
    ];
    const tableX = 40;
    const rowHeight = 44;
    let currentY = header.startY;

    const drawIntro = () => {
      if (!attendanceSheetIntro) {
        return;
      }

      currentY = drawWrappedParagraph(currentPage, attendanceSheetIntro, tableX, currentY, {
        font: header.regularFont,
        fontSize: 10.5,
        maxWidth: 505,
        lineHeight: 14,
      });
      currentY -= 12;
    };

    const drawSectionTitle = (label) => {
      currentPage.drawText(label, {
        x: tableX,
        y: currentY,
        size: 12,
        font: header.boldFont,
        color: rgb(0.07, 0.2, 0.37),
      });
      currentY -= 20;
    };

    const drawTableHeader = (columnDefs) => {
      const totalTableWidth = columnDefs.reduce((sum, column) => sum + column.width, 0);
      let currentX = tableX;
      currentPage.drawRectangle({
        x: tableX,
        y: currentY - 8,
        width: totalTableWidth,
        height: 22,
        color: rgb(0.92, 0.95, 0.98),
      });

      for (const column of columnDefs) {
        currentPage.drawText(column.label, {
          x: currentX + 4,
          y: currentY,
          size: 10,
          font: header.boldFont,
          color: rgb(0.07, 0.2, 0.37),
        });
        currentX += column.width;
      }

      currentY -= 28;
    };

    const ensureSectionSpace = async (requiredHeight) => {
      if (currentY - requiredHeight >= 60) {
        return;
      }

      currentPage = createPdfPage(pdfDoc);
      header = await drawPdfPageHeader(
        currentPage,
        pdfDoc,
        queryable,
        context.templates,
        'Feuille d emargement generale',
        [context.program.title, `${sessionDateLabel} · ${context.session.site} · ${context.session.room}`],
        { appearance }
      );
      currentY = header.startY;
      drawIntro();
    };

    const drawAttendanceSection = async (label, rows, columnDefs) => {
      await ensureSectionSpace(78);
      drawSectionTitle(label);
      const totalTableWidth = columnDefs.reduce((sum, column) => sum + column.width, 0);
      drawTableHeader(columnDefs);

      if (!rows.length) {
        currentPage.drawRectangle({
          x: tableX,
          y: currentY - 28,
          width: totalTableWidth,
          height: 38,
          borderWidth: 0.75,
          borderColor: rgb(0.82, 0.87, 0.92),
          color: rgb(0.985, 0.99, 1),
        });
        currentPage.drawText('Aucune signature recueillie pour cette section.', {
          x: tableX + 8,
          y: currentY - 12,
          size: 10,
          font: header.regularFont,
          color: rgb(0.35, 0.42, 0.52),
        });
        currentY -= 48;
        return;
      }

      for (const row of rows) {
        if (currentY - rowHeight < 60) {
          await ensureSectionSpace(120);
          drawSectionTitle(label);
          drawTableHeader(columnDefs);
        }

        let currentX = tableX;
        currentPage.drawRectangle({
          x: tableX,
          y: currentY - rowHeight + 8,
          width: totalTableWidth,
          height: rowHeight,
          borderWidth: 0.75,
          borderColor: rgb(0.82, 0.87, 0.92),
        });

        for (const column of columnDefs) {
          currentPage.drawLine({
            start: { x: currentX, y: currentY + 8 },
            end: { x: currentX, y: currentY - rowHeight + 8 },
            thickness: 0.5,
            color: rgb(0.82, 0.87, 0.92),
          });

          if (column.key === 'signature') {
            const signatureImage = await embedOptionalPdfImage(pdfDoc, queryable, row.signatureDataUrl);
            if (signatureImage) {
              const scaled = signatureImage.scaleToFit(column.width - 12, rowHeight - 10);
              currentPage.drawImage(signatureImage, {
                x: currentX + (column.width - scaled.width) / 2,
                y: currentY - rowHeight + 12 + (rowHeight - 10 - scaled.height) / 2,
                width: scaled.width,
                height: scaled.height,
              });
            } else {
              currentPage.drawText(row.signatureText || 'Non recueillie', {
                x: currentX + 6,
                y: currentY - 14,
                size: 9,
                font: header.regularFont,
                color: rgb(0.45, 0.49, 0.56),
              });
            }
          } else {
            const cellValue = row[column.key] || '-';
            const lines = wrapPdfText(cellValue, header.regularFont, 9.5, column.width - 8).slice(0, 3);
            let lineY = currentY - 12;
            for (const line of lines) {
              currentPage.drawText(line, {
                x: currentX + 4,
                y: lineY,
                size: 9.5,
                font: header.regularFont,
                color: rgb(0.12, 0.16, 0.22),
              });
              lineY -= 11;
            }
          }

          currentX += column.width;
        }

        currentPage.drawLine({
          start: { x: tableX + totalTableWidth, y: currentY + 8 },
          end: { x: tableX + totalTableWidth, y: currentY - rowHeight + 8 },
          thickness: 0.5,
          color: rgb(0.82, 0.87, 0.92),
        });
        currentY -= rowHeight;
      }

      currentY -= 14;
    };

    drawIntro();

    await drawAttendanceSection(
      `Candidats inscrits : ${participantAttendance.rows.length} · Présents : ${participantAttendance.presentCount} · Absents : ${participantAttendance.absentCount}`,
      participantAttendance.rows.map((record) => ({
        lastName: record.lastName || '-',
        firstName: record.firstName || '-',
        role: record.role || '-',
        signatureDataUrl: record.signatureDataUrl,
        signatureText: record.signatureText,
      })),
      participantColumnDefs
    );

    await drawAttendanceSection(
      `Formateurs émargés : ${trainerRecords.length}`,
      trainerRecords.map((record) => ({
        lastName: record.lastName || '-',
        firstName: record.firstName || '-',
        signatureDataUrl: record.signatureDataUrl,
      })),
      trainerColumnDefs
    );

    if (appearance.includeSignatory || appearance.includeSignatorySignature || appearance.includeCenterStamp) {
      const requiredHeight = getGeneratedDocumentSignoffHeight(appearance);
      if (currentY - requiredHeight < 70) {
        currentPage = createPdfPage(pdfDoc);
        const closingHeader = await drawPdfPageHeader(
          currentPage,
          pdfDoc,
          queryable,
          context.templates,
          'Feuille d emargement generale',
          [context.program.title, `${sessionDateLabel} · ${context.session.site} · ${context.session.room}`],
          { appearance }
        );
        currentY = closingHeader.startY;
        await drawGeneratedDocumentSignoffBlock(currentPage, pdfDoc, queryable, context.templates, currentY, {
          regularFont: closingHeader.regularFont,
          boldFont: closingHeader.boldFont,
          appearance,
        });
      } else {
        await drawGeneratedDocumentSignoffBlock(
          currentPage,
          pdfDoc,
          queryable,
          context.templates,
          Math.max(currentY - 54, 120),
          {
            regularFont: header.regularFont,
            boldFont: header.boldFont,
            appearance,
          }
        );
      }
    }

    return Buffer.from(await pdfDoc.save());
  }

  async function buildCandidateBundlePdfBuffer(queryable, context, record) {
    const pdfDoc = await PDFDocument.create();
    const replacements = buildGeneratedDocumentReplacements(context.program, context.session, record, context.templates);
    const fiapAppearance = getGeneratedDocumentAppearanceSettings(context.templates, 'fiap_end');
    const imageRightsAppearance = getGeneratedDocumentAppearanceSettings(context.templates, 'image_rights');
    const competencyAppearance = getGeneratedDocumentAppearanceSettings(context.templates, 'non_technical_competencies');
    const fiapEndTitle = 'Fiche individuelle d aide a la progression';
    const imageRightsTitle =
      resolveProgramDocument(context.program, context.templates, (assignment) => {
        const document = Array.isArray(context.templates.documents)
          ? context.templates.documents.find((entry) => entry.id === assignment.documentId)
          : null;
        return document?.category === 'image_rights';
      })?.title || "Autorisation de droit a l'image";

    const coverPage = createPdfPage(pdfDoc);
    const coverHeader = await drawPdfPageHeader(coverPage, pdfDoc, queryable, context.templates, 'Dossier candidat', [
      context.program.title,
      `${replacements.candidate_full_name} · ${formatLongDateLabel(context.session.date)}`,
    ]);
    let coverY = drawFieldList(
      coverPage,
      [
        { label: 'Participant', value: replacements.candidate_full_name },
        { label: 'Fonction', value: replacements.candidate_role || '-' },
        { label: 'Lieu', value: replacements.candidate_site || '-' },
        { label: 'Service', value: replacements.candidate_service || '-' },
        {
          label: 'Session',
          value: `${formatLongDateLabel(context.session.date)} · ${context.session.site} · ${context.session.room}`,
        },
      ],
      40,
      coverHeader.startY,
      {
        font: coverHeader.regularFont,
        boldFont: coverHeader.boldFont,
        maxWidth: 505,
      }
    );
    const closureState = getCheckInClosureState(record, context.templates);
    coverY = drawWrappedParagraph(
      coverPage,
      closureState.complete
        ? 'Toutes les pieces obligatoires de fin de session ont ete rassemblees dans ce dossier.'
        : `Pieces manquantes : ${closureState.missingItems.map((item) => formatCheckInMissingItemLabel(item)).join(', ')}.`,
      40,
      coverY - 8,
      {
        font: coverHeader.regularFont,
        fontSize: 11,
        maxWidth: 505,
      }
    );

    const fiapStartAnswers = normalizeFiapStartAnswers(record.fiapStartAnswers);
    const fiapEndAnswers = normalizeFiapEndAnswers(record.fiapEndAnswers);
    const fiapPageMeta = [
      replacements.candidate_full_name,
      `${formatLongDateLabel(context.session.date)} · ${context.program.title}`,
    ];

    let fiapPage = createPdfPage(pdfDoc);
    let fiapHeader = await drawPdfPageHeader(
      fiapPage,
      pdfDoc,
      queryable,
      context.templates,
      fiapEndTitle,
      fiapPageMeta,
      { appearance: fiapAppearance }
    );
    let fiapY = drawFieldList(
      fiapPage,
      [
        { label: 'Participant', value: replacements.candidate_full_name },
        { label: 'Fonction', value: replacements.candidate_role || '-' },
        { label: 'Lieu', value: replacements.candidate_site || '-' },
        { label: 'Service', value: replacements.candidate_service || '-' },
        {
          label: 'Session',
          value: `${formatLongDateLabel(context.session.date)} · ${context.session.site} · ${context.session.room}`,
        },
      ],
      40,
      fiapHeader.startY,
      {
        font: fiapHeader.regularFont,
        boldFont: fiapHeader.boldFont,
        fontSize: 10.5,
        maxWidth: 505,
      }
    );

    fiapY = drawWrappedParagraph(
      fiapPage,
      'Cette synthese reprend les objectifs pedagogiques de la formation ainsi que les objectifs personnels saisis par le candidat en debut de session.',
      40,
      fiapY - 4,
      {
        font: fiapHeader.regularFont,
        fontSize: 10.5,
        maxWidth: 505,
      }
    );

    const ensureFiapSpace = async (minimumHeight) => {
      if (fiapY - minimumHeight >= 60) {
        return;
      }

      fiapPage = createPdfPage(pdfDoc);
      fiapHeader = await drawPdfPageHeader(
        fiapPage,
        pdfDoc,
        queryable,
        context.templates,
        fiapEndTitle,
        fiapPageMeta,
        { appearance: fiapAppearance }
      );
      fiapY = fiapHeader.startY;
    };

    const drawFiapSectionTitle = async (title, description) => {
      await ensureFiapSpace(84);
      fiapPage.drawText(title, {
        x: 40,
        y: fiapY,
        size: 13,
        font: fiapHeader.boldFont,
        color: rgb(0.07, 0.2, 0.37),
      });
      fiapY = drawWrappedParagraph(fiapPage, description, 40, fiapY - 18, {
        font: fiapHeader.regularFont,
        fontSize: 10.5,
        maxWidth: 505,
        color: rgb(0.35, 0.42, 0.52),
      });
      fiapY -= 8;
    };

    const drawFiapObjectivesSection = async (title, description, objectives, results) => {
      await drawFiapSectionTitle(title, description);
      if (!Array.isArray(objectives) || objectives.length === 0) {
        await ensureFiapSpace(42);
        fiapPage.drawText('Aucun objectif renseigne.', {
          x: 40,
          y: fiapY,
          size: 10.5,
          font: fiapHeader.regularFont,
          color: rgb(0.45, 0.49, 0.56),
        });
        fiapY -= 28;
        return;
      }

      for (let index = 0; index < objectives.length; index += 1) {
        const objective = objectives[index];
        const matchingResult = results.find((item) => item.label === objective);
        const objectiveLines = wrapPdfText(objective, fiapHeader.regularFont, 10.5, 330);
        const statusLabel = matchingResult?.status ? formatAnswerValue(matchingResult.status) : 'Non renseigné';
        const statusLines = wrapPdfText(statusLabel, fiapHeader.boldFont, 10, 110);
        const rowHeight = Math.max(42, Math.max(objectiveLines.length, statusLines.length) * 12 + 18);

        await ensureFiapSpace(rowHeight + 12);
        fiapPage.drawRectangle({
          x: 40,
          y: fiapY - rowHeight + 10,
          width: 515,
          height: rowHeight,
          borderWidth: 0.8,
          borderColor: rgb(0.82, 0.87, 0.92),
          color: index % 2 === 0 ? rgb(0.98, 0.99, 1) : rgb(1, 1, 1),
        });
        fiapPage.drawText(`${index + 1}.`, {
          x: 52,
          y: fiapY - 14,
          size: 10.5,
          font: fiapHeader.boldFont,
          color: rgb(0.07, 0.2, 0.37),
        });

        let objectiveLineY = fiapY - 14;
        for (const line of objectiveLines) {
          fiapPage.drawText(line, {
            x: 78,
            y: objectiveLineY,
            size: 10.5,
            font: fiapHeader.regularFont,
            color: rgb(0.12, 0.16, 0.22),
          });
          objectiveLineY -= 12;
        }

        fiapPage.drawRectangle({
          x: 430,
          y: fiapY - rowHeight + 16,
          width: 113,
          height: rowHeight - 12,
          color: rgb(0.92, 0.95, 0.98),
        });
        let statusLineY = fiapY - 18;
        for (const line of statusLines) {
          fiapPage.drawText(line, {
            x: 438,
            y: statusLineY,
            size: 10,
            font: fiapHeader.boldFont,
            color: rgb(0.07, 0.2, 0.37),
          });
          statusLineY -= 12;
        }

        fiapY -= rowHeight + 8;
      }
    };

    await drawFiapObjectivesSection(
      'Objectifs pedagogiques de la formation',
      'Objectifs definis dans la fiche de formation SIMGHEF.',
      fiapStartAnswers.programObjectives,
      fiapEndAnswers.programObjectiveResults
    );
    await drawFiapObjectivesSection(
      'Objectifs personnels du candidat',
      'Objectifs complementaires saisis en debut de session par le candidat.',
      fiapStartAnswers.personalObjectives,
      fiapEndAnswers.personalObjectiveResults
    );

    if (hasNonEmptyCheckInAnswer(fiapEndAnswers.comments)) {
      await drawFiapSectionTitle(
        'Commentaire de fin de session',
        'Observation libre ajoutee par le candidat a la fin du parcours.'
      );
      fiapY = drawWrappedParagraph(fiapPage, fiapEndAnswers.comments, 40, fiapY, {
        font: fiapHeader.regularFont,
        fontSize: 10.5,
        maxWidth: 505,
        lineHeight: 14,
      });
      fiapY -= 8;
    }

    await ensureFiapSpace(Math.max(180, 108 + getGeneratedDocumentSignoffHeight(fiapAppearance)));
    fiapPage.drawText('Signature du candidat', {
      x: 40,
      y: fiapY,
      size: 11,
      font: fiapHeader.boldFont,
      color: rgb(0.07, 0.2, 0.37),
    });
    const fiapParticipantSignature = await embedOptionalPdfImage(pdfDoc, queryable, record.signatureDataUrl);
    if (fiapParticipantSignature) {
      const scaled = fiapParticipantSignature.scaleToFit(210, 74);
      fiapPage.drawImage(fiapParticipantSignature, {
        x: 40,
        y: fiapY - 92,
        width: scaled.width,
        height: scaled.height,
      });
    } else {
      fiapPage.drawText('Signature non recueillie', {
        x: 40,
        y: fiapY - 24,
        size: 10.5,
        font: fiapHeader.regularFont,
        color: rgb(0.45, 0.49, 0.56),
      });
    }

    if (fiapAppearance.includeSignatory || fiapAppearance.includeSignatorySignature || fiapAppearance.includeCenterStamp) {
      await drawGeneratedDocumentSignoffBlock(fiapPage, pdfDoc, queryable, context.templates, fiapY, {
        regularFont: fiapHeader.regularFont,
        boldFont: fiapHeader.boldFont,
        appearance: fiapAppearance,
        x: 320,
        width: 220,
        title: 'Pour le centre',
      });
    }

    const buildAnswersPage = async (title, answers, extraIntro = '') => {
      const page = createPdfPage(pdfDoc);
      const header = await drawPdfPageHeader(page, pdfDoc, queryable, context.templates, title, [
        replacements.candidate_full_name,
        `${formatLongDateLabel(context.session.date)} · ${context.program.title}`,
      ]);
      let currentY = header.startY;
      if (extraIntro) {
        currentY = drawWrappedParagraph(page, extraIntro, 40, currentY, {
          font: header.regularFont,
          fontSize: 11,
          maxWidth: 505,
        });
        currentY -= 10;
      }

      currentY = drawFieldList(page, buildAnswerEntries(answers, ['completed']), 40, currentY, {
        font: header.regularFont,
        boldFont: header.boldFont,
        fontSize: 10.5,
        maxWidth: 505,
      });

      if (hasNonEmptyCheckInAnswer(answers?.comments)) {
        drawWrappedParagraph(page, `Commentaires : ${answers.comments}`, 40, currentY, {
          font: header.regularFont,
          fontSize: 10.5,
          maxWidth: 505,
        });
      }
    };

    const buildNonTechnicalCompetencyPage = async () => {
      const configuredCompetencies = Array.isArray(context.templates?.checkInNonTechnicalCompetencies)
        ? context.templates.checkInNonTechnicalCompetencies
        : EMPTY_ADMIN_TEMPLATES.checkInNonTechnicalCompetencies;
      const competencyOrder = new Map(configuredCompetencies.map((competency, index) => [competency.id, index]));
      const competencyLabelById = new Map(
        configuredCompetencies.map((competency) => [
          competency.id,
          asTrimmedString(competency.label) || formatAnswerKeyLabel(competency.id),
        ])
      );
      const competencyEntries = Object.entries(record.nonTechnicalCompetencyAnswers ?? {})
        .filter(([key, value]) => key !== 'completed' && key !== 'comments' && hasNonEmptyCheckInAnswer(value))
        .map(([key, value]) => ({
          key,
          label: competencyLabelById.get(key) || formatAnswerKeyLabel(key),
          value: formatAnswerValue(value),
        }))
        .sort((left, right) => {
          const leftOrder = competencyOrder.has(left.key) ? competencyOrder.get(left.key) : Number.POSITIVE_INFINITY;
          const rightOrder = competencyOrder.has(right.key) ? competencyOrder.get(right.key) : Number.POSITIVE_INFINITY;

          if (leftOrder !== rightOrder) {
            return leftOrder - rightOrder;
          }

          return left.label.localeCompare(right.label);
        });

      let page = createPdfPage(pdfDoc);
      let header = await drawPdfPageHeader(
        page,
        pdfDoc,
        queryable,
        context.templates,
        'Competences non techniques',
        [replacements.candidate_full_name, `${formatLongDateLabel(context.session.date)} · ${context.program.title}`],
        { appearance: competencyAppearance }
      );
      let currentY = drawWrappedParagraph(
        page,
        'Synthese de la grille de competences non techniques completee sur tablette. Cette page reprend les competences evaluees et le niveau retenu pour chacune d elles.',
        40,
        header.startY,
        {
          font: header.regularFont,
          fontSize: 11,
          maxWidth: 505,
          lineHeight: 15,
        }
      );
      currentY -= 12;

      const tableX = 40;
      const tableWidth = 505;
      const competencyColumnWidth = 330;
      const evaluationColumnWidth = tableWidth - competencyColumnWidth;

      const drawCompetencyTableHeader = () => {
        page.drawRectangle({
          x: tableX,
          y: currentY - 8,
          width: tableWidth,
          height: 24,
          color: rgb(0.92, 0.95, 0.98),
          borderWidth: 0.75,
          borderColor: rgb(0.82, 0.87, 0.92),
        });
        page.drawText('Competence evaluee', {
          x: tableX + 8,
          y: currentY,
          size: 10.5,
          font: header.boldFont,
          color: rgb(0.07, 0.2, 0.37),
        });
        page.drawText('Niveau retenu', {
          x: tableX + competencyColumnWidth + 8,
          y: currentY,
          size: 10.5,
          font: header.boldFont,
          color: rgb(0.07, 0.2, 0.37),
        });
        currentY -= 28;
      };

      const ensureCompetencySpace = async (requiredHeight) => {
        if (currentY - requiredHeight >= 56) {
          return;
        }

        page = createPdfPage(pdfDoc);
        header = await drawPdfPageHeader(
          page,
          pdfDoc,
          queryable,
          context.templates,
          'Competences non techniques',
          [replacements.candidate_full_name, `${formatLongDateLabel(context.session.date)} · ${context.program.title}`],
          { appearance: competencyAppearance }
        );
        currentY = header.startY;
        drawCompetencyTableHeader();
      };

      if (competencyEntries.length === 0) {
        page.drawRectangle({
          x: 40,
          y: currentY - 32,
          width: 505,
          height: 42,
          borderWidth: 0.75,
          borderColor: rgb(0.82, 0.87, 0.92),
          color: rgb(0.98, 0.99, 1),
        });
        page.drawText('Aucune competence non technique n a ete renseignee pour ce candidat.', {
          x: 48,
          y: currentY - 16,
          size: 10.5,
          font: header.regularFont,
          color: rgb(0.35, 0.42, 0.52),
        });
        currentY -= 52;
      } else {
        drawCompetencyTableHeader();

        for (const [index, entry] of competencyEntries.entries()) {
          const labelLines = wrapPdfText(entry.label, header.regularFont, 10.5, competencyColumnWidth - 16);
          const valueLines = wrapPdfText(entry.value, header.boldFont, 10.5, evaluationColumnWidth - 16);
          const lineCount = Math.max(labelLines.length, valueLines.length, 1);
          const rowHeight = Math.max(34, lineCount * 12 + 14);

          await ensureCompetencySpace(rowHeight + 18);

          page.drawRectangle({
            x: tableX,
            y: currentY - rowHeight + 8,
            width: tableWidth,
            height: rowHeight,
            color: index % 2 === 0 ? rgb(0.985, 0.99, 1) : rgb(0.965, 0.977, 0.992),
            borderWidth: 0.75,
            borderColor: rgb(0.82, 0.87, 0.92),
          });
          page.drawLine({
            start: { x: tableX + competencyColumnWidth, y: currentY + 8 },
            end: { x: tableX + competencyColumnWidth, y: currentY - rowHeight + 8 },
            thickness: 0.75,
            color: rgb(0.82, 0.87, 0.92),
          });

          let lineY = currentY - 12;
          labelLines.forEach((line) => {
            page.drawText(line, {
              x: tableX + 8,
              y: lineY,
              size: 10.5,
              font: header.regularFont,
              color: rgb(0.12, 0.16, 0.22),
            });
            lineY -= 12;
          });

          lineY = currentY - 12;
          valueLines.forEach((line) => {
            page.drawText(line, {
              x: tableX + competencyColumnWidth + 8,
              y: lineY,
              size: 10.5,
              font: header.boldFont,
              color: rgb(0.07, 0.2, 0.37),
            });
            lineY -= 12;
          });

          currentY -= rowHeight;
        }
      }

      if (hasNonEmptyCheckInAnswer(record.nonTechnicalCompetencyAnswers?.comments)) {
        const commentText = String(record.nonTechnicalCompetencyAnswers.comments).trim();
        const commentLines = wrapPdfText(commentText, header.regularFont, 10.5, 485);
        const commentBoxHeight = Math.max(72, commentLines.length * 14 + 20);

        await ensureCompetencySpace(commentBoxHeight + 42);

        page.drawText('Commentaire libre', {
          x: 40,
          y: currentY - 6,
          size: 11,
          font: header.boldFont,
          color: rgb(0.07, 0.2, 0.37),
        });
        page.drawRectangle({
          x: 40,
          y: currentY - 22 - commentBoxHeight,
          width: 505,
          height: commentBoxHeight,
          color: rgb(0.98, 0.985, 0.992),
          borderWidth: 0.75,
          borderColor: rgb(0.82, 0.87, 0.92),
        });
        drawWrappedParagraph(page, commentText, 50, currentY - 38, {
          font: header.regularFont,
          fontSize: 10.5,
          maxWidth: 485,
          lineHeight: 14,
        });
        currentY -= commentBoxHeight + 34;
      }

      if (
        competencyAppearance.includeSignatory ||
        competencyAppearance.includeSignatorySignature ||
        competencyAppearance.includeCenterStamp
      ) {
        const requiredHeight = getGeneratedDocumentSignoffHeight(competencyAppearance);
        await ensureCompetencySpace(requiredHeight + 18);
        await drawGeneratedDocumentSignoffBlock(page, pdfDoc, queryable, context.templates, currentY - 18, {
          regularFont: header.regularFont,
          boldFont: header.boldFont,
          appearance: competencyAppearance,
        });
      }
    };

    const imageRightsPage = createPdfPage(pdfDoc);
    const imageRightsHeader = await drawPdfPageHeader(
      imageRightsPage,
      pdfDoc,
      queryable,
      context.templates,
      imageRightsTitle,
      [replacements.candidate_full_name, `${formatLongDateLabel(context.session.date)} · ${context.program.title}`],
      { appearance: imageRightsAppearance }
    );
    let imageRightsY = drawWrappedParagraph(
      imageRightsPage,
      record.imageConsent === 'accepted'
        ? "Le candidat autorise l'utilisation pedagogique interne de son image et de sa voix dans le cadre strict de la formation."
        : "Le candidat refuse toute utilisation de son image ou de sa voix au-dela des besoins strictement techniques de la session.",
      40,
      imageRightsHeader.startY,
      {
        font: imageRightsHeader.regularFont,
        fontSize: 11,
        maxWidth: 505,
      }
    );
    imageRightsPage.drawText('Decision recueillie :', {
      x: 40,
      y: imageRightsY - 12,
      size: 11,
      font: imageRightsHeader.boldFont,
      color: rgb(0.07, 0.2, 0.37),
    });
    imageRightsPage.drawText(record.imageConsent === 'accepted' ? 'Autorisation accordee' : 'Autorisation refusee', {
      x: 165,
      y: imageRightsY - 12,
      size: 11,
      font: imageRightsHeader.regularFont,
      color: rgb(0.12, 0.16, 0.22),
    });

    const participantSignature = await embedOptionalPdfImage(pdfDoc, queryable, record.signatureDataUrl);
    let imageRightsClosingY = imageRightsY - 56;
    if (participantSignature) {
      const scaled = participantSignature.scaleToFit(220, 80);
      imageRightsPage.drawText('Signature du candidat', {
        x: 40,
        y: imageRightsY - 46,
        size: 11,
        font: imageRightsHeader.boldFont,
        color: rgb(0.07, 0.2, 0.37),
      });
      imageRightsPage.drawImage(participantSignature, {
        x: 40,
        y: imageRightsY - 140,
        width: scaled.width,
        height: scaled.height,
      });
      imageRightsClosingY = imageRightsY - 166;
    }

    if (
      imageRightsAppearance.includeSignatory ||
      imageRightsAppearance.includeSignatorySignature ||
      imageRightsAppearance.includeCenterStamp
    ) {
      const requiredHeight = getGeneratedDocumentSignoffHeight(imageRightsAppearance);
      if (imageRightsClosingY - requiredHeight < 70) {
        const imageRightsClosingPage = createPdfPage(pdfDoc);
        const closingHeader = await drawPdfPageHeader(
          imageRightsClosingPage,
          pdfDoc,
          queryable,
          context.templates,
          imageRightsTitle,
          [replacements.candidate_full_name, `${formatLongDateLabel(context.session.date)} · ${context.program.title}`],
          { appearance: imageRightsAppearance }
        );
        await drawGeneratedDocumentSignoffBlock(
          imageRightsClosingPage,
          pdfDoc,
          queryable,
          context.templates,
          closingHeader.startY,
          {
            regularFont: closingHeader.regularFont,
            boldFont: closingHeader.boldFont,
            appearance: imageRightsAppearance,
          }
        );
      } else {
        await drawGeneratedDocumentSignoffBlock(imageRightsPage, pdfDoc, queryable, context.templates, imageRightsClosingY, {
          regularFont: imageRightsHeader.regularFont,
          boldFont: imageRightsHeader.boldFont,
          appearance: imageRightsAppearance,
        });
      }
    }

    await buildNonTechnicalCompetencyPage();

    return Buffer.from(await pdfDoc.save());
  }

  async function buildAttendanceCertificatePdfBuffer(queryable, context, record) {
    const pdfDoc = await PDFDocument.create();
    let page = createPdfPage(pdfDoc);
    const replacements = buildGeneratedDocumentReplacements(context.program, context.session, record, context.templates);
    const appearance = getGeneratedDocumentAppearanceSettings(context.templates, 'attendance_certificate');
    let header = await drawPdfPageHeader(
      page,
      pdfDoc,
      queryable,
      context.templates,
      'Attestation de formation',
      [`${replacements.candidate_full_name} · ${formatLongDateLabel(context.session.date)}`],
      { appearance }
    );
    let currentY = header.startY;
    const certificateTemplate = asTrimmedString(context.templates?.attendanceCertificate);
    const fallbackText = [
      `SIMGHEF atteste que ${replacements.candidate_full_name || 'le participant'} a participe a la session "${context.program.title}" organisee le ${formatLongDateLabel(context.session.date)} a ${context.session.site}.`,
      `Horaire de la session : ${context.session.startTime} - ${context.session.endTime}.`,
      context.templates?.certificateReference ? `Reference : ${context.templates.certificateReference}.` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    const bodyText = certificateTemplate
      ? applyGeneratedTemplateTokens(certificateTemplate, replacements)
      : fallbackText;

    currentY = drawWrappedParagraph(page, bodyText, 40, currentY, {
      font: header.regularFont,
      fontSize: 12,
      maxWidth: 505,
      lineHeight: 16,
    });

    if (appearance.includeSignatory || appearance.includeSignatorySignature || appearance.includeCenterStamp) {
      const requiredHeight = getGeneratedDocumentSignoffHeight(appearance);
      if (currentY - requiredHeight < 96) {
        page = createPdfPage(pdfDoc);
        header = await drawPdfPageHeader(
          page,
          pdfDoc,
          queryable,
          context.templates,
          'Attestation de formation',
          [`${replacements.candidate_full_name} · ${formatLongDateLabel(context.session.date)}`],
          { appearance }
        );
        currentY = header.startY;
      }
      currentY -= 26;
      await drawGeneratedDocumentSignoffBlock(page, pdfDoc, queryable, context.templates, currentY, {
        regularFont: header.regularFont,
        boldFont: header.boldFont,
        appearance,
      });
    }

    page.drawText(`Edite le ${formatLongDateLabel(getCurrentDateInTimeZone())}`, {
      x: 40,
      y: 52,
      size: 10,
      font: header.regularFont,
      color: rgb(0.35, 0.42, 0.52),
    });

    return Buffer.from(await pdfDoc.save());
  }

  async function buildGeneratedDocumentPreviewBuffer(queryable, templates, documentKind) {
    const previewTemplates = {
      ...EMPTY_ADMIN_TEMPLATES,
      ...(templates && typeof templates === 'object' ? templates : {}),
      documents: Array.isArray(templates?.documents) ? templates.documents : EMPTY_ADMIN_TEMPLATES.documents,
      checkInNonTechnicalCompetencies: Array.isArray(templates?.checkInNonTechnicalCompetencies)
        ? templates.checkInNonTechnicalCompetencies
        : EMPTY_ADMIN_TEMPLATES.checkInNonTechnicalCompetencies,
      generatedDocumentSettings: {
        ...EMPTY_ADMIN_TEMPLATES.generatedDocumentSettings,
        ...(templates?.generatedDocumentSettings && typeof templates.generatedDocumentSettings === 'object'
          ? templates.generatedDocumentSettings
          : {}),
      },
    };
    const sampleSession = {
      id: 'preview-session',
      date: getCurrentDateInTimeZone(),
      startTime: '08:30',
      endTime: '17:00',
      site: 'Centre de simulation SIMGHEF',
      room: 'Salle principale',
      seats: {
        ghef_medical: { total: 6, available: 2 },
        ghef_paramedical: { total: 6, available: 3 },
        external_medical: { total: 4, available: 1 },
        external_paramedical: { total: 4, available: 2 },
      },
    };
    const sampleProgram = {
      id: 'preview-program',
      slug: 'apercu-document',
      title: 'Simulation interprofessionnelle en santé',
      shortDescription: 'Aperçu documentaire généré par le serveur',
      heroImageUrl: '',
      reference: 'SIMGHEF-PREVIEW',
      publicTarget: ['Professionnels de santé'],
      objectives: [
        'Structurer la communication en équipe.',
        'Identifier les priorités cliniques pendant une situation critique.',
      ],
      content: [],
      methodsAndTools: [],
      evaluationMethods: [],
      prerequisites: [],
      duration: '1 jour',
      pricingNote: '',
      price: '',
      inSituPricing: '',
      location: '',
      contactPhone: '',
      contactEmail: '',
      participantMin: 1,
      participantMax: 12,
      registrationDeadline: '',
      registrationInstructions: [],
      trainers: ['Équipe SIMGHEF'],
      pedagogicalManagers: ['Coordination SIMGHEF'],
      accessibility: '',
      handicapContact: '',
      qualiopiScope: 'continuous_training',
      category: 'human_factors',
      subcategories: ['critical_care'],
      documentAssignments: [
        {
          documentId:
            previewTemplates.documents.find((document) => document.category === 'image_rights')?.id || 'preview-image-rights',
          stage: 'day_of_training',
          deliveryTimings: [],
          generatePdf: true,
          sendByEmail: false,
          displayOnTablet: false,
        },
      ],
      checkInJourneySteps: [],
      sessions: [sampleSession],
    };
    const sampleRecord = {
      id: 'preview-checkin',
      programId: sampleProgram.id,
      sessionId: sampleSession.id,
      submittedAt: new Date().toISOString(),
      discipline: 'paramedical',
      firstName: 'Camille',
      lastName: 'Martin',
      role: 'Infirmier(e)',
      site: 'Site de Marne-la-Vallée',
      service: 'Urgences',
      email: 'camille.martin@example.test',
      signatureDataUrl: '',
      imageConsent: 'accepted',
      fiapStartAnswers: {
        completed: new Date().toISOString(),
        programObjectives: [...sampleProgram.objectives],
        personalObjectives: ['Renforcer la prise de décision collective en situation d’urgence.'],
      },
      preTestAnswers: {
        communication: 'yes',
        leadership: 'partially',
      },
      postTestAnswers: {
        communication: 'yes',
        leadership: 'yes',
      },
      fiapEndAnswers: {
        completed: new Date().toISOString(),
        programObjectiveResults: sampleProgram.objectives.map((label) => ({ label, status: 'achieved' })),
        personalObjectiveResults: [
          {
            label: 'Renforcer la prise de décision collective en situation d’urgence.',
            status: 'partially_achieved',
          },
        ],
        comments: 'Très bonne dynamique d’équipe, avec une marge de progression sur l’anticipation partagée.',
      },
      nonTechnicalCompetencyAnswers: {
        communication: 'Acquis',
        leadership: 'À renforcer',
        cooperation: 'Acquis',
        comments: 'Bonne coordination globale pendant le débriefing.',
      },
      satisfactionAnswers: {
        overall: 'Très satisfait',
      },
      completionConfirmed: true,
    };
    const sampleRegistrations = [
      {
        id: 'preview-registration-1',
        programId: sampleProgram.id,
        sessionId: sampleSession.id,
        submittedAt: new Date().toISOString(),
        requesterUserId: 'preview-user',
        profile: {
          organization: 'ghef',
          discipline: 'paramedical',
          isManager: false,
          isIntern: false,
        },
        requesterName: 'Camille Martin',
        requesterEmail: 'camille.martin@example.test',
        requesterPhone: '',
        requesterService: 'Urgences',
        requesterSite: 'Site de Marne-la-Vallée',
        participants: [
          {
            firstName: 'Camille',
            lastName: 'Martin',
            email: 'camille.martin@example.test',
            role: 'Infirmier(e)',
            site: 'Site de Marne-la-Vallée',
            service: 'Urgences',
          },
          {
            firstName: 'Alex',
            lastName: 'Durand',
            email: 'alex.durand@example.test',
            role: 'Médecin',
            site: 'Site de Meaux',
            service: 'Réanimation',
          },
        ],
        workflowStatus: 'confirmed',
      },
    ];
    const sampleTrainerAttendances = [
      {
        id: 'preview-trainer-1',
        sessionId: sampleSession.id,
        firstName: 'Sophie',
        lastName: 'Leroy',
        signatureDataUrl: '',
        sortOrder: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    const context = {
      templates: previewTemplates,
      program: sampleProgram,
      session: sampleSession,
      registrations: sampleRegistrations,
      trainerAttendances: sampleTrainerAttendances,
      records: [sampleRecord],
    };

    if (documentKind === 'session_attendance_sheet') {
      return buildAttendanceSheetPdfBuffer(queryable, context);
    }

    if (documentKind === 'attendance_certificate') {
      return buildAttendanceCertificatePdfBuffer(queryable, context, sampleRecord);
    }

    return buildCandidateBundlePdfBuffer(queryable, context, sampleRecord);
  }

  async function buildTrainerMissionOrderPdfBuffer(snapshot, version) {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const titleFont = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage([595.28, 841.89]);
    let y = 780;
    page.drawText('Ordre de mission', { x: 45, y, size: 22, font: titleFont });
    y -= 40;
    const meal = snapshot.mealIncluded === true ? 'Repas compris' : snapshot.mealIncluded === false ? 'Repas non compris' : 'Repas non renseigné';
    const fields = [
      ['Version', String(version)], ['Formateur', snapshot.trainerName], ['Formation', snapshot.programTitle],
      ['Date', snapshot.date], ['Horaires', [snapshot.startTime, snapshot.endTime].filter(Boolean).join(' - ')],
      ['Lieu', [snapshot.site, snapshot.room, snapshot.location].filter(Boolean).join(' · ')], ['Repas', meal],
    ];
    for (const [label, value] of fields) {
      const text = (label + ' : ' + (value || 'À confirmer')).normalize('NFC');
      for (const line of wrapPdfText(text, font, 12, 505)) {
        if (y < 70) { page = pdf.addPage([595.28, 841.89]); y = 780; }
        page.drawText(line, { x: 45, y, size: 12, font });
        y -= 20;
      }
      y -= 12;
    }
    return Buffer.from(await pdf.save());
  }

  return {
    wrapPdfText,
    buildTrainerMissionOrderPdfBuffer,
    buildSessionAttendanceParticipantRows,
    createPdfPage,
    getGeneratedDocumentAppearanceSettings,
    getGeneratedDocumentSignoffHeight,
    drawGeneratedDocumentSignoffBlock,
    drawPdfPageHeader,
    drawWrappedParagraph,
    drawFieldList,
    buildGeneratedDocumentPreviewBuffer,
    buildAttendanceSheetPdfBuffer,
    buildCandidateBundlePdfBuffer,
    buildAttendanceCertificatePdfBuffer,
  };
}
