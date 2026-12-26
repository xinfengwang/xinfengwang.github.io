#!/usr/bin/env bash
# Local drafting for comments or the weekly. No repository token in this step.
set -euo pipefail
work=$(mktemp -d)
trap 'if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; fi' EXIT
fetch() {
  curl --fail --silent --show-error --location --retry 3 --max-time 300 --proto '=https' "$1" -o "$work/$2"
  echo "$3  $work/$2" | sha256sum -c -
}
fetch https://github.com/ggml-org/llama.cpp/releases/download/b13718/llama-b13718-bin-ubuntu-x64.tar.gz \
  llama.tar.gz 0aeb71e7a2227da4e52ce64b9af50a5eb7d232730f846cd3d586392cbd50e0ff
fetch https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf \
  model.gguf 3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597

tar -xzf "$work/llama.tar.gz" -C "$work"
server=$(find "$work" -type f -name llama-server -print -quit)
LD_LIBRARY_PATH="$(dirname "$server")" "$server" -m "$work/model.gguf" -c 8192 -np 1 \
  --host 127.0.0.1 --port 18081 >"$work/server.log" 2>&1 &
pid=$!
for i in {1..90}; do
  if curl -fs http://127.0.0.1:18081/health >/dev/null; then
    if [[ "${1:-}" == "weekly" ]]; then
      node .github/blog/ai-weekly.mjs writeIssue
    else
      node .github/blog/reply.mjs generate
    fi
    exit 0
  fi
  kill -0 "$pid" 2>/dev/null || break
  sleep 1
done
tail -30 "$work/server.log"
exit 1
