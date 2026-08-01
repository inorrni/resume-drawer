-- 공고 상세(ALIO detail.do) 저장 + 직무 필터용 컬럼.
--
-- 왜 저장하는가: 목록 화면에서 **직무로 필터·정렬**하려면 모든 행의 상세가 있어야 한다.
-- 행을 열 때마다 detail.do 를 부르는 방식으로는 목록 전체를 걸러낼 수 없다.
-- 그래서 수집(EF3) 시점에 상세를 함께 가져와 여기에 넣는다.
--
-- 목록조회(list.do)는 files·steps 를 **빈 배열로만** 준다(명세 ListRecuitVO 주석).
-- 채용전형단계(steps)에 들어 있는 `recrutPbancTtl`(채용전형단계제목)에
-- 실제 직무가 상세히 적혀 있어서(예: "보훈특별(ICT-전산)") 이 값이 필터의 핵심 재료다.

alter table rd_jobs
  -- detail.do 의 result 원본을 그대로 보관한다. 화면이 필요로 하는 필드가 계속 늘어나는데
  -- 그때마다 컬럼을 추가하면 마이그레이션이 끝나지 않는다(신청자격·전형절차·결격사유·첨부파일…).
  add column if not exists detail jsonb not null default '{}'::jsonb,
  -- steps[].recrutPbancTtl 원본 목록. 정규화(토큰 분해)는 화면에서 한다 —
  -- 표기 규칙이 기관마다 달라 아직 확정할 수 없고, DB에 굳히면 바꿀 때마다 재수집해야 한다.
  add column if not exists job_titles text[] not null default '{}';

-- 직무 필터가 배열 포함 검색을 쓰게 될 때를 위한 인덱스(현재 화면 필터는 클라이언트 계산).
create index if not exists rd_jobs_job_titles_gin on rd_jobs using gin (job_titles);
