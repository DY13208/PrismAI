import type { Application } from '@nocobase/app-server/application';
import { ServiceProvider } from '@nocobase/service-provider';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  projectsAccessToken,
  type ProjectsAccess,
} from '@nocobase/app-plugin-projects/server/tokens';
import type { Permissions, Scope } from '@nocobase/app-plugin-projects/shared/access';
import type { AuthorizationIdentity } from '@nocobase/authorization/core';
import type { DatabaseConnection } from '@nocobase/db';

const PROJECT_KEYS = [
  'pm.projects/view',
  'pm.projects/create',
  'pm.projects/manage',
  'pm.projects/delete',
  'pm.issues/view',
  'pm.issues/create',
  'pm.issues/edit',
  'pm.issues/comment',
  'pm.issues/moderate-comments',
  'pm.issues/close',
  'pm.issues/change-owner',
  'pm.issues/delete',
  'pm.attachments/upload',
] as const;

const SETTING_KEYS = [
  'pm.general/read',
  'pm.general/update',
  'pm.labels/read',
  'pm.labels/update',
  'pm.members/read',
  'pm.members/invite',
  'pm.members/assign',
  'pm.members/define-roles',
] as const;

function scopes(level: Scope): Permissions['scopes'] {
  return Object.fromEntries(PROJECT_KEYS.map((key) => [key, level])) as Permissions['scopes'];
}

function settings(enabled: boolean): Permissions['settings'] {
  return Object.fromEntries(SETTING_KEYS.map((key) => [key, enabled])) as Permissions['settings'];
}

export default class ProjectsAccessProvider extends ServiceProvider<Application> {
  override readonly name = 'core-app/projects-access';

  override register(): void {
    const container = this.app.container;
    const rolesOf = async (userId: string) => {
      const sets = await container.resolve(authorizationToken).permissionSets.getEffective({
        principal: { type: 'user', id: userId },
        subjects: [],
      });
      return {
        admin: sets.some((set) => set.key === 'root'),
        member: sets.some((set) => set.key === 'member' || set.key === 'root'),
      };
    };
    const permissionsFor = async (userId: string): Promise<Permissions> => {
      const roles = await rolesOf(userId);
      if (roles.admin) return { scopes: scopes('all'), settings: settings(true) };
      if (roles.member) {
        return {
          scopes: scopes({ users: [userId] }),
          settings: {
            ...settings(false),
            'pm.general/read': true,
            'pm.labels/read': true,
            'pm.members/read': true,
          },
        };
      }
      return { scopes: scopes('none'), settings: settings(false) };
    };

    const access: ProjectsAccess = {
      permissionsOf: (identity: AuthorizationIdentity) => permissionsFor(identity.principal.id),
      permissionsOfUser: (userId: string) => permissionsFor(userId),
      admit: async (_conn: DatabaseConnection, _userId: string) => {},
      changed: async () => {},
      administrators: async (conn: DatabaseConnection) => {
        const users = await conn.repository<{ id: string }>('user').findMany({
          filter: (f) => f.and([f.string('kind').eq('person'), f.date('disabledAt').empty()]),
          select: (s) => s.fields('id'),
        });
        const ids: string[] = [];
        for (const user of users) {
          if ((await rolesOf(user.id)).admin) ids.push(user.id);
        }
        return ids;
      },
    };
    container.singleton(projectsAccessToken, () => access);
  }
}
