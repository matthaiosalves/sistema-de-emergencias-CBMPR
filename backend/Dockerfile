FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY index.js historico.js ./
COPY src ./src
COPY public ./public
# Pasta do estado (registros já enviados), gravável pelo usuário sem privilégios.
RUN mkdir /dados && chown node:node /dados
ENV ARQUIVO_ESTADO=/dados/estado.json TZ=America/Sao_Paulo HOST=0.0.0.0
USER node
CMD ["node", "index.js"]
