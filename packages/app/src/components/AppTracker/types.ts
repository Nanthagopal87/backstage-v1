// packages/app/src/components/AppTracker/types.ts
// Shared TypeScript interfaces for the App Tracker plugin.
// These mirror the backend DB types but are shaped for frontend consumption.

// ── Constants ─────────────────────────────────────────────────────────────────

export const ENVS = ['dev', 'uat', 'stg', 'box', 'prd'] as const;
export type Env = typeof ENVS[number];

export const VALID_STATUSES = [
  'Not Started',
  'In Progress',
  'Delivered',
  'Blocked',
  'Rolled Back',
] as const;
export type EntryStatus = typeof VALID_STATUSES[number];

export const VALID_PRIORITIES = [
  'Critical',
  'High',
  'Medium',
  'Low',
] as const;
export type Priority = typeof VALID_PRIORITIES[number];

export const SIGNOFF_STATUSES = [
  'Pending',
  'Approved',
  'Rejected',
] as const;
export type SignoffStatus = typeof SIGNOFF_STATUSES[number];

export const ROLE_SCOPES = ['global', 'app-family-group'] as const;
export type RoleScope = typeof ROLE_SCOPES[number];

// ── Status colour mapping ─────────────────────────────────────────────────────
// Used by HeatmapTab cells and DetailedTableTab status badges

export const STATUS_COLOURS: Record<string, string> = {
  'Not Started': '#9E9E9E',   // Grey
  'In Progress': '#1976D2',   // Blue
  'Delivered':   '#2E7D32',   // Green
  'Blocked':     '#C62828',   // Red
  'Rolled Back': '#E65100',   // Amber
  'N/A':         '#EEEEEE',   // Light grey
};

export const SIGNOFF_STATUS_COLOURS: Record<string, string> = {
  'Pending':  '#ED6C02',   // Orange
  'Approved': '#2E7D32',   // Green
  'Rejected': '#C62828',   // Red
};

// ── Role types ────────────────────────────────────────────────────────────────

export interface AppTrackerRole {
  id: number;
  role_name: string;
  parent_role_id: number | null;
  scope: RoleScope;
  scope_value: string | null;
  keycloak_group: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

// Role with resolved children — used in signoff panel and role tree UI
export interface AppTrackerRoleWithChildren extends AppTrackerRole {
  children: AppTrackerRoleWithChildren[];
  isParent: boolean;         // true if any other role has this id as parent_role_id
}

export interface AppTrackerRoleEnvConfig {
  id: number;
  role_id: number;
  env: Env;
  required: boolean;
  updated_by: string | null;
  updated_at: string;
}

// Full matrix used by ConfigureRolesTab
// roleId → env → required
export type RoleEnvMatrix = Record<number, Record<Env, boolean>>;

// ── Entry types ───────────────────────────────────────────────────────────────

export interface AppTrackerEntry {
  id: number;

  // Hierarchy
  category: string;
  sub_category: string;
  app_family_group: string;
  app_family: string;
  app: string;

  // Ownership
  business_owner: string | null;
  tech_owner: string | null;
  dev_team: string | null;
  platform_contact: string | null;

  // Delivery
  env: Env;
  release_version: string;
  priority: Priority;
  start_date: string | null;
  target_date: string | null;
  delivered_date: string | null;

  // Status
  manual_status: EntryStatus | null;
  auto_status: EntryStatus;
  remarks: string | null;

