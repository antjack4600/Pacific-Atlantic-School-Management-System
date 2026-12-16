#!/usr/bin/env bash
# Deploy the built website to GitHub Pages (the public output repo).
#
#   node scripts/build-website.mjs && scripts/deploy-pages.sh
#   PASMS_ENROLL_ENDPOINT=https://api.example/v1/schools/enroll scripts/deploy-pages.sh
#
# The Pages repo contains generated output only; it is force-pushed on purpose.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
REPO="${PAGES_REPO:-antjack4600/pasms-website}"
WORK=$(mktemp -d)

cd "$ROOT"
node scripts/build-website.mjs
cp -r dist/. "$WORK/"

cd "$WORK"
git init -q -b main
git add -A
git -c user.name="PASMS deploy" -c user.email="deploy@pasms.local" commit -qm "PASMS website build $(date -u +%FT%TZ)"
git remote add origin "https://github.com/$REPO.git"
git push -f origin main

rm -rf "$WORK"
echo "deployed to https://${REPO%%/*}.github.io/${REPO##*/}/"
