import { NotFound, type Endpoint } from 'payload'
import { z } from 'zod'
import { getAdminUser } from '../access/roles'

const ActivityBodySchema = z.object({
  userId: z.number().int().positive(),
  login: z.boolean().optional(),
})

export interface ActivityPatch {
  userId: number
  data: { lastSeenAt: string; lastLoginAt?: string }
}

/** Turns an activity report into the user fields to write, or null for an invalid body. */
export function activityPatch(body: unknown, now: Date): ActivityPatch | null {
  const input = ActivityBodySchema.safeParse(body)
  if (!input.success) return null

  const at = now.toISOString()
  return {
    userId: input.data.userId,
    data: input.data.login ? { lastSeenAt: at, lastLoginAt: at } : { lastSeenAt: at },
  }
}

/**
 * Records a customer's login or activity, reported by the API. Writes skip the audit
 * log: these updates are bookkeeping, not an admin editing the customer.
 */
export const userActivityEndpoint: Endpoint = {
  path: '/user-activity',
  method: 'post',
  handler: async req => {
    const actor = getAdminUser(req.user)
    if (!actor || !['service', 'manager', 'superadmin'].includes(actor.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    }

    const patch = activityPatch(await req.json?.().catch(() => null), new Date())
    if (!patch) return Response.json({ error: 'Invalid activity' }, { status: 400 })

    try {
      await req.payload.update({
        collection: 'users',
        id: patch.userId,
        data: patch.data,
        context: { skipLogging: true },
        overrideAccess: true,
        depth: 0,
        req,
      })
    } catch (error) {
      if (error instanceof NotFound) return Response.json({ error: 'User not found' }, { status: 404 })
      throw error
    }

    return new Response(null, { status: 204 })
  },
}
