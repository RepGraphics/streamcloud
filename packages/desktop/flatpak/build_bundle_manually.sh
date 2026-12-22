#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# Requires flatpak, flatpak-builder and flatpak-node-generator.
flatpak-node-generator yarn ../../../yarn.lock -o ./yarn-sources.json
flatpak-builder --force-clean build-dir ./io.github.repgraphics.streamcloud.classic.yml
flatpak build-export export-dir build-dir
flatpak build-bundle export-dir streamcloud-desktop.flatpak io.github.repgraphics.streamcloud.classic --runtime-repo=https://flathub.org/repo/flathub.flatpakrepo
