import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSettings, upsertSettings, type SettingsPatch } from '@/api/settings'
import { useAuth } from '@/auth/AuthProvider'

export function useSettings() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['settings', session?.user.id],
    queryFn: getSettings,
    enabled: !!session,
  })
}

export function useSaveSettings() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (patch: SettingsPatch) => upsertSettings(user!.id, patch),
    onSuccess: (row) => qc.setQueryData(['settings', user!.id], row),
  })
}
