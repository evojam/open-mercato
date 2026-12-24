import fs from 'node:fs'
import path from 'node:path'
import { collectPrivacyDeclarations, validatePrivacyDeclaration } from '@open-mercato/shared/modules/privacy'
import { register } from '../di'
import { defaultEncryptionMaps } from '../encryption'
import { createBookingsPrivacyHandler } from '../lib/privacy'
import bookingsPrivacy, { BOOKINGS_PRIVACY_HANDLER_KEY, BOOKINGS_RETENTION_SCHEDULE_KEY } from '../privacy'

const LOCALES = ['en', 'pl', 'de', 'es', 'ko']

type SnapshotTable = { name: string; columns: Record<string, { type: string }> }

function loadSnapshotTables(): SnapshotTable[] {
  const snapshotPath = path.resolve(__dirname, '../migrations/.snapshot-open-mercato.json')
  return (JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as { tables: SnapshotTable[] }).tables
}

function loadLocale(locale: string): Record<string, string> {
  return JSON.parse(fs.readFileSync(path.resolve(__dirname, `../i18n/${locale}.json`), 'utf8')) as Record<string, string>
}

describe('bookings privacy declaration', () => {
  it('validates against the shared privacy contract', () => {
    expect(() => validatePrivacyDeclaration('bookings', bookingsPrivacy)).not.toThrow()
    expect(collectPrivacyDeclarations([{ moduleId: 'bookings', declaration: bookingsPrivacy }])).toHaveLength(1)
  })

  it('claims every snapshot table exactly once, in a data class or as an exemption', () => {
    const snapshotTables = loadSnapshotTables().map((table) => table.name).sort()
    const classTables = bookingsPrivacy.dataClasses.flatMap((dataClass) => dataClass.tables)
    const exemptTables = Object.keys(bookingsPrivacy.exemptTables ?? {})
    const claimed = [...classTables, ...exemptTables]

    expect(snapshotTables).toHaveLength(13)
    expect(new Set(claimed).size).toBe(claimed.length)
    expect([...claimed].sort()).toEqual(snapshotTables)
  })

  it('gives every data class a retention policy, a handler and a translated label', () => {
    expect(bookingsPrivacy.dataClasses.map((dataClass) => dataClass.id)).toEqual([
      'bookings.customer_bookings',
      'bookings.staff_subjects',
    ])
    for (const dataClass of bookingsPrivacy.dataClasses) {
      expect(dataClass.handler).toBe(BOOKINGS_PRIVACY_HANDLER_KEY)
      expect(dataClass.retentionPolicy?.mode).toBe('controller_managed')
      expect(dataClass.capabilities).toEqual(['export', 'erase'])
      expect(dataClass.eraseMode).toBe('anonymize')
      for (const locale of LOCALES) {
        const label = loadLocale(locale)[dataClass.labelKey ?? '']
        expect(typeof label).toBe('string')
        expect(label.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('gives every exemption a reason', () => {
    for (const exemption of Object.values(bookingsPrivacy.exemptTables ?? {})) {
      expect(exemption.reason.trim().length).toBeGreaterThan(0)
    }
  })

  it('declares the retention schedule over the idempotency keys only', () => {
    expect(bookingsPrivacy.operationalRetention).toHaveLength(1)
    expect(bookingsPrivacy.operationalRetention?.[0]).toMatchObject({
      key: BOOKINGS_RETENTION_SCHEDULE_KEY,
      tables: ['bookings_idempotency_keys'],
    })
    expect(BOOKINGS_RETENTION_SCHEDULE_KEY).toBe('bookings:retention-prune')
  })

  it('encrypts only columns that exist on tables of a data class', () => {
    const snapshotByTable = new Map(loadSnapshotTables().map((table) => [table.name, table]))
    const tableByEntityId: Record<string, string> = {
      'bookings:booking': 'bookings_bookings',
      'bookings:booking_subject': 'bookings_subjects',
      'bookings:booking_target': 'bookings_targets',
    }
    const classTables = new Set(bookingsPrivacy.dataClasses.flatMap((dataClass) => dataClass.tables))

    expect(defaultEncryptionMaps.map((entry) => entry.entityId).sort()).toEqual(Object.keys(tableByEntityId).sort())
    for (const entry of defaultEncryptionMaps) {
      const tableName = tableByEntityId[entry.entityId]
      expect(classTables.has(tableName)).toBe(true)
      for (const field of entry.fields) {
        expect(snapshotByTable.get(tableName)?.columns[field.field]?.type).toBe('text')
      }
    }
  })
})

describe('bookings privacy handler', () => {
  it('is registered under the key the data classes name', () => {
    const registered: Record<string, unknown> = {}
    const container = {
      register: (registrations: Record<string, unknown>) => Object.assign(registered, registrations),
    }

    register(container as unknown as Parameters<typeof register>[0])

    expect(Object.keys(registered)).toEqual([BOOKINGS_PRIVACY_HANDLER_KEY, 'bookingsAvailabilityService'])
  })

  it('reads and changes nothing until the tables it covers gain their routes', async () => {
    const em = { find: jest.fn(), execute: jest.fn(), nativeUpdate: jest.fn(), nativeDelete: jest.fn() }
    const handler = createBookingsPrivacyHandler({ em: em as never })
    const request = {} as never
    const eraseOptions = {} as never

    await expect(handler.countSubject?.(request)).resolves.toEqual({ sections: [], files: 0 })
    await expect(handler.exportSubject(request)).resolves.toEqual({ sections: [] })
    await expect(handler.eraseSubject?.(request, eraseOptions)).resolves.toMatchObject({
      deleted: 0,
      anonymized: 0,
      blockers: [],
    })
    expect(em.find).not.toHaveBeenCalled()
    expect(em.execute).not.toHaveBeenCalled()
    expect(em.nativeUpdate).not.toHaveBeenCalled()
    expect(em.nativeDelete).not.toHaveBeenCalled()
  })
})
