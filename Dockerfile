# Alert server image, built from the repository root (Back4app Containers and other hosts look for ./Dockerfile).
# backend/Dockerfile is the same file, kept for render.yaml.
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
