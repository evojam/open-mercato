import fs from 'node:fs'
import path from 'node:path'
import { features } from '../acl'
import eventsConfig from '../events'
import { metadata } from '../index'
import { setup } from '../setup'

const LOCALES = ['en', 'pl', 'de', 'es', 'ko']

function loadLocale(locale: string): Record<string, string> {
  return JSON.parse(fs.readFileSync(path.resolve(__dirname, `../i18n/${locale}.json`), 'utf8')) as Record<string, string>
}

describe('bookings module metadata', () => {
  it('requires planner and resources and treats the other modules as optional', () => {
    expect(metadata.name).toBe('bookings')
    expect(metadata.requires).toEqual(['planner', 'resources'])
    expect(metadata.optionalRequires).toEqual(['customers', 'notifications', 'scheduler', 'staff'])
    expect(metadata.requires).not.toContain('staff')
    expect(metadata.requires).not.toContain('customers')
  })

  it('labels every optional module in every locale', () => {
    const english = loadLocale('en')
    for (const locale of LOCALES) {
      const dictionary = loadLocale(locale)
      expect(Object.keys(dictionary).sort()).toEqual(Object.keys(english).sort())
      for (const optionalModule of metadata.optionalRequires ?? []) {
        expect(dictionary[`bookings.optionalRequires.${optionalModule}`]?.trim().length).toBeGreaterThan(0)
      }
    }
  })
})

describe('bookings access control', () => {
  it('declares the three phase-1 features, the manage ones depending on view', () => {
    expect(features.map((feature) => feature.id)).toEqual([
      'bookings.view',
      'bookings.manage_bookings',
      'bookings.manage_settings',
    ])
    for (const feature of features) {
      expect(feature.module).toBe('bookings')
      if (feature.id !== 'bookings.view') expect(feature.dependsOn).toEqual(['bookings.view'])
    }
  })

  it('grants everything to administrators and reading to employees', () => {
    expect(setup.defaultRoleFeatures).toEqual({
      admin: ['bookings.*'],
      employee: ['bookings.view'],
    })
  })
})

describe('bookings setup', () => {
  it('registers the retention schedule from seedDefaults', async () => {
    const register = jest.fn(async () => undefined)
    const container = {
      hasRegistration: (name: string) => name === 'schedulerService',
      resolve: (name: string) => {
        if (name === 'schedulerService') return { register }
        throw new Error(`unexpected resolve(${name})`)
      },
    }

    await setup.seedDefaults?.({ container, tenantId: 'tenant-1', organizationId: 'org-1' } as never)

    expect(register).toHaveBeenCalledTimes(1)
  })

  it('does not fail tenant setup when the schedule cannot be registered', async () => {
    const container = {
      hasRegistration: () => true,
      resolve: () => {
        throw new Error('scheduler is down')
      },
    }

    await expect(
      setup.seedDefaults?.({ container, tenantId: 'tenant-1', organizationId: 'org-1' } as never),
    ).resolves.toBeUndefined()
  })

  it('seeds no settings and no records', () => {
    expect(setup.onTenantCreated).toBeUndefined()
    expect(setup.seedExamples).toBeUndefined()
  })
})

describe('bookings events', () => {
  const declared = eventsConfig.events

  it('names every event module.entity.action with a unique id', () => {
    const ids = declared.map((event) => event.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^bookings\.[a-z_]+\.[a-z]+$/)
  })

  it('broadcasts to browsers only the id-only changed event', () => {
    expect(declared.filter((event) => event.clientBroadcast === true).map((event) => event.id)).toEqual([
      'bookings.booking.changed',
    ])
    expect(declared.some((event) => event.portalBroadcast === true)).toBe(false)
  })

  it('keeps the before-events and the broadcast out of workflow triggers', () => {
    expect(declared.filter((event) => event.excludeFromTriggers === true).map((event) => event.id).sort()).toEqual([
      'bookings.booking.changed',
      'bookings.booking.creating',
      'bookings.booking.updating',
      'bookings.settings.updating',
    ])
  })
})
