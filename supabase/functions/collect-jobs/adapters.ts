// EF3 collect-jobs 어댑터 — 공식 채용 API를 공통 스키마(NormalizedJob)로 정규화한다.
// 교체형: 새 공급자는 Adapter 를 구현해 ADAPTERS 에 등록만 하면 된다(기획 §아키텍처 7-2).
// 크롤링 금지, 공식 API only. origin_url 필수(환각 차단).

/** rd_jobs 삽입 형태(user_id 제외 — 오케스트레이터가 주입). */
export interface NormalizedJob {
  source: string
  external_id: string
  title: string
  company: string | null
  location_text: string | null
  requirements: {
    skills: string[]
    keywords: string[]
    preferred: string[]
    /** 고용형태(정규직·무기계약직…). **매칭 용어가 아니다** — 아래 주석 참조. */
    hire_types?: string[]
  }
  origin_url: string
  deadline: string | null // YYYY-MM-DD
  /** detail.do 의 result 원본(있을 때만). 목록조회로는 채워지지 않는다. */
  detail?: Record<string, unknown> | null
  /** steps[].recrutPbancTtl(채용전형단계제목) 원본 목록 — 직무 필터의 재료. */
  job_titles?: string[]
}

export interface AdapterQuery {
  keywords?: string[]
  region?: string
  limit?: number
  /** 공급자별 원시 조회 파라미터. ALIO는 rd_settings.job_api_params 를 그대로 받는다. */
  params?: Record<string, unknown>
  /**
   * 공고마다 상세조회를 1회씩 더 부를지(기본 true).
   * 상세에만 있는 채용전형단계·첨부파일·지원자격을 얻으려면 필요하지만,
   * 공고 수 × 1콜이므로 대량 수집에서 끄고 싶을 때가 있다.
   */
  withDetail?: boolean
}

export interface Adapter {
  key: string
  fetch(query: AdapterQuery): Promise<NormalizedJob[]>
  /** 원본 응답을 가공 없이 확인하기 위한 미리보기(선택 구현). */
  preview?(query: AdapterQuery): Promise<AdapterPreview>
}

/** 미리보기 결과 — 목록 1건 원본 + 그 공고의 상세 원본. */
export interface AdapterPreview {
  requestUrl: string // serviceKey 는 마스킹해서 반환
  totalCount: number | null
  listRow: unknown | null // list.do result[0] 원본 그대로
  detail: unknown | null // detail.do result 원본 그대로
  detailRequestUrl: string | null
  normalized: NormalizedJob | null // 같은 공고를 rd_jobs 형태로 정규화한 결과
}

// YYYYMMDD → YYYY-MM-DD. 형식이 아니면 null.
function toDate(ymd: unknown): string | null {
  const s = String(ymd ?? '').trim()
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null
}

// "A,B,C" → ['A','B','C'] (공백/빈값 제거).
function splitList(v: unknown): string[] {
  return String(v ?? '')
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean)
}

interface AlioRow {
  recrutPblntSn?: number | string
  recrutPbancTtl?: string
  instNm?: string
  workRgnNmLst?: string
  ncsCdNmLst?: string
  hireTypeNmLst?: string
  prefCn?: string
  prefCondCn?: string
  pbancEndYmd?: string
  srcUrl?: string
}

/** detail.do 의 채용전형단계(steps) 1건. 명세 DetailRecuitStepVO. */
interface AlioStep {
  recrutPbancTtl?: string // 채용전형단계제목 — 여기에 직무가 상세히 적힌다
  recrutNope?: number // 채용인원
  aplyNope?: number // 신청인원
  cmpttRt?: number // 경쟁률
  recrutStepSn?: number // 단계일련번호
  sortNo?: number
}

// 재정경제부_공공기관 채용정보 조회서비스(opendata.alio.go.kr).
// 목록조회: POST /new/v1/recruit/list.do, 상세조회: POST /new/v1/recruit/detail.do
// (둘 다 파라미터는 query string, POST 전용).
// secret: ALIO_SERVICE_KEY (data.go.kr '디코딩' 인증키 — 이중 인코딩 방지 위해 raw 로 붙인다).
const ALIO_LIST = 'https://opendata.alio.go.kr/new/v1/recruit/list.do'
const ALIO_DETAIL = 'https://opendata.alio.go.kr/new/v1/recruit/detail.do'
const ALIO_HOME = 'https://job.alio.go.kr/'

// 명세(list.do)가 받는 조회 파라미터 화이트리스트. 설정에서 온 값 중 이 키만 싣는다.
// 다중선택은 쉼표로 join, 빈 값은 아예 붙이지 않는다(빈 파라미터가 resultCode=10 을 유발).
const ALIO_LIST_PARAMS = [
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
] as const

