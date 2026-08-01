import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createJob, deleteJob, listJobs, seedJobs, upsertJob, type NewJob } from '@/api/jobs'
import { seedJobs as seedRows } from '@/data/jobsSeed'
import { useAuth } from '@/auth/AuthProvider'

export function useJobs() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['jobs', session?.user.id],
    queryFn: listJobs,
    enabled: !!session,
  })
}

export function useCreateJob() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (input: Omit<NewJob, 'user_id'>) =>
      createJob({ ...input, user_id: user!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
  })
}

/** 캡처로 추가한 공고 저장 — 같은 공고를 다시 올리면 행을 늘리지 않고 갱신한다. */
export function useUpsertJob() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (input: Omit<NewJob, 'user_id'>) =>
      upsertJob({ ...input, user_id: user!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
  })
}

export function useDeleteJob() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteJob(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
  })
}

export function useSeedJobs() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: () =>
      seedJobs(seedRows.map((r) => ({ ...r, user_id: user!.id }))),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['jobs'] }),
  })
}
