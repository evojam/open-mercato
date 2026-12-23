export type BareDate = string

export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

export type WallTime = {
  date: BareDate
  hour: number
  minute: number
  second: number
}

export type InstantRange = {
  from: Date
  to: Date
}

export type DateRange = {
  from: BareDate
  to: BareDate
}
