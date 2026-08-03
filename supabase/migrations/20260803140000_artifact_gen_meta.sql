-- 이력서랍 — 자소서 문항에 **생성 결과 메타**를 함께 저장한다.
--
-- 왜: 근거 인용([C1] …)·보완 필요·생성 노트는 EF6 응답에만 있고 화면 state 로만 살아 있었다.
-- 초안을 만든 뒤 다른 화면에 갔다 오면 본문은 남아도 **근거가 통째로 사라져서**
-- 어느 문장이 어느 카드에서 나왔는지 되짚을 수 없었다(2026-08-03 요청).
--
-- cited_card_ids 는 이미 있지만 그것만으로는 [C#] 번호·카드 제목·보완 항목·노트를 복원할 수 없다.
-- 스키마를 더 쪼개지 않고 EF6 응답 조각을 그대로 담는다.
--   { citations: [{marker, card_id, title}], needs_supplement: [...], note: string|null }

alter table rd_application_artifacts
  add column if not exists gen_meta jsonb not null default '{}'::jsonb;
