FROM node:22-alpine

WORKDIR /app
COPY . .

ENV NODE_ENV=production
ENV PORT=8787

RUN mkdir -p /app/data/history

EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/health" || exit 1

CMD ["npm", "start"]
