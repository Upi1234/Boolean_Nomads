import { useRef, useState, type ReactNode } from 'react'
import { Avatar, PEOPLE, type AvatarProps } from './Avatar'
import { useApp, onActivate } from '../store'

/* ---------- Thread message ---------- */

interface Attachment {
  name: string
  size: string
}

export interface MessageProps {
  author: string
  avatar: Pick<AvatarProps, 'initial' | 'bg' | 'fg'>
  meta: string
  body: ReactNode
  attachment?: Attachment
}

function Mention({ children }: { children: ReactNode }) {
  return <span className="text-[#2F6BFF] font-semibold">{children}</span>
}

/** Renders `@Name` tokens in plain text as mentions. */
function withMentions(text: string): ReactNode {
  return text.split(/(@\w+)/g).map((part, i) => (part.startsWith('@') ? <Mention key={i}>{part}</Mention> : part))
}

export function Message({ author, avatar, meta, body, attachment }: MessageProps) {
  return (
    <div className="flex gap-2.5">
      <Avatar {...avatar} />
      <div className={`flex flex-col grow basis-0 ${attachment ? 'gap-1.5' : 'gap-1'}`}>
        <div className="flex items-baseline gap-1.5">
          <span className="font-semibold text-black text-[13px]/4">{author}</span>
          <span className="text-[#6B7280] text-[11px]/3.5">{meta}</span>
        </div>
        {body !== '' && <p className="text-black text-[13px]/4.75">{body}</p>}
        {attachment && (
          <div className="flex items-center self-start py-1.5 px-2.5 rounded-md gap-1.5 border border-[#E3E5E8]">
            <svg width="12" height="12" viewBox="0 0 24 24" className="inline-block shrink-0">
              <path d="M6 3h8l4 4v14H6z" fill="none" stroke="#6B7280" strokeWidth="2" strokeLinejoin="round" />
            </svg>
            <span className="font-medium text-black text-xs/4">{attachment.name}</span>
            <span className="text-[#6B7280] text-[11px]/3.5">{attachment.size}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------- Activity + sign-off ---------- */

export interface ActivityRowProps {
  dot: string
  subject: string
  text: string
}

export function ActivityRow({ dot, subject, text }: ActivityRowProps) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="shrink-0 rounded-full size-1.5" style={{ backgroundColor: dot }} />
      <span className="text-black text-[13px]/4">
        <span className="font-semibold">{subject}</span>
        {text}
      </span>
    </div>
  )
}

export interface SignOffChipProps {
  label: string
  done: boolean
  onToggle?: () => void
}

export function SignOffChip({ label, done, onToggle }: SignOffChipProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={done}
      onClick={onToggle}
      onKeyDown={onToggle && onActivate(onToggle)}
      className={`flex items-center py-1 px-2 rounded-full gap-1 cursor-pointer select-none ${
        done ? 'bg-[#E2F3E9]' : 'bg-[#F2F3F5]'
      }`}
    >
      <span className={`font-medium text-xs/4 ${done ? 'text-[#1F6B3E]' : 'text-[#6B7280]'}`}>
        {done ? `${label} ✓` : `${label} · pending`}
      </span>
    </div>
  )
}

/* ---------- Helpers ---------- */

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

function decisionStatus(pending: string[], decision: 'go' | 'no-go' | null) {
  if (pending.length) {
    const list = pending.map((p) => p.toLowerCase()).join(' and ')
    return `Waiting for ${list} sign-off before deciding`
  }
  if (decision === 'go') return 'Decided: Go'
  if (decision === 'no-go') return 'Decided: No-go'
  return 'All sign-offs in · ready to decide'
}

/* ---------- Panel ---------- */

export function RightPanel() {
  const commentOpen = useApp((s) => s.commentOpen)
  const resolved = useApp((s) => s.resolved)
  const messages = useApp((s) => s.messages)
  const activity = useApp((s) => s.activity)
  const signOffs = useApp((s) => s.signOffs)
  const decision = useApp((s) => s.decision)
  const { closeComment, toggleResolved, sendMessage, toggleSignOff, decide } = useApp.getState()

  const [draft, setDraft] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const pending = signOffs.filter((s) => !s.done).map((s) => s.label)
  const allSigned = pending.length === 0

  const send = () => {
    sendMessage(draft)
    setDraft('')
  }

  const attach = (file: File | undefined) => {
    if (!file) return
    sendMessage(draft, { name: file.name, size: formatSize(file.size) })
    setDraft('')
  }

  return (
    <aside className="wrap-anywhere flex flex-col w-85 shrink-0 bg-white border-l border-l-[#E3E5E8] text-xs/4">
      {commentOpen && (
        <>
          {/* Header */}
          <div className="flex items-center justify-between py-4 px-5 border-b border-b-[#E3E5E8]">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-black text-[15px]/4.5">Comment</h2>
              <span className="text-[#6B7280] text-xs/4">#3 · Slope zone</span>
            </div>
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={toggleResolved}
                aria-pressed={resolved}
                className="flex items-center py-1 px-2 rounded-md gap-1 border border-[#E3E5E8] cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" className="inline-block shrink-0">
                  <path d="M5 12l5 5 9-10" fill="none" stroke="#2E9E5B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="font-medium text-black text-xs/4">{resolved ? 'Resolved' : 'Resolve'}</span>
              </button>
              <button type="button" aria-label="Close" onClick={closeComment} className="cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" className="inline-block shrink-0">
                  <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#6B7280" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </div>

          {/* Thread */}
          <div className="flex flex-col py-4.5 px-5 gap-4.5 max-h-[50%] overflow-y-auto">
            {messages.map((m) => (
              <Message
                key={m.id}
                author={m.author}
                avatar={PEOPLE[m.person]}
                meta={m.meta}
                body={withMentions(m.body)}
                attachment={m.attachment}
              />
            ))}

            {/* Reply box */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send()
              }}
              className="flex items-center justify-between py-2.5 px-3 rounded-lg bg-white border border-[#C9D6FF]"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Reply… @ to mention"
                aria-label="Reply"
                className="grow min-w-0 bg-transparent outline-none text-black placeholder:text-[#8A9099] text-[13px]/4"
              />
              <div className="flex items-center gap-2.5">
                <input
                  ref={fileRef}
                  type="file"
                  hidden
                  onChange={(e) => {
                    attach(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                <svg
                  role="button"
                  tabIndex={0}
                  aria-label="Attach file"
                  onClick={() => fileRef.current?.click()}
                  onKeyDown={onActivate(() => fileRef.current?.click())}
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  className="inline-block shrink-0 cursor-pointer"
                >
                  <path
                    d="M20 11l-8 8a5 5 0 01-7-7l8-8a3 3 0 014 4l-8 8a1 1 0 01-1.5-1.5L15 7"
                    fill="none"
                    stroke="#6B7280"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                <button
                  type="submit"
                  aria-label="Send"
                  className="flex items-center justify-center rounded-full shrink-0 bg-[#2F6BFF] size-6 cursor-pointer"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" className="inline-block shrink-0">
                    <path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </form>
          </div>
        </>
      )}

      {/* Plot activity */}
      <div
        className={`flex flex-col grow basis-0 py-4.5 px-5 gap-3 overflow-y-auto ${
          commentOpen ? 'border-t border-t-[#E3E5E8]' : ''
        }`}
      >
        <h3 className="tracking-[0.06em] font-semibold text-[#6B7280] text-xs/4">PLOT ACTIVITY</h3>
        {activity.map((a) => (
          <ActivityRow key={a.id} dot={a.dot} subject={a.subject} text={a.text} />
        ))}
        <div className="flex flex-col pt-1 gap-2">
          <h3 className="font-semibold text-black text-[13px]/4">Sign-off</h3>
          <div className="flex gap-2">
            {signOffs.map((s) => (
              <SignOffChip key={s.label} {...s} onToggle={() => toggleSignOff(s.label)} />
            ))}
          </div>
        </div>
      </div>

      {/* Decision bar */}
      <div className="flex flex-col py-4 px-5 gap-2.5 bg-[#FAFAFB] border-t border-t-[#E3E5E8]">
        <span className="text-[#6B7280] text-xs/4">{decisionStatus(pending, decision)}</span>
        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={!allSigned}
            aria-pressed={decision === 'no-go'}
            onClick={() => decide('no-go')}
            className={`flex justify-center grow basis-0 py-2.5 rounded-lg border font-semibold text-[13px]/4 ${
              !allSigned
                ? 'border-[#D5D8DD] text-[#8A9099]'
                : decision === 'no-go'
                  ? 'border-[#D64545] bg-[#FBE6E6] text-[#D64545] cursor-pointer'
                  : 'border-[#D5D8DD] text-black cursor-pointer'
            }`}
          >
            No-go
          </button>
          <button
            type="button"
            disabled={!allSigned}
            aria-pressed={decision === 'go'}
            onClick={() => decide('go')}
            className={`flex justify-center grow basis-0 py-2.5 rounded-lg font-semibold text-white text-[13px]/4 ${
              !allSigned ? 'bg-[#AFC4FF]' : decision === 'no-go' ? 'bg-[#AFC4FF] cursor-pointer' : 'bg-[#2F6BFF] cursor-pointer'
            }`}
          >
            Go
          </button>
        </div>
      </div>
    </aside>
  )
}
