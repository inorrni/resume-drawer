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
]

// 규칙을 하나씩 돌리면 **앞 규칙이 만든 결과를 뒤 규칙이 또 잡는다**
// (`○○교통정보센터` → `지자체 교통정보센터` → `지자체 정보센터`).
// 그래서 전부 묶어 한 번만 훑는다 — 한 자리는 한 규칙에만 소비된다. 배열 순서가 곧 우선순위다.
const COMBINED = new RegExp(RULES.map((r) => `(${r.re.source})`).join('|'), 'g')

// 자리표시자 sentinel. NUL(\0) 을 쓰면 git 이 파일을 binary 로 취급해 diff·grep 이
// 망가지므로, 일반 텍스트에 나올 수 없는 사유 영역(Private Use Area) 문자를 쓴다.
const SENTINEL = '\uE000'
const PLACEHOLDER = (i: number) => `${SENTINEL}ALLOW${i}${SENTINEL}`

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
  let out = text
  keep.forEach((name, i) => {
    out = out.split(name).join(PLACEHOLDER(i))
  })

  // 2) 규칙 적용 — 한 번만 훑는다(위 COMBINED 주석 참조)
  const hits: OrgMaskHit[] = []
  out = out.replace(COMBINED, (m, ...groups) => {
    // 매치된 그룹의 위치 = RULES 인덱스. 앞쪽 규칙이 먼저 잡는다.
    const idx = groups.slice(0, RULES.length).findIndex((g) => g !== undefined)
    const to = RULES[idx >= 0 ? idx : 0].to
    hits.push({ from: m, to })
    return to
  })

  // 3) 허용어 복원
  keep.forEach((name, i) => {
    out = out.split(PLACEHOLDER(i)).join(name)
  })

  return { text: out, hits }
}
