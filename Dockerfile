FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN node --import tsx user-atlas/build.ts public/atlas --connected
RUN node node_modules/next/dist/bin/next build --webpack
ENV NODE_ENV=production STUDIO_DATA_DIR=/data
CMD ["sh","-c","node scripts/atlas-preflight.mjs && exec node node_modules/next/dist/bin/next start -H 0.0.0.0"]
