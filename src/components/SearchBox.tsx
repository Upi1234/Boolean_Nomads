import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useApp } from '../store'
import {
  CadastralUnavailableError,
  SOURCE_ATTRIBUTION,
  isAbort,
  resolve,
  searchOnEnter,
  suggest,
  type Place,
  type Suggestion,
} from '../lib/geocode'

const DEBOUNCE_MS = 300
const MIN_CHARS = 3

type Status = 'idle' | 'loading' | 'done' | 'error' | 'cadastral' | 'locate-failed'

const MESSAGES: Partial<Record<Status, string>> = {
  loading: 'Searching…',
  error: 'Search is unavailable right now. Try again in a moment.',
  cadastral: 'Cadastral search coming soon',
  'locate-failed': 'Couldn’t locate that result. Try another one.',
}

const isPlace = (item: Suggestion | Place): item is Place => 'lng' in item

function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#6B7280" strokeWidth="1.6" strokeLinecap="round" className="shrink-0">
      <circle cx="6" cy="6" r="4.25" />
      <path d="M9.2 9.2L12.5 12.5" />
    </svg>
  )
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#8A9099" strokeWidth="1.4" strokeLinecap="round" className="shrink-0 mt-0.5">
      <circle cx="7" cy="7" r="5.25" />
      <path d="M7 4.2V7l1.9 1.3" />
    </svg>
  )
}

function PinIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#8A9099" strokeWidth="1.4" className="shrink-0 mt-0.5">
      <path d="M7 12.5s4-3.6 4-6.9a4 4 0 10-8 0c0 3.3 4 6.9 4 6.9z" />
      <circle cx="7" cy="5.6" r="1.3" />
    </svg>
  )
}

