-- 이력서랍(Resume Drawer) 초기 스키마
-- 정본: docs/기획/이력서랍_4_데이터모델_ERD.md
-- 모든 오브젝트는 rd_ 접두사로 격리 (같은 Supabase 프로젝트의 타 프로젝트 테이블과 충돌 방지).

-- ── 1) 확장 ────────────────────────────────────────────────
create extension if not exists vector;   -- pgvector (임베딩)
create extension if not exists postgis;  -- geography(Point,4326) (통근/지도)

-- ── 2) enum ────────────────────────────────────────────────
create type rd_card_status   as enum ('pending', 'approved');
create type rd_app_status    as enum ('saved', 'drafting', 'confirmed', 'applied');
create type rd_artifact_type as enum ('resume', 'coverletter', 'career', 'portfolio');

-- ── 3) 테이블 ──────────────────────────────────────────────
-- 프로필 (auth.users 와 1:1). home_point 는 민감정보(RLS + 앱 전용, LLM 미전송).
create table rd_profiles (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  trait_scores      jsonb not null default '{}'::jsonb,
  writing_style     text,
  home_point        geography(Point, 4326),
  commute_limit_min int not null default 60,
  updated_at        timestamptz not null default now()
);

-- 볼트 md 청크
create table rd_documents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  vault_path  text not null,
  chunk_text  text not null,
  chunk_index int not null default 0,
  created_at  timestamptz not null default now()
);

-- 수집 공고 (원문 링크 필수 = 환각 차단)
create table rd_jobs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  source         text not null,          -- 어댑터 키: data_go_kr / work24 / saramin ...
  external_id    text,
  title          text,
  company        text,
  location_text  text,
  location_point geography(Point, 4326),
  requirements   jsonb not null default '{}'::jsonb,
  origin_url     text not null,
  deadline       date,
  collected_at   timestamptz not null default now(),
  unique (user_id, source, external_id)  -- 중복 수집 방지
);

-- STAR 경험 카드 (source_document_id 는 원본 삭제 시 set null 로 카드 보존)
create table rd_cards (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users(id) on delete cascade,
  source_document_id uuid references rd_documents(id) on delete set null,
  title              text not null,
  period             text,
  star_s             text,
  star_t             text,
  star_a             text,
  result_metric      text,               -- 정량 결과(R1)
  result_narrative   text,               -- 서술 결과(R2)
  skill_tags         text[] not null default '{}',
  competency_tags    text[] not null default '{}',
  source_quote       text,               -- 환각 방어용 원문 인용
  status             rd_card_status not null default 'pending',
  created_at         timestamptz not null default now(),
  approved_at        timestamptz
);

-- 카드 임베딩 (1:1). 차원은 임베딩 모델 확정 시 조정.
create table rd_card_embeddings (
  card_id         uuid primary key references rd_cards(id) on delete cascade,
  embedding       vector(1536) not null,
  embedding_model text not null,
  created_at      timestamptz not null default now()
);

-- 지원
create table rd_applications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  job_id       uuid not null references rd_jobs(id) on delete cascade,
  status       rd_app_status not null default 'saved',
  match_report jsonb,                     -- 점수 + 근거카드 매핑
  is_public    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 지원 산출물 (이력서/자소서/경력기술서/포트폴리오, 버전 관리)
create table rd_application_artifacts (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references rd_applications(id) on delete cascade,
  type           rd_artifact_type not null,
  content_md     text,
  cited_card_ids uuid[] not null default '{}',  -- 문단별 [C1] 역추적
  external_links text[] not null default '{}',
  ai_generated   boolean not null default true,
  version        int not null default 1,
  created_at     timestamptz not null default now()
);

-- 프롬프트 버전 관리/롤백 ((user_id,key) where is_active 부분 유니크로 활성 1개 보장)
create table rd_prompts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  key        text not null,   -- extract_card / generate_resume / generate_coverletter / extract_job
  content    text not null,
  version    int not null default 1,
  is_active  boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ── 4) 인덱스 ──────────────────────────────────────────────
