#!/bin/bash
# Films the app: every take the film uses, into $TAKES (default ~/.cache/opengym-film/takes).
# Needs Flutter and a checkout of the app beside this repository, or its path as the first argument.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$(cd "${1:-$here/../../../OpenGym}" && pwd)"
commit="${COMMIT:-a61f373}"
takes="${TAKES:-$HOME/.cache/opengym-film/takes}"
work="$(mktemp -d "${TMPDIR:-/var/tmp}/opengym-film.XXXXXX")"
trap 'rm -rf "$work"' EXIT

# A copy, so the app's own checkout is only ever read.
git -C "$app" archive "$commit" | tar x -C "$work"
patch -d "$work" -s -p1 < "$here/app.patch"
cd "$work"
flutter pub get
for take in log stats home; do
  flutter test --no-pub test/film_test.dart --dart-define=TAKE="$take" --dart-define=THEME=dark --dart-define=ACCENT=4 --dart-define=OUT="$takes/dark"
done
