FROM node:24-slim

WORKDIR /app

# Copy package manifests first for layer caching
COPY package.json ./
COPY server/package*.json ./server/
COPY agrodash-app/package*.json ./agrodash-app/
COPY org-portal/package*.json ./org-portal/

RUN npm --prefix server install --omit=dev \
 && npm --prefix agrodash-app install \
 && npm --prefix org-portal install

# Copy source code
COPY . .

# Build both React/Vite frontends (User App at /, Organisation Website at /org/)
RUN npm --prefix agrodash-app run build \
 && VITE_BASE=/org/ npm --prefix org-portal run build

ENV NODE_ENV=production
EXPOSE 8080

CMD ["node", "scripts/start-prod.js"]
