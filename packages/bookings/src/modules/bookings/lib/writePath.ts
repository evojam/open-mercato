import type { EntityManager } from '@mikro-orm/postgresql'
import type { AppContainer } from '@open-mercato/shared/lib/di/container'
import { runRouteMutationGuards } from '@open-mercato/shared/lib/crud/route-mutation-guard'
import { collectSyncSubscribers, runSyncBeforeEvent } from '@open-mercato/shared/lib/crud/sync-event-runner'
import { getAllSyncSubscribers } from '@open-mercato/shared/lib/crud/sync-subscriber-store'
import type { BookingsEventId } from '../events'

export type BookingsWriteGuardInput = {
  container: AppContainer
  request: Request
  em: EntityManager
  auth: { tenantId: string; organizationId: string; userId: string }
  beforeEventId: BookingsEventId
  entity: string
  operation: 'create' | 'update' | 'delete'
  resourceKind: string
  resourceId: string | null
  payload: Record<string, unknown>
  previousData?: Record<string, unknown>
}

export type BookingsWriteGuardResult =
  | { ok: false; response: Response }
  | { ok: true; payload: Record<string, unknown>; runAfterSuccess: (resourceId?: string) => Promise<void> }

const DEFAULT_VETO_STATUS = 422

export async function runBookingsWriteGuards(input: BookingsWriteGuardInput): Promise<BookingsWriteGuardResult> {
  let payload = input.payload
  const subscribers = collectSyncSubscribers(getAllSyncSubscribers(), input.beforeEventId)
  if (subscribers.length > 0) {
    const veto = await runSyncBeforeEvent(
      subscribers,
      {
        eventId: input.beforeEventId,
        entity: input.entity,
        operation: input.operation,
        timing: 'before',
        resourceId: input.resourceId,
        payload,
        previousData: input.previousData,
        userId: input.auth.userId,
        organizationId: input.auth.organizationId,
        tenantId: input.auth.tenantId,
        em: input.em,
        request: input.request,
      },
      input.container,
    )
    if (!veto.ok) {
      return {
        ok: false,
        response: Response.json(veto.errorBody ?? {}, { status: veto.errorStatus ?? DEFAULT_VETO_STATUS }),
      }
    }
    if (veto.modifiedPayload) payload = { ...payload, ...veto.modifiedPayload }
  }
  const guards = await runRouteMutationGuards({
    container: input.container,
    req: input.request,
    auth: input.auth,
    input: {
      resourceKind: input.resourceKind,
      resourceId: input.resourceId,
      operation: input.operation,
      mutationPayload: payload,
    },
  })
  if (!guards.ok) return { ok: false, response: guards.response }
  if (guards.modifiedPayload) payload = { ...payload, ...guards.modifiedPayload }
  return { ok: true, payload, runAfterSuccess: guards.runAfterSuccess }
}
