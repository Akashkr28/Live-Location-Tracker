FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/package.json
COPY apps/processor/package.json apps/processor/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

FROM deps AS web-build
ARG VITE_API_URL
ARG VITE_SOCKET_URL
ARG VITE_OIDC_AUTHORITY
ARG VITE_OIDC_CLIENT_ID
ARG VITE_OIDC_REDIRECT_URI
ARG VITE_OIDC_POST_LOGOUT_REDIRECT_URI
ARG VITE_LOCATION_INTERVAL_MS=5000
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SOCKET_URL=$VITE_SOCKET_URL
ENV VITE_OIDC_AUTHORITY=$VITE_OIDC_AUTHORITY
ENV VITE_OIDC_CLIENT_ID=$VITE_OIDC_CLIENT_ID
ENV VITE_OIDC_REDIRECT_URI=$VITE_OIDC_REDIRECT_URI
ENV VITE_OIDC_POST_LOGOUT_REDIRECT_URI=$VITE_OIDC_POST_LOGOUT_REDIRECT_URI
ENV VITE_LOCATION_INTERVAL_MS=$VITE_LOCATION_INTERVAL_MS
COPY apps/web apps/web
RUN npm --workspace apps/web run build

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/apps/web/dist /srv

FROM deps AS server
WORKDIR /app
COPY apps/server apps/server
COPY packages/shared packages/shared
ENV NODE_ENV=production
CMD ["npm", "--workspace", "apps/server", "run", "start"]

FROM deps AS processor
WORKDIR /app
COPY apps/processor apps/processor
COPY packages/shared packages/shared
ENV NODE_ENV=production
CMD ["npm", "--workspace", "apps/processor", "run", "start"]
