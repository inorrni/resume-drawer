-- 문항 upsert 가 42P10 으로 실패하던 것을 고친다.
--
-- 증상: 문항 추가 시
--   "there is no unique or exclusion constraint matching the ON CONFLICT specification"
--
-- 원인: match_engine 마이그레이션에서 만든 인덱스가 **부분 인덱스**였다.
--   create unique index ... (application_id, type, question_no) where question_no is not null;
--   Postgres 는 부분 유니크 인덱스를 ON CONFLICT 추론에 쓰려면 문장에 같은 술어가 있어야 한다
--   (`on conflict (cols) where question_no is not null`). PostgREST 의 upsert 는
--   `onConflict=` 컬럼 목록만 보내고 술어를 붙이지 않으므로 추론이 실패한다.
--
-- 해결: 술어를 뺀 일반 유니크 인덱스로 바꾼다.
--   의미는 그대로다 — Postgres 의 유니크 인덱스는 기본이 NULLS DISTINCT 라
--   question_no 가 NULL 인 행(문항이 아닌 산출물: 이력서·포트폴리오)은 여전히 여러 개 존재할 수 있다.
drop index if exists rd_artifacts_app_question;

create unique index if not exists rd_artifacts_app_question
  on rd_application_artifacts (application_id, type, question_no);
