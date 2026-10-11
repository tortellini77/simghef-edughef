FROM node:22-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY server.js ./
COPY loadEnvironment.js ./
COPY adminAccess.js ./
COPY defaultAdminTemplates.js ./
COPY domainConstants.js ./
COPY fiapUtils.js ./
COPY payloadNormalization.js ./
COPY pdfGeneration.js ./
COPY questionnaireGenerationService.js ./
COPY aiInsightsService.js ./
COPY candidateImprovementActionsService.js ./
COPY checkInClosureService.js ./
COPY followUpCampaignService.js ./
COPY mailQueueService.js ./
COPY runtimeUtils.js ./
COPY securityUtils.js ./
COPY sessionAccessService.js ./
COPY trainerMissionService.js ./
COPY userAccountNormalization.js ./
COPY activityDocumentService.js ./
COPY serverBusinessService.js ./
COPY routes ./routes

RUN addgroup -S appgroup \
  && adduser -S appuser -G appgroup \
  && mkdir -p /app/generated-documents \
  && chown -R appuser:appgroup /app

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"

USER appuser

CMD ["npm", "start"]
