import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createMemo, deleteMemo, listJobMemos, listMemos } from '@/api/memos'
import { useAuth } from '@/auth/AuthProvider'

export function useMemos() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['memos', session?.user.id],
    queryFn: listMemos,
    enabled: !!session,
  })
}

/** 공고 상세의 메모 목록. */
export function useJobMemos(jobId: string | null) {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['memos', 'job', jobId],
    queryFn: () => listJobMemos(jobId!),
    enabled: !!session && !!jobId,
  })
}

export function useCreateMemo() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (m: {
      title: string
      body: string
      color: string
      job_id?: string | null
      due_date?: string | null
    }) => createMemo({ ...m, user_id: user!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['memos'] }),
  })
}

export function useDeleteMemo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteMemo(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['memos'] }),
  })
}
