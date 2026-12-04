import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowUp, Check, ChevronLeft, ChevronRight, Play, Plus, Square, X } from 'lucide-react'
import type { Meeting, Task } from '@shared/types'
import {
  addMeeting, addTask, boot, dismissUndo, editMeeting, editTask, parseDay, removeMeeting, removeTask, setDay, shiftDay, syncToday,
  togglePriority, toggleTask, toggleTimer, undo, useStore
} from './store'

const useNow = (active: boolean, every = 1000): number => {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => tick((n) => n + 1), every)
    return () => clearInterval(timer)
  }, [active, every])
  return Date.now()
}

const pad = (n: number): string => String(n).padStart(2, '0')
const hhmm = (at: number): string => {
  const d = new Date(at)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const clock = (seconds: number): string => {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

const spent = (seconds: number): string => {
  if (seconds < 60) return '<1m'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return h > 0 ? `${h}h ${pad(m)}m` : `${m}m`
}

const shortDay = (key: string): string => parseDay(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

const focusId = (id: string): void => document.getElementById(id)?.focus()
const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-row]')]

const moveFocus = (from: HTMLElement, by: 1 | -1): void => {
  const scope = [...(from.closest('.panel')?.querySelectorAll<HTMLElement>('[data-row]') ?? [])]
  scope[scope.indexOf(from) + by]?.focus()
}

const sideFocus = (from: HTMLElement, side: 'left' | 'right'): void => {
  const target = document.querySelector<HTMLElement>(`.panel.${side} [data-row]`)
  if (target !== null && !target.closest('.panel')?.contains(from)) target.focus()
}

// NOTE: a row that disappears after an action hands the focus to the row that takes its place
const keepFocus = (from: HTMLElement, action: () => void): void => {
  const index = rows().indexOf(from)
  action()
  requestAnimationFrame(() => {
    if (document.contains(from)) return
    const all = rows()
    all[Math.min(index, all.length - 1)]?.focus()
  })
}

function Edit({ value, onDone }: { value: string; onDone: (next: string | null) => void }) {
  return (
    <input
      className="edit"
      defaultValue={value}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => onDone(e.currentTarget.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') onDone(null)
      }}
    />
  )
}

function TaskRow({ task, label }: { task: Task; label?: string }) {
  const running = useStore((s) => s.data.running)
  const active = running?.taskId === task.id
  const now = useNow(active)
  const [editing, setEditing] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  const seconds = task.seconds + (active && running !== null ? Math.max(0, Math.floor((now - running.since) / 1000)) : 0)

  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return
    const el = e.currentTarget
    const key = e.key.toLowerCase()
    if (key === ' ' || key === 'enter' || key === 'x') toggleTask(task.id)
    else if (key === 'p') togglePriority(task.id)
    else if (key === 's') toggleTimer(task.id)
    else if (key === 'e') setEditing(true)
    else if (key === 'backspace' || key === 'delete') keepFocus(el, () => removeTask(task.id))
    else if (key === 'arrowdown') moveFocus(el, 1)
    else if (key === 'arrowup') moveFocus(el, -1)
    else if (key === 'arrowright') sideFocus(el, 'right')
    else if (key === 'arrowleft') sideFocus(el, 'left')
    else return
    e.preventDefault()
  }

  return (
    <div ref={row} className={`row${task.done ? ' done' : ''}${task.priority ? ' priority' : ''}${active ? ' active' : ''}`} data-row tabIndex={0} onKeyDown={onKey}>
      <button className="check" tabIndex={-1} aria-label={task.done ? 'Mark as not done' : 'Mark as done'} onClick={() => toggleTask(task.id)}>
        {task.done && <Check size={12} strokeWidth={3.2} />}
      </button>
      <div className="body">
        {editing ? (
          <Edit
            value={task.text}
            onDone={(next) => {
              if (next !== null) editTask(task.id, next)
              setEditing(false)
              row.current?.focus()
            }}
          />
        ) : (
          <span className="text" onDoubleClick={() => setEditing(true)}>
            {task.text}
          </span>
        )}
        {label !== undefined && <span className="label">{label}</span>}
      </div>
      {(seconds > 0 || active) && <span className="time">{active ? clock(seconds) : spent(seconds)}</span>}
      <span className="actions">
        {!task.done && (
          <button tabIndex={-1} title={active ? 'Stop timer (S)' : 'Start timer (S)'} className={active ? 'on' : ''} onClick={() => toggleTimer(task.id)}>
            {active ? <Square size={10} fill="currentColor" /> : <Play size={11} fill="currentColor" />}
          </button>
        )}
        <button tabIndex={-1} title="Priority (P)" className={task.priority ? 'on' : ''} onClick={() => togglePriority(task.id)}>
          <ArrowUp size={13} strokeWidth={2.4} />
        </button>
        <button tabIndex={-1} title="Delete" onClick={() => removeTask(task.id)}>
          <X size={13} />
        </button>
      </span>
    </div>
  )
}

