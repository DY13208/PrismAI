import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, Bot, CalendarDays, Download, FolderArchive, Info, LockKeyhole, LockOpen, Plug, X } from 'lucide-react'
import History from './History.jsx'
import Online from './Online.jsx'
import Sculpture from './Sculpture.jsx'
import Folder from './Folder.jsx'
import CodeSlots from './CodeSlots.jsx'
import { mark } from './mark.mjs'
import { CopyButton } from './ui.jsx'

const base = '/s/' + location.pathname.split('/')[2]
const spectrum = ['#f0473c', '#f39a1d', '#1fae6b', '#2b83f6', '#7d5cf0']
const date = t => new Date(t).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
const deadline = t => new Date(t).toLocaleString('zh-CN', {year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZoneName:'short'})
const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'

function ProductTitle({share}) {
  const dialog = useRef(null)
  const text = share.text?.trim() || ''
  const summary = text.split(/(?<=[。！？])|\r?\n/)[0]
  const paragraphs = text.split(/\r?\n+|(?<=[。！？])(?=\S)/).filter(Boolean)
  return <div className="title">
    <div className="productCopy">
      <div className="productName"><h1>{share.name}</h1><span>{share.label}</span></div>
      {summary && <p>{summary}</p>}
    </div>
    <button type="button" className="moreInfo" aria-haspopup="dialog" aria-label="查看详情" title="查看详情" onClick={() => dialog.current.showModal()}><Info /></button>
    <dialog ref={dialog} aria-labelledby="productName" onClick={e => {
      if (e.target === dialog.current) dialog.current.close()
    }}>
      <div className="infoSheet">
        <button type="button" aria-label="关闭详情" onClick={() => dialog.current.close()}><X /></button>
        <div className="sheetHead"><Info size={25}/><div><h2 id="productName">{share.name}</h2>
        <small>{share.label} · v{share.version}{share.updated > 0 && ` · ${date(share.updated)} 更新`}</small></div></div>
        <div className="sheetText">{paragraphs.map((line,i) => <p key={i}>{line}</p>)}</div>
      </div>
    </dialog>
  </div>
}

async function call(path, body) {
  let r
  try { r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }) }
  catch { throw Error('网络连接失败，请稍后再试。') }
  const data = await r.json().catch(() => null)
  if (!r.ok || !data) throw Object.assign(Error(data?.error || '服务暂时不可用，请稍后再试。'), { status: r.status })
  return data
}

const closed = {
  stopped: ['这个分享已停用', '需要继续使用，请联系把链接发给你的人。'],
  paused: ['这个授权已暂停', '恢复后仍用这个链接打开，请联系发送方。'],
  expired: ['这个分享已到期', '请联系发送方续期。'],
  used: ['下载次数已用完', '请联系发送方增加次数。'],
  empty: ['内容暂时不可用', '发送方正在调整，请稍后再来，或直接联系对方。'],
}

