import fs from 'node:fs'
import path from 'node:path'
import {
  collectDataExitDeclarations,
  projectGdprReturnRecord,
  validateDataExitDeclaration,
} from '@open-mercato/shared/modules/data-exit'
import bookingsDataExit from '../data-exit'

const TENANT_ID = '11111111-1111-4111-8111-111111111111'
const ORG_ID = '22222222-2222-4222-8222-222222222222'
const BOOKING_ID = '33333333-3333-4333-8333-333333333333'
const TARGET_ID = '44444444-4444-4444-8444-444444444444'
const SECRET_COLUMN_PATTERN = /(password|secret|token|hash|private_key|credential|salt)/

const RETURNED_ENTITY_IDS = [
  'bookings:booking',
  'bookings:booking_conflict_policy_exception',
  'bookings:booking_holiday',
  'bookings:booking_participant',
  'bookings:booking_provider_setting',
  'bookings:booking_settings',
  'bookings:booking_source_severity',
  'bookings:booking_subject',
  'bookings:booking_subject_category',
  'bookings:booking_target',
]

const EXCLUDED_ENTITY_IDS = [
  'bookings:booking_idempotency_key',
  'bookings:booking_reported_conflict',
  'bookings:booking_scan_state',
]

type SnapshotColumn = {
  type: string
  nullable?: boolean
}

type SnapshotTable = {
  name: string
  columns: Record<string, SnapshotColumn>
}

type OwnedEntity = {
  entityId: string
  className: string
  tableName: string
  table: SnapshotTable
}

function toSnake(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[\s-]+/g, '_')
    .replace(/__+/g, '_')
    .toLowerCase()
}

function loadBookingsOrmAndSnapshot(): { entities: OwnedEntity[]; snapshotTables: SnapshotTable[] } {
  const entitiesPath = path.resolve(__dirname, '../data/entities.ts')
  const snapshotPath = path.resolve(__dirname, '../migrations/.snapshot-open-mercato.json')
  const source = fs.readFileSync(entitiesPath, 'utf8')
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as { tables: SnapshotTable[] }
  const snapshotByTable = new Map(snapshot.tables.map((table) => [table.name, table]))

  const entityPattern = /@Entity\(\{\s*tableName:\s*['"]([^'"]+)['"]\s*\}\)[\s\S]*?export class (\w+)/g
  const entities: OwnedEntity[] = []
  let match: RegExpExecArray | null
  while ((match = entityPattern.exec(source)) !== null) {
    const [, tableName, className] = match
    const table = snapshotByTable.get(tableName)
    if (!table) {
      throw new Error(`Missing migration snapshot table for ${className} (${tableName})`)
    }
    entities.push({ entityId: `bookings:${toSnake(className)}`, className, tableName, table })
  }
  return { entities, snapshotTables: snapshot.tables }
}

