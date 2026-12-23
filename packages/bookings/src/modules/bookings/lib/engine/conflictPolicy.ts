export const CONFLICT_MODES = ['advisory', 'reject'] as const

export type ConflictMode = (typeof CONFLICT_MODES)[number]

const MODE_STRICTNESS: Record<ConflictMode, number> = { advisory: 0, reject: 1 }

export function isConflictMode(value: unknown): value is ConflictMode {
  return typeof value === 'string' && (CONFLICT_MODES as ReadonlyArray<string>).includes(value)
}

export function stricterMode(first: ConflictMode, second: ConflictMode): ConflictMode {
  return MODE_STRICTNESS[first] >= MODE_STRICTNESS[second] ? first : second
}

function categoryMode(
  categoryModes: Readonly<Record<string, ConflictMode>>,
  categoryId: string | null | undefined,
): ConflictMode | undefined {
  if (!categoryId || !Object.hasOwn(categoryModes, categoryId)) return undefined
  const mode: unknown = categoryModes[categoryId]
  return isConflictMode(mode) ? mode : undefined
}

export function resolveConflictMode(input: {
  defaultMode: ConflictMode
  categoryModes: Readonly<Record<string, ConflictMode>>
  participantCategoryIds: ReadonlyArray<string | null | undefined>
}): ConflictMode {
  if (input.participantCategoryIds.length === 0) return input.defaultMode
  return input.participantCategoryIds
    .map((categoryId) => categoryMode(input.categoryModes, categoryId) ?? input.defaultMode)
    .reduce(stricterMode)
}
