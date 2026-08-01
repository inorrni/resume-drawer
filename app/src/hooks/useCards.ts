import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  approveCard,
  createCard,
  deleteCard,
  listCards,
  setCardMetric,
  updateCard,
  type CardPatch,
  type NewCard,
} from '@/api/cards'
import { useAuth } from '@/auth/AuthProvider'

export function useCards() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['cards', session?.user.id],
    queryFn: listCards,
    enabled: !!session,
  })
}

export function useCreateCard() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (input: Omit<NewCard, 'user_id'>) =>
      createCard({ ...input, user_id: user!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cards'] }),
  })
}

export function useApproveCard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => approveCard(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cards'] }),
  })
}

export function useSetCardMetric() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, metric }: { id: string; metric: string }) => setCardMetric(id, metric),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cards'] }),
  })
}

export function useUpdateCard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: CardPatch }) => updateCard(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cards'] }),
  })
}

export function useDeleteCard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteCard(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cards'] }),
  })
}
