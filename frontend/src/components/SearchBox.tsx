import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { isTyping, useApp } from '../store'
import {
  CadastralUnavailableError,
  isAbort,
  resolve,
  searchOnEnter,
  suggest,
  type Place,
  type Suggestion,
} from '../lib/geocode'
import { SearchIcon } from './icons'
import { ACTIVE_TILE, FLOAT, Tooltip } from './ui'

const DEBOUNCE_MS = 300
const MIN_CHARS = 3
const MAX_ROWS = 6
/** The collapsed button, so the card can grow out of it and outside clicks on it are ignored. */
const BUTTON_ID = 'sv-search-button'

type Status = 'idle' | 'loading' | 'done' | 'error' | 'cadastral' | 'locate-failed'

const MESSAGES: Partial<Record<Status, string>> = {
  error: 'Can’t reach the search service. Check your connection and try again.',
  cadastral: 'Cadastral search coming soon',
  'locate-failed': 'Couldn’t locate that result. Try another one.',
}

const isPlace = (item: Suggestion | Place): item is Place => 'lng' in item

/* ---------- Icons ---------- */

function ClockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ui-icon)" strokeWidth="1.5" strokeLinecap="round" className="shrink-0">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l2.5 1.6" />
    </svg>
  )
}

function PlaceIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ui-icon)" strokeWidth="1.5" className="shrink-0">
      <path d="M12 20.5s6-5.4 6-10.3a6 6 0 10-12 0c0 4.9 6 10.3 6 10.3z" strokeLinejoin="round" />
      <circle cx="12" cy="10.2" r="2" />
    </svg>
  )
}

function Spinner() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 animate-spin motion-reduce:animate-none">
      <circle cx="12" cy="12" r="9" stroke="var(--ui-track)" strokeWidth="3" />
      <path d="M21 12a9 9 0 00-9-9" stroke="var(--ui-fg-muted)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/* ---------- Collapsed: icon button in the top-left project section ---------- */

export function SearchButton() {
  const open = useApp((s) => s.searchOpen)
  const setOpen = useApp((s) => s.setSearchOpen)
  return (
    <div className="relative group">
      <button
        id={BUTTON_ID}
        type="button"
        aria-label="Search"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`flex items-center justify-center rounded-lg shrink-0 size-8 cursor-pointer ${open ? ACTIVE_TILE : 'hover:bg-ui-track'}`}
      >
        <SearchIcon size={18} color={open ? 'var(--ui-fg)' : undefined} />
      </button>
      <Tooltip label="Search" shortcut="/" side="bottom" hidden={open} />
    </div>
  )
}

/* ---------- Expanded: floating search card ---------- */

/**
 * Always mounted: owns the "/" and Ctrl/⌘+K shortcuts, and renders the card while open.
 * The card opens under the top-left project section, left-aligned with it.
 */
export function SearchPanel() {
  const open = useApp((s) => s.searchOpen)
  const setOpen = useApp((s) => s.setSearchOpen)

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const modK = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k'
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey
      if (!modK && !slash) return
      // Typing "/" in the search field itself, or any other field, is just text.
      if (isTyping(e.target)) return
      e.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  const close = useCallback(() => setOpen(false), [setOpen])
  return open ? <SearchCard onClose={close} /> : null
}

/** Left edge of the top-left project section (left-3), which the card lines up with. */
const CARD_LEFT = 12

