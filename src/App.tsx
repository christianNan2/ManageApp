import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'

type TaskStatus = 'Open' | 'In Progress' | 'Done'
type TaskPriority = 'High' | 'Medium' | 'Low'

type Task = {
  id: string
  title: string
  description?: string
  category: string
  priority: TaskPriority
  status: TaskStatus
  dueDate?: string
  createdAt: string
  updatedAt?: string
}

type Toast = {
  id: string
  message: string
  tone: 'success' | 'error' | 'info'
}

type TaskForm = {
  title: string
  description: string
  category: string
  priority: TaskPriority
  status: TaskStatus
  dueDate: string
}

const STORAGE = {
  tasks: 'taskflow-tasks',
  categories: 'taskflow-categories',
  theme: 'taskflow-theme',
}

const defaultCategories = [
  'Uni',
  'Work',
  'Personal',
  'Fitness',
  'Finance',
  'Projects',
  'Other',
]

const statusColumns: TaskStatus[] = ['Open', 'In Progress', 'Done']
const statusFilterOptions = ['All', ...statusColumns] as const
const priorityFilterOptions: Array<'All' | TaskPriority> = [
  'All',
  'High',
  'Medium',
  'Low',
]

const emptyForm: TaskForm = {
  title: '',
  description: '',
  category: defaultCategories[0],
  priority: 'Medium',
  status: 'Open',
  dueDate: '',
}

const priorityStyles: Record<TaskPriority, string> = {
  High: 'border-[var(--danger)] text-[var(--danger)]',
  Medium: 'border-[var(--warning)] text-[var(--warning)]',
  Low: 'border-[var(--success)] text-[var(--success)]',
}

const statusStyles: Record<TaskStatus, string> = {
  Open: 'text-[var(--accent)]',
  'In Progress': 'text-[var(--warning)]',
  Done: 'text-[var(--success)]',
}

const priorityRank: Record<TaskPriority, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
}

function getInitialTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') {
    return 'dark'
  }
  const stored = window.localStorage.getItem(STORAGE.theme)
  if (stored === 'dark' || stored === 'light') {
    return stored
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function readTasks(): Task[] {
  if (typeof window === 'undefined') return []
  const raw = window.localStorage.getItem(STORAGE.tasks)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((task) => Boolean(task?.id && task?.title))
  } catch {
    return []
  }
}

function readCategories(): string[] {
  if (typeof window === 'undefined') return defaultCategories
  const raw = window.localStorage.getItem(STORAGE.categories)
  if (!raw) return defaultCategories
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return defaultCategories
    const cleaned = parsed
      .map((value) => String(value).trim())
      .filter((value) => value.length > 0)
    return cleaned.length ? cleaned : defaultCategories
  } catch {
    return defaultCategories
  }
}

function isValidDate(value: string) {
  if (!value) return true
  const parsed = new Date(`${value}T00:00:00`)
  return Number.isFinite(parsed.getTime())
}

function formatDateLabel(date?: string) {
  if (!date) return 'No due date'
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB')
}

