-- ─────────────────────────────────────────────────────────────────────────────
-- App Tracker: Org-wide application delivery status tracking
-- Migration: 001_create_app_tracker_tables
-- Generated: March 2026
-- ─────────────────────────────────────────────────────────────────────────────


-- ── Table 1: app_tracker_roles ────────────────────────────────────────────────
-- Configurable stakeholder roles with parent-child nesting support.
-- Parent roles (Security, Platform Team) derive status from their children.
-- Supports unlimited nesting depth for future extensibility.

CREATE TABLE IF NOT EXISTS app_tracker_roles (
  id              SERIAL PRIMARY KEY,
  role_name       TEXT NOT NULL,
  parent_role_id  INTEGER REFERENCES app_tracker_roles(id) ON DELETE SET NULL,
                    -- NULL  → top-level / standalone role
                    -- set   → child role (sub-team under a parent)
  scope           TEXT NOT NULL DEFAULT 'global',
                    -- 'global'           → applies to all apps
                    -- 'app-family-group' → applies only to a specific group
  scope_value     TEXT,
                    -- e.g. 'FinTech-Group' when scope = 'app-family-group'
                    -- NULL when scope = 'global'
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_by      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Default seed data (inserted by plugin on first startup):
--
-- id | role_name        | parent_role_id | sort_order
-- ───┼──────────────────┼────────────────┼───────────
--  1 | Product Team     | NULL           |  1
--  2 | Application Arch | NULL           |  2
--  3 | Platform Arch    | NULL           |  3
--  4 | Dev              | NULL           |  4
--  5 | QA               | NULL           |  5
--  6 | Security         | NULL           |  6   ← parent: derived from children
--  7 | Red Team         | 6              |  7   ← sub of Security
--  8 | Blue Team        | 6              |  8   ← sub of Security
--  9 | Info Sec         | 6              |  9   ← sub of Security
-- 10 | Platform Team    | NULL           | 10   ← parent: derived from children
-- 11 | Infra            | 10             | 11   ← sub of Platform Team
-- 12 | DevOps           | 10             | 12   ← sub of Platform Team
-- 13 | SRE              | 10             | 13   ← sub of Platform Team


-- ── Table 2: app_tracker_role_env_config ──────────────────────────────────────
-- Controls which roles are required in which environments.
-- Default is required=true for all leaf roles in all envs.
-- Platform team manages this via the Configure Roles tab in the UI.
-- Changes immediately trigger auto-status recalculation across all entries.

CREATE TABLE IF NOT EXISTS app_tracker_role_env_config (
  id          SERIAL PRIMARY KEY,
  role_id     INTEGER NOT NULL REFERENCES app_tracker_roles(id) ON DELETE CASCADE,
  env         TEXT NOT NULL,
                -- 'dev' | 'uat' | 'stg' | 'box' | 'prd'
  required    BOOLEAN NOT NULL DEFAULT true,
                -- true  → must be Approved for Delivered status
                -- false → shown as N/A in sign-off panel, not counted
  updated_by  TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE(role_id, env)  -- one config row per role per env
);

-- Default env-config matrix (seeded on first startup):
--
-- Role              | dev | uat | stg | box | prd
-- ──────────────────┼─────┼─────┼─────┼─────┼────
-- Product Team (1)  |  ✅  |  ✅  |  ✅  |  ✅  |  ✅
-- App Arch (2)      |  ✅  |  ✅  |  ✅  |  ✅  |  ✅
-- Platform Arch (3) |  ✅  |  ✅  |  ✅  |  ✅  |  ✅
-- Dev (4)           |  ✅  |  ✅  |  ✅  |  ✅  |  ✅
-- QA (5)            |  ❌  |  ✅  |  ✅  |  ✅  |  ✅
-- Security (6)      |  N/A (parent — derived from children)
-- Red Team (7)      |  ❌  |  ❌  |  ✅  |  ✅  |  ✅
-- Blue Team (8)     |  ❌  |  ❌  |  ✅  |  ✅  |  ✅
-- Info Sec (9)      |  ❌  |  ❌  |  ✅  |  ✅  |  ✅
-- Platform Team(10) |  N/A (parent — derived from children)
-- Infra (11)        |  ✅  |  ✅  |  ✅  |  ✅  |  ✅
-- DevOps (12)       |  ✅  |  ✅  |  ✅  |  ✅  |  ✅
-- SRE (13)          |  ❌  |  ❌  |  ✅  |  ✅  |  ✅


-- ── Table 3: app_tracker_entries ──────────────────────────────────────────────
-- Main tracking table. One row per app + env + release_version.
-- Upsert key: (app, env, release_version) — used by CSV/XLSX import.
-- auto_status is computed from signoffs; manual_status overrides when set.
-- display_status = COALESCE(NULLIF(manual_status, ''), auto_status)

CREATE TABLE IF NOT EXISTS app_tracker_entries (
  id                SERIAL PRIMARY KEY,

  -- Hierarchy / Grouping
  category          TEXT NOT NULL,           -- e.g. Banking
  sub_category      TEXT NOT NULL,           -- e.g. Retail
  app_family_group  TEXT NOT NULL,           -- e.g. FinTech-Group
  app_family        TEXT NOT NULL,           -- e.g. Payments
  app               TEXT NOT NULL,           -- e.g. payment-service

  -- Ownership / Stakeholders
  business_owner    TEXT,                    -- business stakeholder name
  tech_owner        TEXT,                    -- technical lead name
  dev_team          TEXT,                    -- owning dev team
  platform_contact  TEXT,                    -- platform team contact

  -- Delivery tracking
  env               TEXT NOT NULL,
                      -- 'dev' | 'uat' | 'stg' | 'box' | 'prd'
  release_version   TEXT NOT NULL,           -- e.g. v1.2.0
  priority          TEXT NOT NULL DEFAULT 'Medium',
                      -- 'Critical' | 'High' | 'Medium' | 'Low'
                      -- set per app-per-env row
  start_date        DATE,                    -- when delivery started in this env
  target_date       DATE,                    -- planned delivery date
  delivered_date    DATE,                    -- actual delivery date

  -- Status
  manual_status     TEXT,
                      -- set by platform team to override auto_status
                      -- 'Not Started' | 'In Progress' | 'Delivered'
                      -- 'Blocked'     | 'Rolled Back'
                      -- NULL = no override, use auto_status
  auto_status       TEXT NOT NULL DEFAULT 'Not Started',
                      -- computed from signoffs (recalculated automatically)
                      -- 'Not Started' → no sign-offs started
                      -- 'In Progress' → some approved, not all required
                      -- 'Delivered'   → all required sign-offs approved
                      -- 'Blocked'     → at least one required sign-off rejected
  remarks           TEXT,

  -- Audit
  created_by        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE(app, env, release_version)          -- upsert key for import
);

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_at_entries_app
  ON app_tracker_entries(app);

CREATE INDEX IF NOT EXISTS idx_at_entries_env
  ON app_tracker_entries(env);

CREATE INDEX IF NOT EXISTS idx_at_entries_status
  ON app_tracker_entries(auto_status);

CREATE INDEX IF NOT EXISTS idx_at_entries_category
  ON app_tracker_entries(category);

CREATE INDEX IF NOT EXISTS idx_at_entries_app_family_group
  ON app_tracker_entries(app_family_group);

CREATE INDEX IF NOT EXISTS idx_at_entries_priority
  ON app_tracker_entries(priority);


-- ── Table 4: app_tracker_signoffs ─────────────────────────────────────────────
-- Child table. One row per assignee per role per entry.
-- Minimum 1 assignee required per role.
-- Multiple assignees allowed under the same role (e.g. 2 QA engineers).
-- A role is Approved only when ALL its assignees have Approved.
-- Any single Rejected makes the role Rejected → entry becomes Blocked.

CREATE TABLE IF NOT EXISTS app_tracker_signoffs (
  id              SERIAL PRIMARY KEY,
  entry_id        INTEGER NOT NULL REFERENCES app_tracker_entries(id) ON DELETE CASCADE,
  role_id         INTEGER NOT NULL REFERENCES app_tracker_roles(id)   ON DELETE CASCADE,
  assignee_name   TEXT NOT NULL,             -- from Keycloak-synced Backstage catalog
  assignee_email  TEXT,                      -- from Keycloak user profile
  status          TEXT NOT NULL DEFAULT 'Pending',
                    -- 'Pending'  → awaiting action
                    -- 'Approved' → signed off
                    -- 'Rejected' → rejected (triggers Blocked on entry)
  signoff_date    TIMESTAMPTZ,               -- set when status changes to Approved/Rejected
  remarks         TEXT,                      -- optional sign-off notes
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for sign-off queries
CREATE INDEX IF NOT EXISTS idx_at_signoffs_entry
  ON app_tracker_signoffs(entry_id);

CREATE INDEX IF NOT EXISTS idx_at_signoffs_role
  ON app_tracker_signoffs(role_id);

CREATE INDEX IF NOT EXISTS idx_at_signoffs_status
  ON app_tracker_signoffs(status);


-- ── Table 5: app_tracker_import_log ──────────────────────────────────────────
-- Audit trail for every CSV/XLSX import operation.
-- Records who imported, when, how many rows, and any errors.

CREATE TABLE IF NOT EXISTS app_tracker_import_log (
  id            SERIAL PRIMARY KEY,
  imported_by   TEXT,                        -- user who triggered the import
  file_name     TEXT,                        -- original uploaded filename
  row_count     INTEGER,                     -- total rows in file
  inserted      INTEGER,                     -- new rows created
  updated       INTEGER,                     -- existing rows overwritten
  failed        INTEGER,                     -- rows that failed validation
  status        TEXT NOT NULL DEFAULT 'success',
                  -- 'success' → all rows processed successfully
                  -- 'partial' → some rows failed, some succeeded
                  -- 'failed'  → all rows failed
  error_message TEXT,                        -- first 10 errors joined by ' | '
  imported_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);