import type { Card, Job } from '@/types/domain'
import { roleTokens } from '@/lib/jobRoles'

// 공고 ↔ 승인 카드 커버리지 점수 (클라이언트 계산).
//
// ⚠️ 정의는 서버 RPC `rd_match_cards` 와 **같아야 한다** — 공고 목록에서 본 점수와
//    매칭 화면에서 본 점수가 다르면 둘 다 못 믿게 된다. 규칙:
//      · 정규화: 소문자 + 공백·구두점 제거          (SQL: rd_norm_term)
//      · 일치  : 완전일치 또는 3자 이상일 때 부분포함 (SQL: rd_term_match)
//      · 점수  : 덮은 요구용어 수 / 전체 요구용어 수
//      · 요구용어: requirements.skills + keywords + 전형단계 직무 토큰
//        (고용형태·우대사항은 제외 — 요구역량이 아니라서 어떤 카드도 덮을 수 없다)
//
// 목록 전체를 매기는 용도라 EF 를 부르지 않는다(공고 수만큼 왕복하면 화면이 멈춘다).
// **근거를 댈 수 없는 추정치는 만들지 않는다** — 승인 카드가 없으면 점수도 없다(null).

const norm = (t: string) => t.toLowerCase().replace(/[\s_./(),·-]+/g, '')

function termMatch(a: string, b: string): boolean {
  if (!a || !b) return false
  if (a === b) return true
  if (a.length >= 3 && b.includes(a)) return true
  if (b.length >= 3 && a.includes(b)) return true
  return false
}

/** 공고의 요구용어(원본 표기). 같은 정규형은 짧은 표기를 대표로 남긴다. */
export function jobTerms(job: Job): string[] {
  const req = job.requirements ?? {}
  const pick = (k: 'skills' | 'keywords'): string[] => {
    const v = req[k]
    return Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as string[]) : []
  }
  const raw = [...pick('skills'), ...pick('keywords'), ...roleTokens(job.job_titles)]
  const byNorm = new Map<string, string>()
  for (const t of raw) {
    const term = t.trim()
    const n = norm(term)
    if (n.length < 2) continue
    const cur = byNorm.get(n)
    if (!cur || term.length < cur.length) byNorm.set(n, term)
  }
  return [...byNorm.values()]
}

export interface JobScore {
  /** 0~1. 승인 카드가 없거나 요구용어가 없으면 null(= 점수를 만들 수 없음). */
  score: number | null
  /** 승인 카드가 덮은 요구용어(원본 표기) */
  covered: string[]
  /** 아무 카드도 덮지 못한 요구용어 */
  unmet: string[]
  terms: string[]
}

/** 승인 카드 묶음이 이 공고의 요구를 얼마나 덮는지. */
export function scoreJob(job: Job, approvedCards: Card[]): JobScore {
  const terms = jobTerms(job)
  if (terms.length === 0 || approvedCards.length === 0) {
    return { score: null, covered: [], unmet: terms, terms }
  }

  const cardTerms = approvedCards.flatMap((c) =>
    [...c.skill_tags, ...c.competency_tags].map(norm).filter((n) => n.length >= 2),
  )

  const covered: string[] = []
  const unmet: string[] = []
  for (const t of terms) {
    const n = norm(t)
    if (cardTerms.some((ct) => termMatch(n, ct))) covered.push(t)
    else unmet.push(t)
  }
  return { score: covered.length / terms.length, covered, unmet, terms }
}

/** 화면 표기용 구간. 매칭 분포 도넛이 쓴다. */
export type ScoreBand = 'high' | 'mid' | 'low' | 'none'
export function bandOf(score: number | null): ScoreBand {
  if (score === null) return 'none'
  if (score >= 0.7) return 'high'
  if (score >= 0.4) return 'mid'
  return 'low'
}

export const BANDS: { key: ScoreBand; label: string; color: string }[] = [
  { key: 'high', label: '높음 (70% 이상)', color: '#3a5a40' },
  { key: 'mid', label: '보통 (40~70%)', color: '#7d9b76' },
  { key: 'low', label: '낮음 (40% 미만)', color: '#cdae7d' },
  { key: 'none', label: '점수 없음', color: '#d3cfc2' },
]