export default function Customer() {
  const [share, setShare] = useState(null), [failed, setFailed] = useState(null)
  const [typed, setTyped] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [codeStatus, setCodeStatus] = useState('idle')
  // Kept only in this tab, to fill in the configuration for using things online.
  const [secret, setSecret] = useState('')
  const [chosen, setChosen] = useState('')
  const [note, setNote] = useState(''), [manual, setManual] = useState('')
  const input = useRef(null), heading = useRef(null)
  const open = !!share?.open
  const load = () => call('/state').then(s => { setShare(s); setFailed(null); document.title = s.name + ' · 棱镜' }, e => setFailed(e))
  useEffect(() => { load() }, [])
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(''), 4000); return () => clearTimeout(t) } }, [note])

  const submit = async (e, code) => {
    e?.preventDefault()
    if (busy) return
    const secretValue = String(code ?? typed).trim()
    if (!secretValue) return setError(`请粘贴${name}。`)
    setBusy(true); setError(''); setCodeStatus('idle')
    try {
      const s = await call('/open', { secret: secretValue })
      if (s.mode === 'key') setSecret(secretValue)
      setCodeStatus('success')
      setTyped(''); setShare(s); setTimeout(() => heading.current?.focus({ preventScroll: true }))
    } catch (e) {
      setError(e.message)
      if (share?.mode !== 'key') setCodeStatus('error')
      else setTimeout(() => input.current?.select())
    } finally { setBusy(false) }
  }
  // A stop, a pause or the last download shows up here first, so the page is read again after a refusal.
  const refused = e => { setNote(e.message); if (e.status) load() }
  const download = async item => {
    setBusy(true); setNote('正在准备下载…')
    try {
      const { path } = await call('/ticket', { item: item?.id ?? null })
      const r = await fetch(path)
      if (!r.ok) throw Object.assign(Error((await r.json().catch(() => null))?.error || '下载失败，请重试。'), { status: r.status })
      const file = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(r.headers.get('content-disposition'))?.[1] || 'package.zip')
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await r.blob()), download: file })
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
      setNote('已开始下载'); load()
    } catch (e) { refused(e instanceof TypeError ? Error('网络连接失败，请稍后再试。') : e) } finally { setBusy(false) }
  }
  const prompt = async () => {
    const { url, expiresAt } = await call('/ticket', { item: null, ai: true })
    const validity = expiresAt === null ? '永久有效' : expiresAt === undefined ? '24 小时内有效' : '有效至 '+deadline(expiresAt)
    return `请帮我安装「${share.name}」v${share.version}。\n下载地址（${validity}）：${url}\n下载后解压，先阅读里面的说明，再安装到你当前使用的客户端，完成后告诉我怎么开始使用。`
  }

  const name = share?.mode === 'key' ? '授权 key' : '提取码'
  const shut = share && !open && share.state !== 'open'
  const items = share?.items || [], many = items.length > 1
  const ways = share?.ways || [], way = ways.includes(chosen) ? chosen : ways[0], files = open && way === 'download'
  const system = share?.label === '系统'
  const spent = open && share.left === 0

  return <div className={'page' + (open ? ' open' : '')}>
    <section className="stage">
      <Sculpture open={open} />
      <div className="brand"><svg viewBox="212.5 194 600 600" aria-hidden="true"><path d={mark} /></svg>棱镜</div>
      {share && <ProductTitle share={share} />}
    </section>

    <main>
      <div className="inner">
        {failed && !share ? <div className="granted"><h2>{failed.status === 404 ? '链接不存在' : '暂时打不开'}</h2><p>{failed.status === 404 ? '请核对链接是否复制完整，或联系把链接发给你的人。' : failed.message}</p>
          {failed.status !== 404 && <div className="get"><button type="button" className="ghost" onClick={load}>重新加载</button></div>}</div>
          : !share ? <p className="wait" role="status">正在打开…</p>
          : shut ? <div className="granted"><h2>{closed[share.state][0]}</h2><p>{closed[share.state][1]}</p></div>
          : !open ? <form onSubmit={submit} noValidate>
            <div className="lockIcon"><LockKeyhole/></div><h2>领取{share.label}</h2><p>输入分享者提供的{name}，解锁后即可{system?'查看系统交付内容':share.mode==='key'?'查看可用的接入方式':'下载安装包'}。</p>
            <label htmlFor={share.mode === 'key' ? 'key' : undefined}>{name}</label>
            {share.mode === 'key' ? <div className={'field' + (error ? ' bad' : '')}>
              <input id="key" ref={input} value={typed} maxLength={200} onChange={e => { setTyped(e.target.value); setError('') }} placeholder={'输入'+name} type="password" autoComplete="off" autoCapitalize="none" spellCheck="false" aria-invalid={!!error} aria-describedby="hint" />
              <button disabled={busy}><LockOpen />解锁</button>
            </div> : <div className="codeUnlock">
              <CodeSlots length={8} value={typed} status={codeStatus} disabled={busy} autoFocus ariaLabel="提取码" slotSize={38} onChange={code => { setTyped(code); if (codeStatus === 'error' && !code) setCodeStatus('idle'); if (error) setError('') }} onComplete={code => submit(null, code)} />
              <button type="submit" className="solid" disabled={busy || typed.length < 8}><LockOpen />解锁</button>
            </div>}
            <p id="hint" className={error ? 'error' : ''} role={error ? 'alert' : undefined}>{error}</p>
          </form> : <div className="granted">
            <div className="status">
              <span className="statusIcon"><BadgeCheck /></span>
              <div>
                <h2 ref={heading} tabIndex={-1}>{share.client ? `已授权给${share.client}` : '已解锁'}</h2>
                <p><CalendarDays />{share.client || way === 'visit' ? share.ends === null ? "永久有效" : `有效期至 ${deadline(share.ends)}` : share.ends === null ? share.left === null ? '可以下载，不限期' : share.left > 0 ? `还可以下载 ${share.left} 次，不限期` : '下载次数已用完，需要再次下载请联系发送方' : share.left === null ? `${deadline(share.ends)} 前可以下载` : share.left > 0 ? `${deadline(share.ends)} 前还可以下载 ${share.left} 次` : '下载次数已用完，需要再次下载请联系发送方'}</p>
              </div>
            </div>
            {ways.length > 1 && <div className="ways" role="group" aria-label="使用方式">
              <button type="button" aria-pressed={way === 'online'} onClick={() => setChosen('online')}><b>在线使用</b><span>配置一次就能用，内容自动更新</span></button>
              <button type="button" aria-pressed={way === 'download'} onClick={() => setChosen('download')}><b>下载</b><span>装到你自己的电脑或服务器</span></button>
            </div>}
            {way === 'visit' && items[0]?.systemUrl && <div className="get"><a className="solid" style={{textDecoration:'none'}} href={items[0].systemUrl} target="_blank" rel="noopener noreferrer">打开系统 ↗</a></div>}
            {way === 'online' && <Online address={share.address} secret={secret} onManual={setManual} />}
            {files && <div className="get">
              {!system && !spent && <CopyButton className="solid" text={prompt} onManual={setManual} onError={refused}>复制给 AI 安装</CopyButton>}
              <button type="button" className={system?"solid":"ghost"} disabled={spent || busy} onClick={() => download(null)}><Download />{system ? '下载安装包' : many ? '下载全部' : '下载 ZIP'}</button>
            </div>}
          </div>}

        {share&&!system&&!shut&&<History base={base} items={items} open={open}/>}
        {manual && <div className="manual"><label htmlFor="manual">浏览器不允许自动复制，请手动复制下面的内容：</label><textarea id="manual" readOnly rows={6} value={manual} onFocus={e => e.target.select()} /></div>}

        {share && !shut && many && <section className="items">
          <h3>包含 {items.length} 项</h3>
          {items.length <= 6 ? <div className="packFolder">
            <Folder
              label={share.label}
              theme="light"
              color="#2f343c"
              paperColor="#ffffff"
              size={1.18}
              layout="row"
              intro={false}
              draggable={false}
              zoomOnClick={false}
              items={items.map(item => ({
                title: item.name,
                content: <div className="packPage">
                  <b>{item.name}</b>
                  <span>{item.type}</span>
                  <p>{open ? `v${item.version} · 点此下载` : '解锁后可下载'}</p>
                  {!open && <LockKeyhole />}
                </div>
              }))}
              onItemClick={(_, index) => { if (open && files && !spent && !busy) download(items[index]) }}
            />
            <p>{open && files ? '打开文件夹，点一项即可下载。' : '打开文件夹，查看这份组合包里的内容。'}</p>
          </div> : <ul>{items.map((item, i) => <li key={item.id} style={{ '--c': spectrum[i % spectrum.length], '--i': i }}>
            <div className="row">
              <div><b>{item.name}</b><span>{item.type}</span>{item.text && <p>{item.text}</p>}</div>
              {!open ? <LockKeyhole className="lock" aria-label="未解锁" />
                : files ? <button type="button" className="icon" disabled={spent || busy} aria-label={`下载${item.name}`} title={`下载 v${item.version}，${size(item.size)}`} onClick={() => download(item)}><Download /></button>
                : !item.online && <span className="only">仅提供下载</span>}
            </div>
          </li>)}</ul>}
        </section>}
        {system && files && <section className="how"><h3>安装说明</h3><p>下载并解压安装包，按包内说明完成安装。如需部署支持，请联系交付方。</p></section>}
        {files && !system && <section className="how">
          <h3>怎么安装</h3>
          <p>{share.mode==='key'?'Guard 授权包需要 Node.js 22+。请保留完整目录，不要转发。每次运行需联网确认授权，并上报任务编号、耗时和结果。':'提取码提供普通安装包，下载后不受在线授权控制。'}</p>
          <ul className="steps">
            <li><span><Bot /></span><div><b>让 AI 装</b><p>点「复制给 AI 安装」，粘贴到你正在用的 AI 客户端并发送，它会下载并装好。</p></div></li>
            <li><span><FolderArchive /></span><div><b>自己装</b><p>下载 ZIP 并解压，按包里的说明放到客户端指定的目录，再重新打开客户端。</p></div></li>
            {items.some(i => i.type === 'MCP') && <li><span><Plug /></span><div><b>MCP</b><p>由你自己运行：按包里的说明启动，再填到 AI 客户端。</p></div></li>}
          </ul>
        </section>}

        {share && !shut && share.ask && <section className="example">
          <h3>用起来是这样</h3>
          <p className="ask">{share.ask}</p>
          <p className="answer">{share.answer}</p>
        </section>}
      </div>
    </main>
    <div className="toast" role="status">{note && <span>{note}</span>}</div>
  </div>
}
