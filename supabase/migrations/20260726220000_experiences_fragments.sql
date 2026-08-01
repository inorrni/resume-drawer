-- 경험(클러스터)·부품(보류) 전용 테이블.
--
-- 왜 rd_documents 를 안 쓰는가: 볼트 문서의 **경로·제목·본문은 전부 식별정보**다
-- (`2401_○○시 대민 시스템/23 08 09 ○○ㅣ테이블.md` 에 고객사명과 프로젝트 구조가 들어 있다).
-- 그래서 문서 테이블을 두지 않고, 여기에 **경로 없이** 요약만 남긴다.
--
-- 문서 신원은 `path_hash`(로컬에서 NFC 경로를 SHA-256 → 앞 16자)로만 유지한다.
-- 이름은 복원할 수 없고, 폴더를 다시 고를 때 같은 해시로 매칭돼 부품을 다시 찾아갈 수 있다.

create table if not exists rd_experiences (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  -- 클라이언트가 만드는 안정 키(프로젝트·라벨·기간 기반). 재임포트 시 같은 경험을 갱신한다.
  cluster_key     text not null,
  label           text not null,           -- 주제 라벨 (예: 테이블, 소통정보)
  period          text,                    -- "2023.06~2023.11"
  kind            text not null default 'topic',  -- topic | troubleshoot
  doc_count       int  not null default 0,
  total_chars     int  not null default 0,
  tech_tags       text[] not null default '{}',
  competency_tags text[] not null default '{}',
  markers         text[] not null default '{}',   -- 에러 코드 (ORA-02291 등)
  metric_candidates text[] not null default '{}', -- 규모 후보 (INSERT 237건 등)
  -- 목록에서 "무슨 경험인가"를 보여주는 짧은 라인. 현장·날짜 접두를 제거한 제목만 담는다.
  sample_titles   text[] not null default '{}',
  -- 멤버 문서의 경로 해시. 이름은 담지 않는다.
  member_hashes   text[] not null default '{}',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, cluster_key)
);

create table if not exists rd_fragments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  -- 보류 사유별 묶음 (내용이 너무 짧음 / 행동 서술이 부족 / 유사 문서 없음)
  reason       text not null,
  label        text,
  doc_count    int  not null default 0,
  member_hashes text[] not null default '{}',
  -- 사용자가 덧붙이는 메모. 이걸 근거로 카드로 승격한다.
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, reason, label)
);

create index if not exists rd_experiences_user on rd_experiences (user_id, doc_count desc);
create index if not exists rd_fragments_user   on rd_fragments (user_id);

-- 카드 근거도 문서 uuid 대신 해시로 가리킨다(문서 테이블을 쓰지 않으므로).
-- `source_document_ids`(uuid[])·`source_document_id` 는 남겨두되 쓰지 않는다.
alter table rd_cards add column if not exists source_refs text[] not null default '{}';

alter table rd_experiences enable row level security;
alter table rd_fragments   enable row level security;

drop policy if exists rd_experiences_own on rd_experiences;
create policy rd_experiences_own on rd_experiences
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists rd_fragments_own on rd_fragments;
create policy rd_fragments_own on rd_fragments
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 기존 updated_at 트리거 함수가 있으면 재사용, 없으면 만든다.
create or replace function rd_touch_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists rd_experiences_touch on rd_experiences;
create trigger rd_experiences_touch before update on rd_experiences
  for each row execute function rd_touch_updated_at();

drop trigger if exists rd_fragments_touch on rd_fragments;
create trigger rd_fragments_touch before update on rd_fragments
  for each row execute function rd_touch_updated_at();
