import type { EntityManager } from '@mikro-orm/postgresql'
import { createRoutedQueueProducer, type Queue } from '@open-mercato/queue'
import { createLogger } from '@open-mercato/shared/lib/logger'
import {
  DEFAULT_RETENTION_BATCH_SIZE,
  DEFAULT_RETENTION_BUDGET_MS,
  extractAffectedRowCount,
  RETENTION_PRUNE_QUEUE,
  retentionPruneCoalesceKey,
  runRetentionModulePrune,
  type RetentionContinuationQueue,
  type RetentionMutationResult,
  type RetentionPruneLogger,
  type RetentionPrunePayload,
  type RunRetentionModulePruneResult,
} from '@open-mercato/shared/lib/retention/prune'
import {
  registerModuleRetentionSchedules,
  type RegisterRetentionScheduleResult,
  type RetentionScheduleContainer,
  type RetentionScheduleTransactionOptions,
} from '@open-mercato/shared/lib/retention/schedule'
import privacy, { BOOKINGS_RETENTION_SCHEDULE_KEY } from '../privacy'

export const BOOKINGS_MODULE_ID = 'bookings'
export const BOOKINGS_IDEMPOTENCY_KEYS_TABLE = 'bookings_idempotency_keys'
export const BOOKINGS_RETENTION_WORKER_ID = BOOKINGS_RETENTION_SCHEDULE_KEY
export const BOOKINGS_IDEMPOTENCY_KEY_TTL_MS = 24 * 60 * 60 * 1000

const logger = createLogger(BOOKINGS_MODULE_ID).child({ component: 'retention' })

type BookingsRetentionContinuationProducer = Pick<Queue<RetentionPrunePayload>, 'name' | 'enqueue'>

let continuationQueue: BookingsRetentionContinuationProducer | null = null

export function getBookingsRetentionContinuationQueue(): BookingsRetentionContinuationProducer {
  continuationQueue ??= createRoutedQueueProducer<RetentionPrunePayload>(RETENTION_PRUNE_QUEUE, {
    concurrency: 1,
    coalesceBy: retentionPruneCoalesceKey,
  })
  return continuationQueue
}

export function resetBookingsRetentionContinuationQueueForTests(): void {
  continuationQueue = null
}

export function idempotencyKeyExpiryCutoff(now: Date): Date {
  return new Date(now.getTime() - BOOKINGS_IDEMPOTENCY_KEY_TTL_MS)
}

export async function deleteExpiredIdempotencyKeysBatch(
  em: EntityManager,
  options: { cutoff: Date; batchSize: number },
): Promise<number> {
  const { cutoff, batchSize } = options
  const result = await em.execute(
    `delete from bookings_idempotency_keys
     where id in (
       select id from bookings_idempotency_keys
       where created_at < ?
       limit ?
     )
       and created_at < ?`,
    [cutoff, batchSize, cutoff],
    'run',
  )
  return extractAffectedRowCount(result as RetentionMutationResult)
}

export interface PruneBookingsOperationalDataOptions {
  em: EntityManager
  now?: Date
  batchSize?: number
  budgetMs?: number
  maxBatches?: number
  clock?: () => number
  continuationQueue?: RetentionContinuationQueue<RetentionPrunePayload> | null
  logger?: RetentionPruneLogger
  logReport?: boolean
}

export async function pruneBookingsOperationalData(
  options: PruneBookingsOperationalDataOptions,
): Promise<RunRetentionModulePruneResult> {
  const now = options.now ?? new Date()
  const continuation = options.continuationQueue
    ? {
        queue: options.continuationQueue,
        payload: { module: BOOKINGS_MODULE_ID },
        coalesceKey: retentionPruneCoalesceKey({ module: BOOKINGS_MODULE_ID }) ?? undefined,
      }
    : undefined

  return runRetentionModulePrune({
    moduleId: BOOKINGS_MODULE_ID,
    em: options.em,
    now,
    budgetMs: options.budgetMs ?? DEFAULT_RETENTION_BUDGET_MS,
    clock: options.clock,
    continuation,
    logger: options.logger ?? logger,
    logReport: options.logReport,
    rules: [
      {
        table: BOOKINGS_IDEMPOTENCY_KEYS_TABLE,
        action: 'delete',
        cutoff: idempotencyKeyExpiryCutoff(now),
        batchSize: options.batchSize ?? DEFAULT_RETENTION_BATCH_SIZE,
        maxBatches: options.maxBatches,
        runBatch: async ({ em: txEm, batchSize: limit, cutoff }) => {
          if (!cutoff) return 0
          return deleteExpiredIdempotencyKeysBatch(txEm, { cutoff, batchSize: limit })
        },
      },
    ],
  })
}

export async function registerBookingsRetentionSchedule(
  container: RetentionScheduleContainer | null | undefined,
  options?: RetentionScheduleTransactionOptions,
): Promise<RegisterRetentionScheduleResult> {
  const [result] = await registerModuleRetentionSchedules(container, BOOKINGS_MODULE_ID, privacy, options)
  return result
}