function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme)
  const [tasks, setTasks] = useState<Task[]>(() => readTasks())
  const [categories, setCategories] = useState<string[]>(() => readCategories())
  const [activeCategory, setActiveCategory] = useState('All')
  const [activeStatus, setActiveStatus] = useState<typeof statusFilterOptions[number]>(
    'All',
  )
  const [activePriority, setActivePriority] = useState<'All' | TaskPriority>(
    'All',
  )
  const [showTodayOnly, setShowTodayOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'createdAt'>(
    'dueDate',
  )
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [categoryInput, setCategoryInput] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [formState, setFormState] = useState<TaskForm>(emptyForm)
  const [formErrors, setFormErrors] = useState<{ title?: string; dueDate?: string }>(
    {},
  )
  const [toasts, setToasts] = useState<Toast[]>([])
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)
  const [detailTask, setDetailTask] = useState<Task | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const root = document.documentElement
    const isDark = theme === 'dark'
    root.classList.toggle('dark', isDark)
    root.dataset.theme = theme
    window.localStorage.setItem(STORAGE.theme, theme)
  }, [theme])

  useEffect(() => {
    window.localStorage.setItem(STORAGE.tasks, JSON.stringify(tasks))
  }, [tasks])

  useEffect(() => {
    window.localStorage.setItem(STORAGE.categories, JSON.stringify(categories))
  }, [categories])

  const showToast = (message: string, tone: Toast['tone'] = 'info') => {
    const id = crypto.randomUUID()
    setToasts((prev) => [...prev, { id, message, tone }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id))
    }, 3200)
  }

  const handleAddCategory = () => {
    const value = categoryInput.trim()
    if (!value) return
    if (categories.some((category) => category.toLowerCase() === value.toLowerCase())) {
      showToast('Category already exists.', 'error')
      return
    }
    setCategories((prev) => [...prev, value])
    setCategoryInput('')
    showToast('Category added.', 'success')
  }

  const openNewTask = () => {
    setEditingTask(null)
    setFormState({ ...emptyForm, category: categories[0] || defaultCategories[0] })
    setFormErrors({})
    setIsFormOpen(true)
  }

  const openEditTask = (task: Task) => {
    setEditingTask(task)
    setFormState({
      title: task.title,
      description: task.description ?? '',
      category: task.category,
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate ?? '',
    })
    setFormErrors({})
    setIsFormOpen(true)
  }

  const saveTask = () => {
    const trimmedTitle = formState.title.trim()
    const nextErrors: { title?: string; dueDate?: string } = {}
    if (!trimmedTitle) {
      nextErrors.title = 'Title is required.'
    }
    if (!isValidDate(formState.dueDate)) {
      nextErrors.dueDate = 'Invalid due date.'
    }
    setFormErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const now = new Date().toISOString()
    if (editingTask) {
      setTasks((prev) =>
        prev.map((task) =>
          task.id === editingTask.id
            ? {
                ...task,
                title: trimmedTitle,
                description: formState.description.trim() || undefined,
                category: formState.category,
                priority: formState.priority,
                status: formState.status,
                dueDate: formState.dueDate || undefined,
                updatedAt: now,
              }
            : task,
        ),
      )
      showToast('Task updated.', 'success')
    } else {
      const newTask: Task = {
        id: crypto.randomUUID(),
        title: trimmedTitle,
        description: formState.description.trim() || undefined,
        category: formState.category,
        priority: formState.priority,
        status: formState.status,
        dueDate: formState.dueDate || undefined,
        createdAt: now,
        updatedAt: now,
      }
      setTasks((prev) => [newTask, ...prev])
      showToast('Task created.', 'success')
    }
    setIsFormOpen(false)
  }

  const confirmDelete = (task: Task) => {
    setDeleteTarget(task)
  }

  const performDelete = () => {
    if (!deleteTarget) return
    setTasks((prev) => prev.filter((task) => task.id !== deleteTarget.id))
    showToast('Task deleted.', 'success')
    setDeleteTarget(null)
  }

  const toggleDone = (task: Task) => {
    const nextStatus: TaskStatus = task.status === 'Done' ? 'Open' : 'Done'
    setTasks((prev) =>
      prev.map((item) =>
        item.id === task.id
          ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
          : item,
      ),
    )
  }

  const handleDragStart = (taskId: string) => {
    setDraggingId(taskId)
  }

  const handleDrop = (status: TaskStatus) => {
    if (!draggingId) return
    setTasks((prev) =>
      prev.map((task) =>
        task.id === draggingId
          ? { ...task, status, updatedAt: new Date().toISOString() }
          : task,
      ),
    )
    setDraggingId(null)
  }

  const handleExport = () => {
    const payload = { tasks, categories }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'taskflow-export.json'
    link.click()
    URL.revokeObjectURL(url)
    showToast('Export ready.', 'success')
  }

  const handleImport = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result))
        if (Array.isArray(parsed?.tasks)) {
          setTasks(parsed.tasks)
        }
        if (Array.isArray(parsed?.categories)) {
          setCategories(parsed.categories)
        }
        showToast('Import completed.', 'success')
      } catch {
        showToast('Import failed. Invalid JSON.', 'error')
      }
    }
    reader.readAsText(file)
    event.target.value = ''
  }

  const todayLabel = new Date().toISOString().slice(0, 10)

  const filteredTasks = useMemo(() => {
    const term = search.trim().toLowerCase()
    return tasks.filter((task) => {
      const matchesCategory =
        activeCategory === 'All' || task.category === activeCategory
      const matchesStatus = activeStatus === 'All' || task.status === activeStatus
      const matchesPriority =
        activePriority === 'All' || task.priority === activePriority
      const matchesToday = !showTodayOnly || task.dueDate === todayLabel
      const matchesTerm =
        term.length === 0 ||
        task.title.toLowerCase().includes(term) ||
        task.description?.toLowerCase().includes(term)
      return (
        matchesCategory &&
        matchesStatus &&
        matchesPriority &&
        matchesToday &&
        matchesTerm
      )
    })
  }, [
    tasks,
    activeCategory,
    activeStatus,
    activePriority,
    showTodayOnly,
    search,
    todayLabel,
  ])

  const sortedTasks = useMemo(() => {
    const sorted = [...filteredTasks]
    sorted.sort((a, b) => {
      if (sortBy === 'priority') {
        const diff = priorityRank[b.priority] - priorityRank[a.priority]
        return sortDir === 'asc' ? -diff : diff
      }
      if (sortBy === 'createdAt') {
        const diff =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        return sortDir === 'asc' ? diff : -diff
      }
      const aDate = a.dueDate ? new Date(`${a.dueDate}T00:00:00`).getTime() : 0
      const bDate = b.dueDate ? new Date(`${b.dueDate}T00:00:00`).getTime() : 0
      if (!aDate && !bDate) return 0
      if (!aDate) return 1
      if (!bDate) return -1
      return sortDir === 'asc' ? aDate - bDate : bDate - aDate
    })
    return sorted
  }, [filteredTasks, sortBy, sortDir])

  const stats = useMemo(() => {
    const total = tasks.length
    const done = tasks.filter((task) => task.status === 'Done').length
    const open = tasks.filter((task) => task.status !== 'Done').length
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const overdue = tasks.filter((task) => {
      if (!task.dueDate || task.status === 'Done') return false
      const due = new Date(`${task.dueDate}T00:00:00`)
      return due < today
    }).length
    const progress = total === 0 ? 0 : Math.round((done / total) * 100)
    return { total, done, open, overdue, progress }
  }, [tasks])

  const visibleColumns =
    activeStatus === 'All' ? statusColumns : [activeStatus as TaskStatus]

  const todayTasks = tasks.filter((task) => task.dueDate === todayLabel)

  const emptyState = tasks.length === 0
  const noMatches = tasks.length > 0 && filteredTasks.length === 0

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-6 py-5 shadow-[var(--shadow-soft)] md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
              Task manager
            </p>
            <h1 className="text-2xl font-semibold text-[var(--text-strong)] md:text-3xl">
              TaskFlow
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              Capture priorities, track progress, stay calm.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tasks"
                className="h-10 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text-strong)] outline-none transition focus:border-[var(--accent)]"
              />
            </div>
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="h-10 rounded-xl border border-[var(--border)] px-3 text-sm font-semibold text-[var(--text-strong)] transition hover:border-[var(--accent)]"
            >
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            <button
              type="button"
              onClick={openNewTask}
              className="h-10 rounded-xl border border-[var(--accent)] px-4 text-sm font-semibold text-[var(--text-strong)] transition hover:bg-[var(--accent)] hover:text-black"
            >
              New task
            </button>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[270px_1fr]">
          <aside className="flex flex-col gap-4">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-soft)]">
              <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
                Filters
              </p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                    Category
                  </label>
                  <select
                    value={activeCategory}
                    onChange={(event) => setActiveCategory(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                  >
                    <option value="All">All</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                    Status
                  </label>
                  <select
                    value={activeStatus}
                    onChange={(event) =>
                      setActiveStatus(event.target.value as typeof activeStatus)
                    }
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                  >
                    {statusFilterOptions.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                    Priority
                  </label>
                  <select
                    value={activePriority}
                    onChange={(event) =>
                      setActivePriority(event.target.value as typeof activePriority)
                    }
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                  >
                    {priorityFilterOptions.map((priority) => (
                      <option key={priority} value={priority}>
                        {priority}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTodayOnly((prev) => !prev)}
                  className={`w-full rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                    showTodayOnly
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : 'border-[var(--border)] text-[var(--text-muted)]'
                  }`}
                >
                  Today ({todayTasks.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('All')
                    setActiveStatus('All')
                    setActivePriority('All')
                    setShowTodayOnly(false)
                    setSearch('')
                  }}
                  className="w-full rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--text-strong)] transition hover:border-[var(--accent)]"
                >
                  Clear filters
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-soft)]">
              <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
                Categories
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {categories.map((category) => (
                  <span
                    key={category}
                    className="rounded-full border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-muted)]"
                  >
                    {category}
                  </span>
                ))}
              </div>
              <div className="mt-4 flex gap-2">
                <input
                  value={categoryInput}
                  onChange={(event) => setCategoryInput(event.target.value)}
                  placeholder="Add category"
                  className="h-9 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text-strong)]"
                />
                <button
                  type="button"
                  onClick={handleAddCategory}
                  className="h-9 rounded-xl border border-[var(--accent)] px-3 text-sm font-semibold text-[var(--text-strong)] transition hover:bg-[var(--accent)] hover:text-black"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-soft)]">
              <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
                Quick stats
              </p>
              <div className="mt-3 space-y-2 text-sm text-[var(--text-muted)]">
                <div className="flex items-center justify-between">
                  <span>Open tasks</span>
                  <span className="text-[var(--text-strong)]">{stats.open}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Done</span>
                  <span className="text-[var(--text-strong)]">{stats.done}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Overdue</span>
                  <span className="text-[var(--danger)]">{stats.overdue}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-soft)]">
              <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
                Data tools
              </p>
              <div className="mt-3 grid gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--text-strong)] transition hover:border-[var(--accent)]"
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--text-strong)] transition hover:border-[var(--accent)]"
                >
                  Import JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={handleImport}
                />
              </div>
            </div>
          </aside>

          <main className="flex flex-col gap-6">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-soft)]">
                <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
                  Total tasks
                </p>
                <p className="mt-4 text-3xl font-semibold text-[var(--text-strong)]">
                  {stats.total}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-soft)]">
                <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
                  Open
                </p>
                <p className="mt-4 text-3xl font-semibold text-[var(--text-strong)]">
                  {stats.open}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-soft)]">
                <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
                  Done
                </p>
                <p className="mt-4 text-3xl font-semibold text-[var(--text-strong)]">
                  {stats.done}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-soft)]">
                <p className="text-xs uppercase tracking-[0.32em] text-[var(--text-muted)]">
                  Progress
                </p>
                <p className="mt-4 text-3xl font-semibold text-[var(--text-strong)]">
                  {stats.progress}%
                </p>
                <div className="mt-3 h-2 rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-2 rounded-full bg-[var(--accent)]"
                    style={{ width: `${stats.progress}%` }}
                  />
                </div>
              </div>
            </section>

            <section className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-[var(--text-strong)]">
                  Task board
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  Drag cards between columns to update status.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(event.target.value as typeof sortBy)
                  }
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                >
                  <option value="dueDate">Sort by due date</option>
                  <option value="priority">Sort by priority</option>
                  <option value="createdAt">Sort by created date</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                  }
                  className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-semibold text-[var(--text-strong)] transition hover:border-[var(--accent)]"
                >
                  {sortDir === 'asc' ? 'Ascending' : 'Descending'}
                </button>
              </div>
            </section>

            {emptyState ? (
              <section className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] p-10 text-center">
                <h3 className="text-xl font-semibold text-[var(--text-strong)]">
                  No tasks yet.
                </h3>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Create your first task and stay focused today.
                </p>
                <button
                  type="button"
                  onClick={openNewTask}
                  className="mt-6 rounded-xl border border-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--text-strong)] transition hover:bg-[var(--accent)] hover:text-black"
                >
                  Create task
                </button>
              </section>
            ) : null}

            {noMatches ? (
              <section className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] p-6 text-center text-sm text-[var(--text-muted)]">
                No matching tasks found.
              </section>
            ) : null}

            {!emptyState ? (
              <section className="grid gap-4 lg:grid-cols-3">
                {visibleColumns.map((status) => (
                  <div
                    key={status}
                    className="flex min-h-[360px] flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => handleDrop(status)}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--text-muted)]">
                        {status}
                      </h3>
                      <span className="text-xs text-[var(--text-muted)]">
                        {sortedTasks.filter((task) => task.status === status).length}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col gap-3">
                      {sortedTasks
                        .filter((task) => task.status === status)
                        .map((task) => {
                          const isOverdue =
                            task.dueDate &&
                            new Date(`${task.dueDate}T00:00:00`) <
                              new Date(`${todayLabel}T00:00:00`) &&
                            task.status !== 'Done'
                          return (
                            <article
                              key={task.id}
                              draggable
                              onDragStart={() => handleDragStart(task.id)}
                              onDragEnd={() => setDraggingId(null)}
                              className="task-card flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <h4 className="text-base font-semibold text-[var(--text-strong)]">
                                    {task.title}
                                  </h4>
                                  <p className="mt-1 text-sm text-[var(--text-muted)]">
                                    {task.description || 'No description added.'}
                                  </p>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={task.status === 'Done'}
                                  onChange={() => toggleDone(task)}
                                  className="mt-1 h-4 w-4 accent-[var(--accent)]"
                                />
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="rounded-full border border-[var(--border)] px-2 py-1 text-[var(--text-muted)]">
                                  {task.category}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-1 font-semibold ${priorityStyles[task.priority]}`}
                                >
                                  {task.priority}
                                </span>
                                <span
                                  className={`rounded-full border border-[var(--border)] px-2 py-1 font-semibold ${statusStyles[task.status]}`}
                                >
                                  {task.status}
                                </span>
                                {task.dueDate ? (
                                  <span className="rounded-full border border-[var(--border)] px-2 py-1 text-[var(--text-muted)]">
                                    Due {formatDateLabel(task.dueDate)}
                                  </span>
                                ) : null}
                                {isOverdue ? (
                                  <span className="rounded-full border border-[var(--danger)] px-2 py-1 text-[var(--danger)]">
                                    Overdue
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-3 text-xs font-semibold text-[var(--text-muted)]">
                                <button
                                  onClick={() => openEditTask(task)}
                                  className="rounded-lg border border-[var(--border)] px-3 py-1 transition hover:border-[var(--accent)]"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => setDetailTask(task)}
                                  className="rounded-lg border border-[var(--border)] px-3 py-1 transition hover:border-[var(--accent)]"
                                >
                                  Details
                                </button>
                                <button
                                  onClick={() => confirmDelete(task)}
                                  className="rounded-lg border border-[var(--border)] px-3 py-1 transition hover:border-[var(--danger)] hover:text-[var(--danger)]"
                                >
                                  Delete
                                </button>
                              </div>
                            </article>
                          )
                        })}
                    </div>
                  </div>
                ))}
              </section>
            ) : null}
          </main>
        </div>
      </div>

      {isFormOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[var(--text-strong)]">
                {editingTask ? 'Edit task' : 'New task'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-sm text-[var(--text-muted)]"
              >
                Close
              </button>
            </div>
            <div className="mt-4 grid gap-4">
              <div>
                <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                  Title
                </label>
                <input
                  value={formState.title}
                  onChange={(event) =>
                    setFormState((prev) => ({ ...prev, title: event.target.value }))
                  }
                  className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                />
                {formErrors.title ? (
                  <p className="mt-1 text-xs text-[var(--danger)]">
                    {formErrors.title}
                  </p>
                ) : null}
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                  Description
                </label>
                <textarea
                  value={formState.description}
                  onChange={(event) =>
                    setFormState((prev) => ({
                      ...prev,
                      description: event.target.value,
                    }))
                  }
                  rows={3}
                  className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                    Category
                  </label>
                  <select
                    value={formState.category}
                    onChange={(event) =>
                      setFormState((prev) => ({
                        ...prev,
                        category: event.target.value,
                      }))
                    }
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                  >
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                    Priority
                  </label>
                  <select
                    value={formState.priority}
                    onChange={(event) =>
                      setFormState((prev) => ({
                        ...prev,
                        priority: event.target.value as TaskPriority,
                      }))
                    }
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                    Status
                  </label>
                  <select
                    value={formState.status}
                    onChange={(event) =>
                      setFormState((prev) => ({
                        ...prev,
                        status: event.target.value as TaskStatus,
                      }))
                    }
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                  >
                    {statusColumns.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase text-[var(--text-muted)]">
                    Due date
                  </label>
                  <input
                    type="date"
                    value={formState.dueDate}
                    onChange={(event) =>
                      setFormState((prev) => ({
                        ...prev,
                        dueDate: event.target.value,
                      }))
                    }
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-strong)]"
                  />
                  {formErrors.dueDate ? (
                    <p className="mt-1 text-xs text-[var(--danger)]">
                      {formErrors.dueDate}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text-strong)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveTask}
                className="rounded-xl border border-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--text-strong)] transition hover:bg-[var(--accent)] hover:text-black"
              >
                Save task
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-[var(--shadow-soft)]">
            <h3 className="text-lg font-semibold text-[var(--text-strong)]">
              Delete task?
            </h3>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Do you really want to delete "{deleteTarget.title}"?
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--text-strong)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={performDelete}
                className="rounded-xl border border-[var(--danger)] px-4 py-2 text-sm font-semibold text-[var(--danger)]"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {detailTask ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[var(--text-strong)]">
                {detailTask.title}
              </h3>
              <button
                type="button"
                onClick={() => setDetailTask(null)}
                className="text-sm text-[var(--text-muted)]"
              >
                Close
              </button>
            </div>
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              {detailTask.description || 'No description provided.'}
            </p>
            <div className="mt-4 grid gap-2 text-sm text-[var(--text-muted)]">
              <div className="flex items-center justify-between">
                <span>Category</span>
                <span className="text-[var(--text-strong)]">{detailTask.category}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Priority</span>
                <span className="text-[var(--text-strong)]">{detailTask.priority}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Status</span>
                <span className="text-[var(--text-strong)]">{detailTask.status}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Due date</span>
                <span className="text-[var(--text-strong)]">
                  {formatDateLabel(detailTask.dueDate)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Created</span>
                <span className="text-[var(--text-strong)]">
                  {new Date(detailTask.createdAt).toLocaleString('en-GB')}
                </span>
              </div>
              {detailTask.updatedAt ? (
                <div className="flex items-center justify-between">
                  <span>Updated</span>
                  <span className="text-[var(--text-strong)]">
                    {new Date(detailTask.updatedAt).toLocaleString('en-GB')}
                  </span>
                </div>
              ) : null}
            </div>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  openEditTask(detailTask)
                  setDetailTask(null)
                }}
                className="rounded-xl border border-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--text-strong)] transition hover:bg-[var(--accent)] hover:text-black"
              >
                Edit task
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="fixed right-6 top-6 z-50 flex w-72 flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`rounded-xl border px-3 py-2 text-sm shadow-[var(--shadow-soft)] ${
              toast.tone === 'success'
                ? 'border-[var(--success)] text-[var(--success)]'
                : toast.tone === 'error'
                ? 'border-[var(--danger)] text-[var(--danger)]'
                : 'border-[var(--border)] text-[var(--text-strong)]'
            } bg-[var(--card)]`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  )
}

export default App
