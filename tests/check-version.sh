#!/usr/bin/env bash
# アプリのファイルを変えたのに sw.js の VERSION を上げ忘れていないかを確かめる。
# （sw.js は保存してある版を使うので、VERSION が変わらないと、使っている人に新しいファイルが届かない）
#   bash tests/check-version.sh <くらべる元のコミット>   … 省略すると1つ前のコミット
set -u
cd "$(dirname "$0")/.."
BASE=${1:-HEAD~1}
# 新しいブランチの最初のプッシュなど、くらべる元がないときは確かめない
if [ -z "$BASE" ] || [ "$BASE" = 0000000000000000000000000000000000000000 ] || ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  echo "くらべる元のコミットがないので、確かめません"
  exit 0
fi
version() { grep -o "const VERSION = '[^']*'" | head -1; }
# APP_FILES に並んでいるファイル（'./' は index.html と同じなので除く）
files=$(sed -n "/const APP_FILES = \[/,/\];/p" sw.js | grep -o "'[^']*'" | tr -d "'" | grep -v '^\./$')
changed=$(git diff --name-only "$BASE" HEAD -- $files)
if [ -z "$changed" ]; then
  echo "✅ アプリのファイルは変わっていません"
  exit 0
fi
old=$(git show "$BASE:sw.js" | version)
new=$(version < sw.js)
if [ "$old" = "$new" ]; then
  echo "❌ アプリのファイルが変わったのに、sw.js の VERSION が上がっていません（$new）。変わったファイル："
  echo "$changed" | sed 's/^/   /'
  exit 1
fi
echo "✅ VERSION が上がっています（${old#const VERSION = } → ${new#const VERSION = }）"
