import {
  DatabaseExplorerClient,
  type CollectionEntry,
  type ReadOptions,
  type ConnectionListResult,
} from '@nocobase/app-plugin-database-explorer/client';
import { call as request } from '../../external-api.js';
import { type Saved } from './sources.js';
export class SourcesClient extends DatabaseExplorerClient {
  sources: Saved[] = [];
  canManage = false;
  override async connections(): Promise<ConnectionListResult> {
    const base = await super.connections();
    this.canManage = false;
    this.sources = [];
    try {
      this.sources = await request<Saved[]>('list');
      this.canManage = true;
    } catch {
      return base;
    }
    return {
      ...base,
      items: [
        ...base.items,
        ...this.sources.map((s) => ({
          name: s.name,
          dialect: s.dialect,
          isDefault: false,
          databaseName: s.database,
          schemaManagement: 'external' as const,
        })),
      ],
    };
  }
  override async collections(
    ...args: Parameters<DatabaseExplorerClient['collections']>
  ) {
    const saved = this.sources.find((s) => s.name === args[0]);
    if (!saved) return super.collections(...args);
    return {
      items: await request<CollectionEntry[]>(
        'listTables',
        { name: saved.name, revision: saved.revision },
        args[2]?.signal,
      ),
    };
  }
  override collection(connection: string, table: string, opts?: ReadOptions) {
    const s = this.sources.find((row) => row.name === connection);
    return s
      ? request<Awaited<ReturnType<DatabaseExplorerClient['collection']>>>(
          'detail',
          { name: s.name, revision: s.revision, table },
          opts?.signal,
        )
      : super.collection(connection, table, opts);
  }
  override physicalCollection(
    connection: string,
    table: string,
    opts?: ReadOptions,
  ) {
    const s = this.sources.find((row) => row.name === connection);
    return s
      ? request<
          Awaited<ReturnType<DatabaseExplorerClient['physicalCollection']>>
        >(
          'physical',
          { name: s.name, revision: s.revision, table },
          opts?.signal,
        )
      : super.physicalCollection(connection, table, opts);
  }
}
