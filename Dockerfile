FROM node:24-bookworm-slim AS build
WORKDIR /app/colony
COPY colony/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY tables/src/spreadsheet/original-data.json /app/tables/src/spreadsheet/original-data.json
COPY colony/ ./
RUN npm test && npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app/colony
COPY --from=build /app/tables /app/tables
COPY --from=build /app/colony/node_modules ./node_modules
COPY --from=build /app/colony/dist ./dist
COPY colony/package.json ./
COPY colony/game ./game
COPY colony/server ./server
ENV NODE_ENV=production HOST=0.0.0.0 PORT=2015
RUN mkdir data && chown node:node data
USER node
EXPOSE 2015
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:2015/').then(r=>process.exit(r.ok?0:1))"
CMD ["node", "server/main.ts"]
