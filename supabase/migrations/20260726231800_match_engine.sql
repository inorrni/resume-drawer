-- 매칭 엔진(K3) — 공고 요구역량 ↔ 승인 경험카드 매칭 RPC + 문항별 산출물 컬럼.
--
-- 정본 설계는 docs/기획/이력서랍_5_EdgeFunction_명세.md EF5(하이브리드 = 태그 + pgvector).
-- **여기서는 태그-only 로 축소 구현한다**(백로그 축소 기준). 이유:
--   EF2(임베딩)가 아직 없어 rd_card_embeddings 가 비어 있고, 벡터 항을 켜면
--   유사도가 전부 null 이 되어 매칭이 0건이 된다. 태그만으로도 사슬은 돈다.
--   EF2 가 붙으면 이 함수에 벡터 항을 가중합으로 더하면 된다(스코어 정의는 아래 주석).
--
-- 이름이 `match_cards` 가 아니라 `rd_match_cards` 인 이유: 이 Supabase 프로젝트는
-- 다른 프로젝트와 공유 중이라 모든 오브젝트에 rd_ 접두사를 붙인다(0001 주석과 동일 원칙).

-- ── 1) 용어 정규화 ────────────────────────────────────────
-- 태그 표기는 사람이 손으로 쓴 것이라 그대로 비교하면 거의 안 맞는다.
-- ("Node.js" vs "nodejs", "Java/Spring" vs "Spring", "데이터 분석" vs "데이터분석")
-- 공백·구두점을 없애고 소문자로 눌러 비교 기준을 하나로 만든다.
create or replace function rd_norm_term(t text) returns text
language sql immutable strict
set search_path = public
as $$
  select regexp_replace(lower(btrim(t)), '[[:space:]_./(),·-]+', '', 'g');
$$;

-- 정규화된 두 용어가 같은 것을 가리키는지. 완전일치 + 부분포함(3자 이상일 때만).
-- 3자 미만에 부분포함을 허용하면 "c" 가 "css"·"react" 에 걸려 전부 매칭돼버린다.
create or replace function rd_term_match(a text, b text) returns boolean
language sql immutable strict
set search_path = public
as $$
  select a = b
      or (length(a) >= 3 and position(a in b) > 0)
      or (length(b) >= 3 and position(b in a) > 0);
$$;

-- ── 2) 매칭 RPC ───────────────────────────────────────────
-- 반환은 set 이 아니라 jsonb 하나다 — matches 와 unmet 을 한 번의 왕복으로 같이 주기 위해서다.
--
-- 점수(태그-only): score = (이 카드가 커버한 요구용어 수) / (전체 요구용어 수)
--   → "이 카드가 공고 요구의 몇 %를 덮는가". 0~1.
--   EF2 이후 하이브리드: score = p_weight_tag * (위 값) + (1-p_weight_tag) * (1 - cosine)
--
-- 정직성 규칙(이력서랍_AI설계 §3): 겹치는 태그가 하나도 없는 카드는 **절대 채워 넣지 않는다**.
--   top_k 를 못 채우면 못 채운 채로 반환하고, 덮지 못한 요구항목은 unmet 으로 그대로 돌려준다.
create or replace function rd_match_cards(
  p_job_id      uuid,
  p_top_k       int     default 4,
  -- 태그-only 는 커버리지가 원래 낮다(요구 8개 중 1개만 겹쳐도 0.125).
  -- 명세의 0.75 는 하이브리드 기준값이므로 여기서는 "최소 1개 이상 겹침"에 가까운 값을 쓴다.
  p_threshold   numeric default 0.1,
  -- 자소서 문항 키워드 등 호출자가 덧붙이는 요구용어(문항별 추천에 쓴다).
  p_extra_terms text[]  default '{}'
) returns jsonb
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
declare
  v_req        jsonb;
  v_terms      text[] := '{}';   -- 요구용어(사용자에게 보여줄 원본 표기)
  v_total      int    := 0;
  v_card_count int    := 0;
  v_matches    jsonb  := '[]'::jsonb;
  v_used       text[] := '{}';   -- 반환된 카드들이 실제로 덮은 용어
  v_unmet      text[] := '{}';
  v_note       text;
