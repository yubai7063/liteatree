import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, CircleCheck, CircleX, Copy, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import { copyText } from './copy'

type Tone = 'bad' | 'warn' | 'ok' | 'info'
const toneIcon: Record<Tone, LucideIcon> = { bad: CircleX, warn: TriangleAlert, ok: CircleCheck, info: Info }

/** Inline message box (auth.html `.msg`). */
export function Msg({ tone, icon, children }: { tone: Tone; icon?: LucideIcon; children: ReactNode }) {
  const Icon = icon ?? toneIcon[tone]
  return (
    <div className={'msg ' + tone} role={tone === 'bad' || tone === 'warn' ? 'alert' : 'status'}>
      <Icon className="ico s" aria-hidden />
      <span>{children}</span>
    </div>
  )
}

export function CopyButton({ text, label = '复制', className = 'btn sm' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState<null | boolean>(null)
  useEffect(() => {
    if (done === null) return
    const timer = setTimeout(() => setDone(null), 1600)
    return () => clearTimeout(timer)
  }, [done])
  return (
    <button type="button" className={className} onClick={async () => setDone(await copyText(text))}>
      {done ? <Check className="ico s" aria-hidden /> : <Copy className="ico s" aria-hidden />}
      <span>{done === null ? label : done ? '已复制' : '复制失败，请长按选择'}</span>
    </button>
  )
}

/** Modal built on <dialog>: Esc and backdrop clicks call onClose unless `locked`. */
export function Dialog({ onClose, locked, labelledBy, children, className = '' }: {
  onClose: () => void; locked?: boolean; labelledBy: string; children: ReactNode; className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} className={'modal ' + className} aria-labelledby={labelledBy}
      onCancel={e => { e.preventDefault(); if (!locked) onClose() }}
      onClick={e => { if (e.target === e.currentTarget && !locked) onClose() }}>
      <div className="card">{children}</div>
    </dialog>
  )
}

export function Switch({ checked, onChange, label, disabled }: {
  checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean
}) {
  return <button type="button" className="switch" role="switch" aria-checked={checked} aria-label={label}
    disabled={disabled} onClick={() => onChange(!checked)} />
}

export function Seg<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string; icon?: LucideIcon }[]; onChange: (v: T) => void; label: string
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(o => (
        <button type="button" key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.icon && <o.icon className="ico s" aria-hidden />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Transient status line at the bottom of the screen. */
export function useToast() {
  const [toast, setToast] = useState<{ text: ReactNode; tone: Tone; id: number } | null>(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.tone === 'bad' ? 6000 : 3200)
    return () => clearTimeout(timer)
  }, [toast])
  const show = (text: ReactNode, tone: Tone = 'ok') => setToast({ text, tone, id: Date.now() })
  const view = toast && (
    <div className={'toast ' + toast.tone} key={toast.id} role="status" aria-live="polite">
      {(() => { const Icon = toneIcon[toast.tone]; return <Icon className="ico s" aria-hidden /> })()}
      <span>{toast.text}</span>
    </div>
  )
  return { show, view }
}