const openFirst = (a: Task, b: Task): number => Number(a.done) - Number(b.done) || a.createdAt - b.createdAt
const byTime = (a: Meeting, b: Meeting): number => a.time.localeCompare(b.time) || a.createdAt - b.createdAt

function Group({ title, count, children }: { title: string; count: string; children: ReactNode }) {
  return (
    <section data-kind={title.toLowerCase()}>
      <h3>
        {title}
        <span>{count}</span>
      </h3>
      {children}
    </section>
  )
}

const ratio = (list: Task[]): string => `${list.filter((t) => t.done).length}/${list.length}`

function TodayPanel() {
  const day = useStore((s) => s.day)
  const today = useStore((s) => s.today)
  const tasks = useStore((s) => s.data.tasks)
  const meetings = useStore((s) => s.data.meetings)
  const [text, setText] = useState('')
  const [priority, setPriority] = useState(false)
  const titleOf = useMemo(() => new Map(meetings.map((m) => [m.id, m.title])), [meetings])
  const start = parseDay(today).getTime()

  const own = tasks.filter((t) => t.day === day && (t.meetingId === null || !titleOf.has(t.meetingId)))
  const priorities = own.filter((t) => t.priority).sort(openFirst)
  const others = own.filter((t) => !t.priority).sort(openFirst)
  // NOTE: anything left open on an earlier day follows you until it is ticked; it stays visible for the rest of the day it was ticked on
  const pending = day < today ? [] : tasks.filter((t) => t.day < today && (!t.done || (day === today && (t.doneAt ?? 0) >= start))).sort((a, b) => Number(a.done) - Number(b.done) || Number(b.priority) - Number(a.priority) || a.day.localeCompare(b.day) || a.createdAt - b.createdAt)
  const source = (t: Task): string => [shortDay(t.day), t.meetingId === null ? '' : (titleOf.get(t.meetingId) ?? '')].filter(Boolean).join(' · ')
  const total = own.length + pending.length

  const submit = (): void => {
    const value = text.trim()
    if (value === '') return
    const urgent = /^!\s*/.test(value) || /\s*!$/.test(value)
    addTask(value.replace(/^!\s*/, '').replace(/\s*!$/, ''), { priority: priority || urgent, day })
    setText('')
  }

  return (
    <div className="panel left">
      <div className="panel-head">
        <h2>{day === today ? 'My day' : 'Tasks'}</h2>
        {total > 0 && <span className="pill">{[...own, ...pending].filter((t) => !t.done).length} open</span>}
      </div>
      <div className={`field${priority ? ' urgent' : ''}`}>
        <Plus size={15} />
        <input
          id="composer"
          value={text}
          autoFocus
          spellCheck={false}
          placeholder={priority ? 'A priority for the day' : 'Add a task'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Tab' && !e.shiftKey) {
              e.preventDefault()
              setPriority(!priority)
            } else if (e.key === 'Enter') submit()
            else if (e.key === 'Escape') {
              if (text !== '') setText('')
              else e.currentTarget.blur()
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              document.querySelector<HTMLElement>('.panel.left [data-row]')?.focus()
            }
          }}
        />
        <button className={`flag${priority ? ' on' : ''}`} tabIndex={-1} title="Priority (Tab)" onClick={() => setPriority(!priority)}>
          <ArrowUp size={12} strokeWidth={2.6} />
          Priority
        </button>
      </div>
      <div className="panel-body">
        {total === 0 && (
          <div className="empty">
            <strong>{day === today ? 'A clear day.' : 'Nothing here.'}</strong>
            <span>{day === today ? 'Start with the few things that matter most.' : 'No tasks on this day.'}</span>
          </div>
        )}
        {pending.length > 0 && (
          <Group title="Pending" count={`${pending.filter((t) => !t.done).length} left from earlier`}>
            {pending.map((t) => (
              <TaskRow key={t.id} task={t} label={source(t)} />
            ))}
          </Group>
        )}
        {priorities.length > 0 && (
          <Group title="Priorities" count={ratio(priorities)}>
            {priorities.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </Group>
        )}
        {others.length > 0 && (
          <Group title="Tasks" count={ratio(others)}>
            {others.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </Group>
        )}
      </div>
    </div>
  )
}

