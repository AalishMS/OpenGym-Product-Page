#!/bin/bash
# work/{wide,tall}.mkv and work/score.wav → ../public/film/: H.264 for nearly everyone, AV1 for browsers without it, and a picture for before it plays.
#
#   ./encode.sh                everything
#   ./encode.sh wide           one cut
#   ./encode.sh tall av1       one file of it: h264, av1 or poster
#
# One ffmpeg at a time, with a ceiling on its memory and its share of the processor: several at once fill a 16 GB
# laptop and stop it, and full speed overheats it. On a machine with room to spare: THREADS=8 CPU=800% ./encode.sh
set -euo pipefail
cd "$(dirname "$0")"
out=../public/film
POSTER="${POSTER:-3.13}" # seconds in: 140 kg, and the chalk still in the air
THREADS="${THREADS:-2}"
CPU="${CPU:-200%}" # 100% is one core
MEMORY="${MEMORY:-5G}"
mkdir -p "$out"

# Whichever has SVT-AV1: a downloaded ffmpeg in front of the system's may not.
for FFMPEG in ${FFMPEG:-ffmpeg /usr/bin/ffmpeg} ''; do
  [[ -z $FFMPEG ]] && { echo 'No ffmpeg with libsvtav1. Set FFMPEG to one.' >&2; exit 1; }
  "$FFMPEG" -hide_banner -encoders 2>/dev/null | grep libsvtav1 > /dev/null && break
done

cap=()
if systemd-run --user --scope --quiet --collect true 2>/dev/null; then
  cap=(systemd-run --user --scope --quiet --collect -p "MemoryMax=$MEMORY" -p MemorySwapMax=0 -p "CPUQuota=$CPU")
fi
run() {
  if pgrep -x ffmpeg > /dev/null; then
    echo 'Another ffmpeg is running. Let it finish first.' >&2
    exit 1
  fi
  "${cap[@]}" nice -n 10 "$FFMPEG" -v error -nostdin -y -threads "$THREADS" "$@"
}
COLOURS=(-color_primaries bt709 -color_trc bt709 -colorspace bt709)

av1() { # name, width:height, pixels, quality, how easy it is to decode
  run -i "work/$1.mkv" -i work/score.wav -map 0:v -map 1:a -vf "scale=$2:flags=lanczos,format=$3" \
    -c:v libsvtav1 -preset 6 -crf "$4" -svtav1-params "tune=0:lp=$THREADS:fast-decode=$5" -g 240 "${COLOURS[@]}" \
    -c:a libopus -b:a 128k -shortest "$out/$1.webm"
}
h264() { # name, width:height, quality. Four references and level 4.2 are what the chips in older phones take.
  run -i "work/$1.mkv" -i work/score.wav -map 0:v -map 1:a -vf "scale=$2:flags=lanczos,format=yuv420p" \
    -c:v libx264 -preset slow -crf "$3" -tune animation -aq-mode 3 -refs 4 -profile:v high -level 4.2 -threads "$THREADS" -g 240 "${COLOURS[@]}" \
    -c:a aac -b:a 160k -movflags +faststart -shortest "$out/$1.mp4"
}
poster() { # name
  run -ss "$POSTER" -i "work/$1.mkv" -frames:v 1 -c:v libwebp -quality 86 "$out/$1.webp"
}

for name in ${1:-wide tall}; do
  for kind in ${2:-h264 av1 poster}; do
    # Phones often decode AV1 without help from the chip, so the upright cut is smaller and 8-bit.
    case $name-$kind in
      wide-av1) av1 wide 1920:1080 yuv420p10le 30 0 ;;
      tall-av1) av1 tall 900:1600 yuv420p 30 1 ;;
      wide-h264) h264 wide 1920:1080 21 ;;
      tall-h264) h264 tall 900:1600 22 ;;
      *-poster) poster "$name" ;;
    esac
  done
done
ls -la "$out"
