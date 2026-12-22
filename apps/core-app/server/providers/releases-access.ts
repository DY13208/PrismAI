import type { Application } from '@nocobase/app-server/application';
import { ServiceProvider } from '@nocobase/service-provider';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  releasesAccessToken,
  type ReleasesAccess,
} from '@nocobase/app-plugin-releases/server/tokens';
import {
  allPermissions,
  noPermissions,
  type ReleasesPermissions,
  type Scope,
} from '@nocobase/app-plugin-releases/shared/access';
import type { AuthorizationIdentity } from '@nocobase/authorization/core';

function relatedPermissions(userId: string): ReleasesPermissions {
  const related: Scope = { users: [userId] };
  return {
    pages: { 'rel-apps': true },
    settings: { 'rel.environments/read': true, 'rel.environments/manage': false },
    scopes: {
      'rel.apps/view': related,
      'rel.apps/read-logs': related,
      'rel.apps/create': 'none',
      'rel.apps/configure': related,
      'rel.apps/upload': related,
      'rel.apps/deploy': related,
      'rel.apps/deploy-protected': 'none',
      'rel.apps/operate': related,
      'rel.apps/delete': 'none',
    },
  };
}

export default class ReleasesAccessProvider extends ServiceProvider<Application> {
  override readonly name = 'core-app/releases-access';

  override register(): void {
    const container = this.app.container;
    const permissionsFor = async (userId: string): Promise<ReleasesPermissions> => {
      const sets = await container.resolve(authorizationToken).permissionSets.getEffective({
        principal: { type: 'user', id: userId },
        subjects: [],
      });
      if (sets.some((set) => set.key === 'root')) return allPermissions();
      if (sets.some((set) => set.key === 'member')) return relatedPermissions(userId);
      return noPermissions();
    };
    const access: ReleasesAccess = {
      permissionsOf: (identity: AuthorizationIdentity) => permissionsFor(identity.principal.id),
      permissionsOfUser: (userId: string) => permissionsFor(userId),
    };
    container.singleton(releasesAccessToken, () => access);
  }
}
