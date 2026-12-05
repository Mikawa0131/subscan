#!/usr/bin/env bash
# 自動テストを、画面のない Chrome（ヘッドレス）で実行する。
# GitHub Actions がプッシュのたびに使う。手元でも実行できる：
#   bash tests/run-headless.sh            ふつうのテスト
#   bash tests/run-headless.sh '?perf'    1年分のデータで負荷テスト
# Windows（Git Bash）では、使うコマンドを指定する：
#   PYTHON=py CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe" bash tests/run-headless.sh
#
# しくみ：tests/tests.html は途中経過と結果をコンソールに出す（[test] / [test-ng] / [test-result]）。
# Chrome のログからそれを読み取り、[test-result] OK なら成功（終了コード 0）にする。
set -u
cd "$(dirname "$0")/.."

PORT=${PORT:-5173}
PYTHON=${PYTHON:-python3}
CHROME=${CHROME:-google-chrome}
TIMEOUT=${TIMEOUT:-90} # 秒。これを過ぎても結果が出なければ失敗
LOG=$(mktemp)
PROFILE=$(mktemp -d)
SERVER_PID=''
CHROME_PID=''
# 終わったら Chrome とサーバーを止める。Windows（Git Bash）では kill だけだと Chrome が残るので taskkill も使う
stop() {
  [ -n "$1" ] || return 0
  if [ -r "/proc/$1/winpid" ] && command -v taskkill >/dev/null; then
    taskkill //F //T //PID "$(cat "/proc/$1/winpid")" >/dev/null 2>&1
  fi
  kill "$1" 2>/dev/null
  wait "$1" 2>/dev/null
}
cleanup() {
  stop "$CHROME_PID"
  stop "$SERVER_PID"
  rm -rf "$PROFILE" "$LOG" 2>/dev/null || true
}
trap cleanup EXIT

# Chrome のログから、テストが出した行だけを取り出す
# （メッセージの中に " があっても切れないよう、行末の「", source: …」までを取る）
messages() { sed -n 's/.*"\(\[test.*\)", source: .*/\1/p' "$LOG"; }

"$PYTHON" serve.py "$PORT" >/dev/null 2>&1 &
SERVER_PID=$!
for _ in $(seq 1 40); do curl -sf "http://127.0.0.1:$PORT/" >/dev/null && break; sleep 0.25; done

"$CHROME" --headless=new --disable-gpu --no-sandbox --no-first-run --no-default-browser-check \
  --enable-logging=stderr --v=0 --user-data-dir="$PROFILE" \
  "http://127.0.0.1:$PORT/tests/tests.html${1:-}" >/dev/null 2>"$LOG" &
CHROME_PID=$!

for _ in $(seq 1 $((TIMEOUT * 2))); do
  grep -aq '\[test-result\]' "$LOG" && break
  sleep 0.5
done

result=$(messages | grep '^\[test-result\]' | tail -1)
if [ -z "$result" ]; then
  echo "❌ ${TIMEOUT}秒たっても結果が出ませんでした。最後に進んだところ："
  messages | grep '^\[test\]' | tail -5
  exit 1
fi
messages | grep '^\[test-ng\]'
echo "$result"
case "$result" in *' OK '*) exit 0 ;; *) exit 1 ;; esac
