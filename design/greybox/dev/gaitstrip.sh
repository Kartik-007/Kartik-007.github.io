#!/bin/sh
# One stride of the endless walk in 12 pictures: dev/gaitstrip.sh /out/name speed [suit 0|1] [view side|back|front]
D=$(cd $(dirname $0) && pwd); S=$2; T=$(node -e "import('file://$D/../src/gait.js').then(g=>{const T=g.strideLength($S)/$S;console.log(Array.from({length:12},(_,i)=>(T*2+T*i/12).toFixed(3)).join(' '))})")
rm -f $1-f*; node $D/shot.mjs $D/../src/figure.js $1-f $T --size=330x420 --set=pose=walk,speed=$S,suit=${3:-0},view=${4:-side}
rm -rf $1-d; mkdir $1-d; i=10; for t in $T; do t=$(node -p "+'$t'"); mv $1-f-$t.png $1-d/$i.png; i=$((i+1)); done; ffmpeg -loglevel error -y -pattern_type glob -i "$1-d/*.png" -vf "scale=230:-1,tile=12x1" -frames:v 1 $1.png; rm -rf $1-d
