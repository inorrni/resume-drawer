-- 이력서 본문 + 성향 분석 메타.
--
-- 이력서(resume)는 지원 건에 묶이지 않는 **내 기본 이력서** 한 장이다.
-- `rd_application_artifacts` 는 application_id 가 not null 이라 지원 없이는 못 넣는다.
-- 그래서 프로필에 직접 붙인다(1:1, RLS 는 rd_profiles 정책을 그대로 탄다).
alter table rd_profiles
  add column if not exists resume_md   text,
  add column if not exists resume_updated_at timestamptz,
  -- 성향 점수의 근거·산출 시각. `trait_scores`(jsonb)는 0001 에 이미 있다.
  -- { model, computed_at, card_count, notes: { <trait>: "근거 한 줄" } }
  add column if not exists trait_meta  jsonb not null default '{}'::jsonb;
