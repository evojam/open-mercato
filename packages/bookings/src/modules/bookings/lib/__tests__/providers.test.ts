import {
  getBookingsSubjectProvider,
  listBookingsSubjectProviders,
  registerBookingsSubjectProvider,
  resetBookingsSubjectProvidersForTests,
} from '../providers'

describe('bookings subject providers', () => {
  beforeEach(() => {
    resetBookingsSubjectProvidersForTests()
  })

  it('starts empty and lists providers in the order they registered', () => {
    expect(listBookingsSubjectProviders()).toEqual([])

    registerBookingsSubjectProvider({ key: 'resources' })
    registerBookingsSubjectProvider({ key: 'staff' })

    expect(listBookingsSubjectProviders().map((provider) => provider.key)).toEqual(['resources', 'staff'])
    expect(getBookingsSubjectProvider('staff')).toEqual({ key: 'staff' })
    expect(getBookingsSubjectProvider('staff_teams')).toBeUndefined()
  })

  it('keeps the first provider registered under a key and ignores one without a key', () => {
    const first = { key: 'resources' }
    registerBookingsSubjectProvider(first)
    registerBookingsSubjectProvider({ key: 'resources' })
    registerBookingsSubjectProvider({ key: ' ' })

    expect(listBookingsSubjectProviders()).toEqual([first])
    expect(getBookingsSubjectProvider('resources')).toBe(first)
  })

  it('is one registry for every copy of the module in the process', () => {
    registerBookingsSubjectProvider({ key: 'resources' })
    let otherCopy: typeof import('../providers') | undefined
    jest.isolateModules(() => {
      otherCopy = require('../providers')
    })

    expect(otherCopy?.listBookingsSubjectProviders().map((provider) => provider.key)).toEqual(['resources'])
  })
})
