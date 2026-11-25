export function createPayloadNormalizationHelpers(deps) {
  const {
    asTrimmedString,
    normalizeFiapStartAnswers,
    normalizeFiapEndAnswers,
    normalizeStringList,
    isFiapStartComplete,
    isFiapEndComplete,
    DOCUMENT_LIFECYCLE_STAGES,
    DOCUMENT_DELIVERY_TIMINGS,
    QUALIOPI_SCOPES,
    TRAINING_CATEGORIES,
    TRAINING_SUBCATEGORIES,
    ACTIVITY_LOG_ACTOR_ROLES,
    SESSION_GENERATED_DOCUMENT_KINDS,
    SESSION_GENERATED_DOCUMENT_STATUSES,
  } = deps;

  function normalizeRegistrationRow(row) {
    const participants = Array.isArray(row.participants)
      ? row.participants
          .filter((item) => item && typeof item === 'object')
          .map((participant) => ({
            ...participant,
            cancellationStatus:
              participant.cancellationStatus === 'requested' ||
              participant.cancellationStatus === 'approved' ||
              participant.cancellationStatus === 'refused'
                ? participant.cancellationStatus
                : undefined,
            cancellationRequestedAt:
              typeof participant.cancellationRequestedAt === 'string'
                ? participant.cancellationRequestedAt
                : undefined,
            cancellationReason:
              typeof participant.cancellationReason === 'string' ? participant.cancellationReason : undefined,
          }))
      : [];

    return {
      id: row.id,
      programId: row.program_id,
      sessionId: row.session_id,
      submittedAt: row.submitted_at?.toISOString?.() ?? row.submitted_at,
      requesterUserId: row.requester_user_id ?? undefined,
      profile: row.profile,
      requesterName: row.requester_name,
      requesterEmail: row.requester_email,
      requesterPhone: row.requester_phone,
      requesterService: row.requester_service,
      requesterSite: row.requester_site,
      managerEmail: row.manager_email ?? undefined,
      managerName: row.manager_name ?? undefined,
      serviceHeadEmail: row.service_head_email ?? undefined,
      poleHeadEmail: row.pole_head_email ?? undefined,
      headValidationConfirmed: row.head_validation_confirmed,
      participants,
      workflowStatus: row.workflow_status,
      cancellationStatus: row.cancellation_status ?? undefined,
      cancellationRequestedAt: row.cancellation_requested_at?.toISOString?.() ?? row.cancellation_requested_at ?? undefined,
      cancellationReason: row.cancellation_reason ?? undefined,
    };
  }

  function normalizeCheckInRow(row) {
    return {
      id: row.id,
      programId: row.program_id,
      sessionId: row.session_id,
      submittedAt: row.submitted_at?.toISOString?.() ?? row.submitted_at,
      discipline: row.discipline === 'medical' ? 'medical' : 'paramedical',
      firstName: row.first_name,
      lastName: row.last_name,
      role: row.role,
      site: row.site,
      service: row.service,
      email: row.email,
      signatureDataUrl: row.signature_data_url,
      imageConsent: row.image_consent === 'refused' ? 'refused' : 'accepted',
      fiapStartAnswers: normalizeFiapStartAnswers(row.fiap_start_answers ?? {}),
      preTestAnswers: row.pre_test_answers ?? {},
      postTestAnswers: row.post_test_answers ?? {},
      fiapEndAnswers: normalizeFiapEndAnswers(row.fiap_end_answers ?? {}),
      nonTechnicalCompetencyAnswers: row.non_technical_competency_answers ?? {},
      satisfactionAnswers: row.satisfaction_answers ?? {},
      completionConfirmed: row.completion_confirmed === true,
      checkedOutAt: row.checked_out_at?.toISOString?.() ?? row.checked_out_at ?? undefined,
      checkedOutByRole: ACTIVITY_LOG_ACTOR_ROLES.has(row.checked_out_by_role) ? row.checked_out_by_role : undefined,
      checkedOutByLabel: row.checked_out_by_label ?? undefined,
    };
  }

  function normalizeCheckInSessionStatusRow(row) {
    return {
      sessionId: row.session_id,
      programId: row.program_id,
      completedAt: row.completed_at?.toISOString?.() ?? row.completed_at,
      completedByRole: ACTIVITY_LOG_ACTOR_ROLES.has(row.completed_by_role) ? row.completed_by_role : 'system',
      completedByLabel: row.completed_by_label ?? '',
    };
  }

  function normalizeTrainerAttendanceRow(row) {
    return {
      id: asTrimmedString(row.id),
      sessionId: asTrimmedString(row.session_id),
      firstName: asTrimmedString(row.first_name),
      lastName: asTrimmedString(row.last_name),
      signatureDataUrl: asTrimmedString(row.signature_data_url),
      sortOrder: Number.isFinite(row.sort_order) ? Number(row.sort_order) : 0,
      createdAt: typeof row.created_at === 'string' ? row.created_at : new Date(row.created_at).toISOString(),
      updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date(row.updated_at).toISOString(),
    };
  }

  function normalizeCheckInDraftPayload(value) {
    if (!value || typeof value !== 'object') {
      return null;
    }

    return {
      draftId: asTrimmedString(value.draftId),
      sessionId: asTrimmedString(value.sessionId),
      discipline: value.discipline === 'medical' ? 'medical' : 'paramedical',
      firstName: asTrimmedString(value.firstName),
      lastName: asTrimmedString(value.lastName),
      role: asTrimmedString(value.role),
      site: asTrimmedString(value.site),
      service: asTrimmedString(value.service),
      email: asTrimmedString(value.email),
      signatureDataUrl: typeof value.signatureDataUrl === 'string' ? value.signatureDataUrl : '',
      imageConsent: value.imageConsent === 'refused' ? 'refused' : 'accepted',
      fiapStartAnswers: normalizeFiapStartAnswers(value.fiapStartAnswers),
      preTestAnswers:
        value.preTestAnswers && typeof value.preTestAnswers === 'object' ? value.preTestAnswers : {},
      postTestAnswers:
        value.postTestAnswers && typeof value.postTestAnswers === 'object' ? value.postTestAnswers : {},
      fiapEndAnswers: normalizeFiapEndAnswers(value.fiapEndAnswers),
      nonTechnicalCompetencyAnswers:
        value.nonTechnicalCompetencyAnswers && typeof value.nonTechnicalCompetencyAnswers === 'object'
          ? value.nonTechnicalCompetencyAnswers
          : {},
      satisfactionAnswers:
        value.satisfactionAnswers && typeof value.satisfactionAnswers === 'object' ? value.satisfactionAnswers : {},
      completionConfirmed: value.completionConfirmed === true,
    };
  }

  function normalizeCheckInDraftRow(row) {
    return normalizeCheckInDraftPayload({
      draftId: row.draft_id,
      ...(row.payload ?? {}),
    });
  }

  function normalizeDocumentDeliveryLogRow(row) {
    return {
      id: row.id,
      programId: row.program_id,
      sessionId: row.session_id,
      documentId: row.document_id,
      stage: row.stage,
      timing: row.timing ?? undefined,
      channel: row.channel,
      status: row.status,
      updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
      actorRole: row.actor_role,
      note: row.note ?? undefined,
      recipientCount: row.recipient_count ?? undefined,
    };
  }

  function normalizeActivityLogRow(row) {
    return {
      id: row.id,
      occurredAt: row.occurred_at?.toISOString?.() ?? row.occurred_at,
      actorRole: ACTIVITY_LOG_ACTOR_ROLES.has(row.actor_role) ? row.actor_role : 'system',
      actorLabel: row.actor_label ?? '',
      actionKey: row.action_key,
      targetType: row.target_type ?? '',
      targetId: row.target_id ?? '',
      targetLabel: row.target_label ?? '',
      details: row.details && typeof row.details === 'object' ? row.details : {},
    };
  }

  function normalizeMailJobRow(row) {
    return {
      id: row.id,
      jobKind: row.job_kind,
      recipientEmail: row.recipient_email,
      recipientName: row.recipient_name ?? undefined,
      subject: row.subject,
      bodyText: row.body_text,
      relatedUserId: row.related_user_id ?? undefined,
      relatedProgramId: row.related_program_id ?? undefined,
      relatedSessionId: row.related_session_id ?? undefined,
      status: row.status,
      errorMessage: row.error_message ?? undefined,
      idempotencyKey: row.idempotency_key ?? undefined,
      attemptCount: Number.isInteger(row.attempt_count) ? row.attempt_count : 0,
      lastAttemptAt: row.last_attempt_at?.toISOString?.() ?? row.last_attempt_at ?? undefined,
      nextAttemptAt: row.next_attempt_at?.toISOString?.() ?? row.next_attempt_at ?? undefined,
      metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
      createdAt: row.created_at?.toISOString?.() ?? row.created_at,
      updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
    };
  }

  function normalizeSessionGeneratedDocumentRow(row) {
    return {
      id: row.id,
      programId: row.program_id,
      sessionId: row.session_id,
      checkInId: row.check_in_id ?? undefined,
      documentKind: SESSION_GENERATED_DOCUMENT_KINDS.has(row.document_kind) ? row.document_kind : 'session_attendance_sheet',
      status: SESSION_GENERATED_DOCUMENT_STATUSES.has(row.status) ? row.status : 'pending',
      uploadedAssetId: row.uploaded_asset_id ?? undefined,
      assetUrl: row.uploaded_asset_id ? `/api/uploads/${row.uploaded_asset_id}` : undefined,
      fileName: row.file_name ?? undefined,
      storageDirectory: row.storage_directory ?? undefined,
      storagePath: row.storage_path ?? undefined,
      recipientEmail: row.recipient_email ?? undefined,
      errorMessage: row.error_message ?? undefined,
      metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
      generatedAt: row.generated_at?.toISOString?.() ?? row.generated_at ?? undefined,
      sentAt: row.sent_at?.toISOString?.() ?? row.sent_at ?? undefined,
      createdAt: row.created_at?.toISOString?.() ?? row.created_at,
      updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
    };
  }

  function normalizeSeatAvailability(value) {
    const candidate = value && typeof value === 'object' ? value : {};
    const total = typeof candidate.total === 'number' && Number.isFinite(candidate.total) ? candidate.total : 0;
    const available =
      typeof candidate.available === 'number' && Number.isFinite(candidate.available) ? candidate.available : total;

    return {
      total,
      available: Math.max(0, Math.min(total, available)),
    };
  }

  function normalizeSeatMatrix(value) {
    const candidate = value && typeof value === 'object' ? value : {};

    return {
      capacityMode:
        candidate.capacityMode === 'standard_13_split' || candidate.capacityMode === 'top_13_shared'
          ? candidate.capacityMode
          : 'by_profile',
      ghef_medical: normalizeSeatAvailability(candidate.ghef_medical),
      ghef_paramedical: normalizeSeatAvailability(candidate.ghef_paramedical),
      external_medical: normalizeSeatAvailability(candidate.external_medical),
      external_paramedical: normalizeSeatAvailability(candidate.external_paramedical),
    };
  }

  function normalizeProgramDocumentAssignment(value) {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const documentId = asTrimmedString(value.documentId);
    if (!documentId) {
      return null;
    }

    if (value.audience !== undefined && !['participant','trainer','both'].includes(value.audience)) {
      throw Object.assign(new Error('Audience documentaire invalide.'), { statusCode:400 });
    }

    return {
      documentId,
      ...(value.audience === 'participant' || value.audience === 'trainer' || value.audience === 'both' ? { audience: value.audience } : {}),
      stage: DOCUMENT_LIFECYCLE_STAGES.has(value.stage) ? value.stage : 'before_training',
      deliveryTimings: Array.isArray(value.deliveryTimings)
        ? value.deliveryTimings.filter((item) => DOCUMENT_DELIVERY_TIMINGS.has(item))
        : [],
      generatePdf: value.generatePdf === true,
      sendByEmail: value.sendByEmail === true,
      displayOnTablet: value.displayOnTablet === true,
      tabletStepOrder:
        typeof value.tabletStepOrder === 'number' && Number.isFinite(value.tabletStepOrder)
          ? Math.max(1, Math.round(value.tabletStepOrder))
          : undefined,
    };
  }

  function normalizeTrainingProgramJourneyStepPayload(value) {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const id = asTrimmedString(value.id);
    if (!id) {
      return null;
    }

    if (value.kind === 'fixed') {
      const fixedStep = asTrimmedString(value.fixedStep);
      if (
        ![
          'emargement',
          'fiap-debut',
          'pre-test',
          'post-test',
          'fiap-fin',
          'competences-non-tech',
          'satisfaction',
        ].includes(fixedStep)
      ) {
        return null;
      }

      return {
        id,
        kind: 'fixed',
        fixedStep,
      };
    }

    if (value.kind === 'custom') {
      const documentId = asTrimmedString(value.documentId);
      if (!documentId) {
        return null;
      }

      return {
        id,
        kind: 'custom',
        documentId,
        adminFunction: asTrimmedString(value.adminFunction) || undefined,
      };
    }

    return null;
  }

  function normalizeProgramScenarioSourcePayload(value, index) {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const sourceFileCandidate = value.sourceFile && typeof value.sourceFile === 'object' ? value.sourceFile : null;
    const sourceFileUrl = asTrimmedString(sourceFileCandidate?.url);
    const sourceFileName = asTrimmedString(sourceFileCandidate?.fileName);
    if (!sourceFileUrl || !sourceFileName) {
      return null;
    }

    return {
      id: asTrimmedString(value.id) || `scenario-${index + 1}`,
      title: asTrimmedString(value.title) || `Scenario ${index + 1}`,
      summary: typeof value.summary === 'string' ? value.summary : '',
      useForQuestionnaireGeneration: value.useForQuestionnaireGeneration !== false,
      sourceFile: {
        assetId: asTrimmedString(sourceFileCandidate?.assetId) || undefined,
        kind: ['static_pdf', 'fillable_pdf', 'tablet_candidate_pdf'].includes(sourceFileCandidate?.kind)
          ? sourceFileCandidate.kind
          : 'static_pdf',
        url: sourceFileUrl,
        fileName: sourceFileName,
        mimeType: asTrimmedString(sourceFileCandidate?.mimeType) || undefined,
        size:
          typeof sourceFileCandidate?.size === 'number' && Number.isFinite(sourceFileCandidate.size)
            ? sourceFileCandidate.size
            : undefined,
      },
    };
  }

  function normalizeProgramQuestionnaireDefinitionPayload(stage, value) {
    const candidate = value && typeof value === 'object' ? value : {};
    const questions = Array.isArray(candidate.questions) ? candidate.questions : [];

    const normalizedQuestions = questions
      .map((question, index) => {
        if (!question || typeof question !== 'object') {
          return null;
        }

        const prompt = asTrimmedString(question.prompt);
        if (!prompt) {
          return null;
        }

        const kind =
          question.kind === 'text'
            ? 'text'
            : question.kind === 'multiple_choice'
              ? 'multiple_choice'
              : 'single_choice';
        const evaluationMode =
          kind !== 'text' && question.evaluationMode === 'knowledge_check'
            ? 'knowledge_check'
            : 'self_assessment';
        const audience =
          kind !== 'text' && evaluationMode === 'knowledge_check'
            ? question.audience === 'medical' || question.audience === 'paramedical'
              ? question.audience
              : 'all'
            : 'all';
        const options =
          kind !== 'text' && Array.isArray(question.options)
            ? question.options
                .map((option, optionIndex) => {
                  if (!option || typeof option !== 'object') {
                    return null;
                  }

                  const label = asTrimmedString(option.label);
                  if (!label) {
                    return null;
                  }

                  const id = asTrimmedString(option.id) || `${stage}-option-${index + 1}-${optionIndex + 1}`;
                  const valueKey = asTrimmedString(option.value) || id;
                  return {
                    id,
                    label,
                    value: valueKey,
                    score:
                      typeof option.score === 'number' && Number.isFinite(option.score)
                        ? option.score
                        : evaluationMode === 'knowledge_check' && optionIndex === 0
                          ? 1
                          : 0,
                  };
                })
                .filter((option) => option !== null)
            : [];

        return {
          id: asTrimmedString(question.id) || `${stage}-question-${index + 1}`,
          prompt,
          description: asTrimmedString(question.description) || '',
          kind,
          evaluationMode,
          audience,
          required: question.required !== false,
          placeholder: asTrimmedString(question.placeholder) || '',
          options,
          correctOptionValue:
            evaluationMode === 'knowledge_check' && kind === 'single_choice'
              ? asTrimmedString(question.correctOptionValue) || options[0]?.value || ''
              : undefined,
          correctOptionValues:
            evaluationMode === 'knowledge_check' && kind === 'multiple_choice'
              ? Array.from(
                  new Set(
                    (
                      Array.isArray(question.correctOptionValues)
                        ? question.correctOptionValues
                        : asTrimmedString(question.correctOptionValue)
                          ? [question.correctOptionValue]
                          : []
                    )
                      .map((item) => asTrimmedString(item))
                      .filter((item) => item && options.some((option) => option.value === item))
                  )
                )
              : [],
          correctionExplanation:
            evaluationMode === 'knowledge_check' ? asTrimmedString(question.correctionExplanation) || '' : '',
        };
      })
      .filter((item) => item !== null);

    if (normalizedQuestions.length === 0) {
      return null;
    }

    return {
      stage,
      enabled: candidate.enabled !== false,
      title:
        asTrimmedString(candidate.title) ||
        (stage === 'pre_test'
          ? 'Pré-test spécifique'
          : stage === 'post_test'
            ? 'Post-test spécifique'
            : 'Questionnaire J+90 spécifique'),
      description: typeof candidate.description === 'string' ? candidate.description : '',
      scoringMode: candidate.scoringMode === 'sum' ? 'sum' : 'none',
      questions: normalizedQuestions,
    };
  }

  function normalizeProgramQuestionnaireConfigPayload(stage, value) {
    const candidate = value && typeof value === 'object' ? value : null;
    if (!candidate) {
      return null;
    }

    const sourceMode =
      candidate.sourceMode === 'url'
        ? 'url'
        : candidate.sourceMode === 'ai_generated'
          ? 'ai_generated'
          : 'json_import';
    const externalUrl = asTrimmedString(candidate.externalUrl) || undefined;
    const knowledgeAudiences = Array.isArray(candidate.knowledgeAudiences)
      ? Array.from(
          new Set(
            candidate.knowledgeAudiences.filter(
              (item) => item === 'medical' || item === 'paramedical'
            )
          )
        )
      : undefined;
    const definition =
      sourceMode === 'url'
        ? null
        : normalizeProgramQuestionnaireDefinitionPayload(stage, candidate.definition ?? candidate);

    if (sourceMode === 'url' && !externalUrl) {
      return null;
    }

    if (sourceMode !== 'url' && !definition) {
      return null;
    }

    return {
      stage,
      isActive: candidate.isActive !== false,
      sourceMode,
      externalUrl,
      knowledgeAudiences,
      definition: definition ?? undefined,
    };
  }

  function normalizeTrainingSessionPayload(value, index) {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const id = asTrimmedString(value.id);
    const date = asTrimmedString(value.date);
    const startTime = asTrimmedString(value.startTime);
    const endTime = asTrimmedString(value.endTime);
    if (value.endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(value.endDate) || !Number.isFinite(Date.parse(value.endDate+'T12:00:00Z')) || new Date(value.endDate+'T12:00:00Z').toISOString().slice(0,10)!==value.endDate || value.endDate < date)) {
      throw Object.assign(new Error('La date de fin doit être valide et postérieure ou égale à la date de début.'),{statusCode:400});
    }


    if (!id || !date || !startTime || !endTime) {
      return null;
    }

    return {
      id,
      orderIndex: index,
      ...(typeof value.endDate === 'string' ? { endDate: asTrimmedString(value.endDate) } : {}),
      date,
      startTime,
      endTime,
      site: asTrimmedString(value.site) || 'Centre de simulation SIMGHEF',
      room: asTrimmedString(value.room),
      mealIncluded: typeof value.mealIncluded === 'boolean' ? value.mealIncluded : null,
      seats: normalizeSeatMatrix(value.seats),
      trainerIds: normalizeStringList(value.trainerIds),
    };
  }

  function normalizeTrainingProgramPayload(value) {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const id = asTrimmedString(value.id);
    const slug = asTrimmedString(value.slug);
    const title = asTrimmedString(value.title);

    if (!id || !slug || !title) {
      return null;
    }

    const normalizedSessions = Array.isArray(value.sessions)
      ? value.sessions.map((session, index) => normalizeTrainingSessionPayload(session, index))
      : [];

    if (normalizedSessions.some((session) => session === null)) {
      return null;
    }

    const sessions = normalizedSessions.filter((session) => session !== null);

    const detailSectionKeys = new Set(['objectives', 'content', 'methodsAndTools', 'evaluationMethods', 'publicTarget', 'prerequisites']);
    const detailSectionOrder = Array.isArray(value.detailSectionOrder)
      ? [...new Set(value.detailSectionOrder.filter((item) => detailSectionKeys.has(item)))]
      : [];

    return {
      id,
      slug,
      siteVariant:
        value.siteVariant === 'conferences' || value.siteVariant === 'soirees' ? 'conferences' : 'simghef',
      title,
      isActive: value.isActive !== false,
      shortDescription: typeof value.shortDescription === 'string' ? value.shortDescription : '',
      heroImageUrl: asTrimmedString(value.heroImageUrl) || null,
      reference: asTrimmedString(value.reference) || null,
      publicTarget: normalizeStringList(value.publicTarget),
      objectives: normalizeStringList(value.objectives),
      content: normalizeStringList(value.content),
      methodsAndTools: normalizeStringList(value.methodsAndTools),
      evaluationMethods: normalizeStringList(value.evaluationMethods),
      prerequisites: normalizeStringList(value.prerequisites),
      detailSectionOrder,
      duration: typeof value.duration === 'string' ? value.duration : '',
      pricingNote: typeof value.pricingNote === 'string' ? value.pricingNote : '',
      price: asTrimmedString(value.price) || null,
      inSituPricing: asTrimmedString(value.inSituPricing) || null,
      location: asTrimmedString(value.location) || null,
      contactPhone: asTrimmedString(value.contactPhone) || null,
      contactEmail: asTrimmedString(value.contactEmail) || null,
      participantMin:
        typeof value.participantMin === 'number' && Number.isFinite(value.participantMin) ? value.participantMin : null,
      participantMax:
        typeof value.participantMax === 'number' && Number.isFinite(value.participantMax) ? value.participantMax : null,
      registrationDeadline: asTrimmedString(value.registrationDeadline) || null,
      registrationInstructions: normalizeStringList(value.registrationInstructions),
      trainers: normalizeStringList(value.trainers),
      pedagogicalManagers: normalizeStringList(value.pedagogicalManagers),
      accessibility: asTrimmedString(value.accessibility) || null,
      handicapContact: asTrimmedString(value.handicapContact) || null,
      qualiopiScope: QUALIOPI_SCOPES.has(value.qualiopiScope) ? value.qualiopiScope : 'continuous_training',
      category: TRAINING_CATEGORIES.has(value.category) ? value.category : 'crisis',
      subcategories: Array.isArray(value.subcategories)
        ? value.subcategories.filter((item) => TRAINING_SUBCATEGORIES.has(item))
        : [],
      documentAssignments: Array.isArray(value.documentAssignments)
        ? value.documentAssignments
            .map(normalizeProgramDocumentAssignment)
            .filter((assignment) => assignment !== null)
        : [],
      checkInJourneySteps: Array.isArray(value.checkInJourneySteps)
        ? value.checkInJourneySteps
            .map(normalizeTrainingProgramJourneyStepPayload)
            .filter((item) => item !== null)
        : [],
      scenarioSources: Array.isArray(value.scenarioSources)
        ? value.scenarioSources
            .map((source, index) => normalizeProgramScenarioSourcePayload(source, index))
            .filter((source) => source !== null)
        : [],
      questionnaireOverrides:
        value.questionnaireOverrides && typeof value.questionnaireOverrides === 'object'
          ? {
              ...(normalizeProgramQuestionnaireConfigPayload('pre_test', value.questionnaireOverrides.pre_test)
                ? { pre_test: normalizeProgramQuestionnaireConfigPayload('pre_test', value.questionnaireOverrides.pre_test) }
                : {}),
              ...(normalizeProgramQuestionnaireConfigPayload('post_test', value.questionnaireOverrides.post_test)
                ? { post_test: normalizeProgramQuestionnaireConfigPayload('post_test', value.questionnaireOverrides.post_test) }
                : {}),
              ...(normalizeProgramQuestionnaireConfigPayload('follow_up', value.questionnaireOverrides.follow_up)
                ? { follow_up: normalizeProgramQuestionnaireConfigPayload('follow_up', value.questionnaireOverrides.follow_up) }
                : {}),
            }
          : {},
      questionnaireMailSettings:
        value.questionnaireMailSettings && typeof value.questionnaireMailSettings === 'object'
          ? {
              sendPreTestCorrectionEmail: value.questionnaireMailSettings.sendPreTestCorrectionEmail === true,
              preTestCorrectionDeliveryTiming:
                value.questionnaireMailSettings.preTestCorrectionDeliveryTiming === 'after_pre_test'
                  ? 'after_pre_test'
                  : 'after_completion',
              sendPostTestCorrectionEmail: value.questionnaireMailSettings.sendPostTestCorrectionEmail === true,
              postTestCorrectionDeliveryTiming:
                value.questionnaireMailSettings.postTestCorrectionDeliveryTiming === 'after_post_test' ||
                value.questionnaireMailSettings.correctionDeliveryTiming === 'after_post_test'
                  ? 'after_post_test'
                  : 'after_completion',
            }
          : {
              sendPreTestCorrectionEmail: false,
              preTestCorrectionDeliveryTiming: 'after_completion',
              sendPostTestCorrectionEmail: false,
              postTestCorrectionDeliveryTiming: 'after_completion',
            },
      sessions,
    };
  }

  function getVisitorCategory(profile) {
    if (!profile || typeof profile !== 'object') {
      return null;
    }

    const organization = profile.organization === 'external' ? 'external' : 'ghef';
    const discipline = profile.discipline === 'medical' ? 'medical' : 'paramedical';
    return `${organization}_${discipline}`;
  }

  function getReservedSeatCount(registration) {
    const activeParticipants = Array.isArray(registration.participants)
      ? registration.participants.filter((participant) => participant?.cancellationStatus !== 'approved')
      : [];
    return Math.max(activeParticipants.length, 1);
  }

  function validateRegistrationPayload(value) {
    if (!value || typeof value !== 'object') {
      return 'payload_invalid';
    }

    const requiredStrings = [
      'id',
      'programId',
      'sessionId',
      'submittedAt',
      'requesterName',
      'requesterEmail',
      'workflowStatus',
    ];

    if (requiredStrings.some((field) => typeof value[field] !== 'string' || value[field].trim().length === 0)) {
      return 'required_field_missing';
    }

    if (!['confirmed', 'pending_manager_approval', 'pending_head_validation'].includes(value.workflowStatus)) {
      return 'workflow_status_invalid';
    }

    if (!Array.isArray(value.participants) || value.participants.length === 0) {
      return 'participants_missing';
    }

    const category = getVisitorCategory(value.profile);
    if (!category) {
      return 'profile_invalid';
    }

    return null;
  }

  function validateCheckInPayload(value) {
    if (!value || typeof value !== 'object') {
      return 'payload_invalid';
    }

    const requiredStrings = [
      'id',
      'programId',
      'sessionId',
      'submittedAt',
      'firstName',
      'lastName',
      'role',
      'site',
      'service',
      'email',
      'signatureDataUrl',
    ];

    if (requiredStrings.some((field) => typeof value[field] !== 'string' || value[field].trim().length === 0)) {
      return 'required_field_missing';
    }

    if (value.discipline !== 'medical' && value.discipline !== 'paramedical') {
      return 'discipline_invalid';
    }

    if (value.imageConsent !== 'accepted' && value.imageConsent !== 'refused') {
      return 'image_consent_invalid';
    }

    return null;
  }

  function hasNonEmptyAnswer(value) {
    return typeof value === 'string' && value.trim().length > 0;
  }

  function areRequiredCheckInAnswersPresent(answers, requiredKeys) {
    return requiredKeys.every((key) => hasNonEmptyAnswer(answers?.[key]));
  }

  function isCheckInJourneyComplete(value) {
    return (
      value?.completionConfirmed === true &&
      hasNonEmptyAnswer(value?.signatureDataUrl) &&
      isFiapStartComplete(value?.fiapStartAnswers) &&
      areRequiredCheckInAnswersPresent(value?.preTestAnswers, ['completed']) &&
      areRequiredCheckInAnswersPresent(value?.postTestAnswers, ['completed']) &&
      isFiapEndComplete(value?.fiapStartAnswers, value?.fiapEndAnswers) &&
      areRequiredCheckInAnswersPresent(value?.nonTechnicalCompetencyAnswers, [
        'communication',
        'leadership',
        'coordination',
        'situation_awareness',
        'decision_making',
        'resource_use',
        'stress_management',
        'anticipation_planning',
      ]) &&
      areRequiredCheckInAnswersPresent(value?.satisfactionAnswers, ['completed'])
    );
  }

  function validateCheckInDraftPayload(value) {
    if (!value || typeof value !== 'object') {
      return 'payload_invalid';
    }

    const draft = normalizeCheckInDraftPayload(value);

    if (!draft || !draft.draftId || !draft.sessionId) {
      return 'required_field_missing';
    }

    if (value.discipline !== 'medical' && value.discipline !== 'paramedical') {
      return 'discipline_invalid';
    }

    if (value.imageConsent !== 'accepted' && value.imageConsent !== 'refused') {
      return 'image_consent_invalid';
    }

    return null;
  }

  function validateDocumentDeliveryLogPayload(value) {
    if (!value || typeof value !== 'object') {
      return 'payload_invalid';
    }

    const requiredStrings = ['programId', 'sessionId', 'documentId', 'stage', 'channel', 'status', 'actorRole'];
    if (requiredStrings.some((field) => typeof value[field] !== 'string' || value[field].trim().length === 0)) {
      return 'required_field_missing';
    }

    if (!['before_training', 'day_of_training', 'after_training'].includes(value.stage)) {
      return 'stage_invalid';
    }

    if (
      value.timing &&
      !['on_registration', 'one_month_before', 'j_minus_15', 'j_minus_7', 'j_minus_3', 'j_plus_30', 'j_plus_90'].includes(
        value.timing
      )
    ) {
      return 'timing_invalid';
    }

    if (!['email', 'pdf', 'tablet'].includes(value.channel)) {
      return 'channel_invalid';
    }

    if (!['scheduled', 'generated', 'sent', 'opened', 'downloaded', 'failed', 'archived'].includes(value.status)) {
      return 'status_invalid';
    }

    if (!['admin', 'secretary', 'user', 'system'].includes(value.actorRole)) {
      return 'actor_role_invalid';
    }

    return null;
  }

  return {
    normalizeRegistrationRow,
    normalizeCheckInRow,
    normalizeCheckInSessionStatusRow,
    normalizeTrainerAttendanceRow,
    normalizeCheckInDraftPayload,
    normalizeCheckInDraftRow,
    normalizeDocumentDeliveryLogRow,
    normalizeActivityLogRow,
    normalizeMailJobRow,
    normalizeSessionGeneratedDocumentRow,
    normalizeSeatAvailability,
    normalizeSeatMatrix,
    normalizeProgramDocumentAssignment,
    normalizeTrainingProgramJourneyStepPayload,
    normalizeTrainingSessionPayload,
    normalizeTrainingProgramPayload,
    getVisitorCategory,
    getReservedSeatCount,
    validateRegistrationPayload,
    validateCheckInPayload,
    isCheckInJourneyComplete,
    validateCheckInDraftPayload,
    validateDocumentDeliveryLogPayload,
  };
}