describe('bookings data-exit declaration', () => {
  it('validates against the shared Data Exit contract and stays self-contained', () => {
    const validated = validateDataExitDeclaration('bookings', bookingsDataExit)
    const collected = collectDataExitDeclarations([{ moduleId: 'bookings', declaration: bookingsDataExit }])

    expect(collected).toHaveLength(1)
    expect(collected[0].moduleId).toBe('bookings')
    expect(validated.strategies).toBeUndefined()
    expect(validated.denyFields).toBeUndefined()
    expect(validated.includeTenantSharedRowsInOrgScope).toBeUndefined()
    expect(validated.gdprReturn?.externalObjects).toBeUndefined()

    const declarationSource = fs.readFileSync(path.resolve(__dirname, '../data-exit.ts'), 'utf8')
    expect(declarationSource).not.toMatch(/modules\/data_exit/)
    expect(declarationSource).not.toMatch(/from\s+['"]\.\./)
  })

  it('returns or excludes every entity and every snapshot table, each exactly once', () => {
    const { entities, snapshotTables } = loadBookingsOrmAndSnapshot()
    const returned = Object.keys(bookingsDataExit.gdprReturn?.entities ?? {}).sort()
    const excluded = Object.keys(bookingsDataExit.exclude ?? {}).sort()

    expect(entities).toHaveLength(13)
    expect(entities).toHaveLength(snapshotTables.length)
    expect(new Set(entities.map((entry) => entry.tableName))).toEqual(new Set(snapshotTables.map((table) => table.name)))
    expect(returned).toEqual(RETURNED_ENTITY_IDS)
    expect(excluded).toEqual(EXCLUDED_ENTITY_IDS)
    expect(returned.filter((entityId) => excluded.includes(entityId))).toEqual([])
    expect(entities.map((entry) => entry.entityId).sort()).toEqual([...returned, ...excluded].sort())
  })

  it('excludes the three bookkeeping tables with a reason', () => {
    for (const entityId of EXCLUDED_ENTITY_IDS) {
      const exclusion = bookingsDataExit.exclude?.[entityId]
      expect(exclusion).toBeDefined()
      expect(exclusion?.reason.trim().length).toBeGreaterThan(0)
    }
  })

  it('allows only real, non-secret, scalar columns and never tenant_id', () => {
    const { entities } = loadBookingsOrmAndSnapshot()
    const declaredEntities = bookingsDataExit.gdprReturn?.entities ?? {}

    for (const entry of entities) {
      const physicalColumns = new Set(Object.keys(entry.table.columns))
      expect(physicalColumns.has('tenant_id')).toBe(true)
      expect(entry.table.columns.tenant_id.nullable).not.toBe(true)
      expect(physicalColumns.has('organization_id')).toBe(true)
      expect(entry.table.columns.organization_id.nullable).not.toBe(true)

      const policy = declaredEntities[entry.entityId]
      if (!policy) continue
      expect(policy.allowNestedPaths).toBeUndefined()
      expect(new Set(policy.allowFields).size).toBe(policy.allowFields.length)
      for (const field of policy.allowFields) {
        expect(physicalColumns.has(field)).toBe(true)
        expect(field).not.toBe('tenant_id')
        expect(SECRET_COLUMN_PATTERN.test(field)).toBe(false)
        expect(entry.table.columns[field].type).not.toBe('bytea')
        expect(/^jsonb?$/.test(entry.table.columns[field].type)).toBe(false)
      }
    }
  })

  it('leaves the warning bookkeeping of a booking out of the returned row', () => {
    const allowFields = bookingsDataExit.gdprReturn?.entities?.['bookings:booking']?.allowFields ?? []

    expect(allowFields).not.toContain('last_reported_warning')
    expect(allowFields).not.toContain('last_reported_days_left')
  })

  it('refuses entities of another module and unprefixed external objects', () => {
    expect(() =>
      validateDataExitDeclaration('bookings', {
        gdprReturn: { entities: { 'planner:availability_rule': { allowFields: ['id'] } } },
      }),
    ).toThrow(/owned by another module/)
    expect(() =>
      validateDataExitDeclaration('bookings', {
        gdprReturn: {
          externalObjects: [{ id: 'attachments.files', kind: 'attachment', enumerate: async () => [] }],
        },
      }),
    ).toThrow(/must be prefixed with its module id/)
  })

  it('projects a booking row to its allowed fields only', () => {
    const policy = bookingsDataExit.gdprReturn!.entities!['bookings:booking']
    const result = projectGdprReturnRecord(
      {
        id: BOOKING_ID,
        organization_id: ORG_ID,
        tenant_id: TENANT_ID,
        target_id: TARGET_ID,
        starts_at: '2027-01-11T08:00:00.000Z',
        ends_at: '2027-01-14T08:00:00.000Z',
        status: 'planned',
        duration_value: '3.0',
        duration_unit: 'working_days',
        expected_start_at: '2027-01-11T08:00:00.000Z',
        last_reported_warning: 'overdue',
        last_reported_days_left: null,
        note: 'Bring the long ladder',
        created_at: '2026-12-01T10:00:00.000Z',
        updated_at: '2026-12-02T10:00:00.000Z',
        deleted_at: null,
        extra_opaque: { value: 'OMIT_OPAQUE' },
      },
      policy,
    )

    expect(result.projected).toEqual({
      id: BOOKING_ID,
      organization_id: ORG_ID,
      target_id: TARGET_ID,
      starts_at: '2027-01-11T08:00:00.000Z',
      ends_at: '2027-01-14T08:00:00.000Z',
      status: 'planned',
      duration_value: '3.0',
      duration_unit: 'working_days',
      expected_start_at: '2027-01-11T08:00:00.000Z',
      note: 'Bring the long ladder',
      created_at: '2026-12-01T10:00:00.000Z',
      updated_at: '2026-12-02T10:00:00.000Z',
      deleted_at: null,
    })
    expect(result.omittedFields).toEqual([
      'extra_opaque',
      'last_reported_days_left',
      'last_reported_warning',
      'tenant_id',
    ])
    expect(JSON.stringify(result.projected)).not.toContain('OMIT_OPAQUE')
  })
})
