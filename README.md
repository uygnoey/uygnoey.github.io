# yeongyu.me

Yeongyu Yang (양연규) — Full-Stack Engineer 경력·소개 페이지.

- https://yeongyu.me/ — 한국어 / English (헤더의 KO · EN 버튼, 선택은 브라우저에 저장)
- 빌드 없이 동작합니다. 화면은 `index.html`, 3D 무대는 `assets/world.js` (3D 라이브러리 없이 WebGL2로 직접 그립니다).
- 무대 전체가 하나의 액체입니다. 같은 액체가 장면마다 다른 모양으로 흘러가 다시 모입니다. 마우스, 기기 기울기, 흔들림과 회전(가속도계 · 자이로)에 반응합니다. 경력 장에서는 회사마다 물방울 하나가 있고, 그 위에 그 회사의 공간(실험실 · 거래소 · 방송국 · 장터 · 창구)이 섭니다. WebGL이 없거나 모션 줄이기를 켠 환경에서는 같은 내용을 일반 문서로 보여 줍니다.
- 무대의 재질은 주소로 바꿔 볼 수 있습니다: `?mat=chrome`(수은), `?mat=clay`(점토). 기본은 광택 물감입니다.
- 내용 수정: `index.html` 안의 `DATA`(경력·프로젝트)와 `STR`(문구, KO/EN) 블록.
- 내용을 고친 뒤 `node scripts/build-seo.mjs`를 실행하면 검색엔진·AI용 사본(JSON-LD, `<noscript>` 이력, `llms.txt`, 사이트맵 날짜)이 함께 갱신됩니다.
- Claude Pet 릴리즈 정보(`data/github.json`)는 GitHub Actions가 3시간마다 갱신합니다.
