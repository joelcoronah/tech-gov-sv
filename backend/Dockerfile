FROM node:22-alpine AS builder

WORKDIR /app/backend

COPY package*.json ./
RUN npm ci

COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS production

WORKDIR /app/backend
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/backend/dist ./dist

EXPOSE 3000

CMD ["node", "dist/main.js"]
