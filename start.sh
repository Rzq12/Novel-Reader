#!/usr/bin/env bash
# Menyiapkan database, lalu menjalankan web dan worker. Kalau salah satu mati, container ikut
# berhenti supaya dijalankan ulang, bukan tetap hidup setengah jalan.
set -uo pipefail

node worker/init.mjs || exit 1
node server.js &
node worker/index.mjs &

stop() {
  kill -TERM $(jobs -p) 2>/dev/null
  wait
  exit 0
}
trap stop TERM INT

wait -n
code=$?
echo "Web atau worker berhenti dengan kode $code. Container ikut berhenti." >&2
kill -TERM $(jobs -p) 2>/dev/null
wait
exit $((code == 0 ? 1 : code))
