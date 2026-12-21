FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# The context .dockerignore excludes tests, dotenv files and host dependencies.
# Copy all runtime modules so new relative imports cannot silently be omitted.
COPY *.js ./
COPY routes ./routes
COPY fonts ./fonts
ENV NODE_ENV=production
LABEL org.simghef.mail-worker-control="v1"

RUN addgroup -S appgroup \
  && adduser -S appuser -G appgroup \
  && mkdir -p /app/generated-documents \
  && chown -R appuser:appgroup /app

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/ready').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"

USER appuser

CMD ["npm", "start"]
