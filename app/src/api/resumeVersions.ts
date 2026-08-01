import { supabase } from '@/lib/supabase'
import type { ResumeSections } from '@/types/domain'

// 이력서 버전 이력 (rd_resume_versions). 저장할 때마다 스냅샷을 적립하고 되돌린다.

export interface ResumeVersion {
  id: string
  user_id: string
  version: number
  /** minor. 섹션 이동·내용 편집으로 올라간다(v3 → v3.1) — 2026-07-29. */
  revision: number
  sections: ResumeSections
  note: string | null
  created_at: string
}

/** 버전 표기 — v3.1. 성향 분석(`versionLabel`)과 같은 형태. */
export const resumeVersionLabel = (v: { version: number; revision?: number }): string =>
  `v${v.version}.${v.revision ?? 0}`

/** 무엇이 바뀌어서 저장하는가 — 섹션 구성 추가/제거는 major, 나머지는 minor. */
export type ResumeBumpKind = 'major' | 'minor'

export async function listResumeVersions(): Promise<ResumeVersion[]> {
  const { data, error } = await supabase
    .from('rd_resume_versions')
    .select('*')
    .order('version', { ascending: false })
    .order('revision', { ascending: false })
    .limit(20)
  if (error) throw error
  return (data ?? []) as ResumeVersion[]
}

/**
 * 새 버전 적립.
 *
 * 번호 규칙(2026-07-29): 섹션 **구성**(추가/제거)이 바뀌었으면 `major` — 정수부 +1, 소수부 0.
 * 섹션 이동이나 기존 내용 편집이면 `minor` — 정수부 유지, 소수부 +1.
 * 첫 저장은 무조건 v1.0 이다.
 *
 * 경합(같은 사용자가 두 탭에서 동시에 저장)은 `unique(user_id, version, revision)` 이 막는다 —
 * 그 경우 23505 가 올라오므로 한 번 다시 시도한다.
 */
export async function addResumeVersion(
  userId: string,
  sections: ResumeSections,
  kind: ResumeBumpKind = 'minor',
  note?: string,
): Promise<ResumeVersion> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data: last } = await supabase
      .from('rd_resume_versions')
      .select('version, revision')
      .order('version', { ascending: false })
      .order('revision', { ascending: false })
      .limit(1)
      .maybeSingle()

    const next = !last
      ? { version: 1, revision: 0 }
      : kind === 'major'
        ? { version: last.version + 1, revision: 0 }
        : { version: last.version, revision: (last.revision ?? 0) + 1 }

    const { data, error } = await supabase
      .from('rd_resume_versions')
      .insert({ user_id: userId, ...next, sections, note: note ?? null })
      .select('*')
      .single()

    if (!error) return data as ResumeVersion
    if (error.code !== '23505' || attempt === 1) throw error
  }
  throw new Error('버전 번호를 정하지 못했습니다. 다시 시도해 주세요.')
}
