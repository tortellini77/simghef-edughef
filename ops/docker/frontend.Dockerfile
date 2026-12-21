FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_SITE_VARIANT=simghef
ENV VITE_SITE_VARIANT=${VITE_SITE_VARIANT}

RUN npm run build

FROM nginx:1.27-alpine

ENV NGINX_API_UPSTREAM=api:3000
ENV NGINX_TRUSTED_PROXY_CIDR=192.168.0.3/32
ENV NGINX_LOCAL_PROBE_CIDR=172.19.0.1/32

COPY ops/docker/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY ops/docker/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY ops/docker/nginx/spa-policy.conf /etc/nginx/snippets/spa-policy.conf
COPY --from=build /app/dist /usr/share/nginx/html

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