begin
  -- RLS 가 그대로 걸린다(security invoker) — 남의 공고는 애초에 조회되지 않는다.
  select requirements into v_req from rd_jobs where id = p_job_id;
  if not found then
    return jsonb_build_object(
      'matches', '[]'::jsonb, 'unmet', '[]'::jsonb, 'req_terms', '[]'::jsonb,
      'approved_cards', 0, 'threshold', p_threshold,
      'note', '공고를 찾을 수 없습니다(삭제되었거나 접근 권한이 없습니다).');
  end if;

  -- 요구용어 = requirements.skills + keywords + 호출자 추가용어.
  -- `preferred` 는 제외한다 — ALIO 어댑터가 넣는 값이 문장형 산문(prefCn)이라
  -- 태그 비교 대상이 아니고, 넣으면 문장 전체가 영구 unmet 으로 남아 화면만 어지럽힌다.
  -- jsonb_typeof 검사: 배열이 아닌 값이 들어와도 함수가 죽지 않게(수집 어댑터가 늘어난다).
  select coalesce(array_agg(term), '{}') into v_terms
  from (
    select distinct on (rd_norm_term(term)) term
    from (
      select btrim(x) as term from jsonb_array_elements_text(
        case when jsonb_typeof(v_req->'skills') = 'array' then v_req->'skills' else '[]'::jsonb end
      ) as t(x)
      union all
      select btrim(x) from jsonb_array_elements_text(
        case when jsonb_typeof(v_req->'keywords') = 'array' then v_req->'keywords' else '[]'::jsonb end
      ) as t(x)
      union all
      select btrim(x) from unnest(coalesce(p_extra_terms, '{}')) as t(x)
    ) s
    where length(rd_norm_term(term)) >= 2
    -- 같은 정규형이 여러 표기로 오면 짧은 표기를 대표로 쓴다("Java/Spring" 보다 "Spring").
    order by rd_norm_term(term), length(term)
  ) d;

  v_total := coalesce(array_length(v_terms, 1), 0);
  select count(*) into v_card_count from rd_cards where status = 'approved';

  if v_total > 0 and v_card_count > 0 then
    with req as (
      select t, rd_norm_term(t) as n from unnest(v_terms) as t
    ),
    ct as (
      select c.id, rd_norm_term(x) as n
        from rd_cards c, unnest(c.skill_tags || c.competency_tags) as t(x)
       where c.status = 'approved'
         and length(rd_norm_term(x)) >= 2
    ),
    hit as (
      select distinct ct.id, req.t
        from ct join req on rd_term_match(req.n, ct.n)
    ),
    scored as (
      select c.id, c.title, c.period, c.skill_tags, c.competency_tags,
             c.result_metric, c.result_narrative, c.star_s, c.created_at,
             coalesce(
               array_agg(hit.t order by hit.t) filter (where hit.t is not null), '{}'
             ) as matched,
             count(hit.t) as hits
        from rd_cards c
        left join hit on hit.id = c.id
       where c.status = 'approved'
       group by c.id
    ),
    top as (
      select *, round(hits::numeric / v_total, 3) as score
        from scored
       where hits > 0
         and hits::numeric / v_total >= p_threshold
       order by hits desc, created_at desc
       limit greatest(coalesce(p_top_k, 4), 1)
    )
    select
      coalesce(jsonb_agg(jsonb_build_object(
        'card_id',       id,
        'title',         title,
        'period',        period,
        'score',         score,
        'hits',          hits,
        'matched_terms', matched,
        'skill_tags',    skill_tags,
        'competency_tags', competency_tags,
        -- 카드 카드뷰에 보여줄 한 줄. 정량 결과가 있으면 그것이 가장 설명력이 높다.
        'summary',       coalesce(result_metric, result_narrative, star_s),
        'reason',        'tag'
      ) order by score desc, title), '[]'::jsonb),
      coalesce((select array_agg(distinct m) from top, unnest(top.matched) as m), '{}')
    into v_matches, v_used
    from top;
  end if;

  -- 덮지 못한 요구항목을 그대로 돌려준다(정직 반환). 이것이 "보완 필요" 목록의 근거다.
  v_unmet := array(select t from unnest(v_terms) as t where t <> all(v_used));

  -- 0건이면 반드시 이유를 남긴다. EF1 에서 "0장인데 왜인지 모른다"로 네 번 헤맸다.
  if jsonb_array_length(v_matches) = 0 then
    v_note := case
      when v_card_count = 0 then
        '승인된 경험 카드가 없습니다. 경험 카드 화면에서 후보를 승인해 주세요.'
      when v_total = 0 then
        '이 공고에 요구역량(requirements.skills·keywords)이 비어 있어 매칭 기준이 없습니다. '
        || 'EF4(공고 요구역량 구조화)로 채우거나 문항 키워드를 함께 넘겨 주세요.'
      else
        format('승인 카드 %s장과 요구역량 %s개 사이에 겹치는 태그가 없습니다(임계값 %s). '
               || '카드의 skill_tags·competency_tags 를 보강하거나 임계값을 낮춰 주세요.',
               v_card_count, v_total, p_threshold)
    end;
  end if;

  return jsonb_build_object(
    'matches',        v_matches,
    'unmet',          to_jsonb(v_unmet),
    'req_terms',      to_jsonb(v_terms),
    'approved_cards', v_card_count,
    'threshold',      p_threshold,
    'note',           v_note);
end;
$$;

grant execute on function rd_match_cards(uuid, int, numeric, text[]) to authenticated;

-- ── 3) 문항별 산출물 ──────────────────────────────────────
-- 자소서는 "문항 N개 × 초안"이다. 산출물 테이블에 문항 정보를 붙여
-- 문항 1개 = artifact 1행으로 다룬다(문항 목록·진행현황이 모두 이 행에서 파생된다).
alter table rd_application_artifacts
  add column if not exists question_no   int,
  add column if not exists question_text text,
  add column if not exists max_chars     int;

-- 문항 1개당 1행(재생성은 같은 행을 갱신하고 version 을 올린다) → upsert 대상 키.
create unique index if not exists rd_artifacts_app_question
  on rd_application_artifacts (application_id, type, question_no)
  where question_no is not null;

-- 같은 공고에 지원 행이 중복 생기지 않게(공고 선택 → 지원 생성이 멱등해진다).
create unique index if not exists rd_applications_user_job
  on rd_applications (user_id, job_id);
