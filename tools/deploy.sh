#!/bin/sh
# Publish dist/index.html to the gh-pages branch of this repo's origin.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
remote=$(git -C "$root" remote get-url origin)
(cd "$root" && npm run build)
tmp=$(mktemp -d)
cp "$root/dist/index.html" "$tmp/index.html"
touch "$tmp/.nojekyll"
cd "$tmp"
git init -q -b gh-pages
git add -A
git commit -q -m "Deploy GemSculpt $(git -C "$root" rev-parse --short HEAD)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -q -f "$remote" gh-pages
rm -rf "$tmp"
echo "Deployed to gh-pages"
