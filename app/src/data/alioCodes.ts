// ALIO(재정경제부 공공기관 채용정보 조회서비스) 조회 파라미터 · 코드 정의.
//
// 출처(정본):
//  - 파라미터/응답 스키마: docs/resources/api명세/재정경제부 공공기관 채용정보 조회 서비스 api.md
//  - 코드값: docs/resources/api명세/재정경제부 공공기관 채용정보 조회 코드 정의_MOEF_NKOD_DB_05_CODE_DOC_v1.2.pdf
//    (§3.1 채용정보코드분류 R1000·R2000·R3000·R6000·R7000·ATCH_TYPE, §3.4 기관정보 A2000·INST_CLSF)
//
// 여기는 "무엇을 고를 수 있는가"만 정의한다. 실제 호출은 EF3(collect-jobs)가 하고,
// 선택값은 rd_settings.job_api_params(jsonb)에 저장돼 EF3 요청 body 로 전달된다.

export interface CodeOption {
  code: string
  label: string
}

/** 고용형태 (R1000) → `hireTypeLst`. 다중선택, 쉼표 구분. */
export const HIRE_TYPE: CodeOption[] = [
  { code: 'R1010', label: '정규직' },
  { code: 'R1020', label: '계약직' },
  { code: 'R1030', label: '무기계약직' },
  { code: 'R1040', label: '비정규직' },
  { code: 'R1050', label: '청년인턴' },
  { code: 'R1060', label: '청년인턴(체험형)' },
  { code: 'R1070', label: '청년인턴(채용형)' },
]

/** 채용구분 (R2000) → `recrutSe`. 단일선택. */
export const RECRUT_SE: CodeOption[] = [
  { code: 'R2010', label: '신입' },
  { code: 'R2020', label: '경력' },
  { code: 'R2030', label: '신입+경력' },
  { code: 'R2040', label: '외국인 전형' },
]

/** 근무지역 (R3000) → `workRgnLst`. 다중선택, 쉼표 구분. */
export const WORK_RGN: CodeOption[] = [
  { code: 'R3010', label: '서울' },
  { code: 'R3011', label: '인천' },
  { code: 'R3012', label: '대전' },
  { code: 'R3013', label: '대구' },
  { code: 'R3014', label: '부산' },
  { code: 'R3015', label: '광주' },
  { code: 'R3016', label: '울산' },
  { code: 'R3017', label: '경기' },
  { code: 'R3018', label: '강원' },
  { code: 'R3019', label: '충남' },
  { code: 'R3020', label: '충북' },
  { code: 'R3021', label: '경북' },
  { code: 'R3022', label: '경남' },
  { code: 'R3023', label: '전남' },
  { code: 'R3024', label: '전북' },
  { code: 'R3025', label: '제주' },
  { code: 'R3026', label: '세종' },
  { code: 'R3030', label: '해외' },
]

/** NCS 직무분야 대분류 (R6000) → `ncsCdLst`. 다중선택, 쉼표 구분. */
export const NCS_CD: CodeOption[] = [
  { code: 'R600001', label: '사업관리' },
  { code: 'R600002', label: '경영·회계·사무' },
  { code: 'R600003', label: '금융·보험' },
  { code: 'R600004', label: '교육·자연·사회과학' },
  { code: 'R600005', label: '법률·경찰·소방·교도·국방' },
  { code: 'R600006', label: '보건·의료' },
  { code: 'R600007', label: '사회복지·종교' },
  { code: 'R600008', label: '문화·예술·디자인·방송' },
  { code: 'R600009', label: '운전·운송' },
  { code: 'R600010', label: '영업판매' },
  { code: 'R600011', label: '경비·청소' },
  { code: 'R600012', label: '이용·숙박·여행·오락·스포츠' },
  { code: 'R600013', label: '음식서비스' },
  { code: 'R600014', label: '건설' },
  { code: 'R600015', label: '기계' },
  { code: 'R600016', label: '재료' },
  { code: 'R600017', label: '화학' },
  { code: 'R600018', label: '섬유·의복' },
  { code: 'R600019', label: '전기·전자' },
  { code: 'R600020', label: '정보통신' },
  { code: 'R600021', label: '식품가공' },
  { code: 'R600022', label: '인쇄·목재·가구·공예' },
  { code: 'R600023', label: '환경·에너지·안전' },
  { code: 'R600024', label: '농림어업' },
  { code: 'R600025', label: '연구' },
]

