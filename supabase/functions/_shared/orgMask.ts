// 자소서 본문에서 **조직 고유명칭**을 그 조직의 성격으로 바꾼다.
//
// 왜 필요한가(2026-07-29 실제 출력에서 드러난 것):
//   `coverletterItems.ts` 의 `narrativeRules()` 에 "조직 이름은 본문에 쓰지 않는다" 규칙이
//   분명히 있는데도, 생성된 초안 문단이 `"○○교통정보센터 페이지 고도화 과정에서…"` 로 시작했다.
//   **프롬프트는 요청이고 보증이 아니다** — 그래서 출력에서 한 겹 더 건다.
//   같은 원칙으로 `star_a` 배열 반환을 `asText()` 로 바로잡은 전례가 있다.
//
// 원칙
//   · **지우지 않고 일반화한다.** 평가 대상은 조직이 아니라 본인의 업무이므로,
//     이름 자리에는 그 현장의 성격이 남아야 한다("지자체 교통정보센터 현장").
//   · **지원 대상 기업은 건드리지 않는다.** 그 회사에 내는 글이라 이름을 써야 맞다(allow).
//   · **오탐이 나느니 놓치는 쪽**을 고른다. 업무 서술을 망가뜨리면 카드 근거가 무의미해진다.
//     그래서 `공사`(전기공사·배관공사 같은 일반 명사와 충돌)는 규칙에서 뺐다.
//   · 바꾼 내역을 세어 호출자에게 돌려준다 — 조용히 고치지 않는다(EF1·EF6 의 note 관례).

export interface OrgMaskHit {
  from: string
  to: string
}

export interface OrgMaskResult {
  text: string
  hits: OrgMaskHit[]
}

/**
 * 현장 지명 사전(2026-08-02 지시 "지명 일반화").
 *
 * `세종청주` 처럼 지명만 남으면 어느 현장이었는지 그대로 드러난다. 그런데 지명은
 * 패턴으로 알아볼 수 없어(`○○시` 도 아닌 맨 이름) **사전으로** 잡는 수밖에 없다.
 * 오탐이 나느니 놓치는 쪽을 골라 **광역시·도 + 볼트에서 실제로 나온 지명**만 넣는다.
 * 새 현장이 생기면 여기에 한 줄 덧붙이면 된다.
 *
 * `경기` 는 "경기 침체"처럼 일반 명사와 겹쳐 **`경기도` 꼴만** 넣는다.
 */
const PLACES = [
  '서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종',
  '경기도', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주',
  // 볼트에서 관측된 현장 지명
  '청주', '부천',
]

/**
 * 지명 한 덩어리. `세종청주`·`세종 청주 시` 처럼 이어진 지명은 **하나로** 바꾼다
 * (하나씩 바꾸면 `지자체 지자체` 가 된다).
 *
 * 앞뒤 `(?<![가-힣])`·`(?![가-힣])` 가 오탐을 막는 핵심이다 —
 * 이게 없으면 `부산물`·`광대구조` 처럼 지명을 품은 일반 낱말이 잘려 나간다.
 */
const PLACE = `(?:${PLACES.join('|')})(?:특별자치시|특별자치도|특별시|광역시|시|군|도)?`
const PLACE_RUN = `(?<![가-힣])${PLACE}(?:\\s*${PLACE})*(?![가-힣])`

