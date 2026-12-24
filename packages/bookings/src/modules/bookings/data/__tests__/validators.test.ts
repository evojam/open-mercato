import { bookingsSettingsSaveSchema } from '../validators'

type Issue = { path: PropertyKey[]; message: string; params?: Record<string, unknown> }

function issuesOf(input: unknown): Issue[] {
  const parsed = bookingsSettingsSaveSchema.safeParse(input)
  return parsed.success ? [] : (parsed.error.issues as Issue[])
}

function keysOf(input: unknown): unknown[] {
  return issuesOf(input).map((issue) => issue.params?.i18nKey)
}

const policy = (overrides: Record<string, unknown> = {}) => ({
  section: 'conflictPolicy',
  defaultConflictMode: 'advisory',
  exceptions: [],
  sources: [],
  providers: [],
  ...overrides,
})

const CATEGORY = '0b6f1f0e-52a1-4d38-9a6e-3c6c2f0a9d11'

describe('bookings settings save schema', () => {
  it('saves one known section per request', () => {
    expect(issuesOf({ section: 'everything' })).not.toEqual([])
    expect(issuesOf({})).not.toEqual([])
    expect(issuesOf(null)).not.toEqual([])
  })

  describe('zone', () => {
    it('stores the canonical spelling of the zone', () => {
      expect(bookingsSettingsSaveSchema.parse({ section: 'zone', timeZone: ' europe/warsaw ' })).toEqual({
        section: 'zone',
        timeZone: 'Europe/Warsaw',
      })
      expect(bookingsSettingsSaveSchema.parse({ section: 'zone', timeZone: 'utc' })).toEqual({
        section: 'zone',
        timeZone: 'UTC',
      })
    })

    it.each(['Mars/Olympus', 'Etc/GMT+2', 'CET', '+02:00', 'Europe/Warsaw; drop table'])(
      'refuses %s with a translated message',
      (timeZone) => {
        expect(keysOf({ section: 'zone', timeZone })).toEqual(['bookings.validation.time_zone_invalid'])
      },
    )

    it('refuses a save without a zone', () => {
      expect(issuesOf({ section: 'zone' }).map((issue) => issue.path)).toEqual([['timeZone']])
      expect(issuesOf({ section: 'zone', timeZone: '   ' })).not.toEqual([])
      expect(issuesOf({ section: 'zone', timeZone: null })).not.toEqual([])
    })
  })

  describe('calendar', () => {
    it('sorts the free weekdays and the holidays, and trims the labels', () => {
      expect(
        bookingsSettingsSaveSchema.parse({
          section: 'calendar',
          freeWeekdays: [7, 6],
          holidays: [
            { date: '2027-12-25', label: ' Christmas ' },
            { date: '2027-01-01', label: 'New Year' },
          ],
        }),
      ).toEqual({
        section: 'calendar',
        freeWeekdays: [6, 7],
        holidays: [
          { date: '2027-01-01', label: 'New Year' },
          { date: '2027-12-25', label: 'Christmas' },
        ],
      })
    })

    it('accepts a week with no free day and one with a single working day', () => {
      expect(issuesOf({ section: 'calendar', freeWeekdays: [], holidays: [] })).toEqual([])
      expect(issuesOf({ section: 'calendar', freeWeekdays: [1, 2, 3, 4, 5, 6], holidays: [] })).toEqual([])
    })

    it('refuses a week with no working day left', () => {
      expect(keysOf({ section: 'calendar', freeWeekdays: [1, 2, 3, 4, 5, 6, 7], holidays: [] })).toEqual([
        'bookings.validation.working_day_required',
      ])
    })

    it('refuses a weekday listed twice or outside Monday to Sunday', () => {
      expect(keysOf({ section: 'calendar', freeWeekdays: [6, 6], holidays: [] })).toEqual([
        'bookings.validation.weekday_duplicate',
      ])
      expect(issuesOf({ section: 'calendar', freeWeekdays: [0], holidays: [] })).not.toEqual([])
      expect(issuesOf({ section: 'calendar', freeWeekdays: [8], holidays: [] })).not.toEqual([])
      expect(issuesOf({ section: 'calendar', freeWeekdays: ['6'], holidays: [] })).not.toEqual([])
    })

    it('takes exactly 1000 holidays and refuses the 1001st', () => {
      const firstDay = Date.UTC(2027, 0, 1)
      const holidays = (total: number) =>
        Array.from({ length: total }, (_, index) => ({
          date: new Date(firstDay + index * 86_400_000).toISOString().slice(0, 10),
          label: 'Holiday',
        }))

      expect(issuesOf({ section: 'calendar', freeWeekdays: [], holidays: holidays(1000) })).toEqual([])
      expect(keysOf({ section: 'calendar', freeWeekdays: [], holidays: holidays(1001) })).toEqual([
        'bookings.validation.holidays_too_many',
      ])
    })

    it('refuses a second holiday on the same date', () => {
      expect(
        keysOf({
          section: 'calendar',
          freeWeekdays: [],
          holidays: [
            { date: '2027-01-01', label: 'New Year' },
            { date: '2027-01-01', label: 'Again' },
          ],
        }),
      ).toEqual(['bookings.validation.holiday_duplicate'])
    })

    it.each(['2027-02-30', '01.01.2027', '2027-1-1', '2027-01-01T00:00:00Z', ''])(
      'refuses the holiday date %s',
      (date) => {
        const issues = issuesOf({ section: 'calendar', freeWeekdays: [], holidays: [{ date, label: 'Holiday' }] })

        expect(issues.map((issue) => issue.params?.i18nKey)).toEqual(['bookings.validation.holiday_date_invalid'])
        expect(issues[0].path).toEqual(['holidays', 0, 'date'])
      },
    )

    it('keeps a label between 1 and 120 characters', () => {
      const withLabel = (label: string) => ({
        section: 'calendar',
        freeWeekdays: [],
        holidays: [{ date: '2027-01-01', label }],
      })

      expect(issuesOf(withLabel('x'.repeat(120)))).toEqual([])
      expect(issuesOf(withLabel('x'.repeat(121))).map((issue) => issue.path)).toEqual([['holidays', 0, 'label']])
      expect(issuesOf(withLabel('   '))).not.toEqual([])
    })

    it('needs both lists, so a partial save cannot wipe one', () => {
      expect(issuesOf({ section: 'calendar', freeWeekdays: [6, 7] }).map((issue) => issue.path)).toEqual([['holidays']])
      expect(issuesOf({ section: 'calendar', holidays: [] }).map((issue) => issue.path)).toEqual([['freeWeekdays']])
    })
  })

  describe('threshold', () => {
    it.each([0, 5, 250])('accepts %s working days', (warningThresholdDays) => {
      expect(issuesOf({ section: 'threshold', warningThresholdDays })).toEqual([])
    })

    it.each([-1, 251, 2.5, Number.MAX_SAFE_INTEGER])('refuses %s working days', (warningThresholdDays) => {
      expect(keysOf({ section: 'threshold', warningThresholdDays })).toEqual(['bookings.validation.threshold_range'])
    })

    it('refuses a threshold that is not a number', () => {
      expect(issuesOf({ section: 'threshold', warningThresholdDays: '5' })).not.toEqual([])
      expect(issuesOf({ section: 'threshold', warningThresholdDays: null })).not.toEqual([])
      expect(issuesOf({ section: 'threshold' })).not.toEqual([])
    })
  })

  describe('conflict policy', () => {
    it('accepts advisory and reject, and no confirm mode', () => {
      expect(issuesOf(policy({ defaultConflictMode: 'advisory' }))).toEqual([])
      expect(issuesOf(policy({ defaultConflictMode: 'reject' }))).toEqual([])
      expect(issuesOf(policy({ defaultConflictMode: 'confirm' })).map((issue) => issue.path)).toEqual([
        ['defaultConflictMode'],
      ])
      expect(issuesOf(policy({ exceptions: [{ categoryId: CATEGORY, mode: 'confirm' }] }))).not.toEqual([])
    })

    it('needs every list, so a partial save cannot wipe one', () => {
      const { providers: _providers, ...withoutProviders } = policy()
      const { sources: _sources, ...withoutSources } = policy()
      const { exceptions: _exceptions, ...withoutExceptions } = policy()

      expect(issuesOf(withoutProviders).map((issue) => issue.path)).toEqual([['providers']])
      expect(issuesOf(withoutSources).map((issue) => issue.path)).toEqual([['sources']])
      expect(issuesOf(withoutExceptions).map((issue) => issue.path)).toEqual([['exceptions']])
    })

    it('takes 200 exceptions, one per category, and refuses more', () => {
      const exceptions = (total: number) =>
        Array.from({ length: total }, (_, index) => ({
          categoryId: `0b6f1f0e-52a1-4d38-9a6e-${index.toString(16).padStart(12, '0')}`,
          mode: 'reject',
        }))

      expect(issuesOf(policy({ exceptions: exceptions(200) }))).toEqual([])
      expect(keysOf(policy({ exceptions: exceptions(201) }))).toEqual(['bookings.validation.exceptions_too_many'])
      expect(
        keysOf(
          policy({
            exceptions: [
              { categoryId: CATEGORY, mode: 'reject' },
              { categoryId: CATEGORY, mode: 'advisory' },
            ],
          }),
        ),
      ).toEqual(['bookings.validation.exception_duplicate'])
      expect(issuesOf(policy({ exceptions: [{ categoryId: 'doctors', mode: 'reject' }] }))).not.toEqual([])
    })

    it('takes 100 source settings and refuses more or a source listed twice', () => {
      const sources = (total: number) =>
        Array.from({ length: total }, (_, index) => ({ sourceId: `source_${index}`, inUse: true }))

      expect(issuesOf(policy({ sources: sources(100) }))).toEqual([])
      expect(keysOf(policy({ sources: sources(101) }))).toEqual(['bookings.validation.sources_too_many'])
      expect(
        keysOf(
          policy({
            sources: [
              { sourceId: 'maintenance', inUse: true },
              { sourceId: 'maintenance', inUse: false },
            ],
          }),
        ),
      ).toEqual(['bookings.validation.source_duplicate'])
    })

    it('reads a missing severity as no severity and refuses an unknown one', () => {
      const parsed = bookingsSettingsSaveSchema.parse(
        policy({
          sources: [
            { sourceId: 'maintenance', inUse: true },
            { sourceId: 'calendar', inUse: false, severity: 'blocking' },
          ],
        }),
      )

      expect(parsed).toMatchObject({
        sources: [
          { sourceId: 'calendar', inUse: false, severity: 'blocking' },
          { sourceId: 'maintenance', inUse: true, severity: null },
        ],
      })
      expect(issuesOf(policy({ sources: [{ sourceId: 'maintenance', inUse: true, severity: 'fatal' }] }))).not.toEqual([])
      expect(issuesOf(policy({ sources: [{ sourceId: 'maintenance' }] }))).not.toEqual([])
    })

    it('refuses to switch the unavailability source off, and names the field', () => {
      const issues = issuesOf(policy({ sources: [{ sourceId: 'unavailability', inUse: false }] }))

      expect(issues.map((issue) => issue.params?.i18nKey)).toEqual(['bookings.validation.source_always_in_use'])
      expect(issues[0].path).toEqual(['sources', 0, 'inUse'])
      expect(issuesOf(policy({ sources: [{ sourceId: 'unavailability', inUse: true }] }))).toEqual([])
    })

    it('takes 100 provider settings and refuses more or a provider listed twice', () => {
      const providers = (total: number) =>
        Array.from({ length: total }, (_, index) => ({ providerKey: `provider_${index}`, inUse: true }))

      expect(issuesOf(policy({ providers: providers(100) }))).toEqual([])
      expect(keysOf(policy({ providers: providers(101) }))).toEqual(['bookings.validation.providers_too_many'])
      expect(
        keysOf(
          policy({
            providers: [
              { providerKey: 'staff', inUse: true },
              { providerKey: 'staff', inUse: false },
            ],
          }),
        ),
      ).toEqual(['bookings.validation.provider_duplicate'])
      expect(issuesOf(policy({ providers: [{ providerKey: 'staff', inUse: 'yes' }] }))).not.toEqual([])
    })
  })

  it('has a translation for every message key it can raise, in every locale', () => {
    const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../validators.ts'), 'utf8')
    const keys = [...source.matchAll(/translated\('([a-z_]+)'/g)].map((match: RegExpMatchArray) => `bookings.validation.${match[1]}`)

    expect(keys.length).toBeGreaterThan(10)
    for (const locale of ['en', 'pl', 'de', 'es', 'ko']) {
      const dictionary = require(`../../i18n/${locale}.json`) as Record<string, string>
      expect(keys.filter((key) => !dictionary[key])).toEqual([])
    }
  })
})