function MeetingBlock({ meeting, tasks, last }: { meeting: Meeting; tasks: Task[]; last: boolean }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const left = tasks.filter((t) => !t.done).length

  const submit = (): void => {
    const value = text.trim()
    if (value === '') return
    const urgent = /^!\s*/.test(value) || /\s*!$/.test(value)
    addTask(value.replace(/^!\s*/, '').replace(/\s*!$/, ''), { priority: urgent, meetingId: meeting.id, day: meeting.day })
    setText('')
  }

  return (
    <div className={`block${last ? ' last' : ''}`}>
      <div className="tl meeting-head">
        <span className="tl-time">{meeting.time}</span>
        <span className="tl-dot big" />
        <div className="meeting-title">
          {editing ? (
            <Edit
              value={meeting.title}
              onDone={(next) => {
                if (next !== null) editMeeting(meeting.id, next)
                setEditing(false)
              }}
            />
          ) : (
            <strong onDoubleClick={() => setEditing(true)}>{meeting.title}</strong>
          )}
          {tasks.length > 0 && <span className={`pill${left === 0 ? ' ok' : ''}`}>{left === 0 ? 'all done' : `${left} to do`}</span>}
          <span className="actions">
            <button tabIndex={-1} title="Delete meeting" onClick={() => removeMeeting(meeting.id)}>
              <X size={13} />
            </button>
          </span>
        </div>
      </div>
      {tasks.map((t) => (
        <div className="tl" key={t.id}>
          <span className="tl-time dim">{hhmm(t.createdAt)}</span>
          <span className={`tl-dot${t.done ? ' ok' : ''}`} />
          <TaskRow task={t} />
        </div>
      ))}
      <div className="tl add">
        <span className="tl-time" />
        <span className="tl-dot plus" />
        <input
          id={`m-${meeting.id}`}
          value={text}
          spellCheck={false}
          placeholder={tasks.length === 0 ? `What do you have to do after ${meeting.title}?` : 'Add another task'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
            else if (e.key === 'Escape') {
              if (text !== '') setText('')
              else e.currentTarget.blur()
            }
          }}
        />
      </div>
    </div>
  )
}

