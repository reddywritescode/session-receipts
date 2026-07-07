FROM node:22-alpine
WORKDIR /app
COPY package.json pnpm-lock.yaml* ./
RUN corepack enable && pnpm install --prod --frozen-lockfile=false
COPY . .
EXPOSE 8088
CMD ["node", "bin/session-receipts.mjs", "serve", "--port", "8088"]
