FROM node:22-alpine

ENV NODE_ENV=production \
    DATA_DIRECTORY=/var/data/data \
    UPLOADS_DIRECTORY=/var/data/uploads

WORKDIR /app/backend

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY backend/ ./
COPY frontend/ /app/frontend/

VOLUME ["/var/data"]
EXPOSE 3000

CMD ["npm", "start"]