function SearchCard({ onClose }: { onClose: () => void }) {
  const left = CARD_LEFT
  const goToPlace = useApp((s) => s.goToPlace)
  const recents = useApp((s) => s.recentSearches)
  const clearRecents = useApp((s) => s.clearRecentSearches)

  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [status, setStatus] = useState<Status>('idle')
  /** A picked suggestion whose coordinates are still being looked up (can take a few seconds). */
  const [locating, setLocating] = useState<string | null>(null)
  const [active, setActive] = useState(-1)

  const cardRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const pickCtrl = useRef<AbortController | null>(null)
  /** Enter pressed while suggestions were still loading: pick the first one when they arrive. */
  const enterPending = useRef(false)
  const listId = useId()

  // Grow out of the collapsed icon (its x position is the animation's start).
  const [fromX] = useState(() => document.getElementById(BUTTON_ID)?.getBoundingClientRect().left ?? left)

  const showRecents = query.trim().length < MIN_CHARS
  const items: (Suggestion | Place)[] = (showRecents ? recents : status === 'done' ? suggestions : []).slice(0, MAX_ROWS)

  useEffect(() => {
    inputRef.current?.focus()
    return () => pickCtrl.current?.abort()
  }, [])

  // Outside click collapses (the icon button toggles on its own).
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element
      if (cardRef.current?.contains(t) || t.closest?.(`#${BUTTON_ID}`)) return
      onClose()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [onClose])

  // Suggestions while typing: 300 ms debounce, 3+ characters, stale requests aborted.
  useEffect(() => {
    const q = query.trim()
    enterPending.current = false
    if (q.length < MIN_CHARS) {
      setSuggestions([])
      setStatus('idle')
      return
    }
    const ctrl = new AbortController()
    setStatus('loading')
    const t = setTimeout(() => {
      suggest(q, ctrl.signal, useApp.getState().mapCenter)
        .then((list) => {
          setSuggestions(list)
          setStatus('done')
          setActive(-1)
          if (enterPending.current) {
            enterPending.current = false
            if (list.length) pick(list[0])
            else fallbackSearch(q)
          }
        })
        .catch((e) => {
          if (isAbort(e)) return
          setSuggestions([])
          setStatus(e instanceof CadastralUnavailableError ? 'cadastral' : 'error')
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
    // Only the query restarts the search; pick / fallbackSearch use refs and stable store actions.
  }, [query])

  async function pick(item: Suggestion | Place) {
    pickCtrl.current?.abort()
    const ctrl = new AbortController()
    pickCtrl.current = ctrl
    if (!isPlace(item)) setLocating(item.title)
    try {
      const place = isPlace(item) ? item : await resolve(item, ctrl.signal)
      goToPlace(place)
      onClose()
    } catch (e) {
      if (!isAbort(e)) setStatus('locate-failed')
    } finally {
      if (pickCtrl.current === ctrl) setLocating(null)
    }
  }

  /** Nominatim (OSM), only on Enter and only when the as-you-type sources found nothing. */
  async function fallbackSearch(q: string) {
    pickCtrl.current?.abort()
    const ctrl = new AbortController()
    pickCtrl.current = ctrl
    setStatus('loading')
    try {
      const list = await searchOnEnter(q, ctrl.signal)
      setSuggestions(list)
      setStatus('done')
      if (list.length === 1) pick(list[0])
    } catch (e) {
      if (!isAbort(e)) setStatus('error')
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!items.length) return
      // Cycles through -1 (nothing highlighted) and 0…n-1.
      const n = items.length + 1
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => ((i + 1 + step + n) % n) - 1)
      return
    }
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (active >= 0 && items[active]) return pick(items[active])
    if (showRecents) return
    if (status === 'loading') {
      enterPending.current = true
      return
    }
    if (suggestions.length) return pick(suggestions[0])
    if (status === 'done' || status === 'idle') fallbackSearch(query.trim())
  }

  const message =
    showRecents ? null
    : status === 'done' && !suggestions.length ? 'No results in Spain'
    : (MESSAGES[status] ?? null)

  return (
    <div
      ref={cardRef}
      role="search"
      // Escape from anywhere in the card (input, ✕, Clear). Marked handled so other
      // Escape listeners (e.g. the analysis start card) leave it alone.
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        onClose()
      }}
      style={{ left, '--sv-from-x': `${fromX - left}px` } as CSSProperties}
      className={`sv-search-card [font-synthesis:none] fixed z-50 top-[76px] w-[380px] rounded-[13px] overflow-hidden antialiased ${FLOAT}`}
    >
      <div className="flex items-center h-11 pl-3 pr-2 gap-2">
        <SearchIcon size={18} />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search a place in Spain"
          aria-expanded={items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search an address, town or cadastral reference in Spain…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(-1)
          }}
          onKeyDown={onKeyDown}
          className="grow min-w-0 bg-transparent outline-none text-ui-fg placeholder:text-ui-fg-muted text-[13px]/4 text-ellipsis"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              setActive(-1)
              inputRef.current?.focus()
            }}
            className="flex items-center justify-center size-6 rounded-lg shrink-0 cursor-pointer hover:bg-ui-track"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" stroke="var(--ui-icon)" strokeWidth="1.5" strokeLinecap="round">
              <path d="M2 2l6 6M8 2L2 8" />
            </svg>
          </button>
        )}
        <kbd className="shrink-0 py-0.5 px-1.5 rounded-[5px] bg-ui-track font-sans font-medium text-ui-fg-muted text-[10px]/3.5">
          Esc
        </kbd>
      </div>

      {(items.length > 0 || message || status === 'loading' || locating) && (
        <div className="border-t border-ui-border p-1.5">
          {showRecents && items.length > 0 && (
            <div className="flex items-center justify-between px-2 pt-1 pb-1.5">
              <span className="font-medium text-ui-fg-muted text-[11px]/3.5">Recent</span>
              <button type="button" onClick={clearRecents} className="text-ui-fg-muted text-[11px]/3.5 cursor-pointer hover:text-ui-fg">
                Clear
              </button>
            </div>
          )}

          {items.length > 0 && (
            <ul id={listId} role="listbox" aria-label={showRecents ? 'Recent searches' : 'Search results'}>
              {items.map((item, i) => (
                <li
                  key={item.key}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onClick={() => pick(item)}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(-1)}
                  className={`flex items-center px-2 py-1.5 gap-2.5 rounded-lg cursor-pointer ${i === active ? ACTIVE_TILE : ''}`}
                >
                  {showRecents ? <ClockIcon /> : <PlaceIcon />}
                  <div className="flex flex-col grow min-w-0">
                    <span className="font-semibold text-ui-fg text-[13px]/4.5 truncate">{item.title}</span>
                    {item.subtitle && <span className="text-ui-fg-muted text-xs/4 truncate">{item.subtitle}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {locating && (
            <p role="status" className="flex items-center gap-2 px-2 py-2 text-ui-fg-muted text-[13px]/4">
              <Spinner />
              <span className="truncate">Locating {locating}…</span>
            </p>
          )}

          {status === 'loading' && !showRecents && (
            <p role="status" className="flex items-center gap-2 px-2 py-2 text-ui-fg-muted text-[13px]/4">
              <Spinner />
              Searching…
            </p>
          )}

          {message && (
            <p role="status" className="px-2 py-2 text-ui-fg-muted text-[13px]/4">
              {message}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
