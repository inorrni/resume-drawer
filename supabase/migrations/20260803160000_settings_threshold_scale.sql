-- 이력서랍 — rd_settings.threshold 의 **척도**를 EF5 에 맞춘다.
--
-- 사고 경위(2026-08-03): 설정 화면의 값이 아무 데서도 읽히지 않는 것을 고치면서
-- `threshold` 를 EF5(match-cards)에 그대로 넘겼다. 그런데 두 값의 척도가 다르다 —
--   · rd_settings.threshold 기본 0.75 : 임베딩 코사인 유사도 기준(하이브리드 설계값)
--   · rd_match_cards p_threshold 기본 0.1 : **태그 교집합 비율**(hits / 요구용어 수)
--     (match_engine.sql 주석: "태그-only 는 커버리지가 원래 낮다 — 요구 8개 중 1개만 겹쳐도 0.125")
-- 0.75 를 태그 비율에 적용하니 통과하는 카드가 없어 AI 매칭 리포트가 0% 로 떨어졌다.
--
-- 실제로 쓰이는 쪽(EF5)의 척도로 기본값을 맞추고, 옛 척도로 저장된 값은 되돌린다.
-- 설정 화면의 슬라이더 범위도 0~0.5 로 좁혔다(app/src/data/settingsData.ts).

alter table rd_settings alter column threshold set default 0.1;

-- 0.5 를 넘는 값은 태그 교집합 척도에서 사실상 "아무것도 통과 못 함"이다.
update rd_settings set threshold = 0.1 where threshold > 0.5;
