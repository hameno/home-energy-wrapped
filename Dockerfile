FROM node:26-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY public ./public

USER node

ENV NODE_ENV=production
ENV TZ=Europe/Berlin
ENV PORT=3456

EXPOSE 3456

CMD ["node", "src/server.js"]
