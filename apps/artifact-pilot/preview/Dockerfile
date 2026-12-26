FROM node:24.21.0-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium webp fonts-liberation && rm -r /var/lib/apt/lists/*
COPY render.mjs /opt/render.mjs
USER node
ENV HOME=/tmp
ENTRYPOINT ["node","/opt/render.mjs"]
