import type { Meeting, Task } from '@shared/types'

export const DEFAULT_MINUTES = 30
// NOTE: tasks carry no estimate, so the plan gives each one half an hour
export const TASK_MINUTES = 30
const DAY = 24 * 60
const WORKDAY_END = 18 * 60

const pad = (n: number): string => String(n).padStart(2, '0')

export const toMin = (time: string): number => {
  const [h = 0, m = 0] = time.split(':').map(Number)
  return h * 60 + m
}
export const fmt = (min: number): string => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`
export const span = (min: number): string => (min < 60 ? `${min}m` : min % 60 === 0 ? `${min / 60}h` : `${Math.floor(min / 60)}h ${min % 60}m`)
export const endOf = (m: Meeting): number => Math.min(DAY, toMin(m.time) + (m.minutes ?? DEFAULT_MINUTES))

export interface Queued {
  task: Task
  why?: string
}
export interface Planned extends Queued {
  at: number
}
export interface Slot {
  from: number
  to: number
  items: Planned[]
}
export interface Plan {
  // free time in front of a meeting, by meeting id
  before: Map<string, Slot>
  // free time after the last meeting
  after: Slot | null
  overflow: number
}

// Lays the queue, in order, into the free time left between now and the end of the day.
export const planDay = (meetings: Meeting[], queue: Queued[], now: number): Plan => {
  const rest = [...queue]
  const fill = (from: number, to: number): Slot => {
    const length = to - from
    const room = length < TASK_MINUTES / 2 ? 0 : Math.max(1, Math.floor(length / TASK_MINUTES))
    return { from, to, items: rest.splice(0, room).map((q, i) => ({ ...q, at: from + i * TASK_MINUTES })) }
  }
  const before = new Map<string, Slot>()
  let cursor = now
  for (const m of meetings) {
    if (endOf(m) <= now) continue
    const start = toMin(m.time)
    if (start - cursor >= 5) before.set(m.id, fill(cursor, start))
    cursor = Math.max(cursor, endOf(m))
  }
  const end = Math.min(DAY, Math.max(WORKDAY_END, cursor + 120))
  const after = end - cursor >= TASK_MINUTES / 2 ? fill(cursor, end) : null
  return { before, after, overflow: rest.length }
}
