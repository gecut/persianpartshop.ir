const CANCELLED_ORDER_STATUSES = new Set<string>([
  'cancel',
  'cancelled',
  'cancelled_by_customer',
  'cancelled_by_admin',
])

/** Cancelled orders have no valid proforma. Shared by the PDF endpoint and the admin buttons. */
export function isCancelledOrderStatus(status: unknown): boolean {
  return typeof status === 'string' && CANCELLED_ORDER_STATUSES.has(status)
}
