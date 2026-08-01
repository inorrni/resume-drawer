-- 이력서 버전에 minor(revision) 를 붙인다 — 2026-07-29.
--
-- 규칙(사용자 결정):
--   * 섹션 **구성**이 바뀌면(섹션을 켜거나 끄면) major 가 1 오른다 → v2.0 → v3.0
--   * 섹션을 옮기거나 이미 있는 내용을 고치면 minor 가 오른다   → v3.0 → v3.1
--
-- 그전에는 `version` 하나뿐이라 저장할 때마다 무조건 +1 이었다.
-- 성향 분석(trait_meta.version/revision)과 같은 형태로 맞춘다.

alter table rd_resume_versions
  add column if not exists revision int not null default 0;

-- 같은 major 안에서 minor 가 여러 개 쌓이므로 (user_id, version) 유니크로는 두 번째 저장이 막힌다.
alter table rd_resume_versions
  drop constraint if exists rd_resume_versions_user_id_version_key;

create unique index if not exists rd_resume_versions_user_ver_rev
  on rd_resume_versions (user_id, version, revision);

drop index if exists rd_resume_versions_user;
create index if not exists rd_resume_versions_user
  on rd_resume_versions (user_id, version desc, revision desc);
