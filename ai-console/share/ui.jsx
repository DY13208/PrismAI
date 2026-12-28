import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'

// Copy during the click itself. Waiting for the Clipboard API first can spend the user gesture,
// and a refused write then leaves the older copy reporting success with the wrong text.
async function copyText(text) {
  if (copyNow(text)) return true
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}
function copyNow(text) {
  const previous = document.activeElement
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0'
  const host = previous instanceof Element && previous.closest('[role=dialog]') || document.body
  host.append(area)
  area.focus()
  area.select()
  area.setSelectionRange(0, text.length)
  let copied = false
  const take = (event) => { event.clipboardData?.setData('text/plain', text); event.preventDefault(); copied = true }
  document.addEventListener('copy', take, true)
  try { document.execCommand('copy') } catch { copied = false }
  document.removeEventListener('copy', take, true)
  area.remove()
  if (previous instanceof HTMLElement) previous.focus()
  return copied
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
