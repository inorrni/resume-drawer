![이력서랍 — 내가 쌓아온 기록에서 이력서를 꺼내 쓴다](app/public/og.png)

# 이력서랍 (Resume Drawer)

**이력서를 쓰지 말고, 꺼내 쓰자.**

지원할 때마다 빈 화면 앞에서 "내가 뭘 했더라"를 다시 떠올리는 대신,
평소 기록을 경험 단위로 서랍에 정리해 두고 공고에 맞는 것만 꺼내 조립하는 도구다.

🔗 **[inorrni.github.io/resume-drawer](https://inorrni.github.io/resume-drawer/)** — 계정을 만들어야 서랍이 열린다.

---

## 왜 만들었나

취업 준비에서 진짜 힘든 건 글쓰기가 아니라 **재료 찾기**다.

- 회고·업무일지·프로젝트 문서는 쌓여 있는데, 정작 자소서를 쓸 땐 어디에 뭐가 있는지 모른다.
- 공고마다 요구하는 게 다른데, 매번 처음부터 다시 읽고 다시 고른다.
- 급하면 AI에 통째로 맡기게 되고, 그러면 **안 해본 일이 이력서에 적힌다.**

이력서랍은 이 셋을 각각 막는다. 기록을 **검색 가능한 경험 단위**로 만들고,
공고를 **내 카드와 대조**하고, AI에는 **내가 승인한 재료만** 넘긴다.

## 어떻게 쓰나

```
① 기록 넣기 → ② 카드 승인 → ③ 공고 담기 → ④ 매칭 → ⑤ 조립
```

| | 단계 | 하는 일 |
| --- | --- | --- |
| ① | **기록 넣기** | 회고·업무일지 폴더를 통째로 고른다. 브라우저가 읽어 경험 단위로 묶고 STAR 네 칸으로 정리한다 |
| ② | **카드 승인** | 뽑힌 카드를 훑고 **내가 승인한 것만** 다음 단계로 보낸다. 애매한 건 보류함에 남는다 |
| ③ | **공고 담기** | 공공기관 채용 공고를 검색하거나, 다른 사이트 공고를 캡처해 등록한다 |
| ④ | **매칭** | 공고 요구역량과 승인 카드를 대조한다. 덮은 것과 **못 덮은 것**을 같이 보여준다 |
| ⑤ | **조립** | 이력서 항목으로 끌어다 넣거나, 자소서 문항별 초안을 뽑는다. 문단마다 출처 카드가 붙는다 |

## 화면

| 화면 | 무엇을 해주나 |
| --- | --- |
| **마이 서랍** | 지원 현황·마감 달력·작성 중 자소서를 한 화면에. 오늘 뭘 해야 하는지부터 보인다 |
| **경험카드 관리** | 문서에서 뽑은 STAR 카드를 승인·보류·수정. 여기가 모든 재료의 원천이다 |
| **공고 탐색** | 공공기관 채용 OpenAPI 연동 + 직접 등록한 공고. 지도와 마감 달력으로 본다 |
| **나 프로파일 \| 이력서** | 섹션별 직접 편집. 카드를 끌어다 놓으면 항목이 된다. 버전 이력·되돌리기 |
| **성향 분석 \| 내 프로파일** | 검사 결과·피드백 + 승인 카드로 지표 10개(−5\~+5). 지표마다 근거·판단·결과물 |
| **매칭/자소서 \| 자소서** | 공고 ∩ 카드 매칭 결과와 문항별 초안. 문단마다 `[C#]` 인용 |
| **설정** | AI 파라미터, 공고 수집 연동 조건 |

## 직접 돌려보기

```bash
# 1. 프론트 환경변수
cp app/.env.example app/.env.local     # VITE_SUPABASE_URL · ANON_KEY · KAKAO_JS_KEY 채우기
cd app && npm install && npm run dev   # http://localhost:5173

# 2. Edge Function 시크릿 (서버 전용 — 프론트 .env 에 두지 않는다)
supabase secrets set LLM_API_KEY_RESUME=... ALIO_SERVICE_KEY=...
```

빌드·타입 검사:

```bash
cd app && npx tsc --noEmit && npm run build
deno check supabase/functions/generate-document/index.ts
```

## 무엇으로 만들었나

| | |
| --- | --- |
| 프론트 | React 18 · TypeScript 5 · Tailwind 3 · Vite 5 · TanStack Query 5 |
| 백엔드 | Supabase — Postgres + RLS + Edge Functions (Deno) |
| AI | Upstage Solar Pro 3 |
| 외부 | ALIO 공공기관 채용 OpenAPI · Kakao Map |
| 로컬 처리 | pdfjs-dist(PDF 읽기) · fflate |

테이블 14 · 마이그레이션 18 · Postgres 함수 5 · Edge Function 9

```
app/                  프론트엔드 (Vite)
  public/              파비콘 · OG 이미지
  src/lib/ingest/      로컬 파이프라인 — 네트워크 호출 0건
  src/components/      화면별 뷰
supabase/
  migrations/          스키마 (rd_ 접두사로 격리)
  functions/           Edge Function 9개 + _shared/
```

> `supabase/migrations/` 의 `*_legacy_shared_project.sql` 5건은 **다른 프로젝트의 것**이다.
> 이 Supabase 프로젝트를 공유해서 쓰므로 같은 폴더에 있다. 이 리포의 것은 전부 `rd_` 접두사다.

**회귀 테스트는 LLM 을 호출하지 않는다.** 모델 출력은 매번 달라져 그 자체로는 회귀 검증이 안 되므로,
출력을 받아 정리하는 부분만 떼어 고정해 두었다 — 초안 분리 · 인용 검증 · 조직명 치환 ·
로컬 파이프라인 드라이런 · 이력서 내보내기 · 매칭 점수 RPC.

> 테스트·배포 스크립트는 실볼트 경로와 로컬 토큰에 묶여 있어 **리포에 포함하지 않는다.**

## 라이선스

MIT (`LICENSE`)
