-- 이력서랍 — 일정(rd_events)을 **요일 기반 → 실제 날짜 기반**으로.
--
-- 왜: 목업이 주간 시간표(요일×시간)라 0003 에서 weekday 만 저장했다. 그 결과
--   · 일간 뷰가 오늘과 무관하게 늘 화요일만 보여주고,
--   · 주간 헤더 날짜가 하드코딩이며,
--   · 월간 뷰는 한 번짜리 일정을 매주 그 요일마다 반복 표시했다.
-- 날짜가 없으면 네 뷰 전부 고칠 수 없어서 컬럼을 더한다.
--
-- weekday 는 **지우지 않는다** — 기존 데이터·조회를 깨지 않게 두고, 앱이 event_date 에서
-- 계산해 같이 써 넣는다. 새 코드가 자리 잡은 뒤 별도 작업으로 정리한다.

alter table rd_events add column if not exists event_date date;
alter table rd_events add column if not exists all_day boolean not null default false;

-- 기존 행: 만든 주(월요일 시작, KST)의 해당 요일 날짜로 채운다.
-- weekday 는 0=월 이라 월요일에 그대로 더하면 된다.
update rd_events
   set event_date = (date_trunc('week', (created_at at time zone 'Asia/Seoul'))::date + weekday)
 where event_date is null;

alter table rd_events alter column event_date set default current_date;
alter table rd_events alter column event_date set not null;

-- 조회는 이제 (사용자, 날짜) 범위 스캔이다.
create index if not exists rd_events_user_date on rd_events (user_id, event_date);

-- ── 일정 → 공고 연결 ──────────────────────────────────────────
-- 캘린더에서 일정을 누르면 그 공고 상세로 넘어가야 한다(2026-08-03 요청).
-- 공고가 지워져도 일정 자체는 남기므로 set null.
alter table rd_events add column if not exists job_id uuid references rd_jobs(id) on delete set null;

-- ── 공고 메모 ────────────────────────────────────────────────
-- 공고 상세에서 남긴 메모가 캘린더에도 뜨게 한다(2026-08-03 요청).
--   job_id   : 어느 공고의 메모인가(없으면 종전대로 홈 메모보드 전용 메모)
--   due_date : 캘린더 어느 날짜에 얹을지. 비우면 캘린더에 뜨지 않는다.
-- 공고가 지워지면 그 공고 메모도 같이 지운다(남겨봐야 가리킬 곳이 없다).
alter table rd_memos add column if not exists job_id uuid references rd_jobs(id) on delete cascade;
alter table rd_memos add column if not exists due_date date;

create index if not exists rd_memos_job on rd_memos (job_id);
create index if not exists rd_memos_user_due on rd_memos (user_id, due_date);
