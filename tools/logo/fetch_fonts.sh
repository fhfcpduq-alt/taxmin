#!/usr/bin/env bash
# 로고 제작에 쓰는 글꼴(Pretendard, SIL OFL 1.1 — 사무실 누리집과 같은 글꼴)을 tools/logo/fonts/ 에 내려받는다.
# 글꼴 파일은 저장소에 넣지 않는다(.gitignore). 로고 SVG는 윤곽선으로 변환돼 있어 글꼴 없이도 열린다.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p fonts
base="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/public/static"
for f in Pretendard-Bold.otf Pretendard-ExtraBold.otf; do
  [ -s "fonts/$f" ] || curl -fsSL -o "fonts/$f" "$base/$f"
  echo "ok fonts/$f"
done
