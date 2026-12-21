FROM node:22-alpine AS builder
WORKDIR /app

COPY client/package*.json ./client/
RUN cd client && npm ci

COPY config ./config
COPY client ./client

ARG VITE_API_URL=/api
ARG VITE_SOCKET_URL=
ARG VITE_SENTRY_DSN=
ARG VITE_GOOGLE_AUTH_ENABLED=false
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SOCKET_URL=$VITE_SOCKET_URL
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
ENV VITE_GOOGLE_AUTH_ENABLED=$VITE_GOOGLE_AUTH_ENABLED

RUN cd client && npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/client/dist /srv/client
EXPOSE 80 443
