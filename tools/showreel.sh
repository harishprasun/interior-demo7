#!/bin/sh
# Builds the silent hero showreel in 3 aspect ratios from cached originals.
set -e
O=/tmp/orig; OUT=assets/media
IDS="1618221195710-dd6b41faaea6 1600585152220-90363fe7e115 1617325247661-675ab4b64ae2 1620626011761-996317b8d101 1617806118233-18e1de247200"
mk() { name=$1; W=$2; H=$3
  args=""; i=0; filt=""
  for id in $IDS; do
    args="$args -loop 1 -t 2.6 -i $O/$id.jpg"
    filt="$filt[$i:v]scale=${W}*2:${H}*2:force_original_aspect_ratio=increase,crop=${W}*2:${H}*2,zoompan=z='min(zoom+0.0009,1.12)':d=65:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${W}x${H}:fps=25,setsar=1,format=yuv420p[v$i];"
    i=$((i+1)); done
  filt="$filt[v0][v1]xfade=transition=fade:duration=0.6:offset=2[x1];[x1][v2]xfade=transition=fade:duration=0.6:offset=4[x2];[x2][v3]xfade=transition=fade:duration=0.6:offset=6[x3];[x3][v4]xfade=transition=fade:duration=0.6:offset=8[out]"
  ffmpeg -y -loglevel error $args -filter_complex "$filt" -map "[out]" -t 10 -an -c:v libx264 -preset slow -crf 30 -movflags +faststart -pix_fmt yuv420p $OUT/showreel-$name.mp4
}
mk d 1280 720
mk t 960 1280
mk m 720 1280
