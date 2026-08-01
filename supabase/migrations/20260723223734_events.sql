-- 이력서랍 0003 — 일정(캘린더) 테이블 rd_events
-- 목업 캘린더는 주간(요일×시간) 스케줄 형태 → 요일+시작/종료시각으로 저장.

create table rd_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null default '',
  weekday    int  not null default 0,       -- 0=월 .. 6=일
  start_hour real not null default 9,        -- 9 ~ 18 (소수 .5 = 30분)
  end_hour   real not null default 10,
  color      text not null default 'green',  -- green | dgreen | beige | blue | yellow
  bell       boolean not null default false,
  created_at timestamptz not null default now(),
  check (weekday between 0 and 6)
);
create index rd_events_user on rd_events (user_id, weekday);

alter table rd_events enable row level security;
create policy rd_events_own on rd_events
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
