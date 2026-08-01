-- ALIO(공공기관 채용정보) 조회 파라미터를 유저별로 저장.
-- AI 설정 > 연동 서비스 탭에서 선택하고, EF3(collect-jobs)가 호출 시 그대로 싣는다.
-- 코드값 정본: docs/resources/api명세/…코드 정의_MOEF_NKOD_DB_05_CODE_DOC_v1.2.pdf
alter table rd_settings
  add column if not exists job_api_params jsonb not null default '{
    "hireTypeLst": [],
    "workRgnLst": [],
    "ncsCdLst": [],
    "acbgCondLst": [],
    "recrutSe": "",
    "instType": "",
    "instClsf": "",
    "ongoingYn": "Y",
    "replmprYn": "",
    "recrutPbancTtl": "",
    "pblntInstCd": "",
    "pbancBgngYmd": "",
    "pbancEndYmd": "",
    "numOfRows": 30,
    "pageNo": 1,
    "autoCollectHours": 0
  }'::jsonb;

-- 앱 내 자동수집의 기준 시각. 마지막 수집 이후 autoCollectHours 가 지나면 다시 수집한다.
alter table rd_settings
  add column if not exists last_collected_at timestamptz;
