# syntax=docker/dockerfile:1.7

FROM node:26-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared-types/package.json packages/shared-types/package.json
COPY packages/eslint-config/package.json packages/eslint-config/package.json
COPY packages/typescript-config/package.json packages/typescript-config/package.json
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build
COPY . .
RUN pnpm --filter @office-drama/api prisma:generate
RUN pnpm --filter @office-drama/api build
RUN pnpm --filter @office-drama/api deploy --prod --legacy /prod/api

FROM node:26-alpine AS runtime
RUN addgroup -S nodejs -g 1001 && adduser -S nestjs -u 1001 -G nodejs
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=nestjs:nodejs /app/apps/api/dist ./dist
COPY --from=build --chown=nestjs:nodejs /prod/api/node_modules ./node_modules
COPY --from=build --chown=nestjs:nodejs /app/apps/api/package.json ./package.json
COPY --from=build --chown=nestjs:nodejs /app/apps/api/prisma ./prisma
COPY --from=build --chown=nestjs:nodejs /app/apps/api/prisma.config.ts ./prisma.config.ts
RUN npx prisma generate --schema prisma/schema.prisma
USER nestjs
EXPOSE 4000
CMD ["node", "dist/main.js"]
