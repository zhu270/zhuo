#!/usr/bin/env bash
# Full build of the WebGL version: picture (headless Chromium, WebGL2 on SwiftShader) -> score/sound -> mix -> Douyin MP4.
# Needs: node with playwright + Chromium, ffmpeg, python3 with numpy + soundfile, fonts/ (Noto Serif SC Light/Regular/SemiBold .otf).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build output

# 1. narration: the same offline TTS voice and clause timings as ../video2 / ../video3
if [ ! -f build/narration.wav ]; then
  [ -f ../video2/build/narration.wav ] || (cd ../video2 && python3 narration.py)
  cp ../video2/build/narration.wav ../video2/build/timing.json build/
fi
python3 -c "import json; print('window.TIMING = ' + json.dumps(json.load(open('build/timing.json'))) + ';')" > timing.js

# 2. picture: 1080x1920 @ 60 fps, one Chromium per worker (each has its own SwiftShader GPU process)
[ -f build/video_raw.mkv ] || node render.cjs video build/video_raw.mkv ${WORKERS:-4} 60

# 3. score + sound design, then the mix (music ducked under the voice)
python3 music.py build/music.wav build/sfx.wav
python3 mix.py build/narration.wav build/music.wav build/sfx.wav build/mix.wav

# 4. loudness to -14 LUFS / -1.5 dBTP (two-pass loudnorm)
M=$(ffmpeg -hide_banner -i build/mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 |
  python3 -c "import sys,json; t=sys.stdin.read(); j=json.loads(t[t.rindex('{'):]); print(':'.join(f'measured_{k}={j[v]}' for k,v in [('I','input_i'),('TP','input_tp'),('LRA','input_lra'),('thresh','input_thresh')])+':offset='+j['target_offset'])")
ffmpeg -y -hide_banner -loglevel error -i build/mix.wav \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11:linear=true:$M,aresample=48000" -c:a aac -b:a 256k build/audio.m4a

# 5. final H.264 (two-pass) + AAC; particles and film grain need a generous bitrate
OUT="output/初雪_圣彼得堡_光影粒子版_抖音竖屏.mp4"
BR=${BITRATE:-7000k}
ffmpeg -y -hide_banner -loglevel error -i build/video_raw.mkv -c:v libx264 -preset slow -b:v $BR \
  -pass 1 -passlogfile build/x264 -an -f null /dev/null
ffmpeg -y -hide_banner -loglevel error -i build/video_raw.mkv -i build/audio.m4a -map 0:v -map 1:a \
  -c:v libx264 -preset slow -b:v $BR -maxrate 11000k -bufsize 16000k -pass 2 -passlogfile build/x264 \
  -pix_fmt yuv420p -profile:v high -level 4.2 -r 60 -c:a copy -shortest -movflags +faststart "$OUT"

# 6. covers
node cover.cjs output 93.0
ls -la output
