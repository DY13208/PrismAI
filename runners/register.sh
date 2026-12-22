#!/bin/sh
set -eu
TOKEN="$(cat /tmp/runner.token)"
curl -fsSL http://gateway:13000/main/api/agents/dist/installScript -o /tmp/install.sh
sh /tmp/install.sh --runner --server http://gateway:13000/main --token "$TOKEN" --name platform-runner --no-service
