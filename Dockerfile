FROM node:24-bookworm-slim
WORKDIR /app
COPY index.html manifest.webmanifest ./
COPY predmet/primjer.js ./predmet/
COPY pravila/ ./pravila/
COPY kriteriji/ ./kriteriji/
COPY sustav/ ./sustav/
COPY server/*.js ./server/
RUN mkdir -m 0700 /data && chown node:node /data
USER node
ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", "server/app.js"]
