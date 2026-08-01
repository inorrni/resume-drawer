// P3 신호 추출 — 전부 정규식. LLM 호출 0회.
// "어떤 파일이 트러블슈팅인지 / 무슨 기술인지 / 수치가 있는지"를 여기서 결정하고,
// Solar에게는 이 결정을 맡기지 않는다(환각 표면적 축소).
import { COLLAB_VERBS, NOISE_PATTERNS, TECH_TERMS } from './dict.ts'
import type { ParsedDoc } from './parse.ts'

export interface DocSignals {
  /** 발견된 에러 마커 원문(중복 제거, 최대 8개) */
  errorMarkers: string[]
  /** 해결·결론 마커 존재 */
  hasSolution: boolean
  /** 수치·규모 후보 문구 */
  metricCandidates: string[]
  /** 기술 태그 */
  techTags: string[]
  /** 협업 신호 수(협업 동사 등장 + 참석자) */
  collabScore: number
  /** 1인칭 작업 서술로 보이는 줄 수 */
  actionLines: number
  /** LLM 입력에서 뺀 잡음 비율 0~1 */
  noiseRatio: number
  /** 잡음을 뺀 본문(에러 줄은 코드블록 안에서도 살린다) */
  clean: string
}

const ERROR_RES: RegExp[] = [
  // `# 에러발생`뿐 아니라 `### 에러`·`## 오류` 같은 짧은 제목도 잡는다(실볼트 우세 형태).
  /^#{1,6}\s*(?:에러|오류|이슈|트러블)[^\n]{0,40}$/gm,
  /오류ㅣ[^\n]{0,80}/g,
  /ORA-\d{5}[^\n]{0,80}/g,
  /SQL Error \[\d+\][^\n]{0,80}/g,
  /Uncaught [^\n]{0,80}/g,
  // 앞에 클래스명이 붙은 예외만. 코드의 `catch (Exception e)` 오검출을 막는다.
  /\b(?:[A-Z][A-Za-z]*\.)*[A-Z][A-Za-z]+Exception\b[^\n]{0,60}/g,
  /\bENOENT\b[^\n]{0,60}/g,
  /Error occurred[^\n]{0,60}/g,
  /error TS\d+[^\n]{0,60}/g,
]

// 해결 신호. 트러블슈팅 판정은 "에러 마커 AND 해결 신호"이므로 다소 넓게 잡아도 안전하다.
const SOLVE_RE =
  /^#{1,6}\s*(?:해결|결론|완료|성공)|해결ㅣ|^\s*[-*>]?\s*(?:결론|원인)\s*[:ㅣ]|完|(?:해결|완료)\s*$/m

// 앞에 `%`나 문자가 붙은 경우는 제외 — 퍼센트 인코딩된 파일 경로(`%EC%86%8C`)에서
// `86%` 같은 가짜 수치가 대량으로 잡혔다.
const METRIC_RE =
  /(?<![%\w])\d[\d,.]*\s*(?:건|개|종|명|개월|화면|페이지|테이블|컬럼|초|분|시간|일|주|년|%|배|만|천)/g

/** 개조식 한국어 업무로그의 "내가 한 일" 줄. */
const ACTION_RE =
  /(했음|하였음|했다|함$|완료|적용|수정|구현|생성|추가|변경|해결|확인함|작성|배포|반영|테스트|분석|정리)/

const FENCE = /^\s*```/

/** 코드펜스에서 남길 머리 부분 — 함수명·API 경로·테이블명 같은 기술 앵커만 건진다. */
const FENCE_HEAD_LINES = 3
const FENCE_HEAD_CHARS = 200

/**
 * 코드·SQL 덤프를 걷어내되 (a) 그 안의 에러 줄과 (b) 각 블록의 머리 몇 줄은 남긴다.
 * 이 볼트의 업무로그는 산문이 얇고 실체가 코드에 있어서, 전량 제거하면
 * "무엇을 만들었는지"가 사라진다(13개 문서가 합쳐 1.6천자로 쪼그라들었다).
 */
function cleanBody(body: string): { clean: string; noiseRatio: number } {
  const lines = body.split('\n')
  const kept: string[] = []
  let noiseChars = 0
  let inFence = false
  let headLines = 0
  let headChars = 0

  const isErrorLine = (l: string) => ERROR_RES.some((re) => new RegExp(re.source, 'm').test(l))

  for (const line of lines) {
    if (FENCE.test(line)) {
      inFence = !inFence
      headLines = 0
      headChars = 0
      noiseChars += line.length
      continue
    }
    if (inFence) {
      if (isErrorLine(line)) {
        kept.push(line.trim())
      } else if (headLines < FENCE_HEAD_LINES && headChars < FENCE_HEAD_CHARS && line.trim()) {
        kept.push(line.trim().slice(0, FENCE_HEAD_CHARS))
        headLines++
        headChars += line.length
      } else {
        noiseChars += line.length
      }
      continue
    }
    if (NOISE_PATTERNS.some((re) => re.test(line))) {
      noiseChars += line.length
      continue
    }
    kept.push(line)
  }

  const total = body.length || 1
  return { clean: kept.join('\n').replace(/\n{3,}/g, '\n\n').trim(), noiseRatio: noiseChars / total }
}

export function extractSignals(doc: ParsedDoc): DocSignals {
  const body = doc.body
  const { clean, noiseRatio } = cleanBody(body)

  const errorMarkers: string[] = []
  for (const re of ERROR_RES) {
    for (const m of body.matchAll(re)) {
      const s = m[0].trim().replace(/\s+/g, ' ')
      if (s && !errorMarkers.includes(s)) errorMarkers.push(s)
      if (errorMarkers.length >= 8) break
    }
  }

  // 대량 작업 규모. 정량 성과가 희소한 자료에서 R을 살리는 가장 좋은 근거이므로
  // 본문(코드 포함) 전체에서 세고, 후보 목록 **맨 앞**에 둔다(뒤에서 잘리지 않게).
  const scale: string[] = []
  const insertCount = (body.match(/INSERT\s+INTO/gi) ?? []).length
  const createCount = (body.match(/CREATE\s+TABLE/gi) ?? []).length
  if (insertCount >= 10) scale.push(`INSERT 문 ${insertCount}건`)
  if (createCount >= 3) scale.push(`CREATE TABLE ${createCount}건`)

  // 그 외 수치는 정제본에서만 뽑는다 — 잡음(경로·복붙)에서 나온 값을 카드 근거로
  // 쓰면 안 되고, 애초에 LLM에 보내지도 않는 텍스트다.
  const metricCandidates = [
    ...new Set([...scale, ...[...clean.matchAll(METRIC_RE)].map((m) => m[0].trim())]),
  ].slice(0, 12)

  const techTags = [
    ...new Set([
      ...doc.keywords,
      ...Object.entries(TECH_TERMS)
        .filter(([term]) => clean.includes(term))
        .map(([, tag]) => tag),
    ]),
  ]

  const catCollab = /회의|인수인계|출장|외근|교육|메일/.test(doc.category ?? '') ? 2 : 0
  const collabScore =
    catCollab +
    doc.attendees.length +
    COLLAB_VERBS.filter((v) => body.includes(v)).length

  const actionLines = clean
    .split('\n')
    .filter((l) => l.trim().length > 6 && ACTION_RE.test(l)).length

  return {
    errorMarkers,
    hasSolution: SOLVE_RE.test(body),
    metricCandidates,
    techTags,
    collabScore,
    actionLines,
    noiseRatio,
    clean,
  }
}
