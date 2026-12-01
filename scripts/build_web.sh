#!/usr/bin/env bash
# Builds the web version (for iPhone: add to Home Screen) under a sub-path of GitHub Pages.
#   bash scripts/build_web.sh <out dir>      e.g. ../docs/quran/app
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=/Awradna/quran/app
OUT=$(realpath -m "$1")
rm -rf "$OUT"
WEB_BASE=$BASE EXPO_OFFLINE=1 npx expo export --platform web --output-dir "$OUT" >/dev/null
# the page's own links (manifest, icon) live under the sub-path too
sed -i "s#href=\"/manifest.webmanifest\"#href=\"$BASE/manifest.webmanifest\"#; s#href=\"/icons/#href=\"$BASE/icons/#" "$OUT/index.html"
rm -f "$OUT/metadata.json"
# the offline worker gets the list of the app's own files and a version from their contents
python3 - "$OUT" <<'PY'
import hashlib, json, os, sys
out = sys.argv[1]; files = []
for root, _, names in os.walk(out):
    for n in names:
        rel = os.path.relpath(os.path.join(root, n), out)
        if rel not in ('sw.js',) and not rel.startswith('fonts/'): files.append(rel)
files.sort(); h = hashlib.sha256()
for f in files: h.update(f.encode()); h.update(open(os.path.join(out, f), 'rb').read())
sw = os.path.join(out, 'sw.js')
head = 'self.__FILES=' + json.dumps(files) + ';self.__VER=' + json.dumps(h.hexdigest()[:12]) + ';\n'
body = open(sw).read()
open(sw, 'w').write(head + body)
print('offline worker:', len(files), 'files')
PY
echo "built $(du -sh "$OUT" | cut -f1) in $OUT"
