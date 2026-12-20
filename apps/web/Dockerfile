FROM node:22.23.5-bookworm-slim
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@10.34.9 --activate
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN pnpm install --frozen-lockfile --filter @hanbis/web...
COPY tsconfig.base.json ./
COPY packages/contracts packages/contracts
COPY apps/api/assets/fonts apps/api/assets/fonts
COPY apps/web apps/web
ENV API_INTERNAL_URL=http://api:4000
RUN pnpm --filter @hanbis/web build
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["pnpm", "start"]
