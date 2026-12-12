#!/bin/zsh
cd -- "${0:A:h}" || exit 1
url=http://127.0.0.1:8738
if curl -fsS "$url/catalog.json" 2>/dev/null | grep -q '"oak": "Oak"'; then
    open -a "Google Chrome" "$url/"
    exit
fi
PATH=/opt/homebrew/bin:/usr/local/bin:$PATH node serve-web.mjs &
server=$!
trap 'kill "$server" 2>/dev/null' EXIT
for attempt in {1..50}; do
    kill -0 "$server" 2>/dev/null || exit 1
    if curl -fsS "$url/catalog.json" >/dev/null 2>&1; then
        open -a "Google Chrome" "$url/"
        wait "$server"
        exit
    fi
    sleep 0.1
done
exit 1
