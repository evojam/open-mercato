export const CONFLICT_MODES = ['advisory', 'reject'] as const

export type ConflictMode = (typeof CONFLICT_MODES)[number]

const MODE_STRICTNESS: Record<ConflictMode, number> = { advisory: 0, reject: 1 }

export function isConflictMode(value: unknown): value is ConflictMode {
  return typeof value === 'string' && (CONFLICT_MODES as ReadonlyArray<string>).includes(value)
}

export function stricterMode(first: ConflictMode, second: ConflictMode): ConflictMode {
  return MODE_STRICTNESS[first] >= MODE_STRICTNESS[second] ? first : second
}

export function resolveConflictMode(input: {
  defaultMode: ConflictMode
  categoryModes: Readonly<Record<string, ConflictMode>>
  participantCategoryIds: ReadonlyArray<string | null | undefined>
}): ConflictMode {
  if (input.participantCategoryIds.length === 0) return input.defaultMode
  return input.participantCategoryIds
    .map((categoryId) => (categoryId ? input.categoryModes[categoryId] : undefined) ?? input.defaultMode)
    .reduce(stricterMode)
}
