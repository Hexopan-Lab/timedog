export interface Task {
  id: string
  text: string
  done: boolean
  doneAt: number | null
  priority: boolean
  day: string
  meetingId: string | null
  createdAt: number
  seconds: number
}

export interface Note {
  id: string
  text: string
  createdAt: number
}

export interface Meeting {
  id: string
  day: string
  title: string
  time: string
  // NOTE: length in minutes; absent on meetings saved without one, which count as DEFAULT_MINUTES
  minutes?: number
  notes: Note[]
  createdAt: number
}

export interface Running {
  taskId: string
  since: number
}

export interface Data {
  version: 1
  tasks: Task[]
  meetings: Meeting[]
  running: Running | null
}

export const emptyData = (): Data => ({ version: 1, tasks: [], meetings: [], running: null })

export interface Api {
  platform: string
  load(): Promise<Data>
  save(data: Data): Promise<void>
  saveSync(data: Data): void
}

declare global {
  interface Window {
    timedog: Api
  }
}
