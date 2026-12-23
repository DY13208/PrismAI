// Creates .env on first start and adds settings that later versions introduce. Existing values are never changed.
// Usage: node setup-env.mjs <project directory> <new|existing>   ("existing": the database volume is already there)
import fs from 'node:fs'
import path from 'node:path'
import {randomBytes} from 'node:crypto'

const [root, database] = process.argv.slice(2)
const target = path.join(root, '.env')
const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
const parse = text => new Map([...text.matchAll(/^([A-Z][A-Z0-9_]*)=(.*)$/gm)].map(m => [m[1], m[2].trim()]))

const template = read(path.join(root, '.env.example'))
const first = !fs.existsSync(target)
let text = first ? template : read(target)
const current = first ? new Map() : parse(text)

// What an existing database was created with: generating new values would lock the applications out of their data.
const bound = ['CORE_DB_PASSWORD', 'STUDIO_DB_PASSWORD', 'CORE_SECRET_KEY', 'STUDIO_SECRET_KEY']
const placeholder = '自动生成'
const missing = bound.filter(key => !current.get(key) || current.get(key) === placeholder)
if (database === 'existing' && missing.length) {
  console.error(`已有数据库，但 .env 缺少 ${missing.join('、')}。`)
  console.error('请从备份恢复原来的 .env，不要重新生成，否则无法读取原有数据。')
  process.exit(1)
}

const added = []
for (const [key, value] of parse(template)) {
  if (current.get(key) && current.get(key) !== placeholder) continue
  // A key that is present but blank stays blank unless the template marks it as generated.
  const generated = value === placeholder
  if (current.has(key) && !generated) continue
  const next = generated ? randomBytes(key.endsWith('SECRET_KEY') ? 32 : 16).toString('hex') : value
  const line = new RegExp(`^${key}=.*$`, 'm')
  text = line.test(text) ? text.replace(line, `${key}=${next}`) : `${text.replace(/\s*$/, '')}\n${key}=${next}\n`
  added.push(key)
}
if (added.length) {
  fs.writeFileSync(target, text, {mode: 0o600})
  console.log(first ? '已生成 .env，其中的密码是随机的。' : `.env 已补充：${added.join('、')}`)
}
