import type { EntityManager } from '@mikro-orm/postgresql'
import type { QueuedJob } from '@open-mercato/queue'
import { RETENTION_PRUNE_QUEUE, type RetentionPrunePayload } from '@open-mercato/shared/lib/retention/prune'
import {
  BOOKINGS_IDEMPOTENCY_KEYS_TABLE,
  BOOKINGS_MODULE_ID,
  BOOKINGS_RETENTION_WORKER_ID,
  resetBookingsRetentionContinuationQueueForTests,
} from '../../lib/retention'
import handle, { handleBookingsRetentionPruneJob, metadata } from '../retention-prune'

const silentLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() }

function makeJob(payload: unknown): QueuedJob<RetentionPrunePayload> {
  return {
    id: 'job-bookings-retention-1',
    payload,
    createdAt: new Date().toISOString(),
  } as QueuedJob<RetentionPrunePayload>
}

function makeContext(resolve: jest.Mock) {
  return { jobId: 'job-1', attemptNumber: 1, queueName: RETENTION_PRUNE_QUEUE, resolve }
}

describe('bookings retention-prune worker', () => {
  beforeEach(() => {
    resetBookingsRetentionContinuationQueueForTests()
  })

  it('listens on the shared retention queue under its own id, one job at a time', () => {
    expect(metadata).toEqual({
      queue: RETENTION_PRUNE_QUEUE,
      id: BOOKINGS_RETENTION_WORKER_ID,
      concurrency: 1,
    })
    expect(BOOKINGS_RETENTION_WORKER_ID).toBe('bookings:retention-prune')
  })

  it('ignores jobs of other modules and malformed payloads without touching the database', async () => {
    const resolve = jest.fn()
    const context = makeContext(resolve)

    await expect(handleBookingsRetentionPruneJob(makeJob({ module: 'webhooks' }), context)).resolves.toBeNull()
    await expect(handleBookingsRetentionPruneJob(makeJob({}), context)).resolves.toBeNull()
    await expect(handleBookingsRetentionPruneJob(makeJob(null), context)).resolves.toBeNull()
    await expect(handle(makeJob({ module: 'webhooks' }), context)).resolves.toBeUndefined()
    expect(resolve).not.toHaveBeenCalled()
  })

  it('prunes on a forked entity manager when the job names this module', async () => {
    const execute = jest.fn().mockResolvedValue({ affectedRows: 4 })
    const forkedEm = {
      execute,
      transactional: jest.fn(async <T>(callback: (txEm: EntityManager) => Promise<T>) =>
        callback({ execute } as unknown as EntityManager),
      ),
    }
    const fork = jest.fn(() => forkedEm)
    const resolve = jest.fn((name: string) => {
      if (name === 'em') return { fork }
      throw new Error(`unexpected resolve(${name})`)
    })

    const result = await handleBookingsRetentionPruneJob(
      makeJob({ module: BOOKINGS_MODULE_ID, scheduleId: 'schedule-1' }),
      makeContext(resolve),
      { now: new Date('2027-01-11T12:00:00.000Z'), continuationQueue: null, logger: silentLogger, logReport: false },
    )

    expect(fork).toHaveBeenCalledTimes(1)
    expect(result?.results).toHaveLength(1)
    expect(result?.results[0]).toMatchObject({ table: BOOKINGS_IDEMPOTENCY_KEYS_TABLE, affected: 4 })
  })

  it('swallows an unexpected failure so the shared queue keeps serving other modules', async () => {
    const resolve = jest.fn(() => {
      throw new Error('container is gone')
    })

    await expect(handle(makeJob({ module: BOOKINGS_MODULE_ID }), makeContext(resolve))).resolves.toBeUndefined()
    expect(resolve).toHaveBeenCalledWith('em')
  })
})