export function SearchBox({ className = '' }: { className?: string }) {
  const goToPlace = useApp((s) => s.goToPlace)
  const recents = useApp((s) => s.recentSearches)
  const clearRecents = useApp((s) => s.clearRecentSearches)

  /** Text in the field. */
  const [query, setQuery] = useState('')
  /** Text to search for: changes only when the user types, not when a pick fills the field. */
  const [term, setTerm] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [status, setStatus] = useState<Status>('idle')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)

  const inputRef = useRef<HTMLInputElement>(null)
  const pickCtrl = useRef<AbortController | null>(null)
  /** Enter pressed while suggestions were still loading: pick the first one when they arrive. */
  const enterPending = useRef(false)
  const listId = useId()

  const showRecents = term.trim().length < MIN_CHARS
  const items: (Suggestion | Place)[] = showRecents ? recents : status === 'done' ? suggestions : []

  // Suggestions while typing: 300 ms debounce, 3+ characters, stale requests aborted.
  useEffect(() => {
    const q = term.trim()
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
    // Only `term` should restart the search; pick / fallbackSearch use refs and stable store actions.
  }, [term])

  useEffect(() => () => pickCtrl.current?.abort(), [])

  async function pick(item: Suggestion | Place) {
    pickCtrl.current?.abort()
    const ctrl = new AbortController()
    pickCtrl.current = ctrl
    setQuery(item.title)
    setOpen(false)
    setActive(-1)
    try {
      goToPlace(isPlace(item) ? item : await resolve(item, ctrl.signal))
    } catch (e) {
      if (isAbort(e)) return
      setStatus('locate-failed')
      setOpen(true)
    }
  }

  /** Nominatim (OSM) on Enter, used only when the as-you-type sources found nothing. */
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
      if (!items.length) return
      e.preventDefault()
      setOpen(true)
      // Cycles through -1 (nothing highlighted, the typed text) and 0…n-1.
      const step = e.key === 'ArrowDown' ? 1 : -1
      const n = items.length + 1
      setActive((i) => ((i + 1 + step + n) % n) - 1)
      return
    }
    if (e.key === 'Escape') {
      if (open) setOpen(false)
      else inputRef.current?.blur()
      return
    }
    if (e.key !== 'Enter') return
    e.preventDefault()
    setOpen(true)
    if (active >= 0 && items[active]) return pick(items[active])
    if (showRecents) return
    if (status === 'loading') {
      enterPending.current = true
      return
    }
    if (suggestions.length) return pick(suggestions[0])
    if (status === 'done' || status === 'idle') fallbackSearch(term.trim())
  }

  const message =
    showRecents ? null
    : status === 'done' && !suggestions.length ? 'No results'
    : (MESSAGES[status] ?? null)

  const sources = [...new Set(suggestions.map((s) => s.source))]
  const showPanel = open && (items.length > 0 || message !== null)

  return (
    <div className={`relative ${className}`}>
      <div className="flex items-center h-10 px-3 gap-2 rounded-xl bg-white shadow-[0px_2px_12px_#1F232833] focus-within:ring-2 focus-within:ring-[#2F6BFF]/40">
        <SearchIcon />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search location"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search an address, town or cadastral reference in Spain…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setTerm(e.target.value)
            setActive(-1)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="grow min-w-0 bg-transparent outline-none text-black placeholder:text-[#8A9099] text-[13px]/4 text-ellipsis"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            // Keep focus in the field so the recents list opens straight away.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery('')
              setTerm('')
              setActive(-1)
              inputRef.current?.focus()
            }}
            className="flex items-center justify-center size-5 rounded-full shrink-0 text-[#6B7280] hover:bg-[#F2F3F5] cursor-pointer"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M2 2l6 6M8 2L2 8" />
            </svg>
          </button>
        )}
      </div>

      {showPanel && (
        <div
          // Clicks inside the panel must not blur the input (which would close it first).
          onMouseDown={(e) => e.preventDefault()}
          className="absolute left-0 right-0 top-full mt-1.5 py-1.5 rounded-xl bg-white shadow-[0px_6px_24px_#1F23282E] text-xs/4 overflow-hidden"
        >
          {showRecents && items.length > 0 && (
            <div className="flex items-center justify-between px-3 pt-1 pb-1.5">
              <span className="font-semibold text-[#6B7280] text-[11px]/3.5 uppercase tracking-wide">Recent</span>
              <button type="button" onClick={clearRecents} className="text-[#2F6BFF] text-[11px]/3.5 cursor-pointer hover:underline">
                Clear
              </button>
            </div>
          )}

          {items.length > 0 && (
            <ul id={listId} role="listbox" aria-label={showRecents ? 'Recent searches' : 'Search suggestions'}>
              {items.map((item, i) => {
                const outside = isPlace(item) ? false : !item.inCatalonia
                return (
                  <li
                    key={item.key}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onClick={() => pick(item)}
                    onMouseEnter={() => setActive(i)}
                    className={`flex items-start px-3 py-2 gap-2.5 cursor-pointer ${i === active ? 'bg-[#EEF3FF]' : ''}`}
                  >
                    {showRecents ? <ClockIcon /> : <PinIcon />}
                    <div className="flex flex-col grow min-w-0 gap-0.5">
                      <span className="font-semibold text-black text-[13px]/4 truncate">{item.title}</span>
                      {item.subtitle && <span className="text-[#6B7280] text-xs/4 truncate">{item.subtitle}</span>}
                    </div>
                    {outside && (
                      <span className="shrink-0 mt-0.5 text-[#8A9099] text-[11px]/3.5" title="Land analysis is available in Catalonia for now">
                        Map only
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {message && (
            <p role="status" className="px-3 py-2 text-[#6B7280] text-[13px]/4">
              {message}
            </p>
          )}

          {!showRecents && sources.length > 0 && status === 'done' && (
            <p className="px-3 pt-1.5 pb-0.5 mt-1 border-t border-t-[#F2F3F5] text-[#8A9099] text-[11px]/3.5">
              {sources.map((s) => SOURCE_ATTRIBUTION[s]).join(' · ')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
