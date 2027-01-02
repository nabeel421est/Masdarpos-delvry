#!/usr/bin/env bash
# Runs on the WhatsApp server every 10 minutes (masdar-whatsapp-update.timer).
# Takes the program that the GitHub workflow built and checked, and goes back to
# the previous one if the new one does not answer.
set -euo pipefail
base=${MASDAR_WA_SOURCE:-https://raw.githubusercontent.com/nabeel421est/masdarpos-delvry/cpanel-build/whatsapp}
dir=/opt/masdar-whatsapp
cd "$dir"
exec 9> .update.lock
flock -n 9 || exit 0

work=$(mktemp -d "$dir/.new.XXXX")
trap 'rm -rf "$work"' EXIT
curl -fsSL --retry 3 -m 60 "$base/whatsapp.cjs.sha256" -o "$work/whatsapp.cjs.sha256"
if [ -f whatsapp.cjs ] && sha256sum -c --status "$work/whatsapp.cjs.sha256"; then exit 0; fi
# A version that failed here once is not tried again.
if cmp -s "$work/whatsapp.cjs.sha256" .failed; then exit 0; fi
curl -fsSL --retry 3 -m 300 "$base/whatsapp.cjs" -o "$work/whatsapp.cjs"
(cd "$work" && sha256sum -c --status whatsapp.cjs.sha256) || { echo "Download is incomplete; trying again later"; exit 0; }
chmod 644 "$work/whatsapp.cjs"

[ -f whatsapp.cjs ] && cp -p whatsapp.cjs whatsapp.previous.cjs
mv "$work/whatsapp.cjs" whatsapp.cjs
systemctl restart masdar-whatsapp
for _ in $(seq 30); do
  sleep 1
  if curl -fsS -m 3 http://127.0.0.1:8085/ping > /dev/null 2>&1; then echo "Updated"; exit 0; fi
done
cp "$work/whatsapp.cjs.sha256" .failed
if [ -f whatsapp.previous.cjs ]; then
  mv whatsapp.previous.cjs whatsapp.cjs
  systemctl restart masdar-whatsapp
  echo "The new version did not answer; went back to the previous one"
fi
exit 1
