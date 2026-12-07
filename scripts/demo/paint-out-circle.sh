#!/bin/bash
# usage: paint-out-circle.sh <footage-raw.mp4> <out.mp4> [plate-time-s]
# The circle sits at the same place in every frame (centre 2020,344 in the 3200x1800 page recording); the plate is a
# frame from the class's REST screen (no circle), 44 s into the walkthrough footage by default.
set -e
D="$(cd "$(dirname "$0")" && pwd)"; IN="$1"; OUT="$2"; AT="${3:-44}"; T=$(mktemp -d)
ffmpeg -y -loglevel error -ss "$AT" -i "$IN" -frames:v 1 "$T/plate.png"
ffmpeg -loglevel error -i "$IN" -vf crop=540:540:1750:74 -f rawvideo -pix_fmt rgb24 - | python3 "$D/paint-out-circle.py" "$T/plate.png" \
  | ffmpeg -y -loglevel error -f rawvideo -pix_fmt rgb24 -s 540x540 -r 30 -i - -c:v libx264 -crf 8 -pix_fmt yuv444p "$T/region.mp4"
ffmpeg -y -loglevel error -i "$IN" -i "$T/region.mp4" -filter_complex "[0][1]overlay=1750:74,format=yuv420p" -c:v libx264 -crf 12 -preset slow -an "$OUT"
rm -rf "$T"
