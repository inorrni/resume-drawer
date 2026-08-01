// 채용전형단계제목 → 직무 토큰.
//
// ⚠️ 같은 규칙이 `supabase/functions/collect-jobs/adapters.ts` 의 `roleTokens` 에도 있다.
//    거기서는 **매칭 용어**(requirements.keywords)를 만들고, 여기서는 **목록의 직무 칩·필터**를
//    만든다. 원본(job_titles)은 하나이므로 규칙이 갈라지면 화면과 매칭이 서로 다른 직무를
//    가리키게 된다 — 한쪽을 고치면 다른 쪽도 고칠 것.
//
// 왜 DB 가 아니라 여기서 계산하는가: 기관마다 표기가 제각각이라 규칙이 계속 바뀐다.
// DB 에 굳혀두면 규칙을 손볼 때마다 전체 재수집이 필요해진다(원본만 저장하는 이유).

const ROLE_STOP = new Set([
  '채용', '공고', '모집', '전형', '단계', '분야', '부문', '일반', '공통', '기타',
  '신입', '경력', '인턴', '체험형', '정규직', '무기계약직', '계약직', '기간제',
  '청년', '장애', '보훈', '특별', '제한', '우대', '수시', '상시', '전국',
  '대졸', '대졸수준', '고졸', '초대졸', '학사', '석사', '박사', '무관',
])

/** 전형 단계 이름(서류전형·1차면접…)은 직무가 아니다. */
const STEP_NAME = /(전형|심사|면접|시험|접수|발표|검정)$/

// 단계 제목에는 근무지·인원도 함께 적힌다 — `발전설비(영흥)`, `사무 1명`.
// 시·도명과 사업장 접미사, 인원 표기는 직무가 아니므로 뺀다.
// (시·군·구 전체 목록까지는 두지 않는다. 남는 지명은 필터 목록에 보이지만
//  사용자가 고르지 않으면 그만이고, 근무지 구분으로 유용한 경우도 있다.)
const SIDO = new Set([
  '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종',
  '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주',
])
const PLACE_SUFFIX = /(본사|지사|지역본부|본부|사업소|사업처|센터|지점|공장|발전소)$/
const COUNT = /^\d+(명|인)$/

/**
 * 기관들이 `보훈특별(ICT-전산)` 처럼 **괄호 안에 실제 직무**를 적는 관행을 이용한다.
 * 괄호가 없으면 제목 전체를 토막 내고, 전형 구분어는 버린다.
 */
export function roleTokens(jobTitles: string[] | null | undefined): string[] {
  const out = new Set<string>()
  for (const raw of jobTitles ?? []) {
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
