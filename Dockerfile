FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY serveur ./serveur
COPY web ./web
COPY migrations ./migrations
COPY outils ./outils
RUN rm -f serveur/*.test.ts serveur/_essais.ts serveur/base-locale.ts
# Fichiers déposés et produits : dans un volume, le reste du conteneur est en lecture seule.
RUN mkdir -p /donnees/fichiers && chown node:node /donnees/fichiers
USER node
ENV HOTE=0.0.0.0 PORT=8080 NODE_ENV=production CB_DOSSIER_FICHIERS=/donnees/fichiers
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:8080/api/sante').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "serveur/principal.ts"]
