import { create } from 'zustand'
import { emptyData, type Data, type Meeting, type Task } from '@shared/types'

const pad = (n: number): string => String(n).padStart(2, '0')

export const dayKey = (d = new Date()): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const parseDay = (key: string): Date => {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const shiftDay = (key: string, by: number): string => {
  const d = parseDay(key)
  d.setDate(d.getDate() + by)
  return dayKey(d)
}

export type View = 'plan' | 'work'

interface State {
  data: Data
  loaded: boolean
  view: View
  today: string
  day: string
  open: string | null
  undo: Data | null
}

export const useStore = create<State>()(() => ({ data: emptyData(), loaded: false, view: 'plan', today: dayKey(), day: dayKey(), open: null, undo: null }))

const set = useStore.setState
const get = useStore.getState
const id = (): string => crypto.randomUUID()

const change = (fn: (d: Data) => Data, undoable = false): void => {
  const { data } = get()
  set({ data: fn(data), undo: undoable ? data : null })
}

const settle = (d: Data, now = Date.now()): Data => {
  if (d.running === null) return d
  const { taskId, since } = d.running
  const add = Math.max(0, Math.floor((now - since) / 1000))
  return { ...d, running: null, tasks: d.tasks.map((t) => (t.id === taskId ? { ...t, seconds: t.seconds + add } : t)) }
}

const patchTask = (taskId: string, patch: Partial<Task>): void => change((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) }))

const patchMeeting = (meetingId: string, fn: (m: Meeting) => Meeting): void => change((d) => ({ ...d, meetings: d.meetings.map((m) => (m.id === meetingId ? fn(m) : m)) }))

export const addTask = (text: string, opts: { priority?: boolean; meetingId?: string | null; day?: string } = {}): void => {
  const clean = text.trim()
  if (clean === '') return
  const task: Task = { id: id(), text: clean, done: false, doneAt: null, priority: opts.priority ?? false, day: opts.day ?? get().today, meetingId: opts.meetingId ?? null, createdAt: Date.now(), seconds: 0 }
  change((d) => ({ ...d, tasks: [...d.tasks, task] }))
}

export const toggleTask = (taskId: string): void =>
  change((d) => {
    const base = d.running?.taskId === taskId ? settle(d) : d
    return { ...base, tasks: base.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done, doneAt: t.done ? null : Date.now() } : t)) }
  })

export const togglePriority = (taskId: string): void => {
  const task = get().data.tasks.find((t) => t.id === taskId)
  if (task !== undefined) patchTask(taskId, { priority: !task.priority })
}

export const editTask = (taskId: string, text: string): void => {
  if (text.trim() !== '') patchTask(taskId, { text: text.trim() })
}

export const removeTask = (taskId: string): void =>
  change((d) => {
    const base = d.running?.taskId === taskId ? { ...d, running: null } : d
    return { ...base, tasks: base.tasks.filter((t) => t.id !== taskId) }
  }, true)

export const toggleTimer = (taskId: string): void =>
  change((d) => {
    const wasRunning = d.running?.taskId === taskId
    const base = settle(d)
    return wasRunning ? base : { ...base, running: { taskId, since: Date.now() } }
  })

const TIME = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/

export const addMeeting = (text: string, day: string): string | null => {
  const match = TIME.exec(text)
  const now = new Date()
  const time = match === null ? `${pad(now.getHours())}:${pad(now.getMinutes())}` : `${pad(Number(match[1]))}:${match[2] ?? '00'}`
  const title = text.replace(TIME, '').replace(/\s+(at|@)\s*$/i, '').replace(/\s+/g, ' ').trim()
  if (title === '') return null
  const meeting: Meeting = { id: id(), day, title, time, notes: [], createdAt: Date.now() }
  change((d) => ({ ...d, meetings: [...d.meetings, meeting] }))
  return meeting.id
}

export const editMeeting = (meetingId: string, title: string): void => {
  if (title.trim() !== '') patchMeeting(meetingId, (m) => ({ ...m, title: title.trim() }))
}

export const removeMeeting = (meetingId: string): void => {
  change((d) => ({ ...d, meetings: d.meetings.filter((m) => m.id !== meetingId), tasks: d.tasks.map((t) => (t.meetingId === meetingId ? { ...t, meetingId: null } : t)) }), true)
  if (get().open === meetingId) set({ open: null })
}

export const addNote = (meetingId: string, text: string): void => {
  const clean = text.trim()
  if (clean !== '') patchMeeting(meetingId, (m) => ({ ...m, notes: [...m.notes, { id: id(), text: clean, createdAt: Date.now() }] }))
}

export const editNote = (meetingId: string, noteId: string, text: string): void => {
  if (text.trim() !== '') patchMeeting(meetingId, (m) => ({ ...m, notes: m.notes.map((n) => (n.id === noteId ? { ...n, text: text.trim() } : n)) }))
}

export const removeNote = (meetingId: string, noteId: string): void =>
  change((d) => ({ ...d, meetings: d.meetings.map((m) => (m.id === meetingId ? { ...m, notes: m.notes.filter((n) => n.id !== noteId) } : m)) }), true)

export const noteToTask = (meetingId: string, noteId: string): void =>
  change((d) => {
    const meeting = d.meetings.find((m) => m.id === meetingId)
    const note = meeting?.notes.find((n) => n.id === noteId)
    if (meeting === undefined || note === undefined) return d
    const task: Task = { id: id(), text: note.text, done: false, doneAt: null, priority: false, day: meeting.day, meetingId, createdAt: note.createdAt, seconds: 0 }
    return { ...d, tasks: [...d.tasks, task], meetings: d.meetings.map((m) => (m.id === meetingId ? { ...m, notes: m.notes.filter((n) => n.id !== noteId) } : m)) }
  })

export const undo = (): void => {
  const { undo: previous } = get()
  if (previous !== null) set({ data: previous, undo: null })
}

export const dismissUndo = (): void => set({ undo: null })

export const setView = (view: View): void => set({ view })
export const setDay = (day: string): void => set({ day, open: null })
export const setOpen = (open: string | null): void => set({ open })

export const syncToday = (): void => {
  const now = dayKey()
  const { today, day } = get()
  if (now !== today) set({ today: now, day: day === today ? now : day })
}

let timer: ReturnType<typeof setTimeout> | undefined

useStore.subscribe((state, previous) => {
  if (!state.loaded || state.data === previous.data) return
  clearTimeout(timer)
  timer = setTimeout(() => void window.timedog.save(get().data), 250)
})

window.addEventListener('beforeunload', () => {
  if (get().loaded) window.timedog.saveSync(get().data)
})

export const boot = async (): Promise<void> => {
  const raw = await window.timedog.load()
  // NOTE: earlier versions kept free notes inside meetings; they become tasks so nothing is lost
  const moved: Task[] = raw.meetings.flatMap((m) => m.notes.map((n) => ({ id: n.id, text: n.text, done: false, doneAt: null, priority: false, day: m.day, meetingId: m.id, createdAt: n.createdAt, seconds: 0 })))
  const data: Data = moved.length === 0 ? raw : { ...raw, tasks: [...raw.tasks, ...moved], meetings: raw.meetings.map((m) => ({ ...m, notes: [] })) }
  set({ data, loaded: true })
}
