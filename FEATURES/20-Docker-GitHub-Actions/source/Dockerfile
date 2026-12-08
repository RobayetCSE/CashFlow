# Backend API container. Flutter mobile/web builds remain separate.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY backend/package*.json ./backend/
WORKDIR /app/backend
RUN npm ci --omit=dev
COPY backend/ ./
ENV PORT=3000
EXPOSE 3000
VOLUME ["/app/backend/data"]
ENV CASHFLOW_DB=/app/backend/data/cashflow.sqlite
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
