-- 이력서 버전 이력.
--
-- 저장할 때마다 한 벌을 통째로 적립하고, 목록에서 골라 되돌릴 수 있게 한다.
-- 화면의 "버전 히스토리"(v2.1 / v2.0 …)가 이 테이블에서 온다(그전에는 목업이었다).
--
-- 스냅샷을 통으로 담는 이유: 섹션 구조가 계속 바뀌는데(사용자가 섹션을 추가한다)
-- 차분(diff)으로 저장하면 복원 로직이 스키마 변경에 계속 끌려다닌다.

create table if not exists rd_resume_versions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  /** 사용자에게 보이는 번호. 1부터 올라간다. */
  version    int  not null,
  /** 저장 시점의 rd_profiles.resume_sections 전체 */
  sections   jsonb not null default '{}'::jsonb,
  /** 사용자가 붙이는 메모(선택) */
  note       text,
  created_at timestamptz not null default now(),
  unique (user_id, version)
);

create index if not exists rd_resume_versions_user
  on rd_resume_versions (user_id, version desc);

alter table rd_resume_versions enable row level security;

drop policy if exists rd_resume_versions_own on rd_resume_versions;
create policy rd_resume_versions_own on rd_resume_versions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
