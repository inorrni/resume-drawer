-- 이력서랍 0002 — UI 백킹 테이블 (rd_ 접두사)
-- 정적 목업 중 대응 테이블이 없던 요소(메모 보드, 생성 파라미터)를 실제 테이블로.

-- ── 메모 보드 ──────────────────────────────────────────────
create table rd_memos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null default '',
  body       text not null default '',
  color      text not null default 'yellow',   -- yellow | green | beige
  created_at timestamptz not null default now()
);
create index rd_memos_user_created on rd_memos (user_id, created_at desc);

alter table rd_memos enable row level security;
create policy rd_memos_own on rd_memos
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── AI 생성 파라미터 (유저당 1행, 첫 저장 시 upsert로 lazy 생성) ──
create table rd_settings (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  temperature  real not null default 0.3,
  top_k        int  not null default 4,
  threshold    real not null default 0.75,
  max_tokens   int  not null default 1024,
  rep_penalty  real not null default 1.1,
  gen_opts     jsonb not null default '[true,true,true,true,true,false]'::jsonb,
  updated_at   timestamptz not null default now()
);

alter table rd_settings enable row level security;
create policy rd_settings_own on rd_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
