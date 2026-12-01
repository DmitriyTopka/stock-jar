#!/bin/bash
set -e
FF=/Users/sirenamc/stock_gift/tools/node_modules/ffmpeg-static/ffmpeg
W="$(cd "$(dirname "$0")" && pwd)"
cd "$W"
FONT="/System/Library/Fonts/Supplemental/Arial Bold.ttf"
mkdir -p seg

title() {
  echo "drawtext=fontfile='$FONT':text='$1':x=(w-text_w)/2:y=h-140:fontsize=46:fontcolor=white:box=1:boxcolor=0x0a0b0d@0.85:boxborderw=26:alpha='min(1,max(0,(t-0.2)*4))'"
}

seg() { # src start dur speed out title [pre-filter]
  local pre="$7"
  [ -n "$pre" ] && pre="$pre,"
  $FF -hide_banner -loglevel error -ss "$2" -t "$3" -i "$1" \
    -vf "${pre}scale=1920:864:force_original_aspect_ratio=decrease,pad=1920:864:(ow-iw)/2:(oh-ih)/2:color=0x0a0b0d,setpts=PTS/$4,fps=30,$(title "$6")" \
    -an -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p "seg/$5" -y
  echo "  $5"
}

card() { # out dur bigtext smalltext
  $FF -hide_banner -loglevel error -f lavfi -i "color=c=0x0a0b0d:s=1920x864:d=$2:r=30" \
    -vf "drawtext=fontfile='$FONT':text='$3':x=(w-text_w)/2:y=(h/2)-70:fontsize=86:fontcolor=white:alpha='min(1,t*3)',drawtext=fontfile='$FONT':text='$4':x=(w-text_w)/2:y=(h/2)+40:fontsize=40:fontcolor=0x8a8f98:alpha='min(1,max(0,(t-0.35)*3))'" \
    -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p "seg/$1" -y
  echo "  $1"
}

MASK3="drawbox=x=0:y=38:w=1920:h=36:color=0x0a0b0d:t=fill"
# на 22-31с реклама уже уехала за экран, глушим только полосу про куки внизу
MASK4="scale=1920:-2,drawbox=x=0:y=905:w=1920:h=54:color=0xf5f6f7:t=fill,crop=1920:864:0:48"

echo "карточки и сегменты…"
card intro.mp4 2.6 "Gift a Share" "buy and gift real shares, onchain"
seg src1.mov  0  7   1  a1.mp4 "Coinbase issued real US shares on Base"
seg src1.mov 16 15   2  a2.mp4 "Pick a company. Pick any amount."
seg src1.mov 32 23   6  a3.mp4 "One signature"
seg src1.mov 56  6   1  a4.mp4 "Done. \$5 of Nvidia, 0.06 percent spread"
seg src2.mov  4 20   3  b1.mp4 "Now give one away"
seg src2.mov 25 32   8  b2.mp4 "Approve once, then lock it in escrow"
seg src2.mov 58  8   1  b3.mp4 "The link is the whole gift"
seg src3.mov 39  7   1  c1.mp4 "Another browser. Another wallet." "$MASK3"
seg src3.mov 49 18   6  c2.mp4 "The recipient claims it themselves" "$MASK3"
seg src3.mov 68  8   1  c3.mp4 "It is theirs. Onchain." "$MASK3"
seg src4.mov 22  9 1.5  d1.mp4 "Escrow contract to recipient. 0.01 NVDAc" "$MASK4"
card outro.mp4 4.5 "stockgift-pi.vercel.app" "escrow 0x0535b4f5...bf5a88 - no owner, no admin keys"

echo "склейка…"
: > list.txt
for f in intro a1 a2 a3 a4 b1 b2 b3 c1 c2 c3 d1 outro; do echo "file 'seg/$f.mp4'" >> list.txt; done
$FF -hide_banner -loglevel error -f concat -safe 0 -i list.txt -c copy stockgift_demo.mp4 -y
$FF -hide_banner -i stockgift_demo.mp4 2>&1 | grep -E "Duration|Stream #0:0"
