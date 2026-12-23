import {
  CONFLICT_MODES,
  isConflictMode,
  resolveConflictMode,
  stricterMode,
  type ConflictMode,
} from '../conflictPolicy'

describe('conflict policy', () => {
  it('knows advisory and reject, and no confirm mode', () => {
    expect(CONFLICT_MODES).toEqual(['advisory', 'reject'])
    expect(isConflictMode('advisory')).toBe(true)
    expect(isConflictMode('reject')).toBe(true)
    expect(isConflictMode('confirm')).toBe(false)
    expect(isConflictMode(undefined)).toBe(false)
  })

  it('orders reject above advisory', () => {
    expect(stricterMode('advisory', 'reject')).toBe('reject')
    expect(stricterMode('reject', 'advisory')).toBe('reject')
    expect(stricterMode('advisory', 'advisory')).toBe('advisory')
  })

  it('takes the default mode from the settings', () => {
    const base = { categoryModes: {}, participantCategoryIds: ['vehicles', null] }

    expect(resolveConflictMode({ ...base, defaultMode: 'advisory' })).toBe('advisory')
    expect(resolveConflictMode({ ...base, defaultMode: 'reject' })).toBe('reject')
  })

  it('lets a category exception win over the default, in both directions', () => {
    expect(
      resolveConflictMode({
        defaultMode: 'advisory',
        categoryModes: { doctors: 'reject' },
        participantCategoryIds: ['doctors'],
      }),
    ).toBe('reject')
    expect(
      resolveConflictMode({
        defaultMode: 'reject',
        categoryModes: { ultrasound: 'advisory' },
        participantCategoryIds: ['ultrasound'],
      }),
    ).toBe('advisory')
  })

  it('applies the stricter mode when participants come from different categories', () => {
    const settings = { defaultMode: 'advisory' as const, categoryModes: { doctors: 'reject' as const } }

    expect(resolveConflictMode({ ...settings, participantCategoryIds: ['doctors', 'ultrasound'] })).toBe('reject')
    expect(resolveConflictMode({ ...settings, participantCategoryIds: ['ultrasound', 'doctors'] })).toBe('reject')
    expect(resolveConflictMode({ ...settings, participantCategoryIds: ['ultrasound'] })).toBe('advisory')
  })

  it('gives a participant without a category the default, which can be the stricter one', () => {
    expect(
      resolveConflictMode({
        defaultMode: 'reject',
        categoryModes: { ultrasound: 'advisory' },
        participantCategoryIds: ['ultrasound', null],
      }),
    ).toBe('reject')
  })

  it('falls back to the default for a reservation without participants', () => {
    expect(resolveConflictMode({ defaultMode: 'reject', categoryModes: {}, participantCategoryIds: [] })).toBe('reject')
  })

  it('reads a category id that names an inherited object key as a category without an exception', () => {
    const inheritedKeys = ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf']

    expect(
      resolveConflictMode({ defaultMode: 'advisory', categoryModes: {}, participantCategoryIds: inheritedKeys }),
    ).toBe('advisory')
    expect(
      resolveConflictMode({
        defaultMode: 'advisory',
        categoryModes: { constructor: 'reject' },
        participantCategoryIds: ['constructor'],
      }),
    ).toBe('reject')
  })

  it('falls back to the default for a stored mode that is not a mode', () => {
    const categoryModes = { vehicles: 'confirm' } as unknown as Record<string, ConflictMode>

    expect(resolveConflictMode({ defaultMode: 'advisory', categoryModes, participantCategoryIds: ['vehicles'] })).toBe(
      'advisory',
    )
  })
})
