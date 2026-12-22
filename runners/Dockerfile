FROM node:24-bookworm

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates curl git openssh-client unzip procps \
    chromium fonts-liberation \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@11.28.5 @openai/codex @anthropic-ai/claude-code --registry=https://registry.npmmirror.com

ENV CHROME_PATH=/usr/bin/chromium
ENV PATH="/root/.local/bin:${PATH}"

WORKDIR /workspace
CMD ["sleep", "infinity"]
