-- 공고문 첨부(PDF)에서 AI가 뽑은 상세내용 저장.
--
-- 왜 별도 컬럼인가: ALIO detail.do 는 지원자격(aplyQlfcCn)·전형절차(scrnprcdrMthdExpln)·
-- 결격사유(disqlfcRsn)를 **비워서 주는 기관이 많다**. 그 내용은 첨부 공고문 PDF 안에 있다.
-- 그렇다고 AI 결과를 `detail`(원본 응답) 위에 덮으면 추론이 공식 정보로 굳는다 —
-- 이 프로젝트는 "환각 차단·원문 대조"가 원칙이므로 **원본과 물리적으로 분리**해 둔다.
-- 화면도 이 컬럼에서 온 값만 "AI 요약(원문 확인 필요)" 배지를 달아 보여준다.
--
-- 저장 형태(EF enrich-job-detail 이 씀):
--   { "qualifications": "", "preferred": "", "process": "", "disqualification": "",
--     "documents": "", "schedule": "",
--     "source_file": "채용공고문(26년 제3차 정규직).pdf",
--     "source_pages": [1,2,3], "source_chars": 22307,
--     "model": "solar-pro3", "generated_at": "2026-07-28T..." }
-- 비어 있으면 '{}' — 아직 채우지 않은 공고다.

alter table rd_jobs
  add column if not exists detail_ai jsonb not null default '{}'::jsonb;
