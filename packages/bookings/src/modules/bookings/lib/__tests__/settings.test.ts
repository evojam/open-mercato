import type { BookingSettings } from '../../data/entities'
import { bookingsSettingsResponseSchema, bookingsSettingsSaveSchema } from '../../data/validators'
import { bookingsError } from '../errors'
import {
  composeBookingsSettingsView,
  freeWeekdaysOf,
  setFreeWeekdays,
  settingsSectionFingerprint,
  type BookingsSettingsLists,
} from '../settings'

const NO_LISTS: BookingsSettingsLists = { holidays: [], exceptions: [], sources: [], providers: [] }

function storedSettings(overrides: Partial<BookingSettings> = {}): BookingSettings {
  return {
    id: '0b6f1f0e-52a1-4d38-9a6e-3c6c2f0a9d11',
    tenantId: '7a0e8a52-5a3c-4a55-8b0b-0d5d1a2b3c4d',
    organizationId: '3f0e8a52-5a3c-4a55-8b0b-0d5d1a2b3c4d',
    freeMonday: false,
    freeTuesday: false,
    freeWednesday: false,
    freeThursday: false,
    freeFriday: false,
    freeSaturday: true,
    freeSunday: true,
    warningThresholdDays: 5,
    timeZone: 'Europe/Warsaw',
    defaultConflictMode: 'advisory',
    createdAt: new Date('2026-12-23T10:00:00.000Z'),
    updatedAt: new Date('2026-12-23T10:00:00.123Z'),
    ...overrides,
  } as BookingSettings
}

describe('bookings settings view', () => {
  const registries = {
    sources: [
      { id: 'unavailability', kind: 'unavailability', severity: 'warning' as const },
      { id: 'maintenance', kind: 'maintenance', severity: 'blocking' as const },
    ],
    providers: [{ key: 'resources' }, { key: 'staff' }],
  }

  it('answers the built-in defaults, with no zone, while nothing is saved', () => {
    const view = composeBookingsSettingsView({ settings: null, lists: NO_LISTS, registries })

    expect(view).toMatchObject({
      exists: false,
      id: null,
      updatedAt: null,
      timeZone: null,
      freeWeekdays: [6, 7],
      warningThresholdDays: 5,
      defaultConflictMode: 'advisory',
      holidays: [],
      conflictPolicyExceptions: [],
    })
    expect(view.providers).toEqual([
      { providerKey: 'resources', inUse: true },
      { providerKey: 'staff', inUse: true },
    ])
    expect(bookingsSettingsResponseSchema.safeParse(view).success).toBe(true)
  })

  it('hands out a fresh list of default free days each time', () => {
    const first = composeBookingsSettingsView({ settings: null, lists: NO_LISTS, registries })
    first.freeWeekdays.push(1)

    expect(composeBookingsSettingsView({ settings: null, lists: NO_LISTS, registries }).freeWeekdays).toEqual([6, 7])
  })

  it('returns the stored row with its version', () => {
    const view = composeBookingsSettingsView({
      settings: storedSettings({ freeSaturday: false, warningThresholdDays: 0, defaultConflictMode: 'reject' }),
      lists: NO_LISTS,
      registries,
    })

    expect(view).toMatchObject({
      exists: true,
      id: '0b6f1f0e-52a1-4d38-9a6e-3c6c2f0a9d11',
      updatedAt: '2026-12-23T10:00:00.123Z',
      timeZone: 'Europe/Warsaw',
      freeWeekdays: [7],
      warningThresholdDays: 0,
      defaultConflictMode: 'reject',
    })
  })

  it('shows one line per source of the service: a built-in one without a severity, a product one with it', () => {
    const view = composeBookingsSettingsView({
      settings: storedSettings(),
      lists: {
        ...NO_LISTS,
        sources: [
          { sourceId: 'maintenance', inUse: false, severity: 'warning' },
          { sourceId: 'left_the_set', inUse: false, severity: 'blocking' },
          { sourceId: 'unavailability', inUse: false, severity: 'blocking' },
        ],
      },
      registries,
    })

    expect(view.sources).toEqual([
      {
        sourceId: 'unavailability',
        kind: 'unavailability',
        builtIn: true,
        canSwitchOff: false,
        inUse: true,
        severity: null,
        defaultSeverity: null,
      },
      {
        sourceId: 'maintenance',
        kind: 'maintenance',
        builtIn: false,
        canSwitchOff: true,
        inUse: false,
        severity: 'warning',
        defaultSeverity: 'blocking',
      },
    ])
  })

  it('reads a provider with no row as in use and hides the row of an unregistered one', () => {
    const view = composeBookingsSettingsView({
      settings: storedSettings(),
      lists: {
        ...NO_LISTS,
        providers: [
          { providerKey: 'staff', inUse: false },
          { providerKey: 'staff_teams', inUse: false },
        ],
      },
      registries,
    })

    expect(view.providers).toEqual([
      { providerKey: 'resources', inUse: true },
      { providerKey: 'staff', inUse: false },
    ])
  })
})

