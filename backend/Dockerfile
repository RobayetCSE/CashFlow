FROM node:24-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && install -d -o node -g node /data
COPY server.js feature_routes.js phone_verification.js ./

ENV NODE_ENV=production CASHFLOW_DB=/data/cashflow.sqlite PORT=3000
USER node
EXPOSE 3000
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=4s --start-period=5s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(r => { if (!r.ok) process.exitCode = 1; }).catch(() => { process.exitCode = 1; });"]
CMD ["node", "server.js"]
