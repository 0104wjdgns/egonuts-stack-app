# 에고너츠 스택

한 Vercel 프로젝트(`egonuts-stack-app`) 아래에 주제별 발제문을 둔다. **DB 없음** — 답은 참가자 기기에만 저장.

| 주소 | 주제 |
|---|---|
| `/` | 회차 목록 |
| `/on-solitude/` | 고독과 상실 |
| `/on-death/` | 죽음에 관하여 |
| `/on-suffering/` | 고통과 의미 |
| `/on-kindness/` | 친절과 용기 |
| `/on-avoidance/` | 회피와 화해 (4세대 · 인증샷 화면) |
| `/selflove/` | 사랑과 이기심 (옛 egonuts-selflove 편입 · DB·대시보드 제거) |

각 하위 폴더는 코드를 나눠 쓰지 않는 독립 회차다. 루트(`/`)는 회차 목록이다. 새 회차를 만들면 루트 `index.html` 목록 맨 위에 한 줄 추가한다.

---

## `/on-solitude/` — 고독과 상실

에고너츠 「고독과 상실」 발제문 웹앱. 참가자가 질문에 답을 쓰면, 그 답이 **카드 덱(4:5)** 으로 만들어져
PDF·이미지로 저장하거나 카카오톡 '나와의 채팅' 등으로 보낼 수 있다.
답은 참가자 기기에만 저장되고 서버로 보내지 않는다 (DB 없음).

참고 자료: 무라카미 하루키 「토니 타키타니」 · 이치카와 준 감독 영화

## 폴더 구조 (`on-solitude/` 안)
```
index.html                 발제문 앱
assets/style.css           디자인 (세리프 · 가는 선 · 은은한 애니메이션)
assets/theme.js            두 색(main · point)으로 전체 배색 계산
assets/app.js              흐름: 표지 겸 목차 → (질문 → 참고 자료)… → 이름 → 카드 덱
assets/cards.js            카드 렌더러 (캔버스, 1080×1350)
assets/export.js           PDF · 이미지 저장 · 공유 · 카카오톡 인앱 브라우저 처리
rounds/solitude/
  round.json               발제문 설정 (질문 · 배색 · 참고 출처)
  materials/qN.txt         질문 N의 인용문
  materials/poster.jpg     Q1 자료 상단 — 영화 포스터
  materials/q2~q5.jpg      Q2~Q5 자료 상단 — 영화 스틸컷 (출처 TMDB, round.json의 imageCredit)
  materials/book.jpg       Q6 다음 페이지 — 『렉싱턴의 유령』 표지 + 추천 플레이리스트
```

## 발제문 채우기
`on-solitude/rounds/solitude/round.json` 의 `questions` 에서 질문마다:

```jsonc
{
  "text": "질문 전문",
  "short": "목차·표지 카드용 줄인 문구",          // 비우면 text 사용
  "hint": "질문 아래 안내 (선택)",
  "fields": [{ "label": "① …" }, { "label": "② …" }], // 답 칸이 여럿일 때만 (선택)
  "material": { "img": "materials/q1.jpg", "txt": "materials/q1.txt" }, // 없으면 자료 페이지 생략
  "finale": true                                   // 답을 가운데 크게 놓는 마무리 카드 (선택)
}
```

배색은 `colors.main`(배경) · `colors.point`(포인트).

인용문 텍스트(`qN.txt`) 규칙: 첫 줄 = 제목, `"`로 시작 = 인용, `—`로 시작 = 출처, 나머지 = 문단, `**굵게**`.

## 카드 규칙
- 표지 겸 목차 1장 + 질문마다 1장 (질문 6개 → 7장)
- 답이 길면 글자를 줄이고, 그래도 넘치면 그 질문만 '이어서' 페이지로 나눈다
- 포인트 색이 배경과 대비가 약하면, 버튼·번호 같은 꼭 보여야 하는 요소는 글자색으로 대신한다

## 관리자: 발제문 전체 카드 추출
주소 끝에 `?admin=1` 을 붙여 한 번 열면 (예: `https://egonuts-stack-app.vercel.app/on-solitude/?admin=1`)
그 기기·브라우저에서 표지 아래에 **관리자 · 발제문 전체 카드 추출** 버튼이 생긴다.
표지 · 질문(답 없이) · 참고 자료를 모두 카드로 만들어 PDF / PNG로 저장한다. 끄려면 `?admin=0`.
서버·계정이 없는 숨김 스위치일 뿐이라, 주소를 아는 사람은 누구나 켤 수 있다 (공개 발제문 내용만 다룸).

## 로컬에서 보기
```
python -m http.server 5178
```
→ http://localhost:5178/on-solitude/
