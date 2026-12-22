import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'

// The clipboard API is missing on plain HTTP addresses, so older copying stays as the second way.
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const area = Object.assign(document.createElement('textarea'), { value: text })
    document.body.append(area); area.select()
    const done = document.execCommand('copy'); area.remove()
    return done
  }
}

/** `text` is a string, or a function that fetches it. `onManual` receives the text when the browser refuses to copy. */
export function CopyButton({ text, children, className = 'ghost', onManual, onError }) {
  const [done, setDone] = useState(false), [busy, setBusy] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return <button type="button" className={className} disabled={busy} onClick={async () => {
    setBusy(true)
    try {
      const value = typeof text === 'function' ? await text() : text
      if (!await copyText(value)) return onManual(value)
      setDone(true); clearTimeout(timer.current); timer.current = setTimeout(() => setDone(false), 1800)
    } catch (e) { onError?.(e) } finally { setBusy(false) }
  }}>{done ? <Check /> : <Copy />}<span aria-live="polite">{done ? '已复制' : children}</span></button>
}
