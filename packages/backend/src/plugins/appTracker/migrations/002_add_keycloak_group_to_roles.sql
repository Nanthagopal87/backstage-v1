-- ─────────────────────────────────────────────────────────────────────────────
-- App Tracker: Migration 002 — Add keycloak_group to app_tracker_roles
-- Generated: March 2026
-- ─────────────────────────────────────────────────────────────────────────────

-- ── Step 1: Add keycloak_group column ────────────────────────────────────────
-- Stores the Keycloak approval group name for this role.
-- NULL for parent roles (Dev, Security, Platform Team) — status is derived.
-- Used by /users endpoint to filter assignee picker to sign-off eligible people.

ALTER TABLE app_tracker_roles
  ADD COLUMN IF NOT EXISTS keycloak_group TEXT;

-- ── Step 2: Update existing seed roles with keycloak_group ───────────────────

UPDATE app_tracker_roles SET keycloak_group = 'product-managers'       WHERE id = 1;
-- id 2  = Dev (parent)           → NULL (derived from children)
UPDATE app_tracker_roles SET keycloak_group = 'application-arch-leads' WHERE id = 3;
UPDATE app_tracker_roles SET keycloak_group = 'dev-fintech-em'         WHERE id = 4;
UPDATE app_tracker_roles SET keycloak_group = 'dev-insuretech-em'      WHERE id = 5;
UPDATE app_tracker_roles SET keycloak_group = 'ml-leads'               WHERE id = 6;
UPDATE app_tracker_roles SET keycloak_group = 'data-leads'             WHERE id = 7;
UPDATE app_tracker_roles SET keycloak_group = 'qa-leads'               WHERE id = 8;
UPDATE app_tracker_roles SET keycloak_group = 'rc-leads'               WHERE id = 9;
-- id 10 = Security (parent)      → NULL (derived from children)
UPDATE app_tracker_roles SET keycloak_group = 'red-team-leads'         WHERE id = 11;
UPDATE app_tracker_roles SET keycloak_group = 'blue-team-leads'        WHERE id = 12;
UPDATE app_tracker_roles SET keycloak_group = 'info-sec-leads'         WHERE id = 13;
-- id 14 = Platform Team (parent) → NULL (derived from children)
UPDATE app_tracker_roles SET keycloak_group = 'platform-arch-leads'    WHERE id = 15;
UPDATE app_tracker_roles SET keycloak_group = 'infra-em'               WHERE id = 16;
UPDATE app_tracker_roles SET keycloak_group = 'devops-em'              WHERE id = 17;
UPDATE app_tracker_roles SET keycloak_group = 'sre-em'                 WHERE id = 18;

-- ── Step 3: Delete old seed roles and re-seed with complete final role set ────
-- The original seed had 13 roles. We now have 18 roles with new structure.
-- Safe to truncate and re-seed since signoffs cascade-delete with roles.
-- WARNING: Only run this on a fresh install or after backing up signoff data.

-- Remove old roles (ids 1-13 from original seed)
DELETE FROM app_tracker_role_env_config WHERE role_id IN (
  SELECT id FROM app_tracker_roles WHERE id <= 13
);
DELETE FROM app_tracker_roles WHERE id <= 13;

-- Reset sequence
SELECT setval('app_tracker_roles_id_seq', 1, false);

-- ── Step 4: Insert complete final role set (18 roles) ─────────────────────────

INSERT INTO app_tracker_roles
  (id, role_name, parent_role_id, scope, scope_value, keycloak_group, sort_order, created_at, updated_at)
