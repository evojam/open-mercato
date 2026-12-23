import type { EntityManager } from '@mikro-orm/postgresql'
import {
  DEFAULT_RETENTION_BATCH_SIZE,
  RETENTION_PRUNE_QUEUE,
  type RetentionPrunePayload,
} from '@open-mercato/shared/lib/retention/prune'
import { stableScheduleUuid } from '@open-mercato/shared/lib/retention/schedule'
import { BOOKINGS_RETENTION_SCHEDULE_KEY } from '../../privacy'
import {
  BOOKINGS_IDEMPOTENCY_KEY_TTL_MS,
  BOOKINGS_IDEMPOTENCY_KEYS_TABLE,
  BOOKINGS_MODULE_ID,
  deleteExpiredIdempotencyKeysBatch,
  idempotencyKeyExpiryCutoff,
  pruneBookingsOperationalData,
  registerBookingsRetentionSchedule,
  resetBookingsRetentionContinuationQueueForTests,
} from '../retention'

const NOW = new Date('2027-01-11T12:00:00.000Z')
const CUTOFF = new Date('2027-01-10T12:00:00.000Z')

function createMockEm(execute: jest.Mock) {
  const transactional = jest.fn(async <T>(callback: (txEm: EntityManager) => Promise<T>) =>
    callback({ execute } as unknown as EntityManager),
  )
  return { em: { execute, transactional } as unknown as EntityManager, transactional }
}

const silentLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() }

describe('bookings retention library', () => {
  beforeEach(() => {
    resetBookingsRetentionContinuationQueueForTests()
    jest.clearAllMocks()
  })

  it('keeps an idempotency key for twenty-four hours', () => {
    expect(BOOKINGS_IDEMPOTENCY_KEY_TTL_MS).toBe(86_400_000)
    expect(idempotencyKeyExpiryCutoff(NOW)).toEqual(CUTOFF)
  })

  it('deletes one bounded batch of expired keys and repeats the age predicate on the outer delete', async () => {
    const execute = jest.fn().mockResolvedValue({ affectedRows: 7 })

    const deleted = await deleteExpiredIdempotencyKeysBatch({ execute } as unknown as EntityManager, {
      cutoff: CUTOFF,
      batchSize: 50,
    })

    expect(deleted).toBe(7)
    expect(execute).toHaveBeenCalledTimes(1)
    const [sql, params] = execute.mock.calls[0] as [string, unknown[]]
    expect(sql).toContain('delete from bookings_idempotency_keys')
    expect(sql.match(/created_at < \?/g)).toHaveLength(2)
    expect(sql).toContain('limit ?')
    expect(params).toEqual([CUTOFF, 50, CUTOFF])
  })

  it('prunes the idempotency keys in default-sized batches until a short batch', async () => {
    const execute = jest
      .fn()
      .mockResolvedValueOnce({ affectedRows: DEFAULT_RETENTION_BATCH_SIZE })
      .mockResolvedValueOnce({ affectedRows: 3 })
    const { em } = createMockEm(execute)

    const result = await pruneBookingsOperationalData({ em, now: NOW, logger: silentLogger, logReport: false })

    expect(result.errors).toEqual([])
    expect(result.results).toHaveLength(1)
    expect(result.results[0]).toMatchObject({
      table: BOOKINGS_IDEMPOTENCY_KEYS_TABLE,
      action: 'delete',
      affected: DEFAULT_RETENTION_BATCH_SIZE + 3,
      batches: 2,
    })
    expect(execute).toHaveBeenCalledTimes(2)
    for (const call of execute.mock.calls) {
      expect(call[1]).toEqual([CUTOFF, DEFAULT_RETENTION_BATCH_SIZE, CUTOFF])
    }
  })

  it('enqueues one continuation for this module when the batch cap is reached', async () => {
    const execute = jest.fn().mockResolvedValue({ affectedRows: 2 })
    const { em } = createMockEm(execute)
    const enqueue = jest.fn(async () => 'job-continuation')

    await pruneBookingsOperationalData({
      em,
      now: NOW,
      batchSize: 2,
      maxBatches: 1,
      continuationQueue: { enqueue },
      logger: silentLogger,
      logReport: false,
    })

    expect(enqueue).toHaveBeenCalledTimes(1)
    expect((enqueue.mock.calls[0] as unknown as [RetentionPrunePayload])[0]).toEqual({ module: BOOKINGS_MODULE_ID })
  })

  it('registers one system-scope daily schedule on the shared retention queue', async () => {
    const register = jest.fn(async () => undefined)
    const container = {
      hasRegistration: (name: string) => name === 'schedulerService',
      resolve: (name: string) => {
        if (name === 'schedulerService') return { register }
        throw new Error(`unexpected resolve(${name})`)
      },
    }

    const first = await registerBookingsRetentionSchedule(container)
    const second = await registerBookingsRetentionSchedule(container)

    expect(first).toEqual({
      registered: true,
      scheduleId: stableScheduleUuid(BOOKINGS_RETENTION_SCHEDULE_KEY),
      key: BOOKINGS_RETENTION_SCHEDULE_KEY,
      queue: RETENTION_PRUNE_QUEUE,
    })
    expect(second.scheduleId).toBe(first.scheduleId)
    const registration = (register.mock.calls[0] as unknown as [Record<string, unknown>])[0]
    expect(registration).toMatchObject({
      id: stableScheduleUuid(BOOKINGS_RETENTION_SCHEDULE_KEY),
      scopeType: 'system',
      scheduleType: 'cron',
      timezone: 'UTC',
      targetType: 'queue',
      targetQueue: RETENTION_PRUNE_QUEUE,
      targetPayload: { module: BOOKINGS_MODULE_ID },
      sourceType: 'module',
      sourceModule: BOOKINGS_MODULE_ID,
    })
    expect('isEnabled' in registration).toBe(false)
  })

  it('reports scheduler_unavailable without resolving when the scheduler module is absent', async () => {
    const resolve = jest.fn()

    const result = await registerBookingsRetentionSchedule({ hasRegistration: () => false, resolve })

    expect(result).toEqual({
      registered: false,
      scheduleId: stableScheduleUuid(BOOKINGS_RETENTION_SCHEDULE_KEY),
      key: BOOKINGS_RETENTION_SCHEDULE_KEY,
      queue: RETENTION_PRUNE_QUEUE,
      reason: 'scheduler_unavailable',
    })
    expect(resolve).not.toHaveBeenCalled()
  })
})
