import type { EntityManager } from '@mikro-orm/postgresql'
import type { JobContext, QueuedJob, WorkerMeta } from '@open-mercato/queue'
import { createLogger } from '@open-mercato/shared/lib/logger'
import {
  matchesRetentionPruneModule,
  RETENTION_PRUNE_QUEUE,
  type RetentionContinuationQueue,
  type RetentionPruneLogger,
  type RetentionPrunePayload,
  type RunRetentionModulePruneResult,
} from '@open-mercato/shared/lib/retention/prune'
import { reportTelemetryError } from '@open-mercato/shared/lib/telemetry/runtime'
import {
  BOOKINGS_MODULE_ID,
  BOOKINGS_RETENTION_WORKER_ID,
  getBookingsRetentionContinuationQueue,
  pruneBookingsOperationalData,
} from '../lib/retention'

const logger = createLogger(BOOKINGS_MODULE_ID).child({ component: 'retention-worker' })

export const metadata: WorkerMeta = {
  queue: RETENTION_PRUNE_QUEUE,
  id: BOOKINGS_RETENTION_WORKER_ID,
  concurrency: 1,
}

type HandlerContext = JobContext & {
  resolve: <T = unknown>(name: string) => T
}

export interface HandleBookingsRetentionPruneOptions {
  now?: Date
  batchSize?: number
  budgetMs?: number
  maxBatches?: number
  clock?: () => number
  continuationQueue?: RetentionContinuationQueue<RetentionPrunePayload> | null
  logger?: RetentionPruneLogger
  logReport?: boolean
}

const lazyContinuationQueue: RetentionContinuationQueue<RetentionPrunePayload> = {
  enqueue: (payload, enqueueOptions) => getBookingsRetentionContinuationQueue().enqueue(payload, enqueueOptions),
}

export async function handleBookingsRetentionPruneJob(
  job: QueuedJob<RetentionPrunePayload>,
  ctx: HandlerContext,
  options?: HandleBookingsRetentionPruneOptions,
): Promise<RunRetentionModulePruneResult | null> {
  if (!matchesRetentionPruneModule(job.payload, BOOKINGS_MODULE_ID)) {
    return null
  }

  const rawEm = ctx.resolve<EntityManager>('em')
  const em = typeof rawEm.fork === 'function' ? rawEm.fork() : rawEm

  return pruneBookingsOperationalData({
    em,
    now: options?.now,
    batchSize: options?.batchSize,
    budgetMs: options?.budgetMs,
    maxBatches: options?.maxBatches,
    clock: options?.clock,
    continuationQueue: options?.continuationQueue !== undefined ? options.continuationQueue : lazyContinuationQueue,
    logger: options?.logger,
    logReport: options?.logReport,
  })
}

export default async function handle(job: QueuedJob<RetentionPrunePayload>, ctx: HandlerContext): Promise<void> {
  if (!matchesRetentionPruneModule(job.payload, BOOKINGS_MODULE_ID)) {
    return
  }

  try {
    await handleBookingsRetentionPruneJob(job, ctx)
  } catch (error) {
    logger.error('Bookings operational retention prune handler failed', {
      moduleId: BOOKINGS_MODULE_ID,
      err: error,
    })
    reportTelemetryError(error, {
      module: BOOKINGS_MODULE_ID,
      code: 'bookings.retention_prune_failed',
    })
  }
}