  // Audit
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

// Computed display_status — derived on the frontend from manual_status ?? auto_status
export function getDisplayStatus(entry: AppTrackerEntry): EntryStatus {
  return (entry.manual_status ?? entry.auto_status) as EntryStatus;
}

// Form values used by Add/Edit entry modal
export interface EntryFormValues {
  category: string;
  subCategory: string;
  appFamilyGroup: string;
  appFamily: string;
  app: string;
  businessOwner: string;
  techOwner: string;
  devTeam: string;
  platformContact: string;
  env: Env;
  releaseVersion: string;
  priority: Priority;
  startDate: string;
  targetDate: string;
  deliveredDate: string;
  manualStatus: EntryStatus | '';
  remarks: string;
}

export const EMPTY_ENTRY_FORM: EntryFormValues = {
  category: '',
  subCategory: '',
  appFamilyGroup: '',
  appFamily: '',
  app: '',
  businessOwner: '',
  techOwner: '',
  devTeam: '',
  platformContact: '',
  env: 'dev',
  releaseVersion: '',
  priority: 'Medium',
  startDate: '',
  targetDate: '',
  deliveredDate: '',
  manualStatus: '',
  remarks: '',
};

// ── Signoff types ─────────────────────────────────────────────────────────────

export interface AppTrackerSignoff {
  id: number;
  entry_id: number;
  role_id: number;
  assignee_name: string;
  assignee_email: string | null;
  status: SignoffStatus;
  signoff_date: string | null;
  remarks: string | null;
  created_at: string;
  updated_at: string;
}

// Groups signoffs by role_id — used in SignoffPanel rendering
export type SignoffsByRole = Record<number, AppTrackerSignoff[]>;

// ── Heatmap types ─────────────────────────────────────────────────────────────

export interface HeatmapCell {
  app: string;
  app_family: string;
  app_family_group: string;
  env: Env;
  release_version: string;
  display_status: EntryStatus;
  priority: Priority;
}

// Grouped for heatmap rendering: app → env → cell data
export type HeatmapData = Record<string, Record<Env, HeatmapCell | null>>;

// ── Import types ──────────────────────────────────────────────────────────────

export interface AppTrackerImportLog {
  id: number;
  imported_by: string | null;
  file_name: string | null;
  row_count: number | null;
  inserted: number | null;
  updated: number | null;
  failed: number | null;
  status: 'success' | 'partial' | 'failed';
  error_message: string | null;
  imported_at: string;
}

export interface ImportResult {
  status: 'success' | 'failed';
  inserted: number;
  updated: number;
  failed: number;
  errors: string[];
}

// ── User types (Keycloak-synced catalog users) ────────────────────────────────

export interface CatalogUser {
  name: string;           // Keycloak username (e.g. nanthagopal)
  displayName: string;    // Full name (e.g. Nanthagopal K)
  email: string;          // Email from Keycloak profile
}

// ── Filter types ──────────────────────────────────────────────────────────────

export interface EntryFilters {
  category: string;
  appFamilyGroup: string;
  appFamily: string;
  env: Env | '';
  status: EntryStatus | '';
  priority: Priority | '';
  releaseVersion: string;
}

export const EMPTY_FILTERS: EntryFilters = {
  category: '',
  appFamilyGroup: '',
  appFamily: '',
  env: '',
  status: '',
  priority: '',
  releaseVersion: '',
};

// ── API response types ────────────────────────────────────────────────────────

export interface EntriesResponse {
  entries: AppTrackerEntry[];
}

export interface EntryResponse {
  entry: AppTrackerEntry;
  signoffs: AppTrackerSignoff[];
}

export interface RolesResponse {
  roles: AppTrackerRole[];
}

export interface RoleEnvConfigResponse {
  config: AppTrackerRoleEnvConfig[];
}

export interface SignoffsResponse {
  signoffs: AppTrackerSignoff[];
}

export interface HeatmapResponse {
  data: HeatmapCell[];
}

export interface ImportLogsResponse {
  logs: AppTrackerImportLog[];
}

export interface UsersResponse {
  users: CatalogUser[];
}

// ── Utility helpers ───────────────────────────────────────────────────────────

// Build RoleEnvMatrix from flat config array — used by ConfigureRolesTab
export function buildRoleEnvMatrix(
  configs: AppTrackerRoleEnvConfig[],
  roles: AppTrackerRole[],
): RoleEnvMatrix {
  const matrix: RoleEnvMatrix = {};

  // Initialise all leaf roles with required=true defaults
  for (const role of roles) {
    matrix[role.id] = {
      dev: true,
      uat: true,
      stg: true,
      box: true,
      prd: true,
    };
  }

  // Apply actual config values
  for (const cfg of configs) {
    if (matrix[cfg.role_id]) {
      matrix[cfg.role_id][cfg.env as Env] = cfg.required;
    }
  }

  return matrix;
}

// Build nested role tree from flat roles array — used by SignoffPanel
export function buildRoleTree(
  roles: AppTrackerRole[],
): AppTrackerRoleWithChildren[] {
  const parentIds = new Set(
    roles
      .filter(r => r.parent_role_id !== null)
      .map(r => r.parent_role_id as number),
  );

  const map = new Map<number, AppTrackerRoleWithChildren>();

  // First pass — create all nodes
  for (const role of roles) {
    map.set(role.id, {
      ...role,
      children: [],
      isParent: parentIds.has(role.id),
    });
  }

  // Second pass — attach children to parents
  const roots: AppTrackerRoleWithChildren[] = [];
  for (const role of roles) {
    const node = map.get(role.id)!;
    if (role.parent_role_id !== null) {
      const parent = map.get(role.parent_role_id);
      if (parent) {
        parent.children.push(node);
      }
    } else {
      roots.push(node);
    }
  }

  return roots;
}

// Group signoffs by role_id — used by SignoffPanel
export function groupSignoffsByRole(
  signoffs: AppTrackerSignoff[],
): SignoffsByRole {
  return signoffs.reduce<SignoffsByRole>((acc, s) => {
    if (!acc[s.role_id]) acc[s.role_id] = [];
    acc[s.role_id].push(s);
    return acc;
  }, {});
}

// Transform flat heatmap API response into nested HeatmapData structure
export function buildHeatmapData(cells: HeatmapCell[]): HeatmapData {
  const data: HeatmapData = {};

  for (const cell of cells) {
    if (!data[cell.app]) {
      data[cell.app] = {
        dev: null,
        uat: null,
        stg: null,
        box: null,
        prd: null,
      };
    }
    // Keep the latest version entry per app+env
    // (overwrite if a newer record comes through)
    data[cell.app][cell.env] = cell;
  }

  return data;
}