#!/usr/bin/env bash
# 로고 제작에 쓰는 글꼴을 tools/logo/fonts/ 에 내려받는다. 모두 SIL OFL 1.1(상업적 사용 가능).
#   Pretendard Light·Regular, Noto Serif KR Light·Regular — 글자 로고(워드마크) 시안
#   Pretendard Medium — 한글 그림 글자 시안 (사무실 누리집과 같은 글꼴)
#   Urbanist Medium   — 영문 그림 글자 시안
# 글꼴 파일은 저장소에 넣지 않는다(.gitignore). 로고 SVG는 윤곽선으로 변환돼 있어 글꼴 없이도 열린다.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p fonts
get() {  # get <저장할 이름> <주소>
  [ -s "fonts/$1" ] || curl -fsSL -o "fonts/$1" "$2"
  echo "ok fonts/$1"
}
PRETENDARD="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/public/static"
get Pretendard-Light.otf "$PRETENDARD/Pretendard-Light.otf"
get Pretendard-Regular.otf "$PRETENDARD/Pretendard-Regular.otf"
get Pretendard-Medium.otf "$PRETENDARD/Pretendard-Medium.otf"
NOTOSERIF="https://cdn.jsdelivr.net/npm/@fontsource/noto-serif-kr@5.3.2/files"
get NotoSerifKR-Light.woff "$NOTOSERIF/noto-serif-kr-korean-300-normal.woff"
get NotoSerifKR-Regular.woff "$NOTOSERIF/noto-serif-kr-korean-400-normal.woff"
get Urbanist-Medium.woff "https://cdn.jsdelivr.net/npm/@fontsource/urbanist@5.2.7/files/urbanist-latin-500-normal.woff"
