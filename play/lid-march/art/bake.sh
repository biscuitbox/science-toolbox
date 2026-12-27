#!/bin/sh
# 그림 다시 뽑기: sh bake.sh <픽셀코어의 skills/pixelcore 폴더> [장 이름...]. Node 22와 Python(Pillow)이 필요하다.
S=$1; shift; HERE=$(cd "$(dirname "$0")" && pwd); W=${TMPDIR:-/tmp}/lid-march-art; mkdir -p "$W/out"
[ -d "$W/engine" ] || cp -r "$S/assets/engine" "$W/engine"
cp "$HERE"/*.mjs "$W/"; echo '<canvas id="view"></canvas><script type="module" src="page.mjs"></script>' > "$W/index.html"
[ $# -gt 0 ] || set -- jars elder foes bigcan stone queen king folk bundle goal sky0 far0 mid0 near0 sky1 far1 mid1 near1 sky2 far2 mid2 near2 far3 mid3 near3
cd "$W" && printf '%s\n' "$@" | xargs -P 4 -I{} sh -c "node '$S/scripts/preview.mjs' page.mjs --params 'sheet={}' --out out/{}.png > out/{}.log 2>&1 || { echo '실패: {}'; tail -5 out/{}.log; }"
python3 "$HERE/bake.py" "$W/out" "$HERE/../img" "$@"