create index rd_cards_skill_gin        on rd_cards using gin (skill_tags);
create index rd_cards_comp_gin         on rd_cards using gin (competency_tags);
create index rd_cards_user_status      on rd_cards (user_id, status);
create index rd_jobs_point_gist        on rd_jobs using gist (location_point);
create index rd_applications_user_stat on rd_applications (user_id, status);
create unique index rd_prompts_active  on rd_prompts (user_id, key) where is_active;
-- pgvector 인덱스: 초기엔 seq scan 도 충분하나 HNSW 미리 생성(카드 증가 대비)
create index rd_card_embeddings_hnsw   on rd_card_embeddings using hnsw (embedding vector_cosine_ops);

-- ── 5) RLS ─────────────────────────────────────────────────
alter table rd_profiles              enable row level security;
alter table rd_documents             enable row level security;
alter table rd_jobs                  enable row level security;
alter table rd_cards                 enable row level security;
alter table rd_card_embeddings       enable row level security;
alter table rd_applications          enable row level security;
alter table rd_application_artifacts enable row level security;
alter table rd_prompts               enable row level security;

-- 소유자 테이블: user_id = auth.uid()
create policy rd_profiles_own     on rd_profiles     for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rd_documents_own    on rd_documents    for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rd_jobs_own         on rd_jobs         for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rd_cards_own        on rd_cards        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rd_applications_own on rd_applications for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rd_prompts_own      on rd_prompts      for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 자식 테이블: 부모 조인으로 소유권 확인
create policy rd_card_embeddings_own on rd_card_embeddings for all
  using      (exists (select 1 from rd_cards c where c.id = card_id and c.user_id = auth.uid()))
  with check (exists (select 1 from rd_cards c where c.id = card_id and c.user_id = auth.uid()));
create policy rd_application_artifacts_own on rd_application_artifacts for all
  using      (exists (select 1 from rd_applications a where a.id = application_id and a.user_id = auth.uid()))
  with check (exists (select 1 from rd_applications a where a.id = application_id and a.user_id = auth.uid()));

-- ── 6) 회원가입 시 프로필 + 기본 프롬프트 자동 생성 ─────────────
-- security definer 로 RLS 우회하여 신규 유저 행을 삽입.
create or replace function rd_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into rd_profiles (user_id) values (new.id);

  insert into rd_prompts (user_id, key, content, version, is_active) values
    (new.id, 'extract_card',
      E'당신은 사용자의 기록에서 STAR 경험 카드를 "사실만" 추출합니다.\n- 제공된 청크에 없는 내용은 추론/창작하지 않습니다.\n- 각 카드에 근거가 된 원문 문장을 source_quote 로 그대로 인용합니다.\n- 결과 수치는 result_metric(정량)/result_narrative(서술)로 분리합니다.',
      1, true),
    (new.id, 'generate_resume',
      E'당신은 이력서 초안 도우미입니다.\n- 제공된 승인 경험카드의 내용만 사용합니다(창작 금지).\n- Google XYZ 공식(무엇을 X하여 Y를 측정, Z를 통해)으로 정량화합니다.\n- 각 항목 끝에 근거 카드 번호를 [C#] 형식으로 표기합니다.',
      1, true),
    (new.id, 'generate_coverletter',
      E'당신은 자기소개서 초안 도우미입니다.\n- 제공된 승인 경험카드의 내용만 사용합니다(창작 금지).\n- 두괄식 + STAR 구조 + 소제목으로 작성합니다.\n- 각 문단 끝에 근거 카드 번호를 [C#] 형식으로 표기합니다.\n- 대응 경험이 없는 항목은 "보완 필요"로 표시합니다.',
      1, true),
    (new.id, 'extract_job',
      E'당신은 채용 공고에서 요구 역량을 구조화합니다.\n- requirements 를 {skills:[], keywords:[], preferred:[]} 형태로 추출합니다.\n- 공고 원문에 없는 항목은 추가하지 않습니다.',
      1, true);

  return new;
end;
$$;

create trigger rd_on_auth_user_created
  after insert on auth.users
  for each row execute function rd_handle_new_user();
