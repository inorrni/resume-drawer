import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { analyzeTraits, getMyProfile, updateMyProfile } from '@/api/profiles'
import {
  addResumeVersion,
  listResumeVersions,
  type ResumeBumpKind,
} from '@/api/resumeVersions'
import { saveTraitRevision } from '@/api/traits'
import type { ResumeSections } from '@/types/domain'
import { useAuth } from '@/auth/AuthProvider'

// TanStack Query 훅 패턴(대표 예시). 로그인 세션이 있을 때만 조회.
// 스키마 생성 후 뷰에서 목업 import 대신 이런 훅을 소비하도록 교체한다.
export function useProfile() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['profile', session?.user.id],
    queryFn: getMyProfile,
    enabled: !!session,
  })
}

/** 이력서 본문 저장(내 기본 이력서 한 장). */
export function useSaveResume() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (md: string) =>
      updateMyProfile(user!.id, { resume_md: md, resume_updated_at: new Date().toISOString() }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  })
}

/** 승인 카드 근거로 성향 재분석(EF analyze-traits). */
export function useAnalyzeTraits() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: analyzeTraits,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  })
}

/** 이력서 섹션(내용·토글·순서) 저장. */
export function useSaveResumeSections() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (sections: ResumeSections) =>
      updateMyProfile(user!.id, {
        resume_sections: sections,
        resume_updated_at: new Date().toISOString(),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  })
}

/**
 * 슬라이더로 고친 성향 값 저장("내가 승인한 나", US3). AI 원값은 trait_meta.ai_values 에 남는다.
 * 저장할 때마다 **minor 버전이 +1** 된다(v3 → v3.1) — 2026-07-29.
 */
export function useSaveTraitScores() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (scores: Record<string, number>) => saveTraitRevision(user!.id, scores),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  })
}

/** 이력서 버전 목록. */
export function useResumeVersions() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['resume-versions', session?.user.id],
    queryFn: listResumeVersions,
    enabled: !!session,
  })
}

/**
 * 저장할 때 버전 한 벌을 적립한다.
 * `kind` 는 섹션 구성이 바뀌었으면 'major'(v3), 아니면 'minor'(v2.1) — 2026-07-29.
 */
export function useAddResumeVersion() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: ({
      sections,
      kind,
      note,
    }: {
      sections: ResumeSections
      kind?: ResumeBumpKind
      note?: string
    }) => addResumeVersion(user!.id, sections, kind, note),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['resume-versions'] }),
  })
}
