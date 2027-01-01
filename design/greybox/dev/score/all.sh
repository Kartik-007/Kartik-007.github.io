#!/bin/sh
# Rebuilds the music: dev/score/all.sh WORKDIR (samples, tools and mixes go there, about 1.2 GB). Then: node build.mjs
set -e; cd "$(dirname "$0")"; W="$1"; PY="$W/tools/venv/bin/python"; mkdir -p "$W/samples/clock" "$W/out" "$W/mix" "$W/tools"
[ -x "$PY" ] || { uv venv -q "$W/tools/venv"; uv pip install -q --python "$PY" numpy scipy soundfile pyloudnorm; }
[ -f "$W/samples/index.json" ] || { gh() { curl -s "https://api.github.com/repos/$1/git/trees/master?recursive=1" -o "$W/samples/$2-tree.json"; }; gh sgossner/VSCO-2-CE vsco; gh sgossner/VCSL vcsl; gh sfzinstruments/SalamanderGrandPiano sal; "$PY" -I fetch.py "$W/samples"; curl -sL -A score-build/1.0 -o "$W/samples/clock/tick2.ogg" https://upload.wikimedia.org/wikipedia/commons/f/fa/Tick2.ogg; "$PY" index.py "$W/samples"; }
"$PY" score.py "$W/samples" "$W/out"; "$PY" letgo.py "$W/samples" "$W/out"; "$PY" pack.py "$W/out" ../../data/music; node render.mjs "$W/mix"; "$PY" measure.py "$W"/mix/*.wav | grep -v repeat; "$PY" check.py "$W/out" "$W/mix"