/** 학력조건 (R7000) → `acbgCondLst`. 다중선택, 쉼표 구분. */
export const ACBG_COND: CodeOption[] = [
  { code: 'R7010', label: '학력무관' },
  { code: 'R7020', label: '중졸이하' },
  { code: 'R7030', label: '고졸' },
  { code: 'R7040', label: '대졸(2~3년)' },
  { code: 'R7050', label: '대졸(4년)' },
  { code: 'R7060', label: '석사' },
  { code: 'R7070', label: '박사' },
]

/** 기관유형 (A2000) → `instType`. 단일선택. */
export const INST_TYPE: CodeOption[] = [
  { code: 'A2001', label: '공기업(시장형)' },
  { code: 'A2002', label: '공기업(준시장형)' },
  { code: 'A2003', label: '준정부기관(기금관리형)' },
  { code: 'A2004', label: '준정부기관(위탁집행형)' },
  { code: 'A2005', label: '기타공공기관' },
]

/** 기관분류 (INST_CLSF) → `instClsf`. 단일선택. */
export const INST_CLSF: CodeOption[] = [
  { code: '01', label: 'SOC' },
  { code: '02', label: '금융' },
  { code: '03', label: '에너지' },
  { code: '04', label: '고용보건복지' },
  { code: '05', label: '문화예술외교법무' },
  { code: '06', label: '농림수산환경' },
  { code: '07', label: '산업진흥정보화' },
  { code: '08', label: '연구교육' },
  { code: '99', label: '기타' },
]

/** 첨부파일유형 (ATCH_TYPE) — 응답 `files[].atchFileType` 해석용(요청 파라미터 아님). */
export const ATCH_FILE_TYPE: Record<string, string> = {
  A: '공고문',
  B: '입사지원서',
  C: '직무기술서',
  Z: '기타',
}

// ── 저장 형태 ────────────────────────────────────────────

/** rd_settings.job_api_params 에 저장되는 ALIO 조회 파라미터. */
export interface JobApiParams {
  /** 다중선택 코드 목록 */
  hireTypeLst: string[]
  workRgnLst: string[]
  ncsCdLst: string[]
  acbgCondLst: string[]
  /** 단일선택 코드 ('' = 미지정) */
  recrutSe: string
  instType: string
  instClsf: string
  /** Y/N ('' = 미지정) */
  ongoingYn: string
  replmprYn: string
  /** 자유 입력 */
  recrutPbancTtl: string // 채용제목 포함 검색
  pblntInstCd: string // 기관코드(행정표준기관코드)
  pbancBgngYmd: string // 공고시작일 기준 조회시작일 YYYY-MM-DD
  pbancEndYmd: string // 공고시작일 기준 조회종료일 YYYY-MM-DD
  /** 페이징 */
  numOfRows: number
  pageNo: number
  /** 앱 내 자동수집 주기(시간). 0 = 사용 안 함. */
  autoCollectHours: number
}

/** ALIO list.do 가 실제로 받는 파라미터 키 (명세). `autoCollectHours` 같은
 *  앱 내부 설정은 여기 없으므로 요청에 실리지 않는다. EF3 어댑터의 화이트리스트와 동일. */
export const ALIO_REQUEST_KEYS: (keyof JobApiParams)[] = [
  'acbgCondLst',
  'hireTypeLst',
  'instClsf',
  'instType',
  'ncsCdLst',
  'numOfRows',
  'ongoingYn',
  'pageNo',
  'pbancBgngYmd',
  'pbancEndYmd',
  'pblntInstCd',
  'recrutPbancTtl',
  'recrutSe',
  'replmprYn',
  'workRgnLst',
]

/** 자동수집 주기 선택지. */
export const AUTO_COLLECT_OPTS: { hours: number; label: string }[] = [
  { hours: 0, label: '사용 안 함' },
  { hours: 6, label: '6시간마다' },
  { hours: 12, label: '12시간마다' },
  { hours: 24, label: '24시간마다' },
]

export const defaultJobApiParams: JobApiParams = {
  hireTypeLst: [],
  workRgnLst: [],
  ncsCdLst: [],
  acbgCondLst: [],
  recrutSe: '',
  instType: '',
  instClsf: '',
  ongoingYn: 'Y', // 기본: 진행 중인 공고만
  replmprYn: '',
  recrutPbancTtl: '',
  pblntInstCd: '',
  pbancBgngYmd: '',
  pbancEndYmd: '',
  numOfRows: 30,
  pageNo: 1,
  autoCollectHours: 0,
}

