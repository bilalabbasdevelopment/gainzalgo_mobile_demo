# Build from the repository root:  docker build -f backend/Dockerfile .
FROM node:22-alpine
WORKDIR /app
COPY shared ./shared
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci
COPY backend/src ./backend/src
COPY backend/tsconfig.json ./backend/
WORKDIR /app/backend
ENV NODE_ENV=production
EXPOSE 8787
CMD ["npx", "tsx", "src/index.ts"]
