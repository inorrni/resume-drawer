# 이력서랍 (Resume Drawer)

내가 쌓아온 기록에서 이력서를 꺼내 쓰는 개인용 취업 도구.

이력서를 매번 새로 쓰는 게 아니라 **재료를 서랍에 정리해 두고 꺼내 조립한다.**
흩어진 마크다운 기록을 경험 단위로 묶어 STAR 카드로 만들고, 실제 채용공고에 맞춰
자소서·이력서를 조립한다.

---

## 무엇을 하는가

| 화면 | 하는 일 |
| --- | --- |
| **AI 경험카드** | 폴더를 고르면 문서를 읽어 경험 단위로 묶고 STAR 네 칸으로 정리. **내가 승인한 카드만** 다음 단계로 |
| **성향 분석** | 내가 고른 검사 결과·피드백 + 승인 카드로 지표 10개(−5~+5). 지표마다 근거·판단·결과물 |
| **공고 탐색** | 공공기관 채용 OpenAPI(ALIO) + 내가 캡처해 등록한 공고. 지도·마감 달력 |
| **이력서** | 섹션별 직접 편집. 카드를 끌어다 놓으면 항목으로 삽입. 버전 이력·되돌리기 |
| **매칭 · 자소서** | 공고 요구역량 ∩ 승인 카드 → 덮은 것과 **못 덮은 것**을 함께. 문단마다 `[C#]` 인용 |

## 설계에서 지킨 것

**파일은 서버에 올리지 않는다.** 폴더를 고르면 브라우저가 디스크에서 직접 읽는다.
파싱·마스킹·클러스터링·검색이 전부 로컬에서 끝나고(`app/src/lib/ingest/` — 네트워크 호출 0건),
서버로는 **가린 발췌만** 간다(경험 8개 평균 48.4%).

**원문을 서버에 보관하지 않는다.** DB에 남는 것은 경험·보류·STAR 카드 세 가지뿐이다.
문서 신원은 경로를 `SHA-256` 해 앞 16자만 쓴다 — 파일 경로 한 줄에 이미 고객사와
프로젝트 구조가 들어 있어, 본문만 지우는 것으로는 "원문을 지웠다"고 할 수 없었다.

**프롬프트는 요청이지 보증이 아니다.** 모델에 부탁만 하지 않고 두 겹으로 막는다 —
볼 수 있는 재료를 제한하고(발췌만 전달, 비면 호출조차 하지 않음), 낸 답을 원문과 대조한다.
존재하지 않는 카드를 가리킨 인용은 서버가 제거하고, 조직 고유명칭은 출력 후처리로
그 현장의 성격으로 바꾼다(`supabase/functions/_shared/orgMask.ts`).

**AI가 쓴 글과 내가 쓴 글을 구분한다.** AI 출력 그대로면 `AI 초안`, 손대면 `본인 확정본`.
근거를 못 찾은 성향 지표는 점수를 매기지 않고 "자료에서 근거를 찾지 못함"으로 남긴다.

## 기술 스택

| | |
| --- | --- |
| 프론트 | React 18 · TypeScript 5 · Tailwind 3 · Vite 5 · TanStack Query 5 |
| 백엔드 | Supabase — Postgres + RLS + Edge Functions (Deno) |
| AI | Upstage Solar Pro 3 |
| 외부 | ALIO 공공기관 채용 OpenAPI · Kakao Map |
| 로컬 | pdfjs-dist(PDF 읽기) · fflate |

테이블 14 · 마이그레이션 15 · Postgres 함수 5 · Edge Function 9 · 개인정보 가리기 규칙 14종

## 구조

```
app/                  프론트엔드 (Vite)
  src/lib/ingest/      로컬 파이프라인 — 네트워크 호출 0건
  src/components/      화면별 뷰
supabase/
  migrations/          스키마 (rd_ 접두사로 격리)
  functions/           Edge Function 9개 + _shared/
```

> `supabase/migrations/` 의 `*_legacy_shared_project.sql` 5건은 **다른 프로젝트의 것**이다.
> 이 Supabase 프로젝트를 공유해서 쓰므로 같은 폴더에 있다. 이 리포의 것은 전부 `rd_` 접두사다.

## 실행

```bash
# 1. 프론트 환경변수
cp app/.env.example app/.env.local     # VITE_SUPABASE_URL · ANON_KEY · KAKAO_JS_KEY 채우기
cd app && npm install && npm run dev   # http://localhost:5173

# 2. Edge Function 시크릿 (서버 전용 — 프론트 .env 에 두지 않는다)
supabase secrets set LLM_API_KEY_RESUME=... ALIO_SERVICE_KEY=...
```

## 검증

```bash
cd app && npx tsc --noEmit && npm run build
deno check supabase/functions/generate-document/index.ts
```

**회귀 테스트 4종은 전부 LLM 을 호출하지 않는다.** 모델 출력은 매번 달라져 그 자체로는
회귀 검증이 안 되므로, 출력을 받아 정리하는 부분만 떼어 고정해 두었다 — 초안 분리·인용 검증·
조직명 치환(14케이스) · 로컬 파이프라인 드라이런 · 이력서 내보내기 · 매칭 점수 RPC.

> 테스트·배포 스크립트는 실볼트 경로와 로컬 토큰에 묶여 있어 **리포에 포함하지 않는다.**

## 라이선스

MIT (`LICENSE`)
