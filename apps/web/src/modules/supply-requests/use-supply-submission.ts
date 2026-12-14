import { updateSavedOfflineRecord } from '@/modules/pwa/offline-package'
import { offlineRecoveryEnabled } from '@/modules/pwa/read-source'
import { formatTrackingNumber } from '@/lib/utils/tracking-number'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api-client'
import { queryKeys } from '@/lib/query-keys'
import { toast } from '@/components/feedback/toast'
import { supplyDraftStore } from './supply-request-draft'
import { trackEvent } from '@/lib/analytics'
import { match, P } from 'ts-pattern'

interface Submission {
  owner: string
  productId: number
  warehouseId?: number | null
  requestedQuantity: number
  notes: string
  idempotencyKey: string
}

export function useSupplySubmission(onSuccess: (id: number) => void, onRejected?: (code: string) => void) {
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: (submitted: Submission) => api.supplyRequest.submit({
      productId: submitted.productId,
      warehouseId: submitted.warehouseId ?? undefined,
      requestedQuantity: submitted.requestedQuantity,
      notes: submitted.notes,
      idempotencyKey: submitted.idempotencyKey,
    }),
    onSuccess: (result, submitted) => {
      trackEvent('supply-submitted')
      const current = supplyDraftStore.getSnapshot()
      if (current.owner !== submitted.owner || current.draft?.submissionKey !== submitted.idempotencyKey) return
      supplyDraftStore.clearIfCurrent(submitted.owner, submitted.idempotencyKey)
      client.setQueryData(queryKeys.supplyRequests.detail(submitted.owner, result.id), result)
      void client.invalidateQueries({ queryKey: queryKeys.supplyRequests.lists(submitted.owner) })
      void client.invalidateQueries({ queryKey: queryKeys.activityFeed.all })
      toast.success('درخواست تأمین ثبت شد', `شماره پیگیری: ${formatTrackingNumber(result.requestNumber)}`)
      if (offlineRecoveryEnabled) void updateSavedOfflineRecord({ kind: 'supply', id: String(result.id) }).catch(() => {})
      onSuccess(result.id)
    },
    onError: (error, submitted) => {
      // These errors are returned only after the server checked for a successful replay.
      match(error as unknown)
        .with(
          { code: P.union('EXACT_STOCK_AVAILABLE', 'SOURCE_UNAVAILABLE') },
          ({ code }) => {
            supplyDraftStore.clearPending(submitted.owner, submitted.idempotencyKey)
            onRejected?.(code)
          }
        )
        .otherwise(() => {})
    },
  })
  const submit = async () => {
    const { owner, draft, persisted } = supplyDraftStore.getSnapshot()
    if (!owner || !draft || !persisted || mutation.isPending) throw new Error('درخواست آمادهٔ ثبت نیست.')
    const warehouseId =
      draft.warehouseId ??
      (draft.availableWarehouses?.length === 1 ? draft.availableWarehouses[0]!.id : undefined)
    const submitted: Submission = {
      owner,
      productId: draft.productId,
      warehouseId,
      requestedQuantity: draft.requestedQuantity,
      notes: draft.notes,
      idempotencyKey: draft.submissionKey,
    }
    if (!supplyDraftStore.markPending(owner, draft.submissionKey)) throw new Error('ذخیرهٔ پیش‌نویس ممکن نیست.')
    return mutation.mutateAsync(submitted)
  }
  return { ...mutation, submit }
}
