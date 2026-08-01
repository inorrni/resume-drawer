import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createEvent, deleteEvent, listEvents, type NewEvent } from '@/api/events'
import { useAuth } from '@/auth/AuthProvider'

export function useEvents() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['events', session?.user.id],
    queryFn: listEvents,
    enabled: !!session,
  })
}

export function useCreateEvent() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: (input: Omit<NewEvent, 'user_id'>) =>
      createEvent({ ...input, user_id: user!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  })
}

export function useDeleteEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteEvent(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  })
}
