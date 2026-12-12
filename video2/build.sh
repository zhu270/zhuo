#!/usr/bin/env bash
# Full build of the cartoon version: narration -> picture -> music -> mix -> final Douyin MP4.
# Needs: python3 with skia-python, numpy, soundfile, sherpa-onnx; ffmpeg; fonts/ and models/ (see README).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build output

# 1. voice (offline TTS) + clause timings that drive the animation and subtitles
[ -f build/narration.wav ] || python3 narration.py

# 2. picture: 1080x1920 @ 60 fps, 4 workers
[ -f build/video.mp4 ] || WORKERS=${WORKERS:-4} python3 render.py frames build/video.mp4

# 3. soothing score + ambience/foley, then the mix (music ducked under the voice)
python3 music.py build/music.wav build/sfx.wav
python3 mix.py build/narration.wav build/music.wav build/sfx.wav build/mix.wav

# 4. loudness to -14 LUFS / -1.5 dBTP (two-pass loudnorm)
M=$(ffmpeg -hide_banner -i build/mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 |
  python3 -c "import sys,json; t=sys.stdin.read(); j=json.loads(t[t.rindex('{'):]); print(':'.join(f'measured_{k}={j[v]}' for k,v in [('I','input_i'),('TP','input_tp'),('LRA','input_lra'),('thresh','input_thresh')])+':offset='+j['target_offset'])")
ffmpeg -y -hide_banner -loglevel error -i build/mix.wav \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:$M,aresample=48000" -c:a aac -b:a 256k build/audio.m4a

# 5. final H.264 (two-pass, ~6 Mbps, tuned for flat animation) + AAC
OUT="output/初雪_圣彼得堡_卡通版_抖音竖屏.mp4"
ffmpeg -y -hide_banner -loglevel error -i build/video.mp4 -c:v libx264 -preset slow -tune animation -b:v 6200k \
  -pass 1 -passlogfile build/x264 -an -f null /dev/null
ffmpeg -y -hide_banner -loglevel error -i build/video.mp4 -i build/audio.m4a -map 0:v -map 1:a \
  -c:v libx264 -preset slow -tune animation -b:v 6200k -maxrate 9000k -bufsize 12000k -pass 2 -passlogfile build/x264 \
  -pix_fmt yuv420p -profile:v high -level 4.2 -r 60 -c:a copy -shortest -movflags +faststart "$OUT"

# 6. covers
python3 cover.py output
ls -la output
