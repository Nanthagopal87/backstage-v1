-- LaunchPad: repo request lifecycle tracking
CREATE TABLE IF NOT EXISTS launchpad_requests (
  id               SERIAL PRIMARY KEY,

  -- Request identity
  repo_name        TEXT NOT NULL,
  namespace        TEXT NOT NULL,
  owner_team       TEXT,
  requested_by     TEXT,
  description      TEXT,

  -- GitLab references
  mr_iid           INTEGER,
  mr_url           TEXT,
  repo_url         TEXT,

  -- Stage timestamps
  submitted_at     TIMESTAMPTZ,        -- MR opened by scaffolder
  approved_at      TIMESTAMPTZ,        -- MR merged by platform team
  provisioned_at   TIMESTAMPTZ,        -- Repo + files created by provisioner
  failed_at        TIMESTAMPTZ,        -- Set if provisioning failed

  -- Status
  status           TEXT NOT NULL DEFAULT 'pending',
    -- pending      → MR open, awaiting approval
    -- provisioning → webhook received, creating repo
    -- provisioned  → repo + files created successfully
    -- failed       → provisioning error occurred

  error_message    TEXT,               -- populated on failure

  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for common dashboard queries
CREATE INDEX IF NOT EXISTS idx_launchpad_status
  ON launchpad_requests(status);

CREATE INDEX IF NOT EXISTS idx_launchpad_owner_team
  ON launchpad_requests(owner_team);

CREATE INDEX IF NOT EXISTS idx_launchpad_submitted_at
  ON launchpad_requests(submitted_at);

CREATE INDEX IF NOT EXISTS idx_launchpad_repo_name
  ON launchpad_requests(repo_name);