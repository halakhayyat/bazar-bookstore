FROM node:20-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    g++ \
    make \
    python3 \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
RUN npm rebuild sqlite3 --build-from-source
COPY app.js ./
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 5001
CMD ["node", "app.js"]
