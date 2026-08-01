import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createApplication,
  deleteApplication,
  deleteQuestion,
  listApplications,
  listDraftDocs,
  listQuestions,
  saveMatchReport,
  upsertQuestion,
  type QuestionInput,
} from '@/api/applications'
import { useAuth } from '@/auth/AuthProvider'
import type { MatchReport } from '@/types/domain'

export function useApplications() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['applications', session?.user.id],
    queryFn: listApplications,
    enabled: !!session,
  })
}

export function useCreateApplication() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (jobId: string) => createApplication(user!.id, jobId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['applications'] }),
  })
}

export function useSaveMatchReport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, report }: { id: string; report: MatchReport }) =>
      saveMatchReport(id, report),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['applications'] }),
  })
}

export function useDeleteApplication() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteApplication(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['applications'] }),
  })
}

export function useQuestions(applicationId: string | null) {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['questions', applicationId],
    queryFn: () => listQuestions(applicationId!),
    enabled: !!session && !!applicationId,
  })
}

/** 홈 "작성 중 문서" — 내 자소서 문항 전체(지원 무관). */
export function useDraftDocs() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['draft-docs', session?.user.id],
    queryFn: listDraftDocs,
    enabled: !!session,
  })
}

export function useUpsertQuestion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: QuestionInput) => upsertQuestion(input),
    onSuccess: (row) => qc.invalidateQueries({ queryKey: ['questions', row.application_id] }),
  })
}

export function useDeleteQuestion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string; applicationId: string }) => deleteQuestion(id),
    onSuccess: (_r, vars) =>
      qc.invalidateQueries({ queryKey: ['questions', vars.applicationId] }),
  })
}
