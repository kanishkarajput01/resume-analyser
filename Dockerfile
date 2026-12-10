# ---- build ----
FROM node:22-slim AS build
WORKDIR /app
COPY package.json yarn.lock ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN yarn install --frozen-lockfile
COPY . .
RUN yarn build

# ---- run: one container serves the API and the built web app ----
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8787
COPY package.json yarn.lock ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN yarn install --frozen-lockfile --production && yarn cache clean
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/dist apps/web/dist
WORKDIR /app/apps/api
USER node
EXPOSE 8787
CMD ["node", "dist/server.js"]
