import type { Knex } from 'knex';
import { registerPages } from './visual-pages.js';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { isIPv4 } from 'node:net';
import { resolve } from 'node:path';
import { Hono } from 'hono';
import {
  authenticationToken,
  type AuthEnv,
} from '@nocobase/app-plugin-authentication';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import { defineApiRoutes } from '@nocobase/app-server/router';
import type { Application } from '@nocobase/app-server/application';
import { secretsServiceToken } from '@nocobase/app-server/secrets';
import {
  createDatabaseManager,
  InMemoryCollectionMetadataStore,
  type DatabaseManager,
  type DatabaseConfig,
} from '@nocobase/db';
import { postgres } from '@nocobase/db-postgres';
import { mysql } from '@nocobase/db-mysql';
import { mssql } from '@nocobase/db-mssql';
import {
  listCollections,
  readCollection,
  readPhysicalCollection,
  type CollectionEntry,
} from '@nocobase/app-plugin-database-explorer/server';

interface Source {
  name: string;
  dialect: 'postgres' | 'mysql' | 'mssql';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  schema: string;
  tls: boolean;
  tables: string[];
  revision?: string;
}
class InputError extends Error {}
function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new InputError(message);
}
function validate(s: Source) {
  ensure(
    s &&
      typeof s === 'object' &&
      ['postgres', 'mysql', 'mssql'].includes(s.dialect),
    '请选择数据库类型',
  );
  ensure(
    typeof s.name === 'string' &&
      /^[\p{L}\d_][\p{L}\d_-]{0,47}$/u.test(s.name) &&
      !(s.name in Object.prototype),
    '名称限 1–48 位文字、数字、下划线和短横线',
  );
  ensure(
    typeof s.host === 'string' &&
      isIPv4(s.host) &&
      !/^(0\.|127\.|169\.254\.|22[4-9]\.|23\d\.|24\d\.|25\d\.)/.test(s.host),
    '请输入数据库服务器可达的 IPv4 地址，不能使用回环、链路本地或组播地址',
  );
  ensure(
    Number.isInteger(s.port) && s.port > 0 && s.port <= 65535,
    '端口应为 1–65535',
  );
  for (const field of [s.username, s.database, s.password])
    ensure(
      typeof field === 'string' &&
        field.length > 0 &&
        field.length <= 512 &&
        !field.includes('\0'),
      '请填写库名、用户名和密码',
    );
  ensure(
    typeof s.tls === 'boolean' &&
      typeof s.schema === 'string' &&
      s.schema.length <= 128,
    '连接设置无效',
  );
  ensure(
    s.dialect !== 'postgres' || /^[\p{L}_][\p{L}\d_$]*$/u.test(s.schema),
    '请填写 PostgreSQL Schema',
  );
  return {
    name: s.name,
    dialect: s.dialect,
    host: s.host,
    port: s.port,
    database: s.database,
    username: s.username,
    password: s.password,
    tls: s.tls,
    schema: s.schema,
  };
}
function connect(s: Source) {
  const options = {
    host: s.host,
    port: s.port,
    database: s.database,
    username: s.username,
    password: s.password,
    schemaManagement: 'external' as const,
    metadataStore: new InMemoryCollectionMetadataStore(),
    pool: {
      min: 0,
      max: 2,
      acquireTimeoutMillis: 8500,
      createTimeoutMillis: 7500,
      propagateCreateError: true,
    },
  };
  const ssl = s.tls ? { rejectUnauthorized: true } : false;
  const driver =
    s.dialect === 'postgres'
      ? postgres({ ...options, schema: s.schema, ssl })
      : s.dialect === 'mysql'
        ? mysql({
            ...options,
            ssl: s.tls
              ? { rejectUnauthorized: true, verifyIdentity: true }
              : false,
          })
        : mssql({ ...options, encrypt: s.tls, trustServerCertificate: false });
  const config: DatabaseConfig = {
    default: s.name,
    connections: { [s.name]: driver },
  };
  return { db: createDatabaseManager(config), config };
}
async function scan(db: DatabaseManager, config: DatabaseConfig, name: string) {
  const tables: CollectionEntry[] = [];
  let pageToken: string | undefined;
  do {
    const page = await listCollections(db, config, name, {
      pageSize: 500,
      ...(pageToken ? { pageToken } : {}),
    });
    tables.push(...page.items);
    pageToken = page.nextPageToken;
    ensure(
      !pageToken || tables.length < 10000,
      '表数量过多，请缩小账号可见范围',
    );
  } while (pageToken);
  return tables;
}
const folder = resolve('storage', '.external-sources');
const file = resolve(folder, 'connections.enc');
const sealOptions = { purpose: 'core-app.external-sources.v1' };
let writing = false;
let active = 0;
export default defineApiRoutes<Application>((app) => {
  const router = new Hono<AuthEnv>();
  const auth = app.container.resolve(authenticationToken);
  const authz = app.container.resolve(authorizationToken);
  const secrets = app.container.resolve(secretsServiceToken);
  async function load(): Promise<Source[]> {
    try {
      return JSON.parse(
        secrets.open(await readFile(file, 'utf8'), sealOptions),
      ) as Source[];
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
  }
  async function change(s: Source, remove = false) {
    ensure(!writing, '正在保存，请稍后重试');
    writing = true;
    try {
      const sources = await load();
      const existing = sources.find((row) => row.name === s.name);
      ensure(
        existing?.revision === s.revision,
        '连接名已存在或配置已变更，请刷新后重试',
      );
      const next = sources.filter((row) => row.name !== s.name);
      if (!remove) next.push({ ...s, revision: randomUUID() });
      await mkdir(folder, { recursive: true, mode: 0o700 });
      const temp = file + '.' + randomUUID();
      await writeFile(temp, secrets.seal(JSON.stringify(next), sealOptions), {
        mode: 0o600,
        flag: 'wx',
      });
      await rename(temp, file);
    } finally {
      writing = false;
    }
  }
  router.use('/externalSources/*', auth.required(), async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    const principal = c.get('auth');
    if (
      !principal ||
      principal.credential ||
      c.req.header('x-api-key') ||
      (await auth.isScopedSession(principal, c.req.raw))
    )
      return c.json({ error: '禁止使用受限凭证' }, 403);
    const roles = await authz.permissionSets.getEffective({
      principal: { type: 'user', id: principal.user.id },
      subjects: [],
    });
    if (!roles.some((role) => role.key === 'root'))
      return c.json({ error: '仅系统管理员可管理外部数据源' }, 403);
    if (
      c.req.method === 'POST' &&
      (c.req.header('x-core-explorer') !== '1' ||
        !c.req.header('content-type')?.startsWith('application/json'))
    )
      return c.json({ error: '无效的请求' }, 403);
    await next();
  });
  registerPages(router);
  router.get('/externalSources/list', async (c) => {
    const rows = await load();
    return c.json({
      data: rows.map(
        ({ name, dialect, database, tables, revision, schema, tls }) => ({
          name,
          dialect,
          database,
          tables,
          revision,
          schema,
          tls,
        }),
      ),
    });
  });
  router.post('/externalSources/:action', async (c) => {
    const action = c.req.param('action');
    if (active >= 4) return c.json({ error: '请稍后再试' }, 429);
    active++;
    try {
      const body = await c.req
        .json<Source & { table: string; columns: unknown; limit: number }>()
        .catch(() => null);
      ensure(body && typeof body.name === 'string', '无效的请求');
      const stored = (await load()).find((row) => row.name === body.name);
      if (action === 'remove') {
        ensure(
          stored && stored.revision === body.revision,
          '连接不存在或已被修改',
        );
        await change(stored, true);
        return c.json({ data: true });
      }
      const fresh = !body.revision;
      if (fresh) {
        ensure(
          !stored &&
            !Object.hasOwn(
              app.config.get<DatabaseConfig>('database')?.connections ?? {},
              body.name,
            ),
          '该连接名已使用',
        );
        ensure(action === 'test' || action === 'save', '请先添加数据源');
      } else
        ensure(
          stored && stored.revision === body.revision,
          '配置已变更，请刷新页面',
        );
      const source: Source = fresh
        ? { ...validate(body), tables: [] }
        : stored!;
      validate(source);
      const { db, config } = connect(source);
      try {
        const name = source.name;
        if (action === 'rows') {
          ensure(stored && source.tables.includes(body.table), '该表未被选择');
          const {
            schema: { physical },
          } = await readPhysicalCollection(db, config, name, body.table);
          const identifier = (v: string) =>
            /^[\p{L}_][\p{L}\d_$]*$/u.test(v) && !(v in Object.prototype);
          ensure(
            identifier(physical.tableName) &&
              (!physical.schema || identifier(physical.schema)),
            '表名或 Schema 含不支持的字符',
          );
          const available = physical.columns
            .map((col) => col.columnName)
            .filter(identifier);
          const requested = body.columns;
          ensure(
            Array.isArray(requested) &&
              requested.length <= 32 &&
              requested.every(
                (col: unknown) =>
                  typeof col === 'string' && available.includes(col),
              ),
            '字段不存在或不可用',
          );
          const columns: string[] = requested.length
            ? [...new Set<string>(requested)]
            : available.slice(0, 12);
          ensure(columns.length, '没有可读取的字段');
          const client = await db.connection(name).client<Knex>();
          const query = client.table(physical.tableName);
          if (physical.schema) query.withSchema(physical.schema);
          const limit = [10, 25, 50].includes(body.limit)
            ? Number(body.limit)
            : 10;
          const rows: Record<string, unknown>[] = await query
            .select(columns)
            .limit(limit)
            .timeout(10000);
          return c.json({
            data: {
              columns,
              rows: rows.map((row) =>
                columns.map((key) => {
                  const value = row[key];
                  if (
                    value == null ||
                    typeof value === 'number' ||
                    typeof value === 'boolean'
                  )
                    return value ?? null;
                  if (Buffer.isBuffer(value)) return '[二进制]';
                  if (value instanceof Date) return value.toISOString();
                  return (
                    typeof value === 'string' || typeof value === 'bigint'
                      ? String(value)
                      : (JSON.stringify(value) ?? '')
                  ).slice(0, 500);
                }),
              ),
            },
          });
        }
        if (action === 'detail' || action === 'physical') {
          ensure(source.tables.includes(body.table), '该表未被选择');
          const read =
            action === 'detail' ? readCollection : readPhysicalCollection;
          return c.json({ data: await read(db, config, name, body.table) });
        }
        ensure(['listTables', 'test', 'save'].includes(action), '未知操作');
        const available = await scan(db, config, name);
        if (action === 'save') {
          const allowed = new Set(available.map((t) => t.name));
          ensure(
            Array.isArray(body.tables) &&
              body.tables.length > 0 &&
              body.tables.every(
                (t: unknown) => typeof t === 'string' && allowed.has(t),
              ),
            '请勾选当前账号可访问的表',
          );
          await change({
            ...source,
            tables: [...new Set<string>(body.tables)],
          });
          return c.json({ data: true });
        }
        const selected = new Set(source.tables);
        return c.json({
          data:
            action === 'test'
              ? available
              : available.filter((t) => selected.has(t.name)),
        });
      } finally {
        await db.destroy().catch(() => {});
      }
    } catch (e) {
      if (e instanceof InputError) return c.json({ error: e.message }, 400);
      return c.json(
        {
          error:
            '操作失败，请检查容器到数据库的网络、IP、端口、库名、TLS、账号及元数据读取权限。',
        },
        502,
      );
    } finally {
      active--;
    }
  });
  return new Hono().route('/', router);
});