/** 앞자리(지명·고유명)까지 통째로 잡아 성격만 남긴다. */
const RULES: { re: RegExp; to: string }[] = [
  // 법인 표기 — `(주)에이테크` · `주식회사 에이테크` · `(유)…`
  { re: /\(\s*[주유재사]\s*\)\s*[가-힣A-Za-z0-9]{2,20}/g, to: '재직 중이던 회사' },
  { re: /주식회사\s*[가-힣A-Za-z0-9]{2,20}/g, to: '재직 중이던 회사' },
  { re: /[가-힣A-Za-z0-9]{2,20}\s*\(\s*주\s*\)/g, to: '재직 중이던 회사' },
  // 지명이 붙은 기관 — 관측된 실패 사례가 여기다
  { re: /[가-힣]{2,6}교통정보센터/g, to: '지자체 교통정보센터' },
  { re: /[가-힣]{2,6}관제센터/g, to: '관제 센터' },
  { re: /[가-힣]{2,6}정보센터/g, to: '정보센터' },
  { re: /[가-힣]{2,6}(?:시청|군청|구청|도청|교육청)/g, to: '지자체 기관' },
  { re: /[가-힣]{2,8}(?:공단|재단|진흥원|연구원|공제회)/g, to: '공공기관' },
  // 실증현장 코드명 — `세종청주amx` 처럼 지명 + 시스템 약칭으로 붙어 다닌다(2026-08-02 지시).
  // 앞의 지명까지 통째로 먹어 현장이 어디인지 남지 않게 한다.
  // ⚠️ COMBINED 는 `source` 만 모아 `g` 로 다시 만든다 — `/i` 는 전달되지 않으므로
  //    대소문자를 문자클래스로 직접 쓴다(`AMX`·`Amx` 도 잡힌다).
  { re: /[가-힣]{0,8}\s*\b[Aa][Mm][Xx]\b/g, to: '자율주행 관제 시스템' },
  // 맨 지명 — **반드시 맨 뒤**에 둔다. 앞에 두면 `청주교통정보센터`·`세종청주amx` 의
  // 지명 부분만 먼저 먹혀 `지자체교통정보센터`·`지자체자율주행 관제 시스템` 이 된다.
  { re: new RegExp(PLACE_RUN, 'g'), to: '지자체' },
]

// 규칙을 하나씩 돌리면 **앞 규칙이 만든 결과를 뒤 규칙이 또 잡는다**
// (`○○교통정보센터` → `지자체 교통정보센터` → `지자체 정보센터`).
// 그래서 전부 묶어 한 번만 훑는다 — 한 자리는 한 규칙에만 소비된다. 배열 순서가 곧 우선순위다.
const COMBINED = new RegExp(RULES.map((r) => `(${r.re.source})`).join('|'), 'g')

// 자리표시자 sentinel. NUL(\0) 을 쓰면 git 이 파일을 binary 로 취급해 diff·grep 이
// 망가지므로, 일반 텍스트에 나올 수 없는 사유 영역(Private Use Area) 문자를 쓴다.
const SENTINEL = '\uE000'
const PLACEHOLDER = (i: number) => `${SENTINEL}ALLOW${i}${SENTINEL}`

/** \uC815\uADDC\uC2DD \uBA54\uD0C0\uBB38\uC790\uB97C \uAC00\uC9C4 \uD68C\uC0AC\uBA85(`A&B (\uC8FC)`\u00B7`C+`)\uB3C4 \uC774\uB984 \uADF8\uB300\uB85C \uCC3E\uB3C4\uB85D. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * \uD5C8\uC6A9\uC5B4\uC5D0 **\uBD99\uC5B4 \uC788\uB294 \uBC95\uC778 \uD45C\uAE30**\uAE4C\uC9C0 \uD568\uAED8 \uBE7C\uB454\uB2E4(2026-08-02 \uC218\uC815).
 *
 * \uC65C: \uC774\uB984\uB9CC \uC790\uB9AC\uD45C\uC2DC\uC790\uB85C \uBC14\uAFB8\uBA74 `(\uC8FC)` \uAC00 \uBCF8\uBB38\uC5D0 \uD640\uB85C \uB0A8\uACE0, \uB4A4\uC774\uC5B4 \uB3C4\uB294
 * `[\uAC00-\uD7A3]{2,20}\s*\(\uC8FC\)` \uADDC\uCE59\uC774 **\uADF8 \uC55E\uC758 \uC5C9\uB6B1\uD55C \uB0B1\uB9D0\uC744 \uD68C\uC0AC\uBA85\uC73C\uB85C \uC7A1\uC544\uBA39\uC5C8\uB2E4.**
 *   `\u2026 \uAD6C\uAC04\uC5D0\uC11C (\uC8FC)\uD14C\uD06C\uD50C\uB85C\uC6B0 \uC18C\uC18D\uC73C\uB85C` (allow: \uD14C\uD06C\uD50C\uB85C\uC6B0)
 *     \u2192 `\u2026 \uC7AC\uC9C1 \uC911\uC774\uB358 \uD68C\uC0AC\uD14C\uD06C\uD50C\uB85C\uC6B0 \uC18C\uC18D\uC73C\uB85C`   \u2190 \uBB38\uC7A5\uC774 \uAE68\uC9C4\uB2E4
 * \uC9C0\uC6D0 \uB300\uC0C1 \uAE30\uC5C5\uC740 \uC774\uB984\uC744 \uC368\uC57C \uB9DE\uC73C\uBBC0\uB85C `(\uC8FC)\uD14C\uD06C\uD50C\uB85C\uC6B0` \uD1B5\uC9F8\uB85C \uC9C0\uCF1C \uB454\uB2E4.
 */
