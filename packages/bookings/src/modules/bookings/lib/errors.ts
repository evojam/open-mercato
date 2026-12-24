import { CrudHttpError } from '@open-mercato/shared/lib/crud/errors'

const ERROR_STATUS = {
  time_zone_required: 400,
  unknown_category: 400,
  unknown_source: 400,
  unknown_provider: 400,
  settings_required: 409,
} as const

export type BookingsErrorCode = keyof typeof ERROR_STATUS

export const BOOKINGS_ERROR_CODES = Object.keys(ERROR_STATUS) as BookingsErrorCode[]

export const INVALID_INPUT_CODE = 'invalid_input'

export function bookingsErrorKey(code: BookingsErrorCode): string {
  return `bookings.errors.${code}`
}

export function bookingsError(code: BookingsErrorCode, extra: Record<string, unknown> = {}): CrudHttpError {
  return new CrudHttpError(ERROR_STATUS[code], { ...extra, error: bookingsErrorKey(code), code })
}