VALUES
  -- Standalone
  (1,  'Product Team',      NULL, 'global',           NULL,               'product-managers',       1,  NOW(), NOW()),
  -- Dev (parent + children)
  (2,  'Dev',               NULL, 'global',           NULL,               NULL,                     2,  NOW(), NOW()),
  (3,  'Application Arch',  2,    'global',           NULL,               'application-arch-leads', 3,  NOW(), NOW()),
  (4,  'Dev - FinTech',     2,    'app-family-group', 'FinTech-Group',    'dev-fintech-em',          4,  NOW(), NOW()),
  (5,  'Dev - InsureTech',  2,    'app-family-group', 'InsureTech-Group', 'dev-insuretech-em',       5,  NOW(), NOW()),
  (6,  'ML Engineer',       2,    'global',           NULL,               'ml-leads',                6,  NOW(), NOW()),
  (7,  'Data Engineer',     2,    'global',           NULL,               'data-leads',              7,  NOW(), NOW()),
  -- Standalone
  (8,  'QA',                NULL, 'global',           NULL,               'qa-leads',                8,  NOW(), NOW()),
  (9,  'Risk & Compliance', NULL, 'global',           NULL,               'rc-leads',                9,  NOW(), NOW()),
  -- Security (parent + children)
  (10, 'Security',          NULL, 'global',           NULL,               NULL,                     10, NOW(), NOW()),
  (11, 'Red Team',          10,   'global',           NULL,               'red-team-leads',         11, NOW(), NOW()),
  (12, 'Blue Team',         10,   'global',           NULL,               'blue-team-leads',        12, NOW(), NOW()),
  (13, 'Info Sec',          10,   'global',           NULL,               'info-sec-leads',         13, NOW(), NOW()),
  -- Platform Team (parent + children)
  (14, 'Platform Team',     NULL, 'global',           NULL,               NULL,                     14, NOW(), NOW()),
  (15, 'Platform Arch',     14,   'global',           NULL,               'platform-arch-leads',    15, NOW(), NOW()),
  (16, 'Infra',             14,   'global',           NULL,               'infra-em',               16, NOW(), NOW()),
  (17, 'DevOps',            14,   'global',           NULL,               'devops-em',              17, NOW(), NOW()),
  (18, 'SRE',               14,   'global',           NULL,               'sre-em',                 18, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- Reset sequence after manual ID inserts
SELECT setval('app_tracker_roles_id_seq', 18);

-- ── Step 5: Insert complete env-config matrix ─────────────────────────────────
-- Leaf role IDs: 1, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 15, 16, 17, 18
-- Parent role IDs (no config): 2 (Dev), 10 (Security), 14 (Platform Team)

INSERT INTO app_tracker_role_env_config (role_id, env, required, updated_at)
VALUES
  -- Product Team: always required
  (1,  'dev', true,  NOW()), (1,  'uat', true,  NOW()), (1,  'stg', true,  NOW()), (1,  'box', true,  NOW()), (1,  'prd', true,  NOW()),
  -- Application Arch: always required
  (3,  'dev', true,  NOW()), (3,  'uat', true,  NOW()), (3,  'stg', true,  NOW()), (3,  'box', true,  NOW()), (3,  'prd', true,  NOW()),
  -- Dev - FinTech: always required (scoped to FinTech-Group)
  (4,  'dev', true,  NOW()), (4,  'uat', true,  NOW()), (4,  'stg', true,  NOW()), (4,  'box', true,  NOW()), (4,  'prd', true,  NOW()),
  -- Dev - InsureTech: always required (scoped to InsureTech-Group)
  (5,  'dev', true,  NOW()), (5,  'uat', true,  NOW()), (5,  'stg', true,  NOW()), (5,  'box', true,  NOW()), (5,  'prd', true,  NOW()),
  -- ML Engineer: off by default — enable per service via Configure Roles
  (6,  'dev', false, NOW()), (6,  'uat', false, NOW()), (6,  'stg', false, NOW()), (6,  'box', false, NOW()), (6,  'prd', false, NOW()),
  -- Data Engineer: off by default — enable per service via Configure Roles
  (7,  'dev', false, NOW()), (7,  'uat', false, NOW()), (7,  'stg', false, NOW()), (7,  'box', false, NOW()), (7,  'prd', false, NOW()),
  -- QA: not required in dev
  (8,  'dev', false, NOW()), (8,  'uat', true,  NOW()), (8,  'stg', true,  NOW()), (8,  'box', true,  NOW()), (8,  'prd', true,  NOW()),
  -- Risk & Compliance: prd only
  (9,  'dev', false, NOW()), (9,  'uat', false, NOW()), (9,  'stg', false, NOW()), (9,  'box', false, NOW()), (9,  'prd', true,  NOW()),
  -- Red Team: stg onwards
  (11, 'dev', false, NOW()), (11, 'uat', false, NOW()), (11, 'stg', true,  NOW()), (11, 'box', true,  NOW()), (11, 'prd', true,  NOW()),
  -- Blue Team: stg onwards
  (12, 'dev', false, NOW()), (12, 'uat', false, NOW()), (12, 'stg', true,  NOW()), (12, 'box', true,  NOW()), (12, 'prd', true,  NOW()),
  -- Info Sec: stg onwards
  (13, 'dev', false, NOW()), (13, 'uat', false, NOW()), (13, 'stg', true,  NOW()), (13, 'box', true,  NOW()), (13, 'prd', true,  NOW()),
  -- Platform Arch: always required
  (15, 'dev', true,  NOW()), (15, 'uat', true,  NOW()), (15, 'stg', true,  NOW()), (15, 'box', true,  NOW()), (15, 'prd', true,  NOW()),
  -- Infra: always required
  (16, 'dev', true,  NOW()), (16, 'uat', true,  NOW()), (16, 'stg', true,  NOW()), (16, 'box', true,  NOW()), (16, 'prd', true,  NOW()),
  -- DevOps: always required
  (17, 'dev', true,  NOW()), (17, 'uat', true,  NOW()), (17, 'stg', true,  NOW()), (17, 'box', true,  NOW()), (17, 'prd', true,  NOW()),
  -- SRE: stg onwards
  (18, 'dev', false, NOW()), (18, 'uat', false, NOW()), (18, 'stg', true,  NOW()), (18, 'box', true,  NOW()), (18, 'prd', true,  NOW())
ON CONFLICT (role_id, env) DO UPDATE SET
  required   = EXCLUDED.required,
  updated_at = NOW();

-- ── Verify ────────────────────────────────────────────────────────────────────
-- SELECT id, role_name, parent_role_id, keycloak_group FROM app_tracker_roles ORDER BY id;
-- SELECT role_id, env, required FROM app_tracker_role_env_config ORDER BY role_id, env;