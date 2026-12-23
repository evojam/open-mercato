import {
  isIdempotencyScope,
  pageIdempotencyScope,
  parseIdempotencyScope,
  userIdempotencyScope,
} from '../idempotencyScope'

const USER = '0b6f1f0e-52a1-4d38-9a6e-3c6c2f0a9d11'
const OTHER_USER = '7a0e8a52-5a3c-4a55-8b0b-0d5d1a2b3c4d'

describe('idempotency scope', () => {
  it('carries the user who writes, so the same key from another user is independent', () => {
    expect(userIdempotencyScope(USER)).toBe(`user:${USER}`)
    expect(userIdempotencyScope(USER)).not.toBe(userIdempotencyScope(OTHER_USER))
    expect(parseIdempotencyScope(userIdempotencyScope(USER))).toEqual({ kind: 'user', id: USER })
  })

  it('keeps a user and a public page with the same id apart', () => {
    expect(pageIdempotencyScope(USER)).toBe(`page:${USER}`)
    expect(pageIdempotencyScope(USER)).not.toBe(userIdempotencyScope(USER))
    expect(parseIdempotencyScope(pageIdempotencyScope(USER))).toEqual({ kind: 'page', id: USER })
  })

  it('keeps the whole id of a writer whose id has a colon, as an API key has', () => {
    const scope = userIdempotencyScope(`api_key:${USER}`)

    expect(scope).toBe(`user:api_key:${USER}`)
    expect(parseIdempotencyScope(scope)).toEqual({ kind: 'user', id: `api_key:${USER}` })
  })

  it('refuses to build a scope without a writer', () => {
    expect(() => userIdempotencyScope('')).toThrow(/needs the id of the user/)
    expect(() => userIdempotencyScope('   ')).toThrow(/needs the id of the user/)
    expect(() => pageIdempotencyScope('')).toThrow(/needs the id of the page/)
  })

  it('does not read a route name or a bare kind as a scope', () => {
    expect(parseIdempotencyScope('bookings.create')).toBeNull()
    expect(parseIdempotencyScope('user:')).toBeNull()
    expect(parseIdempotencyScope('user')).toBeNull()
    expect(parseIdempotencyScope(`organization:${USER}`)).toBeNull()
    expect(parseIdempotencyScope(`:${USER}`)).toBeNull()
    expect(isIdempotencyScope('bookings.create')).toBe(false)
    expect(isIdempotencyScope(userIdempotencyScope(USER))).toBe(true)
    expect(isIdempotencyScope(null)).toBe(false)
  })
})
