import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, History, Play, Plus, Square, Target, X } from 'lucide-react'
import type { Meeting, Task } from '@shared/types'
import {
  addMeeting, addTask, boot, dismissUndo, editMeeting, editTask, parseDay, removeMeeting, removeTask, setDay, shiftDay, syncToday,
  togglePriority, toggleTask, toggleTimer, undo, useStore
} from './store'
import { endOf, fmt, planDay, span, toMin, type Queued, type Slot } from './plan'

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

const daysAgo = (key: string, today: string): number => Math.round((parseDay(today).getTime() - parseDay(key).getTime()) / 86400000)

// Everything left open on earlier days, grouped by the day it was added, newest first.
function Carried({ tasks, today, titleOf }: { tasks: Task[]; today: string; titleOf: Map<string, string> }) {
  const [open, setOpen] = useState(true)
  const left = tasks.filter((t) => !t.done)
  const days = [...new Set(tasks.map((t) => t.day))].sort().reverse()
  const oldest = left.reduce((max, t) => Math.max(max, daysAgo(t.day, today)), 0)

  return (
    <section className={`carry${left.length === 0 ? ' clear' : ''}`}>
      <button className="carry-head" tabIndex={-1} aria-expanded={open} onClick={() => setOpen(!open)}>
        <History size={14} strokeWidth={2.2} />
        <b>Carried over</b>
        <span className="n">{tasks.length === 0 ? 'nothing left from earlier days' : left.length === 0 ? 'all done' : `${left.length} unfinished`}</span>
        {oldest > 1 && <span className="meta">oldest {oldest} days</span>}
        {tasks.length > 0 && <ChevronDown size={14} className={`chev${open ? ' open' : ''}`} />}
      </button>
      {open &&
        days.map((d) => {
          const age = daysAgo(d, today)
          return (
            <div className="carry-day" key={d}>
              <h4 className={age >= 3 ? 'old' : ''}>
                <b>{age === 1 ? 'Yesterday' : `${age} days ago`}</b>
                <span>{parseDay(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
              </h4>
              {tasks
                .filter((t) => t.day === d)
                .map((t) => (
                  <TaskRow key={t.id} task={t} label={t.meetingId === null ? undefined : titleOf.get(t.meetingId)} />
                ))}
            </div>
          )
        })}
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
        {(pending.length > 0 || (day === today && tasks.some((t) => t.day < today))) && <Carried tasks={pending} today={today} titleOf={titleOf} />}
        {total === 0 && (
          <div className={`empty${day === today && tasks.some((t) => t.day < today) ? ' low' : ''}`}>
            <strong>{day === today ? 'A clear day.' : 'Nothing here.'}</strong>
            <span>{day === today ? 'Start with the few things that matter most.' : 'No tasks on this day.'}</span>
          </div>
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

type Phase = 'past' | 'live' | 'ahead' | 'plain'

function MeetingBlock({ meeting, tasks, phase, now }: { meeting: Meeting; tasks: Task[]; phase: Phase; now: number }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const left = tasks.filter((t) => !t.done).length
  const start = toMin(meeting.time)
  const end = endOf(meeting)

  const submit = (): void => {
    const value = text.trim()
    if (value === '') return
    const urgent = /^!\s*/.test(value) || /\s*!$/.test(value)
    addTask(value.replace(/^!\s*/, '').replace(/\s*!$/, ''), { priority: urgent, meetingId: meeting.id, day: meeting.day })
    setText('')
  }

  return (
    <div className={`block ${phase}`}>
      <div className="tl meeting-head">
        <span className="tl-time">{meeting.time}</span>
        <span className="tl-dot big" />
        <div className="meeting-title">
          {editing ? (
            <Edit
              value={`${meeting.title} ${meeting.time}${meeting.minutes === undefined ? '' : `-${fmt(end)}`}`}
              onDone={(next) => {
                if (next !== null) editMeeting(meeting.id, next)
                setEditing(false)
              }}
            />
          ) : (
            <>
              <strong title="Double-click to change the title or time" onDoubleClick={() => setEditing(true)}>
                {meeting.title}
              </strong>
              <span className="dur" title={`${meeting.time} to ${fmt(end)}`}>
                {span(end - start)}
              </span>
            </>
          )}
          {phase === 'live' && <span className="pill live">now · {span(Math.max(1, end - now))} left</span>}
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

// A stretch of free time, with the tasks the plan suggests for it.
function FreeBlock({ slot, until }: { slot: Slot; until?: string }) {
  return (
    <div className="block free">
      <div className="tl free-head">
        <span className="tl-time" />
        <span className="tl-dot plus" />
        <div className="free-title">
          <Target size={13} strokeWidth={2.2} />
          <b>{slot.items.length > 0 ? 'Focus' : 'Free'}</b>
          <span>
            {span(slot.to - slot.from)}
            {until === undefined ? ` until ${fmt(slot.to)}` : ` before ${until}`}
          </span>
        </div>
      </div>
      {slot.items.map((p) => (
        <div className="tl planned" key={p.task.id}>
          <span className="tl-time dim">{fmt(p.at)}</span>
          <span className="tl-dot plus small" />
          <TaskRow task={p.task} label={p.why} />
        </div>
      ))}
    </div>
  )
}

function MeetingsPanel() {
  const day = useStore((s) => s.day)
  const today = useStore((s) => s.today)
  const tasks = useStore((s) => s.data.tasks)
  const running = useStore((s) => s.data.running)
  const allMeetings = useStore((s) => s.data.meetings)
  const [text, setText] = useState('')
  const isToday = day === today
  const clockNow = new Date(useNow(isToday, 15000))
  const now = clockNow.getHours() * 60 + clockNow.getMinutes()
  const meetings = useMemo(() => allMeetings.filter((m) => m.day === day).sort(byTime), [allMeetings, day])
  const tasksOf = (m: Meeting): Task[] => tasks.filter((t) => t.meetingId === m.id).sort((a, b) => a.createdAt - b.createdAt)

  const submit = (): void => {
    const id = addMeeting(text, day)
    if (id === null) return
    setText('')
    requestAnimationFrame(() => {
      focusId(`m-${id}`)
      document.getElementById(`m-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  const field = (
    <div className="field">
      <Plus size={15} />
      <input
        id="meeting"
        value={text}
        spellCheck={false}
        placeholder="New meeting, with a time if you like: Lab sync 14:00-15:00"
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
  )

  let body: ReactNode
  if (!isToday) {
    body =
      meetings.length === 0 ? (
        <div className="empty">
          <strong>No meetings.</strong>
          <span>{day > today ? 'Add the ones you already know about.' : 'Nothing was noted on this day.'}</span>
        </div>
      ) : (
        <div className="timeline">
          {meetings.map((m) => (
            <MeetingBlock key={m.id} meeting={m} tasks={tasksOf(m)} phase="plain" now={now} />
          ))}
        </div>
      )
  } else {
    // NOTE: the order work is suggested in: what is running, today's priorities, old priorities, old tasks, then the rest
    const title = new Map(allMeetings.map((m) => [m.id, m.title]))
    const notYet = new Set(meetings.filter((m) => toMin(m.time) > now).map((m) => m.id))
    const open = tasks.filter((t) => !t.done && t.day <= today && (t.meetingId === null || !notYet.has(t.meetingId)))
    const from = (t: Task): string | undefined => (t.meetingId === null ? undefined : title.get(t.meetingId))
    const old = open.filter((t) => t.day < today).sort((a, b) => a.day.localeCompare(b.day) || a.createdAt - b.createdAt)
    const mine = open.filter((t) => t.day === today).sort((a, b) => a.createdAt - b.createdAt)
    const carried = (t: Task): string => [`Carried from ${shortDay(t.day)}`, from(t)].filter(Boolean).join(' · ')
    const ordered: Queued[] = [
      ...open.filter((t) => t.id === running?.taskId).map((task) => ({ task, why: 'In progress' })),
      ...mine.filter((t) => t.priority).map((task) => ({ task, why: ['Priority', from(task)].filter(Boolean).join(' · ') })),
      ...old.filter((t) => t.priority).map((task) => ({ task, why: carried(task) })),
      ...old.filter((t) => !t.priority).map((task) => ({ task, why: carried(task) })),
      ...mine.filter((t) => !t.priority).map((task) => ({ task, why: from(task) }))
    ]
    const seen = new Set<string>()
    const queue = ordered.filter((q) => !seen.has(q.task.id) && seen.add(q.task.id) !== undefined)
    const plan = planDay(meetings, queue, now)
    const past = meetings.filter((m) => endOf(m) <= now)
    const live = meetings.filter((m) => toMin(m.time) <= now && endOf(m) > now)
    const ahead = meetings.filter((m) => toMin(m.time) > now)
    const next = ahead[0]
    const after = plan.after !== null && plan.after.items.length > 0 ? plan.after : null

    body = (
        <div className="timeline">
          {past.map((m) => (
            <MeetingBlock key={m.id} meeting={m} tasks={tasksOf(m)} phase="past" now={now} />
          ))}
          <div className="tl now-line">
            <span className="tl-time">{fmt(now)}</span>
            <span className="tl-dot" />
            <span className="rule">
              now
              <em>{live[0] !== undefined ? `in ${live[0].title}` : next !== undefined ? `${next.title} in ${span(toMin(next.time) - now)}` : meetings.length > 0 ? 'no more meetings today' : 'no meetings today'}</em>
            </span>
          </div>
          {live.map((m) => (
            <MeetingBlock key={m.id} meeting={m} tasks={tasksOf(m)} phase="live" now={now} />
          ))}
          {ahead.map((m) => {
            const slot = plan.before.get(m.id)
            return [slot !== undefined && <FreeBlock key={`free-${m.id}`} slot={slot} until={m.title} />, <MeetingBlock key={m.id} meeting={m} tasks={tasksOf(m)} phase="ahead" now={now} />]
          })}
          {after !== null && <FreeBlock slot={after} />}
          {meetings.length === 0 && queue.length === 0 && (
            <div className="tl hint">
              <span className="tl-time" />
              <span className="tl-dot plus small" />
              <span>Add a meeting above or a task on the left, and your day is planned here.</span>
            </div>
          )}
          {plan.overflow > 0 && (
            <div className="tl overflow">
              <span className="tl-time" />
              <span className="tl-dot plus small" />
              <span>
                {plan.overflow} more {plan.overflow === 1 ? 'task does' : 'tasks do'} not fit in today
              </span>
            </div>
          )}
        </div>
    )
  }

  return (
    <div className="panel right">
      <div className="panel-head">
        <h2>{isToday ? 'Timeline' : 'Meetings'}</h2>
        {meetings.length > 0 && <span className="pill">{meetings.length === 1 ? '1 meeting' : `${meetings.length} meetings`}</span>}
      </div>
      {field}
      <div className="panel-body">{body}</div>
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
