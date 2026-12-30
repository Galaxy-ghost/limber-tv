# Where Docker Hub or npm cannot be reached, .env names a mirror. The lock file still checks every package.
ARG HUB=docker.io
FROM ${HUB}/library/node:24-alpine AS web
ARG NPM_REGISTRY=https://registry.npmjs.org
ENV npm_config_registry=${NPM_REGISTRY}
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm pkg delete devDependencies.@biomejs/biome devDependencies.typescript devDependencies.@types/node \
    && npm ci --ignore-scripts --no-audit --no-fund
COPY build.mjs index.html tsconfig.json ./
COPY src/ src/
COPY public/ public/
RUN node build.mjs

FROM ${HUB}/library/golang:1.27-alpine AS build
WORKDIR /app/server
COPY server/ ./
COPY --from=web /app/server/web ./web
RUN mkdir /films && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /limber .

FROM scratch
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=build /limber /limber
COPY --from=build --chown=65532:65532 /films /films
ENV CONTAINER=1 FILMS_DIR=/films
USER 65532:65532
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 CMD ["/limber", "healthcheck"]
ENTRYPOINT ["/limber"]