/** 다중선택 파라미터 정의 (UI 렌더 순서). */
export const MULTI_PARAMS: {
  key: 'workRgnLst' | 'ncsCdLst' | 'hireTypeLst' | 'acbgCondLst'
  label: string
  hint: string
  options: CodeOption[]
}[] = [
  { key: 'workRgnLst', label: '근무지역', hint: '근무지 코드 R3000 · 여러 개 선택 가능', options: WORK_RGN },
  { key: 'ncsCdLst', label: 'NCS 직무분야', hint: 'NCS 대분류 R6000 · 여러 개 선택 가능', options: NCS_CD },
  { key: 'hireTypeLst', label: '고용형태', hint: '고용형태 R1000 · 여러 개 선택 가능', options: HIRE_TYPE },
  { key: 'acbgCondLst', label: '학력조건', hint: '학력정보 R7000 · 여러 개 선택 가능', options: ACBG_COND },
]

/** 단일선택 파라미터 정의. */
export const SINGLE_PARAMS: {
  key: 'recrutSe' | 'instType' | 'instClsf' | 'ongoingYn' | 'replmprYn'
  label: string
  allLabel: string
  options: CodeOption[]
}[] = [
  { key: 'recrutSe', label: '채용구분', allLabel: '전체', options: RECRUT_SE },
  { key: 'instType', label: '기관유형', allLabel: '전체', options: INST_TYPE },
  { key: 'instClsf', label: '기관분류', allLabel: '전체', options: INST_CLSF },
  {
    key: 'ongoingYn',
    label: '진행 여부',
    allLabel: '전체',
    options: [
      { code: 'Y', label: '진행 중만' },
      { code: 'N', label: '마감 포함' },
    ],
  },
  {
    key: 'replmprYn',
    label: '대체인력 여부',
    allLabel: '전체',
    options: [
      { code: 'Y', label: '대체인력만' },
      { code: 'N', label: '대체인력 제외' },
    ],
  },
]

// ── 응답 필드 라벨 (미리보기에서 원본 JSON을 한글로 읽히게) ──

/** 목록·상세 공통 필드. 명세 ListRecuitVO / DetailRecuitVO. */
export const JOB_FIELD_LABELS: Record<string, string> = {
  recrutPblntSn: '채용공시일련번호',
  recrutPbancTtl: '채용공고제목',
  instNm: '기관명',
  pblntInstCd: '공시기관코드',
  pbadmsStdInstCd: '행정표준기관코드',
  recrutSe: '채용구분',
  recrutSeNm: '채용구분명',
  recrutNope: '채용인원',
  pbancBgngYmd: '공고시작일자',
  pbancEndYmd: '공고종료일자',
  decimalDay: '공고마감 D-day',
  ongoingYn: '진행여부',
  replmprYn: '대체인력여부',
  aplyQlfcCn: '신청자격내용',
  disqlfcRsn: '결격사유',
  prefCn: '우대내용',
  prefCondCn: '우대조건내용',
  scrnprcdrMthdExpln: '전형절차방법설명',
  acbgCondLst: '학력조건목록',
  acbgCondNmLst: '학력조건명목록',
  hireTypeLst: '고용유형목록',
  hireTypeNmLst: '고용유형명목록',
  ncsCdLst: 'NCS코드목록',
  ncsCdNmLst: 'NCS코드명목록',
  workRgnLst: '근무지역목록',
  workRgnNmLst: '근무지역명목록',
  srcUrl: '출처URL',
  nonatchRsn: '첨부파일 미첨부사유',
  files: '첨부파일목록',
  steps: '채용전형단계목록',
  // files[]
  atchFileNm: '첨부파일명',
  atchFileType: '첨부파일유형',
  recrutAtchFileNo: '채용공시 첨부파일번호',
  url: '다운로드URL',
  sortNo: '정렬번호',
  // steps[]
  recrutStepSn: '채용전형단계일련번호',
  aplyNope: '신청인원',
  cmpttRt: '경쟁률',
  minStepSn: '최소단계일련번호',
  maxStepSn: '최대단계일련번호',
  rsnOcrnYmd: '사유발생일자',
}

/** 현재 EF3 어댑터가 rd_jobs 로 정규화할 때 실제로 쓰는 필드. 미리보기에서 표시. */
export const MAPPED_FIELDS: Record<string, string> = {
  recrutPblntSn: 'external_id',
  recrutPbancTtl: 'title',
  instNm: 'company',
  workRgnNmLst: 'location_text',
  ncsCdNmLst: 'requirements.keywords',
  hireTypeNmLst: 'requirements.keywords',
  prefCn: 'requirements.preferred',
  prefCondCn: 'requirements.preferred',
  srcUrl: 'origin_url',
  pbancEndYmd: 'deadline',
}
