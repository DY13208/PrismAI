import { call as request } from '../../external-api.js';
import { useState } from 'react';
import { type CollectionEntry } from '@nocobase/app-plugin-database-explorer/client';
import { Database, Plus, Search, CheckCircle2 } from 'lucide-react';
import { Button } from '#components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
  DialogFooter,
} from '#components/ui/dialog';

const engines = {
  postgres: ['PostgreSQL', 5432],
  mysql: ['MySQL', 3306],
  mssql: ['SQL Server', 1433],
} as const;
type Engine = keyof typeof engines;
export type Saved = {
  name: string;
  dialect: Engine;
  database: string;
  schema: string;
  tls: boolean;
  tables: string[];
  revision: string;
};
const initial = {
  name: '',
  dialect: 'postgres' as Engine,
  host: '',
  port: '5432',
  database: '',
  username: '',
  password: '',
  schema: 'public',
  tls: true,
};

const input =
  'w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40';
export function SourceEditor({
  saved,
  done,
}: {
  saved?: Saved | undefined;
  done: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initial);
  const [tables, setTables] = useState<CollectionEntry[]>();
  const [checked, setChecked] = useState(new Set<string>());
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const visible =
    tables?.filter((t) =>
      (t.schema + '.' + t.tableName)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    ) ?? [];
  function change(fields: Partial<typeof initial>) {
    setForm({ ...form, ...fields });
    setTables(undefined);
    setFilter('');
    setError('');
    setChecked(new Set());
  }
  function close() {
    setOpen(false);
    change(initial);
  }
  async function run(action: 'test' | 'save' | 'remove') {
    if (busy) return;
    setBusy(true);
    setError('');
    const source = saved
      ? { name: saved.name, revision: saved.revision }
      : {
          ...form,
          name: form.name.trim(),
          host: form.host.trim(),
          port: Number(form.port),
        };
    try {
      if (action === 'test') {
        const list = await request<CollectionEntry[]>(action, source);
        setTables(list);
        setChecked(
          new Set(
            list
              .filter((t) => saved?.tables.includes(t.name))
              .map((t) => t.name),
          ),
        );
      } else {
        await request(action, { ...source, tables: Array.from(checked) });
        done(action === 'remove' ? '' : source.name);
        close();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '连接失败，请重试');
    } finally {
      setBusy(false);
    }
  }
  const field = (
    id:
      | 'name'
      | 'host'
      | 'port'
      | 'database'
      | 'username'
      | 'password'
      | 'schema',
    title: string,
    placeholder: string,
  ) => (
    <label className='grid min-w-0 gap-1.5 text-sm'>
      {title}
      <input
        required
        className={input}
        type={
          id === 'password' ? 'password' : id === 'port' ? 'number' : 'text'
        }
        autoComplete={id === 'password' ? 'new-password' : 'off'}
        placeholder={placeholder}
        value={form[id]}
        onChange={(event) => change({ [id]: event.target.value })}
      />
    </label>
  );
  return (
    <>
      <Button
        variant={saved ? 'outline' : 'default'}
        onClick={() => {
          setOpen(true);
          if (saved) void run('test');
        }}
      >
        {saved ? <Database /> : <Plus />}
        {saved ? '管理选表' : '添加数据源'}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value && !busy) close();
        }}
      >
        <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-[640px]'>
          <DialogHeader>
            <DialogTitle>
              {saved ? '管理选表 · ' + saved.name : '添加外部数据源'}
            </DialogTitle>
            <DialogDescription>
              只读取表结构，不复制业务数据。请使用只读账号。
            </DialogDescription>
          </DialogHeader>
          <form
            className='grid gap-4'
            onSubmit={(event) => {
              event.preventDefault();
              void run(tables ? 'save' : 'test');
            }}
          >
            {!saved && (
              <fieldset
                disabled={busy}
                className='grid grid-cols-1 gap-3 sm:grid-cols-2'
              >
                {field('name', '连接名称', '例如：仓储系统')}
                <label className='grid gap-1.5 text-sm'>
                  数据库类型
                  <select
                    className={input}
                    value={form.dialect}
                    onChange={(event) => {
                      const dialect = event.target.value as Engine;
                      change({ dialect, port: String(engines[dialect][1]) });
                    }}
                  >
                    {Object.entries(engines).map(([k, v]) => (
                      <option value={k} key={k}>
                        {v[0]}
                      </option>
                    ))}
                  </select>
                </label>
                {field('host', '服务器 IP', '192.168.1.100')}
                {field('port', '端口', '端口')}
                {field('database', '数据库名', '数据库名称')}
                {form.dialect === 'postgres' &&
                  field('schema', 'Schema', 'public')}
                {field('username', '用户名', '只读账号')}
                {field('password', '密码', '连接密码')}
                <label className='flex items-center gap-2 text-sm sm:col-span-2'>
                  <input
                    type='checkbox'
                    checked={form.tls}
                    onChange={(event) => change({ tls: event.target.checked })}
                  />
                  启用 TLS 并验证证书
                </label>
                {!form.tls && (
                  <p className='text-xs text-amber-700 sm:col-span-2'>
                    连接未加密，仅限受信任的内网。
                  </p>
                )}
              </fieldset>
            )}
            {tables && (
              <section className='grid gap-2 text-sm'>
                <div className='flex items-center gap-2'>
                  <CheckCircle2 className='size-4 text-emerald-600' />
                  连接成功 · 共 {tables.length} 张表，已选 {checked.size} 张
                </div>
                <div className='flex items-center gap-2'>
                  <Search className='size-4' />
                  <input
                    aria-label='搜索表名'
                    className={input}
                    placeholder='搜索表名'
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                  <Button
                    type='button'
                    variant='outline'
                    onClick={() =>
                      setChecked(
                        new Set([...checked, ...visible.map((t) => t.name)]),
                      )
                    }
                  >
                    全选匹配项
                  </Button>
                  <Button
                    type='button'
                    variant='ghost'
                    onClick={() => setChecked(new Set())}
                  >
                    清空
                  </Button>
                </div>
                <div className='max-h-48 divide-y overflow-auto rounded-md border'>
                  {visible.length === 0 && (
                    <p className='p-3 text-muted-foreground'>
                      没有匹配的表，请检查筛选或数据库权限。
                    </p>
                  )}
                  {visible.map((t) => (
                    <label
                      key={t.name}
                      className='flex cursor-pointer items-center gap-2 px-3 py-2 hover:bg-muted'
                    >
                      <input
                        type='checkbox'
                        checked={checked.has(t.name)}
                        onChange={(e) => {
                          const next = new Set(checked);
                          if (e.target.checked) next.add(t.name);
                          else next.delete(t.name);
                          setChecked(next);
                        }}
                      />
                      {t.schema ? t.schema + '.' : ''}
                      {t.tableName}
                    </label>
                  ))}
                </div>
              </section>
            )}
            {error && (
              <p role='alert' className='text-sm text-destructive'>
                {error}
              </p>
            )}
            <DialogFooter>
              {saved && (
                <Button
                  type='button'
                  variant='ghost'
                  className='mr-auto text-destructive'
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        '仅移除此连接配置，不删除外部表和数据。确认移除？',
                      )
                    )
                      void run('remove');
                  }}
                >
                  移除连接
                </Button>
              )}
              <Button
                type='button'
                variant='outline'
                disabled={busy}
                onClick={close}
              >
                取消
              </Button>
              <Button
                type='submit'
                disabled={busy || (!!tables && !checked.size)}
              >
                {busy ? '处理中…' : tables ? '保存选表' : '测试连接'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