/** 설정값 → URLSearchParams. 빈 문자열·빈 배열은 제외. */
function alioListParams(query: AdapterQuery): URLSearchParams {
  const p = new URLSearchParams({ resultType: 'json' })
  const src = (query.params ?? {}) as Record<string, unknown>
  for (const k of ALIO_LIST_PARAMS) {
    const v = src[k]
    if (v == null) continue
    const s = Array.isArray(v) ? v.filter(Boolean).join(',') : String(v).trim()
    if (s) p.set(k, s)
  }
  // 명시 설정이 없을 때만 기존 기본값을 적용(하위호환).
  if (!p.has('ongoingYn')) p.set('ongoingYn', 'Y')
  if (!p.has('pageNo')) p.set('pageNo', '1')
  if (!p.has('numOfRows')) p.set('numOfRows', String(query.limit ?? 30))
  if (!p.has('recrutPbancTtl') && query.keywords?.[0])
    p.set('recrutPbancTtl', query.keywords[0])
  return p
}

/** POST 전용(GET 미지원). 일부 정부 게이트웨이가 비브라우저 요청을 406으로 막아 헤더를 명시. */
async function alioPost(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'resume-drawer/1.0 (+edge-function)',
    },
  })
  if (!res.ok) throw new Error(`ALIO ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const body = await res.json()
  // ALIO 는 성공 시 resultCode 0 또는 200 을 반환(명세 응답표). 둘 다 성공 처리.
  const rc = String(body?.resultCode)
  if (rc !== '0' && rc !== '200')
    throw new Error(`ALIO resultCode=${body?.resultCode} ${body?.resultMsg ?? ''}`.slice(0, 200))
  return body
}

function requireKey(): string {
  const key = Deno.env.get('ALIO_SERVICE_KEY')
  if (!key) throw new Error('ALIO_SERVICE_KEY 가 설정되지 않았습니다.')
  return key
}

// 직무 토큰에서 걸러낼 말 — 전형 구분·고용형태·대상자 구분이라 직무가 아니다.
const ROLE_STOP = new Set([
  '채용', '공고', '모집', '전형', '단계', '분야', '부문', '일반', '공통', '기타',
  '신입', '경력', '인턴', '체험형', '정규직', '무기계약직', '계약직', '기간제',
  '청년', '장애', '보훈', '특별', '제한', '우대', '수시', '상시', '전국',
  // 학력조건은 직무가 아니다(별도 필드 acbgCondNmLst 로도 온다).
  '대졸', '대졸수준', '고졸', '초대졸', '학사', '석사', '박사', '무관',
])

/** 전형 단계 이름(서류전형·1차면접…)은 직무가 아니다. */
const STEP_NAME = /(전형|심사|면접|시험|접수|발표|검정)$/

// 단계 제목에는 근무지·인원도 섞인다 — `발전설비(영흥)`, `사무 1명`. 직무가 아니므로 뺀다.
// ⚠️ 같은 규칙이 app/src/lib/jobRoles.ts 에도 있다(화면의 직무 칩·필터). 한쪽만 고치지 말 것.
const SIDO = new Set([
  '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종',
  '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주',
])
const PLACE_SUFFIX = /(본사|지사|지역본부|본부|사업소|사업처|센터|지점|공장|발전소)$/
const COUNT = /^\d+(명|인)$/

/**
 * 채용전형단계제목에서 직무 토큰을 뽑는다.
 * 기관들이 `보훈특별(ICT-전산)` 처럼 **괄호 안에 실제 직무**를 적는 관행을 이용한다.
 * 괄호가 없으면 제목 전체를 토막 내고, 전형 구분어(ROLE_STOP)는 버린다.
 */
function roleTokens(stepTitles: string[]): string[] {
  const out = new Set<string>()
  for (const raw of stepTitles) {
    const t = String(raw ?? '').trim()
    if (!t) continue
    const inner = [...t.matchAll(/[(（]([^)）]+)[)）]/g)].map((m) => m[1]).join(' ')
    for (const tok of (inner || t).split(/[^0-9A-Za-z가-힣]+/)) {
      const s = tok.trim()
      if (s.length < 2 || /^\d+$/.test(s) || COUNT.test(s)) continue
      if (ROLE_STOP.has(s) || STEP_NAME.test(s)) continue
      if (SIDO.has(s) || PLACE_SUFFIX.test(s)) continue
      out.add(s)
    }
  }
  return [...out].slice(0, 12)
}

function normalizeAlio(r: AlioRow, detail?: Record<string, unknown> | null): NormalizedJob {
  const steps: AlioStep[] = Array.isArray(detail?.steps) ? (detail!.steps as AlioStep[]) : []
  const jobTitles = [
    ...new Set(steps.map((s) => String(s.recrutPbancTtl ?? '').trim()).filter(Boolean)),
  ]
  return {
    source: 'alio',
    external_id: String(r.recrutPblntSn),
    title: String(r.recrutPbancTtl).trim(),
    company: r.instNm?.trim() || null,
    location_text: r.workRgnNmLst?.trim() || null,
    requirements: {
      skills: [],
      // 매칭 용어 = NCS 직무분류명 + 전형단계 제목에서 뽑은 직무.
      // **고용형태는 뺐다** — "정규직"은 요구역량이 아니라 어떤 경험카드도 덮을 수 없고,
      // 넣어두면 영구 unmet("보완 필요: 정규직")으로 남아 매칭 리포트를 어지럽힌다.
      keywords: [...new Set([...splitList(r.ncsCdNmLst), ...roleTokens(jobTitles)])],
      preferred: [r.prefCn, r.prefCondCn].map((x) => x?.trim()).filter(Boolean) as string[],
      hire_types: splitList(r.hireTypeNmLst),
    },
    // 원문 링크 필수: srcUrl 우선, 없으면 ALIO 채용 포털.
    origin_url: r.srcUrl?.trim() || ALIO_HOME,
    deadline: toDate(r.pbancEndYmd),
    // 컬럼이 not null 이라 null 대신 빈 객체를 넣는다(상세 실패도 수집은 성공시킨다).
    detail: detail ?? {},
    job_titles: jobTitles,
  }
}

/** 상세조회 1건. 실패는 호출자가 삼킨다(상세가 없어도 공고는 저장한다). */
async function fetchAlioDetail(
  key: string,
  sn: string | number,
): Promise<Record<string, unknown> | null> {
  const url =
    `${ALIO_DETAIL}?resultType=json&sn=${encodeURIComponent(String(sn))}` +
    `&serviceKey=${encodeURIComponent(key)}`
  const body = await alioPost(url)
  const r = body?.result
  return r && typeof r === 'object' ? (r as Record<string, unknown>) : null
}

/** 동시성 제한 map. 공고 수만큼 상세를 부르므로 한꺼번에 던지지 않는다. */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      for (;;) {
        const i = next++
        if (i >= items.length) return
        out[i] = await fn(items[i])
      }
    }),
  )
  return out
}

export const alioAdapter: Adapter = {
  key: 'alio',
  async fetch(query) {
    const key = requireKey()
    // serviceKey 는 '디코딩' 키(원본, +//= 포함)이므로 URL 에 정확히 한 번 인코딩한다.
    const url = `${ALIO_LIST}?${alioListParams(query)}&serviceKey=${encodeURIComponent(key)}`
    const body = await alioPost(url)

    const rows: AlioRow[] = Array.isArray(body?.result) ? (body.result as AlioRow[]) : []
    const valid = rows.filter((r) => r.recrutPblntSn != null && r.recrutPbancTtl)

    // 상세조회는 공고당 1콜이다. 목록조회는 files·steps 를 빈 배열로만 주기 때문에
    // 채용전형단계(=직무)·첨부파일·지원자격은 여기서만 얻을 수 있다.
    if (query.withDetail === false) return valid.map((r) => normalizeAlio(r))

    const details = await mapLimit(valid, 5, async (r) => {
      try {
        return await fetchAlioDetail(key, r.recrutPblntSn!)
      } catch {
        // 상세 1건이 실패해도 그 공고를 버리지 않는다(목록 정보만으로 저장).
        return null
      }
    })
    return valid.map((r, i) => normalizeAlio(r, details[i]))
  },

  // 저장하지 않고 원본 응답만 확인한다. 목록 1건 + 그 공고의 상세를 그대로 돌려준다.
  async preview(query) {
    const key = requireKey()
    const listParams = alioListParams(query)
    listParams.set('numOfRows', '1') // 미리보기는 1건이면 충분
    const listUrl = `${ALIO_LIST}?${listParams}&serviceKey=${encodeURIComponent(key)}`
    const body = await alioPost(listUrl)

    const rows = Array.isArray(body?.result) ? (body.result as AlioRow[]) : []
    const row = rows[0] ?? null
    const masked = (u: string) => u.replace(/serviceKey=[^&]*/, 'serviceKey=***')

    if (!row?.recrutPblntSn) {
      return {
        requestUrl: masked(listUrl),
        totalCount: typeof body?.totalCount === 'number' ? body.totalCount : null,
        listRow: null,
        detail: null,
        detailRequestUrl: null,
        normalized: null,
      }
    }

    // 상세조회: sn = 채용공시일련번호. 목록 응답에서 files/steps 는 빈 배열이고
    // 상세조회로만 채워진다(명세 ListRecuitVO 주석).
    const detailUrl =
      `${ALIO_DETAIL}?resultType=json&sn=${encodeURIComponent(String(row.recrutPblntSn))}` +
      `&serviceKey=${encodeURIComponent(key)}`
    let detail: Record<string, unknown> | null = null
    let detailError: string | null = null
    try {
      const d = await alioPost(detailUrl)
      const r = d?.result
      detail = r && typeof r === 'object' ? (r as Record<string, unknown>) : null
    } catch (e) {
      detailError = String(e).slice(0, 200)
    }

    return {
      requestUrl: masked(listUrl),
      totalCount: typeof body?.totalCount === 'number' ? body.totalCount : null,
      listRow: row,
      detail: detail ?? (detailError ? { _error: detailError } : null),
      detailRequestUrl: masked(detailUrl),
      // 상세를 함께 넘겨 **실제 저장될 형태**를 그대로 보여준다
      // (직무 토큰이 keywords 에 들어간 결과까지 미리보기에서 확인된다).
      normalized: row.recrutPbancTtl ? normalizeAlio(row, detail) : null,
    }
  },
}

export const ADAPTERS: Record<string, Adapter> = {
  [alioAdapter.key]: alioAdapter,
}
