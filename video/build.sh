#!/usr/bin/env bash
# One-shot build: fonts -> music -> frames -> mux -> covers.
set -euo pipefail
cd "$(dirname "$0")"
OUT=${OUT:-output}
mkdir -p "$OUT" fonts

python3 -c "import skia" 2>/dev/null || { pip install skia-python numpy; apt-get install -y libegl1 libgl1 || true; }

[ -s fonts/LXGWWenKai-Regular.ttf ] || curl -sSL -o fonts/LXGWWenKai-Regular.ttf \
  https://github.com/lxgw/LxgwWenKai/releases/latest/download/LXGWWenKai-Regular.ttf
[ -s fonts/NotoSerifSC-Light.otf ] || curl -sSL -o fonts/NotoSerifSC-Light.otf \
  https://raw.githubusercontent.com/notofonts/noto-cjk/main/Serif/SubsetOTF/SC/NotoSerifSC-Light.otf

python3 music.py "$OUT/music.wav"
python3 render.py --video "$OUT/video_noaudio.mp4" --workers "${WORKERS:-4}"

# final: two-pass H.264 at ~4.8 Mbps (file stays under 100 MB), AAC 256k,
# loudness normalised for short-video platforms (-14 LUFS)
X264="-c:v libx264 -preset slow -tune film -b:v 4800k -maxrate 8M -bufsize 16M -pix_fmt yuv420p -profile:v high -g 60"
ffmpeg -y -loglevel error -i "$OUT/video_noaudio.mp4" $X264 -pass 1 -passlogfile "$OUT/x264" -an -f mp4 /dev/null
ffmpeg -y -loglevel error -i "$OUT/video_noaudio.mp4" -i "$OUT/music.wav" $X264 -pass 2 -passlogfile "$OUT/x264" \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:a aac -b:a 256k -ar 48000 \
  -movflags +faststart -shortest "$OUT/初雪_圣彼得堡_抖音竖屏.mp4"
rm -f "$OUT"/x264*.log*

python3 cover.py "$OUT"
rm -rf "$OUT/video_noaudio.mp4.parts"
echo "done -> $OUT/初雪_圣彼得堡_抖音竖屏.mp4"