function MeetingsPanel() {
  const day = useStore((s) => s.day)
  const today = useStore((s) => s.today)
  const tasks = useStore((s) => s.data.tasks)
  const allMeetings = useStore((s) => s.data.meetings)
  const [text, setText] = useState('')
  const now = useNow(day === today, 30000)
  const meetings = useMemo(() => allMeetings.filter((m) => m.day === day).sort(byTime), [allMeetings, day])
  const nowLabel = hhmm(now)
  const nowIndex = day === today ? meetings.filter((m) => m.time <= nowLabel).length : -1

  const submit = (): void => {
    const id = addMeeting(text, day)
    if (id === null) return
    setText('')
    requestAnimationFrame(() => {
      focusId(`m-${id}`)
      document.getElementById(`m-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  const marker = (
    <div className="tl now-line" key="now">
      <span className="tl-time">{nowLabel}</span>
      <span className="tl-dot" />
      <span className="rule">now</span>
    </div>
  )

  return (
    <div className="panel right">
      <div className="panel-head">
        <h2>Meetings</h2>
        {meetings.length > 0 && <span className="pill">{meetings.length}</span>}
      </div>
      <div className="field">
        <Plus size={15} />
        <input
          id="meeting"
          value={text}
          spellCheck={false}
          placeholder="New meeting, with a time if you like: Lab sync 14:00"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
            else if (e.key === 'Escape') {
              if (text !== '') setText('')
              else e.currentTarget.blur()
            }
          }}
        />
      </div>
      <div className="panel-body">
        {meetings.length === 0 ? (
          <div className="empty">
            <strong>No meetings yet.</strong>
            <span>Add one when it starts, then type the tasks you are given.</span>
          </div>
        ) : (
          <div className="timeline">
            {meetings.map((m, i) => [
              i === nowIndex ? marker : null,
              <MeetingBlock key={m.id} meeting={m} tasks={tasks.filter((t) => t.meetingId === m.id).sort((a, b) => a.createdAt - b.createdAt)} last={i === meetings.length - 1 && nowIndex !== meetings.length} />
            ])}
            {nowIndex === meetings.length && marker}
          </div>
        )}
      </div>
    </div>
  )
}

function NowBar() {
  const running = useStore((s) => s.data.running)
  const task = useStore((s) => (s.data.running === null ? undefined : s.data.tasks.find((t) => t.id === s.data.running?.taskId)))
  const now = useNow(running !== null)
  if (running === null || task === undefined) return null
  const seconds = task.seconds + Math.max(0, Math.floor((now - running.since) / 1000))
  return (
    <button className="now" title="Stop timer" onClick={() => toggleTimer(task.id)}>
      <i />
      <span>{task.text}</span>
      <b>{clock(seconds)}</b>
    </button>
  )
}

function Ring({ done, total }: { done: number; total: number }) {
  const r = 9
  const c = 2 * Math.PI * r
  return (
    <div className="ring" title={`${done} of ${total} done`}>
      <svg width="26" height="26" viewBox="0 0 26 26">
        <circle cx="13" cy="13" r={r} className="track" />
        <circle cx="13" cy="13" r={r} className="value" strokeDasharray={c} strokeDashoffset={c * (1 - (total === 0 ? 0 : done / total))} transform="rotate(-90 13 13)" />
      </svg>
      <span>
        <b>{done}</b>/{total}
      </span>
    </div>
  )
}

function Header() {
  const day = useStore((s) => s.day)
  const today = useStore((s) => s.today)
  const tasks = useStore((s) => s.data.tasks)
  const date = parseDay(day)
  const name = day === today ? 'Today' : day === shiftDay(today, -1) ? 'Yesterday' : day === shiftDay(today, 1) ? 'Tomorrow' : date.toLocaleDateString(undefined, { weekday: 'long' })
  const start = parseDay(today).getTime()
  const scope = tasks.filter((t) => t.day === day || (day === today && t.day < today && (!t.done || (t.doneAt ?? 0) >= start)))
  const done = scope.filter((t) => t.done).length

  return (
    <header>
      <div className="date">
        <strong>{name}</strong>
        <span>{date.toLocaleDateString(undefined, { weekday: day === today ? 'long' : undefined, month: 'long', day: 'numeric' })}</span>
      </div>
      <NowBar />
      <div className="right">
        {scope.length > 0 && <Ring done={done} total={scope.length} />}
        <div className="nav">
          <button title="Previous day" onClick={() => setDay(shiftDay(day, -1))}>
            <ChevronLeft size={15} />
          </button>
          <button className={`today${day === today ? ' on' : ''}`} title="Back to today" onClick={() => setDay(today)}>
            Today
          </button>
          <button title="Next day" onClick={() => setDay(shiftDay(day, 1))}>
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </header>
  )
}

function UndoToast() {
  const pending = useStore((s) => s.undo)
  useEffect(() => {
    if (pending === null) return
    const timer = setTimeout(dismissUndo, 6000)
    return () => clearTimeout(timer)
  }, [pending])
  if (pending === null) return null
  return (
    <button className="toast" onClick={undo}>
      Deleted <b>Undo</b>
    </button>
  )
}

export function App() {
  const loaded = useStore((s) => s.loaded)

  useEffect(() => {
    void boot()
    const timer = setInterval(syncToday, 30000)
    const onFocus = (): void => syncToday()
    window.addEventListener('focus', onFocus)
    const onKey = (e: globalThis.KeyboardEvent): void => {
      const mod = e.metaKey || e.ctrlKey
      const typing = e.target instanceof HTMLInputElement
      const key = e.key.toLowerCase()
      const { day, today } = useStore.getState()
      if (mod && key === 't') setDay(today)
      else if (mod && key === 'z' && !typing && useStore.getState().undo !== null) undo()
      else if (mod && (key === 'n' || key === 'k')) focusId('composer')
      else if (mod && key === 'm') focusId('meeting')
      else if (mod && e.key === '[') setDay(shiftDay(day, -1))
      else if (mod && e.key === ']') setDay(shiftDay(day, 1))
      else if (!mod && !typing && (key === '/' || key === 'n')) focusId('composer')
      else if (!mod && !typing && key === 'm') focusId('meeting')
      else if (!mod && !typing && e.key === 'ArrowDown' && document.activeElement === document.body) rows()[0]?.focus()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  if (!loaded) return <div className="app" />
  return (
    <div className="app">
      <Header />
      <div className="board">
        <TodayPanel />
        <MeetingsPanel />
      </div>
      <UndoToast />
    </div>
  )
}