describe('free weekdays of the settings row', () => {
  it('maps the seven columns to ISO weekdays and back', () => {
    const settings = storedSettings()

    expect(freeWeekdaysOf(settings)).toEqual([6, 7])

    setFreeWeekdays(settings, [1, 3])

    expect(settings).toMatchObject({
      freeMonday: true,
      freeTuesday: false,
      freeWednesday: true,
      freeThursday: false,
      freeFriday: false,
      freeSaturday: false,
      freeSunday: false,
    })
    expect(freeWeekdaysOf(settings)).toEqual([1, 3])
  })
})

describe('settings section fingerprint', () => {
  const parse = (input: unknown) => bookingsSettingsSaveSchema.parse(input)

  it('is the same for the same section whatever order its lists were sent in', () => {
    const first = parse({
      section: 'calendar',
      freeWeekdays: [7, 6],
      holidays: [
        { date: '2027-05-03', label: 'Constitution Day' },
        { date: '2027-01-01', label: 'New Year' },
      ],
    })
    const second = parse({
      section: 'calendar',
      freeWeekdays: [6, 7],
      holidays: [
        { date: '2027-01-01', label: 'New Year' },
        { date: '2027-05-03', label: 'Constitution Day' },
      ],
    })

    expect(settingsSectionFingerprint(first)).toBe(settingsSectionFingerprint(second))
  })

  it.each([
    [
      { section: 'calendar', freeWeekdays: [6, 7], holidays: [{ date: '2027-01-01', label: 'New Year' }] },
      { section: 'calendar', freeWeekdays: [6, 7], holidays: [{ date: '2027-01-01', label: 'New Year!' }] },
    ],
    [
      { section: 'calendar', freeWeekdays: [6, 7], holidays: [] },
      { section: 'calendar', freeWeekdays: [7], holidays: [] },
    ],
    [
      { section: 'threshold', warningThresholdDays: 5 },
      { section: 'threshold', warningThresholdDays: 6 },
    ],
    [
      { section: 'zone', timeZone: 'Europe/Warsaw' },
      { section: 'zone', timeZone: 'Europe/Berlin' },
    ],
    [
      { section: 'conflictPolicy', defaultConflictMode: 'advisory', exceptions: [], sources: [], providers: [] },
      { section: 'conflictPolicy', defaultConflictMode: 'reject', exceptions: [], sources: [], providers: [] },
    ],
    [
      {
        section: 'conflictPolicy',
        defaultConflictMode: 'advisory',
        exceptions: [],
        sources: [{ sourceId: 'maintenance', inUse: true }],
        providers: [],
      },
      {
        section: 'conflictPolicy',
        defaultConflictMode: 'advisory',
        exceptions: [],
        sources: [{ sourceId: 'maintenance', inUse: true, severity: 'blocking' }],
        providers: [],
      },
    ],
    [
      {
        section: 'conflictPolicy',
        defaultConflictMode: 'advisory',
        exceptions: [],
        sources: [],
        providers: [{ providerKey: 'staff', inUse: true }],
      },
      {
        section: 'conflictPolicy',
        defaultConflictMode: 'advisory',
        exceptions: [],
        sources: [],
        providers: [{ providerKey: 'staff', inUse: false }],
      },
    ],
  ])('tells two different states of a section apart', (first, second) => {
    expect(settingsSectionFingerprint(parse(first))).not.toBe(settingsSectionFingerprint(parse(second)))
  })
})

describe('bookings errors', () => {
  it.each([
    ['time_zone_required', 400],
    ['unknown_category', 400],
    ['unknown_source', 400],
    ['unknown_provider', 400],
    ['settings_required', 409],
  ] as const)('gives %s its stable code, its status and a message key every locale has', (code, status) => {
    const error = bookingsError(code, { details: { ids: ['x'] } })

    expect(error.status).toBe(status)
    expect(error.body).toEqual({ error: `bookings.errors.${code}`, code, details: { ids: ['x'] } })
    for (const locale of ['en', 'pl', 'de', 'es', 'ko']) {
      const dictionary = require(`../../i18n/${locale}.json`) as Record<string, string>
      expect(dictionary[`bookings.errors.${code}`]).toBeTruthy()
    }
  })

  it('does not let extra fields replace the code or the message', () => {
    expect(bookingsError('settings_required', { code: 'other', error: 'other' }).body).toEqual({
      error: 'bookings.errors.settings_required',
      code: 'settings_required',
    })
  })
})
