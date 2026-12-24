# Production image of the API (Cloud Run builds it with `npm run deploy:api`, see docs/deploy-cloud-run.md).
FROM node:22 AS build
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npx prisma generate && npm run build && npm prune --omit=dev --ignore-scripts

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
# The migration engine of Prisma links against OpenSSL, which the slim image leaves out
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json prisma.config.ts ./
COPY --chown=node:node prisma ./prisma
USER node
# A failed migration stops the start, so Cloud Run keeps serving the previous revision.
# `exec` hands SIGTERM to Node, which closes its connections before the instance goes away.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main"]
