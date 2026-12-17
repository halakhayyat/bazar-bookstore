FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
RUN npm rebuild sqlite3
COPY app.js ./
RUN mkdir -p /app/data && chown node:node /app/data
ENV ORDER_DB_PATH=/app/data/orders.db
USER node
EXPOSE 5002
CMD ["node", "app.js"]
