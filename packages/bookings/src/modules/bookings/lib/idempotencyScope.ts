export const IDEMPOTENCY_SCOPE_KINDS = ['user', 'page'] as const

export type IdempotencyScopeKind = (typeof IDEMPOTENCY_SCOPE_KINDS)[number]

export type IdempotencyScope = `${IdempotencyScopeKind}:${string}`

export type IdempotencyScopeOwner = { kind: IdempotencyScopeKind; id: string }

const SCOPE_SEPARATOR = ':'

function buildScope(kind: IdempotencyScopeKind, id: string): IdempotencyScope {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new Error(`[internal] An idempotency scope needs the id of the ${kind} that writes`)
  }
  return `${kind}${SCOPE_SEPARATOR}${id}`
}

export function userIdempotencyScope(userId: string): IdempotencyScope {
  return buildScope('user', userId)
}

export function pageIdempotencyScope(pageId: string): IdempotencyScope {
  return buildScope('page', pageId)
}

export function parseIdempotencyScope(scope: string): IdempotencyScopeOwner | null {
  const separatorAt = scope.indexOf(SCOPE_SEPARATOR)
  if (separatorAt <= 0) return null
  const kind = IDEMPOTENCY_SCOPE_KINDS.find((candidate) => candidate === scope.slice(0, separatorAt))
  const id = scope.slice(separatorAt + 1)
  if (!kind || id.trim() === '') return null
  return { kind, id }
}

export function isIdempotencyScope(value: unknown): value is IdempotencyScope {
  return typeof value === 'string' && parseIdempotencyScope(value) !== null
}
