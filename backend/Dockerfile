FROM node:22-alpine
WORKDIR /app
COPY package.json index.js ./
COPY src ./src
# Pasta do estado (registros já enviados), gravável pelo usuário sem privilégios.
RUN mkdir /dados && chown node:node /dados
ENV ARQUIVO_ESTADO=/dados/estado.json TZ=America/Sao_Paulo
USER node
CMD ["node", "index.js"]
