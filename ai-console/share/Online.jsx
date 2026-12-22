import { useState } from 'react'
import { CopyButton } from './ui.jsx'

const json = (url, key) => JSON.stringify({ mcpServers: { prism: { type: 'http', url, headers: { Authorization: 'Bearer ' + key } } } }, null, 2)
// The same clients and forms as in Access.tsx, which shows them to the administrator.
const clients = [
  ['WorkBuddy', '打开 MCP 设置，添加下面的配置，保存后启用。', json],
  ['Claude Code', '在终端运行一次，然后重新打开 Claude Code。', (url, key) => `claude mcp add --transport http --scope user prism ${url} --header "Authorization: Bearer ${key}"`],
  ['Codex', '加到 ~/.codex/config.toml 的末尾，然后重新打开 Codex。', (url, key) => `[mcp_servers.prism]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${key}" }`],
  ['其他', '支持 Streamable HTTP 和自定义请求头的 AI 工具都可以使用。', json],
]

/** One address and the customer's key give their AI client everything they are licensed for. */
export default function Online({ address, secret, onManual }) {
  const [at, setAt] = useState(0)
  const [name, hint, make] = clients[at], blank = '你的授权 key'
  return <div className="online">
    <div className="tabs" role="group" aria-label="你用的 AI 工具">{clients.map(([n], i) => <button type="button" key={n} aria-pressed={i === at} onClick={() => setAt(i)}>{n}</button>)}</div>
    <p>{hint}</p>
    <pre tabIndex={0} aria-label={name + ' 配置'}>{make(address, secret ? secret.slice(0, 7) + '••••••••' + secret.slice(-4) : blank)}</pre>
    <div className="under"><CopyButton className="solid" text={make(address, secret || blank)} onManual={onManual}>复制配置</CopyButton>
      <p>{secret ? '复制的内容含完整 key，请不要转发。' : '粘贴后，把「你的授权 key」换成完整的 key。'}</p></div>
    <p className="aside">装好后直接说要做什么即可。AI 没有主动使用时，再安装<a href={address + '/skill.zip'} download>棱镜入口技能</a>。</p>
  </div>
}
