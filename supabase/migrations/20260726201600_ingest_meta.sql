-- 경험 추출 파이프라인(K1) 지원 스키마.
-- 볼트 폴더를 다건 적재하면서 얻은 메타(프로젝트·날짜·카테고리·키워드)와
-- 클러스터 결과를 저장하고, 카드가 여러 문서를 근거로 가질 수 있게 한다.

-- ── rd_documents: 볼트 메타 + 파이프라인 산출물 ──────────────
alter table rd_documents
  add column if not exists title    text,
  add column if not exists project  text,
  add column if not exists category text,
  add column if not exists keywords text[] not null default '{}',
  add column if not exists doc_date date,
  -- meta: { kind, cluster_keys[], markers[], metric_candidates[], noise_ratio, action_lines }
  add column if not exists meta     jsonb  not null default '{}'::jsonb;

create index if not exists rd_documents_user_project on rd_documents (user_id, project);
create index if not exists rd_documents_doc_date     on rd_documents (user_id, doc_date);

-- ── rd_cards: 정량 보완 플래그 + 복수 근거 ────────────────────
alter table rd_cards
  -- 자료에 수치가 없어 규모로 R을 쓴 카드. 사용자 인터뷰로 채운다.
  add column if not exists needs_metric        boolean not null default false,
  -- 클러스터 병합 카드는 근거 문서가 여럿이다(source_document_id 는 대표 1건 유지).
  add column if not exists source_document_ids uuid[]  not null default '{}',
  -- 어떤 클러스터에서 나왔는지(재추출·중복 방지용)
  add column if not exists cluster_key         text,
  -- [{ document_id, quote }] — 문단별 근거 역추적
  add column if not exists evidence            jsonb  not null default '[]'::jsonb,
  -- 수치가 비었을 때 사용자에게 물을 질문
  add column if not exists interview_question  text;

create index if not exists rd_cards_cluster on rd_cards (user_id, cluster_key);
