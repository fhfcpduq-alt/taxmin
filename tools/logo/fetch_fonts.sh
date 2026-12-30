#!/usr/bin/env bash
# 로고 제작에 쓰는 글꼴을 tools/logo/fonts/ 에 내려받는다. 둘 다 SIL OFL 1.1(상업적 사용 가능).
#   Pretendard Medium — 한글 시안 (사무실 누리집과 같은 글꼴)
#   Urbanist Medium   — 영문 시안
# 글꼴 파일은 저장소에 넣지 않는다(.gitignore). 로고 SVG는 윤곽선으로 변환돼 있어 글꼴 없이도 열린다.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p fonts
get() {  # get <저장할 이름> <주소>
  [ -s "fonts/$1" ] || curl -fsSL -o "fonts/$1" "$2"
  echo "ok fonts/$1"
}
get Pretendard-Medium.otf "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/public/static/Pretendard-Medium.otf"
get Urbanist-Medium.woff "https://cdn.jsdelivr.net/npm/@fontsource/urbanist@5.2.7/files/urbanist-latin-500-normal.woff"
