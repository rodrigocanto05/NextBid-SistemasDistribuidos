# Node 24 (LTS ativa). Atualizar com: docker compose build --pull
FROM node:24-alpine

# apk upgrade: correções do Alpine que a imagem oficial ainda não traz
RUN apk upgrade --no-cache && apk add --no-cache su-exec

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
# tira o npm, o npx, o corepack e o yarn da imagem: a API não precisa deles
# e eram eles que tinham as vulnerabilidades encontradas pelo Docker Scout
RUN npm ci --omit=dev && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-* /root/.npm

COPY src ./src
COPY scripts ./scripts
COPY docker-entrypoint.sh /usr/local/bin/api-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/api-entrypoint.sh && chmod +x /usr/local/bin/api-entrypoint.sh

EXPOSE 3000

HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1

# arranca como root para acertar as permissões do volume, depois corre como "node"
ENTRYPOINT ["api-entrypoint.sh"]
CMD ["node", "src/server.js"]
