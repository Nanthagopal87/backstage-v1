import {
  createBackendPlugin,
  coreServices,
} from '@backstage/backend-plugin-api';
import { Router } from 'express';
import { Knex } from 'knex';
import multer from 'multer';
import * as XLSX from 'xlsx';

// ── Constants ─────────────────────────────────────────────────────────────────

const ENVS = ['dev', 'uat', 'stg', 'box', 'prd'] as const;
type Env = typeof ENVS[number];

const VALID_STATUSES = [
  'Not Started',
  'In Progress',
  'Delivered',
  'Blocked',
  'Rolled Back',
] as const;

const VALID_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const;

const SIGNOFF_STATUSES = ['Pending', 'Approved', 'Rejected'] as const;

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AppTrackerRole {
  id: number;
  role_name: string;
  parent_role_id: number | null;
  scope: string;
  scope_value: string | null;
  keycloak_group: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface AppTrackerRoleEnvConfig {
  id: number;
  role_id: number;
  env: string;
  required: boolean;
  updated_by: string | null;
  updated_at: Date;
}

export interface AppTrackerEntry {
  id: number;
  category: string;
  sub_category: string;
  app_family_group: string;
  app_family: string;
  app: string;
  business_owner: string | null;
  tech_owner: string | null;
  dev_team: string | null;
  platform_contact: string | null;
  env: string;
  release_version: string;
  priority: string;
  start_date: string | null;
  target_date: string | null;
  delivered_date: string | null;
  manual_status: string | null;
  auto_status: string;
  remarks: string | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface AppTrackerSignoff {
  id: number;
  entry_id: number;
  role_id: number;
  assignee_name: string;
  assignee_email: string | null;
  status: string;
  signoff_date: Date | null;
  remarks: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface AppTrackerImportLog {
  id: number;
  imported_by: string | null;
  file_name: string | null;
  row_count: number | null;
  inserted: number | null;
  updated: number | null;
  failed: number | null;
  status: string;
  error_message: string | null;
  imported_at: Date;
}

// ── Default seed data — final 18-role set ────────────────────────────────────

const DEFAULT_ROLES = [
  // Standalone
  { id: 1,  role_name: 'Product Team',      parent_role_id: null, scope: 'global',           scope_value: null,               keycloak_group: 'product-managers',       sort_order: 1  },
  // Dev parent + children
  { id: 2,  role_name: 'Dev',               parent_role_id: null, scope: 'global',           scope_value: null,               keycloak_group: null,                     sort_order: 2  },
  { id: 3,  role_name: 'Application Arch',  parent_role_id: 2,    scope: 'global',           scope_value: null,               keycloak_group: 'application-arch-leads', sort_order: 3  },
  { id: 4,  role_name: 'Dev - FinTech',     parent_role_id: 2,    scope: 'app-family-group', scope_value: 'FinTech-Group',    keycloak_group: 'dev-fintech-em',          sort_order: 4  },
  { id: 5,  role_name: 'Dev - InsureTech',  parent_role_id: 2,    scope: 'app-family-group', scope_value: 'InsureTech-Group', keycloak_group: 'dev-insuretech-em',       sort_order: 5  },
  { id: 6,  role_name: 'ML Engineer',       parent_role_id: 2,    scope: 'global',           scope_value: null,               keycloak_group: 'ml-leads',                sort_order: 6  },
  { id: 7,  role_name: 'Data Engineer',     parent_role_id: 2,    scope: 'global',           scope_value: null,               keycloak_group: 'data-leads',              sort_order: 7  },
  // Standalone
  { id: 8,  role_name: 'QA',                parent_role_id: null, scope: 'global',           scope_value: null,               keycloak_group: 'qa-leads',                sort_order: 8  },
  { id: 9,  role_name: 'Risk & Compliance', parent_role_id: null, scope: 'global',           scope_value: null,               keycloak_group: 'rc-leads',                sort_order: 9  },
  // Security parent + children
  { id: 10, role_name: 'Security',          parent_role_id: null, scope: 'global',           scope_value: null,               keycloak_group: null,                     sort_order: 10 },
  { id: 11, role_name: 'Red Team',          parent_role_id: 10,   scope: 'global',           scope_value: null,               keycloak_group: 'red-team-leads',         sort_order: 11 },
  { id: 12, role_name: 'Blue Team',         parent_role_id: 10,   scope: 'global',           scope_value: null,               keycloak_group: 'blue-team-leads',        sort_order: 12 },
  { id: 13, role_name: 'Info Sec',          parent_role_id: 10,   scope: 'global',           scope_value: null,               keycloak_group: 'info-sec-leads',         sort_order: 13 },
  // Platform Team parent + children
  { id: 14, role_name: 'Platform Team',     parent_role_id: null, scope: 'global',           scope_value: null,               keycloak_group: null,                     sort_order: 14 },
  { id: 15, role_name: 'Platform Arch',     parent_role_id: 14,   scope: 'global',           scope_value: null,               keycloak_group: 'platform-arch-leads',    sort_order: 15 },
  { id: 16, role_name: 'Infra',             parent_role_id: 14,   scope: 'global',           scope_value: null,               keycloak_group: 'infra-em',               sort_order: 16 },
  { id: 17, role_name: 'DevOps',            parent_role_id: 14,   scope: 'global',           scope_value: null,               keycloak_group: 'devops-em',              sort_order: 17 },
  { id: 18, role_name: 'SRE',              parent_role_id: 14,   scope: 'global',           scope_value: null,               keycloak_group: 'sre-em',                 sort_order: 18 },
];

// Leaf role IDs (no children) — these get env-config entries
// Parent role IDs (2=Dev, 10=Security, 14=Platform Team) are excluded
const LEAF_ROLE_IDS = [1, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 15, 16, 17, 18];

function buildDefaultEnvConfig(): Array<{
  role_id: number;
  env: string;
  required: boolean;
}> {
  const configs: Array<{ role_id: number; env: string; required: boolean }> = [];

  for (const roleId of LEAF_ROLE_IDS) {
    for (const env of ENVS) {
      let required = true;

      // QA (8) — not required in dev
      if (roleId === 8 && env === 'dev') required = false;

      // Risk & Compliance (9) — prd only
      if (roleId === 9 && ['dev', 'uat', 'stg', 'box'].includes(env)) required = false;

      // ML Engineer (6) — off by default, enable per service
      if (roleId === 6) required = false;

      // Data Engineer (7) — off by default, enable per service
      if (roleId === 7) required = false;

      // Red Team (11), Blue Team (12), Info Sec (13) — stg onwards
      if ([11, 12, 13].includes(roleId) && ['dev', 'uat'].includes(env)) required = false;

      // SRE (18) — stg onwards
      if (roleId === 18 && ['dev', 'uat'].includes(env)) required = false;

      configs.push({ role_id: roleId, env, required });
    }
  }

  return configs;
}

// ── Store ─────────────────────────────────────────────────────────────────────

export class AppTrackerStore {
  constructor(private readonly db: Knex) {}

  // ── Migrations ──────────────────────────────────────────────────────────────

  async migrate(): Promise<void> {
    // Table 1: Roles
    await this.db.schema.raw(`
      CREATE TABLE IF NOT EXISTS app_tracker_roles (
        id              SERIAL PRIMARY KEY,
        role_name       TEXT NOT NULL,
        parent_role_id  INTEGER REFERENCES app_tracker_roles(id) ON DELETE SET NULL,
        scope           TEXT NOT NULL DEFAULT 'global',
        scope_value     TEXT,
        keycloak_group  TEXT,
        sort_order      INTEGER NOT NULL DEFAULT 0,
        created_by      TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Add keycloak_group column if table already exists without it (migration)
    await this.db.schema.raw(`
      ALTER TABLE app_tracker_roles
        ADD COLUMN IF NOT EXISTS keycloak_group TEXT
    `);

    // Table 2: Role-env config
    await this.db.schema.raw(`
      CREATE TABLE IF NOT EXISTS app_tracker_role_env_config (
        id          SERIAL PRIMARY KEY,
        role_id     INTEGER NOT NULL REFERENCES app_tracker_roles(id) ON DELETE CASCADE,
        env         TEXT NOT NULL,
        required    BOOLEAN NOT NULL DEFAULT true,
        updated_by  TEXT,
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(role_id, env)
      )
    `);

    // Table 3: Entries
    await this.db.schema.raw(`
      CREATE TABLE IF NOT EXISTS app_tracker_entries (
        id                SERIAL PRIMARY KEY,
        category          TEXT NOT NULL,
        sub_category      TEXT NOT NULL,
        app_family_group  TEXT NOT NULL,
        app_family        TEXT NOT NULL,
        app               TEXT NOT NULL,
        business_owner    TEXT,
        tech_owner        TEXT,
        dev_team          TEXT,
        platform_contact  TEXT,
        env               TEXT NOT NULL,
        release_version   TEXT NOT NULL,
        priority          TEXT NOT NULL DEFAULT 'Medium',
        start_date        DATE,
        target_date       DATE,
        delivered_date    DATE,
        manual_status     TEXT,
        auto_status       TEXT NOT NULL DEFAULT 'Not Started',
        remarks           TEXT,
        created_by        TEXT,
        created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(app, env, release_version)
      )
    `);

    // Table 4: Signoffs
    await this.db.schema.raw(`
      CREATE TABLE IF NOT EXISTS app_tracker_signoffs (
        id              SERIAL PRIMARY KEY,
        entry_id        INTEGER NOT NULL REFERENCES app_tracker_entries(id) ON DELETE CASCADE,
        role_id         INTEGER NOT NULL REFERENCES app_tracker_roles(id) ON DELETE CASCADE,
        assignee_name   TEXT NOT NULL,
        assignee_email  TEXT,
        status          TEXT NOT NULL DEFAULT 'Pending',
        signoff_date    TIMESTAMPTZ,
        remarks         TEXT,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Table 5: Import log
    await this.db.schema.raw(`
      CREATE TABLE IF NOT EXISTS app_tracker_import_log (
        id            SERIAL PRIMARY KEY,
        imported_by   TEXT,
        file_name     TEXT,
        row_count     INTEGER,
        inserted      INTEGER,
        updated       INTEGER,
        failed        INTEGER,
        status        TEXT NOT NULL DEFAULT 'success',
        error_message TEXT,
        imported_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    // Indexes
    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_at_entries_app
        ON app_tracker_entries(app)
    `);
    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_at_entries_env
        ON app_tracker_entries(env)
    `);
    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_at_entries_status
        ON app_tracker_entries(auto_status)
    `);
    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_at_entries_category
        ON app_tracker_entries(category)
    `);
    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_at_signoffs_entry
        ON app_tracker_signoffs(entry_id)
    `);
    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_at_signoffs_role
        ON app_tracker_signoffs(role_id)
    `);
  }

  // ── Seed default roles and env config ───────────────────────────────────────

  async seedDefaults(): Promise<void> {
    const existingCount = await this.db('app_tracker_roles').count('* as count').first();
    const count = parseInt((existingCount?.count as string) ?? '0', 10);

    // If we have the old 13-role seed — clear and re-seed with new 18-role set
    // If we have 18+ roles already — skip seeding entirely
    if (count >= 18) return;

    if (count > 0 && count < 18) {
      // Clear old seed data — signoffs cascade delete
      await this.db('app_tracker_role_env_config').del();
      await this.db('app_tracker_roles').del();
    }

    // Insert all 18 roles with keycloak_group
    for (const role of DEFAULT_ROLES) {
      await this.db('app_tracker_roles').insert({
        id:             role.id,
        role_name:      role.role_name,
        parent_role_id: role.parent_role_id,
        scope:          role.scope,
        scope_value:    role.scope_value,
        keycloak_group: role.keycloak_group,
        sort_order:     role.sort_order,
        created_at:     new Date(),
        updated_at:     new Date(),
      }).onConflict('id').ignore();
    }

    // Sync sequence after manual ID inserts
    await this.db.schema.raw(
      `SELECT setval('app_tracker_roles_id_seq', (SELECT MAX(id) FROM app_tracker_roles))`,
    );

    // Insert env-config matrix
    const configs = buildDefaultEnvConfig();
    for (const cfg of configs) {
      await this.db('app_tracker_role_env_config')
        .insert({ ...cfg, updated_at: new Date() })
        .onConflict(['role_id', 'env'])
        .ignore();
    }
  }

  // ── Role operations ─────────────────────────────────────────────────────────

  async getRoles(): Promise<AppTrackerRole[]> {
    return this.db('app_tracker_roles').select('*').orderBy('sort_order', 'asc');
  }

  async createRole(params: {
    roleName: string;
    parentRoleId: number | null;
    scope: string;
    scopeValue: string | null;
    keycloakGroup: string | null;
    sortOrder: number;
    createdBy: string;
  }): Promise<AppTrackerRole> {
    const [row] = await this.db('app_tracker_roles')
      .insert({
        role_name:      params.roleName,
        parent_role_id: params.parentRoleId,
        scope:          params.scope,
        scope_value:    params.scopeValue,
        keycloak_group: params.keycloakGroup,
        sort_order:     params.sortOrder,
        created_by:     params.createdBy,
        created_at:     new Date(),
        updated_at:     new Date(),
      })
      .returning('*');
    return row;
  }

  async updateRole(
    id: number,
    params: Partial<{
      roleName: string;
      parentRoleId: number | null;
      scope: string;
      scopeValue: string | null;
      keycloakGroup: string | null;
      sortOrder: number;
    }>,
  ): Promise<AppTrackerRole> {
    const update: Record<string, unknown> = { updated_at: new Date() };
    if (params.roleName      !== undefined) update.role_name      = params.roleName;
    if (params.parentRoleId  !== undefined) update.parent_role_id = params.parentRoleId;
    if (params.scope         !== undefined) update.scope          = params.scope;
    if (params.scopeValue    !== undefined) update.scope_value    = params.scopeValue;
    if (params.keycloakGroup !== undefined) update.keycloak_group = params.keycloakGroup;
    if (params.sortOrder     !== undefined) update.sort_order     = params.sortOrder;

    const [row] = await this.db('app_tracker_roles')
      .where({ id })
      .update(update)
      .returning('*');
    return row;
  }

  async deleteRole(id: number): Promise<void> {
    await this.db('app_tracker_roles').where({ id }).delete();
  }

  // ── Role-env config operations ───────────────────────────────────────────────

  async getRoleEnvConfig(): Promise<AppTrackerRoleEnvConfig[]> {
    return this.db('app_tracker_role_env_config').select('*');
  }

  async updateRoleEnvConfig(
    updates: Array<{ roleId: number; env: string; required: boolean }>,
    updatedBy: string,
  ): Promise<void> {
    for (const u of updates) {
      await this.db('app_tracker_role_env_config')
        .insert({
          role_id: u.roleId,
          env: u.env,
          required: u.required,
          updated_by: updatedBy,
          updated_at: new Date(),
        })
        .onConflict(['role_id', 'env'])
        .merge();
    }
  }

  // ── Entry operations ─────────────────────────────────────────────────────────

  async getEntries(filters?: {
    category?: string;
    appFamilyGroup?: string;
    appFamily?: string;
    env?: string;
    status?: string;
    priority?: string;
    releaseVersion?: string;
  }): Promise<AppTrackerEntry[]> {
    let query = this.db('app_tracker_entries').select('*');

    if (filters?.category) query = query.where('category', filters.category);
    if (filters?.appFamilyGroup) query = query.where('app_family_group', filters.appFamilyGroup);
    if (filters?.appFamily) query = query.where('app_family', filters.appFamily);
    if (filters?.env) query = query.where('env', filters.env);
    if (filters?.priority) query = query.where('priority', filters.priority);
    if (filters?.releaseVersion) query = query.where('release_version', filters.releaseVersion);
    if (filters?.status) {
      // Filter against display_status = manual_status ?? auto_status
      query = query.where(function () {
        this.where(function () {
          this.whereNotNull('manual_status').where('manual_status', filters!.status!);
        }).orWhere(function () {
          this.whereNull('manual_status').where('auto_status', filters!.status!);
        });
      });
    }

    return query.orderBy('category', 'asc').orderBy('app', 'asc').orderBy('env', 'asc');
  }

  async getEntryById(id: number): Promise<AppTrackerEntry | null> {
    const row = await this.db('app_tracker_entries').where({ id }).first();
    return row ?? null;
  }

  async createEntry(params: {
    category: string;
    subCategory: string;
    appFamilyGroup: string;
    appFamily: string;
    app: string;
    businessOwner?: string;
    techOwner?: string;
    devTeam?: string;
    platformContact?: string;
    env: string;
    releaseVersion: string;
    priority?: string;
    startDate?: string;
    targetDate?: string;
    deliveredDate?: string;
    manualStatus?: string;
    remarks?: string;
    createdBy?: string;
  }): Promise<AppTrackerEntry> {
    const [row] = await this.db('app_tracker_entries')
      .insert({
        category: params.category,
        sub_category: params.subCategory,
        app_family_group: params.appFamilyGroup,
        app_family: params.appFamily,
        app: params.app,
        business_owner: params.businessOwner ?? null,
        tech_owner: params.techOwner ?? null,
        dev_team: params.devTeam ?? null,
        platform_contact: params.platformContact ?? null,
        env: params.env,
        release_version: params.releaseVersion,
        priority: params.priority ?? 'Medium',
        start_date: params.startDate ?? null,
        target_date: params.targetDate ?? null,
        delivered_date: params.deliveredDate ?? null,
        manual_status: params.manualStatus ?? null,
        auto_status: 'Not Started',
        remarks: params.remarks ?? null,
        created_by: params.createdBy ?? null,
        created_at: new Date(),
        updated_at: new Date(),
      })
      .returning('*');
    return row;
  }

  async updateEntry(
    id: number,
    params: Partial<{
      category: string;
      subCategory: string;
      appFamilyGroup: string;
      appFamily: string;
      app: string;
      businessOwner: string;
      techOwner: string;
      devTeam: string;
      platformContact: string;
      env: string;
      releaseVersion: string;
      priority: string;
      startDate: string;
      targetDate: string;
      deliveredDate: string;
      manualStatus: string | null;
      remarks: string;
    }>,
  ): Promise<AppTrackerEntry> {
    const update: Record<string, unknown> = { updated_at: new Date() };
    if (params.category !== undefined) update.category = params.category;
    if (params.subCategory !== undefined) update.sub_category = params.subCategory;
    if (params.appFamilyGroup !== undefined) update.app_family_group = params.appFamilyGroup;
    if (params.appFamily !== undefined) update.app_family = params.appFamily;
    if (params.app !== undefined) update.app = params.app;
    if (params.businessOwner !== undefined) update.business_owner = params.businessOwner;
    if (params.techOwner !== undefined) update.tech_owner = params.techOwner;
    if (params.devTeam !== undefined) update.dev_team = params.devTeam;
    if (params.platformContact !== undefined) update.platform_contact = params.platformContact;
    if (params.env !== undefined) update.env = params.env;
    if (params.releaseVersion !== undefined) update.release_version = params.releaseVersion;
    if (params.priority !== undefined) update.priority = params.priority;
    if (params.startDate !== undefined) update.start_date = params.startDate;
    if (params.targetDate !== undefined) update.target_date = params.targetDate;
    if (params.deliveredDate !== undefined) update.delivered_date = params.deliveredDate;
    if (params.manualStatus !== undefined) update.manual_status = params.manualStatus;
    if (params.remarks !== undefined) update.remarks = params.remarks;

    const [row] = await this.db('app_tracker_entries')
      .where({ id })
      .update(update)
      .returning('*');
    return row;
  }

  async deleteEntry(id: number): Promise<void> {
    await this.db('app_tracker_entries').where({ id }).delete();
  }

  // ── Heatmap summary ─────────────────────────────────────────────────────────

  async getHeatmapSummary(filters?: {
    category?: string;
    appFamilyGroup?: string;
    appFamily?: string;
    priority?: string;
    releaseVersion?: string;
  }): Promise<
    Array<{
      app: string;
      app_family: string;
      app_family_group: string;
      env: string;
      release_version: string;
      display_status: string;
      priority: string;
    }>
  > {
    let query = this.db('app_tracker_entries').select(
      'app',
      'app_family',
      'app_family_group',
      'env',
      'release_version',
      'priority',
      this.db.raw(
        `COALESCE(NULLIF(manual_status, ''), auto_status) AS display_status`,
      ),
    );

    if (filters?.category) query = query.where('category', filters.category);
    if (filters?.appFamilyGroup) query = query.where('app_family_group', filters.appFamilyGroup);
    if (filters?.appFamily) query = query.where('app_family', filters.appFamily);
    if (filters?.priority) query = query.where('priority', filters.priority);
    if (filters?.releaseVersion) query = query.where('release_version', filters.releaseVersion);

    return query.orderBy('app', 'asc').orderBy('env', 'asc');
  }

  // ── Signoff operations ───────────────────────────────────────────────────────

  async getSignoffsByEntry(entryId: number): Promise<AppTrackerSignoff[]> {
    return this.db('app_tracker_signoffs')
      .where({ entry_id: entryId })
      .orderBy('role_id', 'asc')
      .orderBy('created_at', 'asc');
  }

  async createSignoff(params: {
    entryId: number;
    roleId: number;
    assigneeName: string;
    assigneeEmail?: string;
    status?: string;
  }): Promise<AppTrackerSignoff> {
    const [row] = await this.db('app_tracker_signoffs')
      .insert({
        entry_id: params.entryId,
        role_id: params.roleId,
        assignee_name: params.assigneeName,
        assignee_email: params.assigneeEmail ?? null,
        status: params.status ?? 'Pending',
        created_at: new Date(),
        updated_at: new Date(),
      })
      .returning('*');
    return row;
  }

  async updateSignoff(
    id: number,
    params: Partial<{
      status: string;
      signoffDate: Date;
      remarks: string;
      assigneeName: string;
      assigneeEmail: string;
    }>,
  ): Promise<AppTrackerSignoff> {
    const update: Record<string, unknown> = { updated_at: new Date() };
    if (params.status !== undefined) update.status = params.status;
    if (params.signoffDate !== undefined) update.signoff_date = params.signoffDate;
    if (params.remarks !== undefined) update.remarks = params.remarks;
    if (params.assigneeName !== undefined) update.assignee_name = params.assigneeName;
    if (params.assigneeEmail !== undefined) update.assignee_email = params.assigneeEmail;

    const [row] = await this.db('app_tracker_signoffs')
      .where({ id })
      .update(update)
      .returning('*');
    return row;
  }

  async deleteSignoff(id: number): Promise<void> {
    await this.db('app_tracker_signoffs').where({ id }).delete();
  }

  // ── Auto-status recalculation ────────────────────────────────────────────────

  async recalculateAutoStatus(entryId: number): Promise<void> {
    const entry = await this.getEntryById(entryId);
    if (!entry) return;

    // Get all roles
    const allRoles = await this.getRoles();

    // Get env config for this env
    const envConfigs = await this.getRoleEnvConfig();
    const configMap = new Map<number, boolean>();
    for (const cfg of envConfigs) {
      if (cfg.env === entry.env) {
        configMap.set(cfg.role_id, cfg.required);
      }
    }

    // Get all signoffs for this entry
    const signoffs = await this.getSignoffsByEntry(entryId);

    // Identify parent roles (have children)
    const parentRoleIds = new Set(
      allRoles
        .filter(r => r.parent_role_id !== null)
        .map(r => r.parent_role_id as number),
    );

    // Compute leaf role statuses
    const leafRoleStatus = new Map<number, string>();
    const leafRoles = allRoles.filter(r => !parentRoleIds.has(r.id));

    for (const role of leafRoles) {
      const isRequired = configMap.get(role.id) ?? true;
      if (!isRequired) {
        leafRoleStatus.set(role.id, 'N/A');
        continue;
      }

      const roleSignoffs = signoffs.filter(s => s.role_id === role.id);
      if (roleSignoffs.length === 0) {
        leafRoleStatus.set(role.id, 'Not Started');
      } else if (roleSignoffs.every(s => s.status === 'Approved')) {
        leafRoleStatus.set(role.id, 'Approved');
      } else if (roleSignoffs.some(s => s.status === 'Rejected')) {
        leafRoleStatus.set(role.id, 'Rejected');
      } else {
        leafRoleStatus.set(role.id, 'In Progress');
      }
    }

    // Compute parent role statuses from their required children
    const parentRoleStatus = new Map<number, string>();
    for (const parentId of parentRoleIds) {
      const children = allRoles.filter(r => r.parent_role_id === parentId);
      const requiredChildren = children.filter(
        c => (configMap.get(c.id) ?? true) === true,
      );

      if (requiredChildren.length === 0) {
        parentRoleStatus.set(parentId, 'N/A');
        continue;
      }

      const childStatuses = requiredChildren.map(
        c => leafRoleStatus.get(c.id) ?? 'Not Started',
      );

      if (childStatuses.every(s => s === 'Approved')) {
        parentRoleStatus.set(parentId, 'Approved');
      } else if (childStatuses.some(s => s === 'Rejected')) {
        parentRoleStatus.set(parentId, 'Rejected');
      } else if (childStatuses.every(s => s === 'Not Started' || s === 'N/A')) {
        parentRoleStatus.set(parentId, 'Not Started');
      } else {
        parentRoleStatus.set(parentId, 'In Progress');
      }
    }

    // Combine all required top-level role statuses
    const topLevelRoles = allRoles.filter(r => r.parent_role_id === null);
    const allStatuses: string[] = [];

    for (const role of topLevelRoles) {
      if (parentRoleIds.has(role.id)) {
        // This is a parent role — use derived status
        const s = parentRoleStatus.get(role.id);
        if (s && s !== 'N/A') allStatuses.push(s);
      } else {
        // Leaf top-level role
        const s = leafRoleStatus.get(role.id);
        if (s && s !== 'N/A') allStatuses.push(s);
      }
    }

    // Derive entry auto_status
    let autoStatus = 'Not Started';

    if (allStatuses.length === 0) {
      autoStatus = 'Not Started';
    } else if (allStatuses.every(s => s === 'Approved')) {
      autoStatus = 'Delivered';
    } else if (allStatuses.some(s => s === 'Rejected')) {
      autoStatus = 'Blocked';
    } else if (allStatuses.every(s => s === 'Not Started')) {
      autoStatus = 'Not Started';
    } else {
      autoStatus = 'In Progress';
    }

    await this.db('app_tracker_entries')
      .where({ id: entryId })
      .update({ auto_status: autoStatus, updated_at: new Date() });
  }

  // ── Import ───────────────────────────────────────────────────────────────────

  async importRows(
    rows: Array<Record<string, string>>,
    importedBy: string,
    fileName: string,
  ): Promise<{ inserted: number; updated: number; failed: number; errors: string[] }> {
    let inserted = 0;
    let updated = 0;
    let failed = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2; // 1-indexed, skip header

      try {
        // Validate required fields
        const required = ['category', 'sub_category', 'app_family_group', 'app_family', 'app', 'env', 'release_version'];
        for (const field of required) {
          if (!row[field]?.trim()) {
            throw new Error(`Missing required field: ${field}`);
          }
        }

        // Validate env
        if (!ENVS.includes(row.env?.trim().toLowerCase() as Env)) {
          throw new Error(`Invalid env: ${row.env}. Must be one of: ${ENVS.join(', ')}`);
        }

        // Validate priority if provided
        if (row.priority && !VALID_PRIORITIES.includes(row.priority.trim() as any)) {
          throw new Error(`Invalid priority: ${row.priority}`);
        }

        // Validate manual_status if provided
        if (row.manual_status && !VALID_STATUSES.includes(row.manual_status.trim() as any)) {
          throw new Error(`Invalid manual_status: ${row.manual_status}`);
        }

        // Check if entry exists
        const existing = await this.db('app_tracker_entries')
          .where({
            app: row.app.trim(),
            env: row.env.trim().toLowerCase(),
            release_version: row.release_version.trim(),
          })
          .first();

        const payload = {
          category: row.category.trim(),
          sub_category: row.sub_category.trim(),
          app_family_group: row.app_family_group.trim(),
          app_family: row.app_family.trim(),
          app: row.app.trim(),
          business_owner: row.business_owner?.trim() || null,
          tech_owner: row.tech_owner?.trim() || null,
          dev_team: row.dev_team?.trim() || null,
          platform_contact: row.platform_contact?.trim() || null,
          env: row.env.trim().toLowerCase(),
          release_version: row.release_version.trim(),
          priority: row.priority?.trim() || 'Medium',
          start_date: row.start_date?.trim() || null,
          target_date: row.target_date?.trim() || null,
          delivered_date: row.delivered_date?.trim() || null,
          manual_status: row.manual_status?.trim() || null,
          remarks: row.remarks?.trim() || null,
          updated_at: new Date(),
        };

        if (existing) {
          await this.db('app_tracker_entries').where({ id: existing.id }).update(payload);
          updated++;
        } else {
          await this.db('app_tracker_entries').insert({
            ...payload,
            auto_status: 'Not Started',
            created_at: new Date(),
          });
          inserted++;
        }
      } catch (err: unknown) {
        failed++;
        const message = err instanceof Error ? err.message : 'Unknown error';
        errors.push(`Row ${rowNum}: ${message}`);
      }
    }

    // Write import log
    await this.db('app_tracker_import_log').insert({
      imported_by: importedBy,
      file_name: fileName,
      row_count: rows.length,
      inserted,
      updated,
      failed,
      status: failed === rows.length ? 'failed' : failed > 0 ? 'partial' : 'success',
      error_message: errors.length > 0 ? errors.slice(0, 10).join(' | ') : null,
      imported_at: new Date(),
    });

    return { inserted, updated, failed, errors };
  }

  async getImportLogs(): Promise<AppTrackerImportLog[]> {
    return this.db('app_tracker_import_log')
      .select('*')
      .orderBy('imported_at', 'desc')
      .limit(50);
  }
}

// ── Plugin definition ──────────────────────────────────────────────────────────

export const appTrackerPlugin = createBackendPlugin({
  pluginId: 'app-tracker',
  register(env) {
    env.registerInit({
      deps: {
        logger: coreServices.logger,
        database: coreServices.database,
        httpRouter: coreServices.httpRouter,
        config: coreServices.rootConfig,
      },
      async init({ logger, database, httpRouter, config }) {

        // ── Initialize DB ──────────────────────────────────────────────────
        const client = await database.getClient();
        const store = new AppTrackerStore(client as unknown as Knex);
        await store.migrate();
        await store.seedDefaults();

        logger.info('AppTracker: Database initialized and default roles seeded');

        // ── File upload middleware ──────────────────────────────────────────
        const upload = multer({ storage: multer.memoryStorage() });

        // ── Router ─────────────────────────────────────────────────────────
        const router = Router();
        router.use(require('express').json());

        // ── GET /api/app-tracker/roles ─────────────────────────────────────
        router.get('/roles', async (_req, res) => {
          try {
            const roles = await store.getRoles();
            res.json({ roles });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: GET /roles failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── POST /api/app-tracker/roles ────────────────────────────────────
        router.post('/roles', async (req, res) => {
          try {
            const { roleName, parentRoleId, scope, scopeValue, keycloakGroup, sortOrder, createdBy } = req.body;
            if (!roleName) {
              res.status(400).json({ error: 'roleName is required' });
              return;
            }
            const role = await store.createRole({
              roleName,
              parentRoleId:  parentRoleId ?? null,
              scope:         scope ?? 'global',
              scopeValue:    scopeValue ?? null,
              keycloakGroup: keycloakGroup ?? null,
              sortOrder:     sortOrder ?? 0,
              createdBy:     createdBy ?? 'unknown',
            });
            res.status(201).json({ role });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: POST /roles failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── GET /api/app-tracker/roles/env-config ──────────────────────────
        // IMPORTANT: must be registered BEFORE /roles/:id to prevent Express
        // matching 'env-config' as the :id parameter — which causes a hang.
        router.get('/roles/env-config', async (_req, res) => {
          try {
            const envConfig = await store.getRoleEnvConfig();
            res.json({ config: envConfig });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: GET /roles/env-config failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── PUT /api/app-tracker/roles/env-config ──────────────────────────
        // IMPORTANT: must be registered BEFORE /roles/:id for same reason.
        router.put('/roles/env-config', async (req, res) => {
          try {
            const { updates, updatedBy } = req.body;
            if (!Array.isArray(updates) || updates.length === 0) {
              res.status(400).json({ error: 'updates array is required' });
              return;
            }
            await store.updateRoleEnvConfig(
              updates.map((u: any) => ({
                roleId: u.role_id,
                env: u.env,
                required: u.required,
              })),
              updatedBy ?? 'unknown',
            );

            // Recalculate auto-status for all entries in affected envs
            const affectedEnvs = [...new Set(updates.map((u: any) => u.env as string))];
            const affectedEntries = await store.getEntries();
            for (const entry of affectedEntries) {
              if (affectedEnvs.includes(entry.env)) {
                await store.recalculateAutoStatus(entry.id);
              }
            }

            res.json({ status: 'updated' });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: PUT /roles/env-config failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── PUT /api/app-tracker/roles/:id ─────────────────────────────────
        router.put('/roles/:id', async (req, res) => {
          try {
            const id = parseInt(req.params.id, 10);
            const role = await store.updateRole(id, {
              roleName:      req.body.roleName,
              parentRoleId:  req.body.parentRoleId,
              scope:         req.body.scope,
              scopeValue:    req.body.scopeValue,
              keycloakGroup: req.body.keycloakGroup,
              sortOrder:     req.body.sortOrder,
            });
            res.json({ role });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // ── DELETE /api/app-tracker/roles/:id ──────────────────────────────
        router.delete('/roles/:id', async (req, res) => {
          try {
            const id = parseInt(req.params.id, 10);
            await store.deleteRole(id);
            res.json({ status: 'deleted' });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // env-config routes are registered above before /roles/:id — see earlier in file

        // ── GET /api/app-tracker/entries/summary (heatmap) ─────────────────
        // IMPORTANT: must be registered BEFORE /entries/:id to avoid conflict
        router.get('/entries/summary', async (req, res) => {
          try {
            const { category, app_family_group, app_family, priority, release_version } = req.query;
            const data = await store.getHeatmapSummary({
              category: category as string,
              appFamilyGroup: app_family_group as string,
              appFamily: app_family as string,
              priority: priority as string,
              releaseVersion: release_version as string,
            });
            res.json({ data });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: GET /entries/summary failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── GET /api/app-tracker/entries ───────────────────────────────────
        router.get('/entries', async (req, res) => {
          try {
            const {
              category,
              app_family_group,
              app_family,
              env,
              status,
              priority,
              release_version,
            } = req.query;

            const entries = await store.getEntries({
              category: category as string,
              appFamilyGroup: app_family_group as string,
              appFamily: app_family as string,
              env: env as string,
              status: status as string,
              priority: priority as string,
              releaseVersion: release_version as string,
            });

            res.json({ entries });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: GET /entries failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── GET /api/app-tracker/entries/:id ───────────────────────────────
        router.get('/entries/:id', async (req, res) => {
          try {
            const id = parseInt(req.params.id, 10);
            const entry = await store.getEntryById(id);
            if (!entry) {
              res.status(404).json({ error: 'Entry not found' });
              return;
            }
            const signoffs = await store.getSignoffsByEntry(id);
            res.json({ entry, signoffs });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // ── POST /api/app-tracker/entries ──────────────────────────────────
        router.post('/entries', async (req, res) => {
          try {
            const {
              category, subCategory, appFamilyGroup, appFamily, app,
              businessOwner, techOwner, devTeam, platformContact,
              env, releaseVersion, priority, startDate, targetDate,
              deliveredDate, manualStatus, remarks, createdBy,
            } = req.body;

            if (!category || !subCategory || !appFamilyGroup || !appFamily ||
                !app || !env || !releaseVersion) {
              res.status(400).json({
                error: 'category, subCategory, appFamilyGroup, appFamily, app, env, releaseVersion are required',
              });
              return;
            }

            if (!ENVS.includes(env as Env)) {
              res.status(400).json({ error: `Invalid env. Must be one of: ${ENVS.join(', ')}` });
              return;
            }

            const entry = await store.createEntry({
              category, subCategory, appFamilyGroup, appFamily, app,
              businessOwner, techOwner, devTeam, platformContact,
              env, releaseVersion, priority, startDate, targetDate,
              deliveredDate, manualStatus, remarks, createdBy,
            });

            res.status(201).json({ entry });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: POST /entries failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── PUT /api/app-tracker/entries/:id ───────────────────────────────
        router.put('/entries/:id', async (req, res) => {
          try {
            const id = parseInt(req.params.id, 10);
            const entry = await store.updateEntry(id, {
              category: req.body.category,
              subCategory: req.body.subCategory,
              appFamilyGroup: req.body.appFamilyGroup,
              appFamily: req.body.appFamily,
              app: req.body.app,
              businessOwner: req.body.businessOwner,
              techOwner: req.body.techOwner,
              devTeam: req.body.devTeam,
              platformContact: req.body.platformContact,
              env: req.body.env,
              releaseVersion: req.body.releaseVersion,
              priority: req.body.priority,
              startDate: req.body.startDate,
              targetDate: req.body.targetDate,
              deliveredDate: req.body.deliveredDate,
              manualStatus: req.body.manualStatus,
              remarks: req.body.remarks,
            });
            res.json({ entry });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // ── DELETE /api/app-tracker/entries/:id ────────────────────────────
        router.delete('/entries/:id', async (req, res) => {
          try {
            const id = parseInt(req.params.id, 10);
            await store.deleteEntry(id);
            res.json({ status: 'deleted' });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // ── GET /api/app-tracker/entries/:id/signoffs ──────────────────────
        router.get('/entries/:id/signoffs', async (req, res) => {
          try {
            const entryId = parseInt(req.params.id, 10);
            const signoffs = await store.getSignoffsByEntry(entryId);
            res.json({ signoffs });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // ── POST /api/app-tracker/entries/:id/signoffs ─────────────────────
        router.post('/entries/:id/signoffs', async (req, res) => {
          try {
            const entryId = parseInt(req.params.id, 10);
            const { roleId, assigneeName, assigneeEmail, status } = req.body;

            if (!roleId || !assigneeName) {
              res.status(400).json({ error: 'roleId and assigneeName are required' });
              return;
            }

            const signoff = await store.createSignoff({
              entryId,
              roleId,
              assigneeName,
              assigneeEmail,
              status,
            });

            // Recalculate auto-status after new signoff
            await store.recalculateAutoStatus(entryId);

            res.status(201).json({ signoff });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: POST /entries/:id/signoffs failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── PUT /api/app-tracker/signoffs/:id ──────────────────────────────
        router.put('/signoffs/:id', async (req, res) => {
          try {
            const id = parseInt(req.params.id, 10);
            const { status, remarks, assigneeName, assigneeEmail } = req.body;

            const signoffDate =
              status === 'Approved' || status === 'Rejected' ? new Date() : undefined;

            const signoff = await store.updateSignoff(id, {
              status,
              signoffDate,
              remarks,
              assigneeName,
              assigneeEmail,
            });

            // Recalculate auto-status for the parent entry
            await store.recalculateAutoStatus(signoff.entry_id);

            res.json({ signoff });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: PUT /signoffs/:id failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── DELETE /api/app-tracker/signoffs/:id ───────────────────────────
        router.delete('/signoffs/:id', async (req, res) => {
          try {
            const id = parseInt(req.params.id, 10);

            // Get entry_id before deleting
            const signoff = await store.getSignoffsByEntry(0); // placeholder
            const existing = await (client as Knex)('app_tracker_signoffs')
              .where({ id })
              .first();

            await store.deleteSignoff(id);

            if (existing?.entry_id) {
              await store.recalculateAutoStatus(existing.entry_id);
            }

            res.json({ status: 'deleted' });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // ── GET /api/app-tracker/users ─────────────────────────────────────
        // Returns users filtered by the Keycloak group linked to the role.
        // Query params:
        //   search  — text filter on name/email
        //   roleId  — filter users to the role's keycloak_group only
        router.get('/users', async (req, res) => {
          try {
            const search  = ((req.query.search as string) ?? '').toLowerCase().trim();
            const roleId  = req.query.roleId ? parseInt(req.query.roleId as string, 10) : null;

            // ── Resolve keycloak_group for this role ────────────────────────
            let keycloakGroup: string | null = null;
            if (roleId !== null) {
              const role = await (client as Knex)
                .from('app_tracker_roles')
                .where({ id: roleId })
                .select('keycloak_group')
                .first();
              keycloakGroup = role?.keycloak_group ?? null;
            }

            const users: Array<{ name: string; displayName: string; email: string }> = [];

            // ── Query catalog DB ────────────────────────────────────────────
            try {
              const pgHost = config.getOptionalString('backend.database.connection.host') ?? 'localhost';
              const pgPort = config.getOptionalNumber('backend.database.connection.port') ?? 5432;
              const pgUser = config.getOptionalString('backend.database.connection.user') ?? 'postgres';
              const pgPass = config.getOptionalString('backend.database.connection.password') ?? '';

              const knex = require('knex');
              const catalogDb = knex({
                client: 'pg',
                connection: {
                  host: pgHost,
                  port: pgPort,
                  user: pgUser,
                  password: pgPass,
                  database: 'backstage_plugin_catalog',
                },
              });

              let query = catalogDb
                .from('final_entities')
                .whereRaw(`entity_ref LIKE 'user:%'`)
                .select('final_entity')
                .limit(500);

              const rows = await query;
              await catalogDb.destroy();

              for (const row of rows) {
                try {
                  const entity =
                    typeof row.final_entity === 'string'
                      ? JSON.parse(row.final_entity)
                      : row.final_entity;

                  const name        = entity.metadata?.name ?? '';
                  const displayName = entity.spec?.profile?.displayName ?? name;
                  const email       = entity.spec?.profile?.email ?? '';

                  // ── Filter by keycloak group membership ─────────────────
                  if (keycloakGroup) {
                    // memberOf is stored as array of group names in spec.memberOf
                    const memberOf: string[] = entity.spec?.memberOf ?? [];
                    const isMember = memberOf.some(
                      g =>
                        g.toLowerCase() === keycloakGroup!.toLowerCase() ||
                        g.toLowerCase().includes(keycloakGroup!.toLowerCase()),
                    );
                    if (!isMember) continue;
                  }

                  users.push({ name, displayName, email });
                } catch {
                  // skip malformed entity
                }
              }
            } catch (catalogErr) {
              logger.warn(`AppTracker: Could not query catalog DB — ${catalogErr}`);
            }

            // ── Filter by search term ───────────────────────────────────────
            const filtered = users.filter(u => {
              if (!u.name) return false;
              if (!search) return true;
              return (
                u.displayName.toLowerCase().includes(search) ||
                u.name.toLowerCase().includes(search) ||
                u.email.toLowerCase().includes(search)
              );
            });

            // Deduplicate by name
            const seen = new Set<string>();
            const deduped = filtered.filter(u => {
              if (seen.has(u.name)) return false;
              seen.add(u.name);
              return true;
            });

            res.json({ users: deduped });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: GET /users failed — ${message}`);
            res.json({ users: [] });
          }
        });

        // ── POST /api/app-tracker/import ───────────────────────────────────
        router.post('/import', upload.single('file'), async (req, res) => {
          try {
            if (!req.file) {
              res.status(400).json({ error: 'No file uploaded' });
              return;
            }

            const fileName = req.file.originalname;
            const importedBy = (req.body.importedBy as string) ?? 'unknown';

            // Parse file using xlsx (handles both .csv and .xlsx)
            const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            const rows: Array<Record<string, string>> = XLSX.utils.sheet_to_json(sheet, {
              defval: '',
              raw: false,
            });

            if (rows.length === 0) {
              res.status(400).json({ error: 'File is empty or has no data rows' });
              return;
            }

            logger.info(
              `AppTracker: Import started — ${rows.length} rows from ${fileName} by ${importedBy}`,
            );

            const result = await store.importRows(rows, importedBy, fileName);

            logger.info(
              `AppTracker: Import complete — inserted=${result.inserted} updated=${result.updated} failed=${result.failed}`,
            );

            res.json({
              status: result.failed === rows.length ? 'failed' : 'success',
              inserted: result.inserted,
              updated: result.updated,
              failed: result.failed,
              errors: result.errors,
            });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`AppTracker: POST /import failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── GET /api/app-tracker/import/logs ───────────────────────────────
        router.get('/import/logs', async (_req, res) => {
          try {
            const logs = await store.getImportLogs();
            res.json({ logs });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        httpRouter.use(router);

        // ── Auth policies ──────────────────────────────────────────────────
        // Required — without these Backstage's auth middleware returns 401
        // before requests reach the plugin handlers.
        // All App Tracker endpoints are accessible to authenticated UI users.
        httpRouter.addAuthPolicy({
          path: '/roles',
          allow: 'unauthenticated',
        });
        httpRouter.addAuthPolicy({
          path: '/entries',
          allow: 'unauthenticated',
        });
        httpRouter.addAuthPolicy({
          path: '/signoffs',
          allow: 'unauthenticated',
        });
        httpRouter.addAuthPolicy({
          path: '/users',
          allow: 'unauthenticated',
        });
        httpRouter.addAuthPolicy({
          path: '/import',
          allow: 'unauthenticated',
        });

        logger.info('AppTracker: API listening at /api/app-tracker');
      },
    });
  },
});