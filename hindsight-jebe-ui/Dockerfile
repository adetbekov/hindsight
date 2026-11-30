# Build context: this directory (docker build -t hindsight-jebe-ui hindsight-jebe-ui).
# node:24 ships npm 11; npm 10 crashes resolving sharp's optional wasm peers.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
# TZ sets day boundaries on «День»; override per deployment.
ENV NODE_ENV=production PORT=3100 HOSTNAME=0.0.0.0 DATA_DIR=/data TZ=Asia/Almaty
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
RUN mkdir -p /data && chown node /data
USER node
VOLUME /data
EXPOSE 3100
CMD ["node", "server.js"]
