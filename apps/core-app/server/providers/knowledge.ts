import type { Application } from '@nocobase/app-server/application';
import { ServiceProvider } from '@nocobase/service-provider';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  knowledgeAccessToken,
  type KnowledgeAccessResolver,
} from '@nocobase/app-plugin-knowledge/server/tokens';

const DEFAULT_SPACE = { scope: 'default', scopeId: '' } as const;

export default class KnowledgeAccessProvider extends ServiceProvider<Application> {
  override readonly name = 'core-app/knowledge-access';

  override register(): void {
    const container = this.app.container;
    const resolver: KnowledgeAccessResolver = {
      space: (ref) =>
        ref.scope === DEFAULT_SPACE.scope && !ref.scopeId ? ref : null,
      inherits: () => [],
      title: async () => '企业知识库',
      names: async () => new Map(),
      forReader: (reader) => ({
        async access(ref) {
          if (!resolver.space(ref)) {
            return { read: false, propose: false, edit: false, manage: false };
          }
          const sets = await container
            .resolve(authorizationToken)
            .permissionSets.getEffective({
              principal: { type: 'user', id: reader.userId },
              subjects: [],
            });
          const admin = sets.some((set) => set.key === 'root');
          const member = admin || sets.some((set) => set.key === 'member');
          return {
            read: member,
            propose: member,
            edit: admin && !reader.actor,
            manage: admin && !reader.actor,
          };
        },
      }),
    };
    container.singleton(knowledgeAccessToken, () => resolver);
  }
}
