import {
  EntityProvider,
  EntityProviderConnection,
} from '@backstage/plugin-catalog-node';
import { GroupEntity, UserEntity } from '@backstage/catalog-model';
import { LoggerService } from '@backstage/backend-plugin-api';

interface KeycloakGroup {
  id: string;
  name: string;
  path: string;
  subGroupCount?: number;
  parentId?: string;
  attributes?: Record<string, string[]>;
}

interface KeycloakUser {
  id: string;
  username: string;
  email?: string;
  firstName?: string;
  lastName?: string;
}

export class KeycloakCustomProvider implements EntityProvider {
  private connection?: EntityProviderConnection;
  private readonly baseUrl: string;
  private readonly realm: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly logger: LoggerService;

  constructor(options: {
    baseUrl: string;
    realm: string;
    clientId: string;
    clientSecret: string;
    logger: LoggerService;
  }) {
    this.baseUrl = options.baseUrl;
    this.realm = options.realm;
    this.clientId = options.clientId;
    this.clientSecret = options.clientSecret;
    this.logger = options.logger;
  }

  getProviderName(): string {
    return 'KeycloakCustomProvider';
  }

  async connect(connection: EntityProviderConnection): Promise<void> {
    this.connection = connection;
  }

  private async getToken(): Promise<string> {
    const response = await fetch(
      `${this.baseUrl}/realms/${this.realm}/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.clientId,
          client_secret: this.clientSecret,
          grant_type: 'client_credentials',
        }),
      },
    );
    const data = await response.json();
    return data.access_token;
  }

  // ← New helper: reads backstage-type attribute with fallback to 'team'
  private getGroupType(group: KeycloakGroup): string {
    const attr = group.attributes?.['backstage-type'];
    if (attr && attr.length > 0) {
      return attr[0];
    }
    return 'team'; // default fallback
  }

  private async fetchAllGroups(token: string): Promise<KeycloakGroup[]> {
    // briefRepresentation=false to include attributes
    const response = await fetch(
      `${this.baseUrl}/admin/realms/${this.realm}/groups?max=500&briefRepresentation=false`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const topGroups: KeycloakGroup[] = await response.json();
    const allGroups: KeycloakGroup[] = [];

    for (const group of topGroups) {
      allGroups.push(group);
      if (group.subGroupCount && group.subGroupCount > 0) {
        const subResponse = await fetch(
          `${this.baseUrl}/admin/realms/${this.realm}/groups/${group.id}/children?max=500&briefRepresentation=false`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const subGroups: KeycloakGroup[] = await subResponse.json();
        for (const sub of subGroups) {
          allGroups.push({ ...sub, parentId: group.id });
        }
      }
    }
    return allGroups;
  }

  private async fetchUsers(token: string): Promise<KeycloakUser[]> {
    const response = await fetch(
      `${this.baseUrl}/admin/realms/${this.realm}/users?max=500`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    return response.json();
  }

  private async fetchUserGroups(token: string, userId: string): Promise<KeycloakGroup[]> {
    const response = await fetch(
      `${this.baseUrl}/admin/realms/${this.realm}/users/${userId}/groups`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    return response.json();
  }

  async refresh(): Promise<void> {
    if (!this.connection) return;

    this.logger.info('KeycloakCustomProvider: Reading users and groups');
    const token = await this.getToken();
    const allGroups = await this.fetchAllGroups(token);
    const users = await this.fetchUsers(token);

    // Build group entities
    const groupEntities: GroupEntity[] = allGroups.map(group => {
      const pathParts = group.path.split('/').filter(Boolean);
      const parentName = pathParts.length > 1
        ? pathParts[pathParts.length - 2]
        : undefined;

      const groupType = this.getGroupType(group); // ← reads backstage-type attribute

      return {
        apiVersion: 'backstage.io/v1alpha1',
        kind: 'Group',
        metadata: {
          name: group.name,
          namespace: 'default',
          annotations: {
            'backstage.io/managed-by-location': `keycloak:${this.realm}`,
            'backstage.io/managed-by-origin-location': `keycloak:${this.realm}`,
          },
        },
        spec: {
          type: groupType, // ← organization | team | rbac-group
          profile: {},
          children: allGroups
            .filter(g => g.parentId === group.id)
            .map(g => g.name),
          ...(parentName ? { parent: parentName } : {}),
          members: [],
        },
      };
    });

    // Build user entities
    const userEntities: UserEntity[] = [];
    for (const user of users) {
      const userGroups = await this.fetchUserGroups(token, user.id);
      const memberOf = userGroups.map(g => g.name);

      for (const g of userGroups) {
        const groupEntity = groupEntities.find(ge => ge.metadata.name === g.name);
        if (groupEntity && !groupEntity.spec.members?.includes(user.username)) {
          groupEntity.spec.members?.push(user.username);
        }
      }

      userEntities.push({
        apiVersion: 'backstage.io/v1alpha1',
        kind: 'User',
        metadata: {
          name: user.username,
          namespace: 'default',
          annotations: {
            'backstage.io/managed-by-location': `keycloak:${this.realm}`,
            'backstage.io/managed-by-origin-location': `keycloak:${this.realm}`,
          },
        },
        spec: {
          profile: {
            email: user.email,
            //displayName: `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim(),
            // ← fallback to username if firstName/lastName not set
            displayName: `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.username,
          },
          memberOf,
        },
      });
    }

    this.logger.info(
      `KeycloakCustomProvider: Ingesting ${userEntities.length} users and ${groupEntities.length} groups`,
    );

    await this.connection.applyMutation({
      type: 'full',
      entities: [...groupEntities, ...userEntities].map(entity => ({
        entity,
        locationKey: `keycloak:${this.realm}`,
      })),
    });
  }
}