const ENTITY_BEFORE = String.raw`(?:\(\s*[\uC8FC\uC720\uC7AC\uC0AC]\s*\)\s*|\uC8FC\uC2DD\uD68C\uC0AC\s*)?`
const ENTITY_AFTER = String.raw`(?:\s*\(\s*[\uC8FC\uC720\uC7AC\uC0AC]\s*\))?`

/**
 * @param text  초안 본문
 * @param allow 그대로 두어야 하는 이름(지원 대상 기업 등). 빈 값·짧은 값은 무시한다.
 */
export function maskOrgNames(text: string, allow: string[] = []): OrgMaskResult {
  if (!text) return { text, hits: [] }

  // 1) 허용어를 먼저 자리표시자로 빼둔다 — 규칙이 지원 기업 이름을 건드리지 못하게.
  const keep = [...new Set(allow.map((a) => a?.trim()).filter((a): a is string => !!a && a.length >= 2))]
    // 긴 이름부터 빼야 부분 일치로 잘리지 않는다.
    .sort((a, b) => b.length - a.length)

  // 원본 — 이름만 빼내던 코드. `(주)` 가 홀로 남아 앞 낱말이 먹히는 문제가 있었다
  // (위 ENTITY_BEFORE 주석 참조). 되살릴 때는 `kept` 대신 `keep` 으로 복원한다.
  //   let out = text
  //   keep.forEach((name, i) => {
  //     out = out.split(name).join(PLACEHOLDER(i))
  //   })
  //
  // 지금은 이름에 붙은 법인 표기까지 함께 뺀다. 자리표시자를 되돌릴 때 **실제로 빼낸
  // 문자열**을 그대로 넣어야 하므로(`(주)테크플로우` ≠ `테크플로우`) 매치본을 따로 모은다.
  const kept: string[] = []
  let out = text
  for (const name of keep) {
    const re = new RegExp(`${ENTITY_BEFORE}${escapeRe(name)}${ENTITY_AFTER}`, 'g')
    out = out.replace(re, (m) => PLACEHOLDER(kept.push(m) - 1))
  }

  // 2) 규칙 적용 — 한 번만 훑는다(위 COMBINED 주석 참조)
  const hits: OrgMaskHit[] = []
  out = out.replace(COMBINED, (m, ...groups) => {
    // 매치된 그룹의 위치 = RULES 인덱스. 앞쪽 규칙이 먼저 잡는다.
    const idx = groups.slice(0, RULES.length).findIndex((g) => g !== undefined)
    const to = RULES[idx >= 0 ? idx : 0].to
    hits.push({ from: m, to })
    return to
  })

  // 3) 허용어 복원 — 빼낼 때 실제로 집어간 문자열(법인 표기 포함)을 그대로 되돌린다.
  // 원본: keep.forEach((name, i) => { out = out.split(PLACEHOLDER(i)).join(name) })
  kept.forEach((original, i) => {
    out = out.split(PLACEHOLDER(i)).join(original)
  })

  return { text: out, hits }
}
