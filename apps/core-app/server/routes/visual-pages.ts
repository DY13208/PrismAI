import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Hono } from 'hono';
import type { AuthEnv } from '@nocobase/app-plugin-authentication';

const folder = resolve('storage', '.visual-pages');
const file = resolve(folder, 'pages.json');
type Page = {
  id: string;
  title: string;
  revision: string;
  updated: string;
  data: unknown;
};
let writing = false;
async function load(): Promise<Page[]> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as Page[];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
}
const fields: Record<string, string[]> = {
  Heading: ['text', 'size'],
  Note: ['text'],
  Table: ['title', 'binding', 'columns', 'limit'],
  Metric: ['title', 'binding', 'field', 'operation'],
  Columns: ['left', 'right'],
};
class Invalid extends Error {}
function check(ok: unknown): asserts ok {
  if (!ok) throw new Invalid();
}
function validate(data: unknown) {
  const ids = new Set<string>();
  function blocks(items: unknown, depth = 0): unknown[] {
    check(Array.isArray(items) && depth <= 3);
    return items.map(
      (item: { type?: unknown; props?: Record<string, unknown> }) => {
        const type = item?.type;
        check(typeof type === 'string' && Object.hasOwn(fields, type));
        const p = item.props;
        check(
          typeof p?.id === 'string' &&
            /^[A-Za-z0-9_-]{1,100}$/.test(p.id) &&
            !(p.id in Object.prototype) &&
            !ids.has(p.id) &&
            ids.size < 80,
        );
        ids.add(p.id);
        const props: Record<string, unknown> = { id: p.id };
        for (const key of fields[type] ?? []) {
          const v = p[key];
          if (key === 'left' || key === 'right') {
            props[key] = blocks(v ?? [], depth + 1);
            continue;
          }
          if (key === 'limit') {
            check(typeof v === 'number' && [10, 25, 50].includes(v));
            props[key] = v;
            continue;
          }
          check(typeof v === 'string' && v.length <= 4000);
          if (key === 'operation') check(['sum', 'avg', 'count'].includes(v));
          if (key === 'size') check(['large', 'small'].includes(v));
          props[key] = v;
        }
        return { type, props };
      },
    );
  }
  check(data && typeof data === 'object' && 'content' in data);
  return { root: { props: {} }, content: blocks(data.content) };
}
// Register after the same root-only middleware as the Database Explorer routes.
export function registerPages(router: Hono<AuthEnv>) {
  router.get('/externalSources/pages', async (c) =>
    c.json({ data: await load() }),
  );
  router.post('/externalSources/pages/save', async (c) => {
    if (writing) return c.json({ error: '正在保存，请稍后重试' }, 409);
    writing = true;
    try {
      const text = await c.req.text();
      check(text.length <= 100000);
      const body = JSON.parse(text) as {
        title?: unknown;
        id?: unknown;
        revision?: unknown;
        data: unknown;
        validateOnly?: unknown;
      };
      const data = validate(body.data);
      if (body.validateOnly === true) return c.json({ data });
      check(
        typeof body.title === 'string' &&
          body.title.trim() &&
          body.title.length <= 80,
      );
      const pages = await load();
      const prev = pages.find((p) => p.id === body.id);
      if (body.id && (!prev || prev.revision !== body.revision))
        return c.json(
          { error: '页面已被其他人更新，请先导出当前修改再刷新' },
          409,
        );
      const page = {
        id: prev?.id ?? randomUUID(),
        title: body.title.trim(),
        revision: randomUUID(),
        updated: new Date().toISOString(),
        data,
      };
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const temp = file + '.' + page.revision;
      await writeFile(
        temp,
        JSON.stringify([page, ...pages.filter((p) => p.id !== page.id)]),
        { mode: 0o600, flag: 'wx' },
      );
      await rename(temp, file);
      return c.json({ data: page });
    } catch (e) {
      return c.json(
        {
          error:
            e instanceof Invalid || e instanceof SyntaxError
              ? '页面格式不符合规范，请检查组件类型、字段、唯一 ID 和布局层级'
              : '写入失败，请检查存储卷',
        },
        400,
      );
    } finally {
      writing = false;
    }
  });
}
