import {
  createBackendPlugin,
  coreServices,
} from '@backstage/backend-plugin-api';
import { Router } from 'express';
import { Knex } from 'knex';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface LaunchPadRequest {
  id: number;
  repo_name: string;
  namespace: string;
  owner_team: string | null;
  requested_by: string | null;
  description: string | null;
  mr_iid: number | null;
  mr_url: string | null;
  repo_url: string | null;
  submitted_at: Date | null;
  approved_at: Date | null;
  provisioned_at: Date | null;
  failed_at: Date | null;
  status: 'pending' | 'provisioning' | 'provisioned' | 'failed';
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
}

// ── Database service ──────────────────────────────────────────────────────────

export class LaunchPadStore {
  constructor(private readonly db: Knex) {}

  // Run migrations on startup
  async migrate(): Promise<void> {
    await this.db.schema.raw(`
      CREATE TABLE IF NOT EXISTS launchpad_requests (
        id               SERIAL PRIMARY KEY,
        repo_name        TEXT NOT NULL,
        namespace        TEXT NOT NULL,
        owner_team       TEXT,
        requested_by     TEXT,
        description      TEXT,
        mr_iid           INTEGER,
        mr_url           TEXT,
        repo_url         TEXT,
        submitted_at     TIMESTAMPTZ,
        approved_at      TIMESTAMPTZ,
        provisioned_at   TIMESTAMPTZ,
        failed_at        TIMESTAMPTZ,
        status           TEXT NOT NULL DEFAULT 'pending',
        error_message    TEXT,
        created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_launchpad_status
        ON launchpad_requests(status)
    `);

    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_launchpad_owner_team
        ON launchpad_requests(owner_team)
    `);

    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_launchpad_submitted_at
        ON launchpad_requests(submitted_at)
    `);
  }

  // ── Write operations ────────────────────────────────────────────────────────

  // Called when MR is opened (scaffolder submitted)
  async recordSubmission(params: {
    repoName: string;
    namespace: string;
    ownerTeam: string;
    requestedBy: string;
    description: string;
    mrIid: number;
    mrUrl: string;
  }): Promise<number> {
    const [row] = await this.db('launchpad_requests')
      .insert({
        repo_name: params.repoName,
        namespace: params.namespace,
        owner_team: params.ownerTeam,
        requested_by: params.requestedBy,
        description: params.description,
        mr_iid: params.mrIid,
        mr_url: params.mrUrl,
        status: 'pending',
        submitted_at: new Date(),
        updated_at: new Date(),
      })
      .returning('id');
    return row.id;
  }

  // Called when webhook fires (MR merged — provisioning starting)
  async recordProvisioning(mrIid: number): Promise<void> {
    await this.db('launchpad_requests')
      .where({ mr_iid: mrIid })
      .update({
        status: 'provisioning',
        approved_at: new Date(),
        updated_at: new Date(),
      });
  }

  // Called when repo + files created successfully
  async recordSuccess(mrIid: number, repoUrl: string): Promise<void> {
    await this.db('launchpad_requests')
      .where({ mr_iid: mrIid })
      .update({
        status: 'provisioned',
        repo_url: repoUrl,
        provisioned_at: new Date(),
        updated_at: new Date(),
      });
  }

  // Called when provisioning fails
  async recordFailure(mrIid: number, errorMessage: string): Promise<void> {
    await this.db('launchpad_requests')
      .where({ mr_iid: mrIid })
      .update({
        status: 'failed',
        failed_at: new Date(),
        error_message: errorMessage,
        updated_at: new Date(),
      });
  }

  // ── Read operations (dashboard API) ─────────────────────────────────────────

  async getAllRequests(): Promise<LaunchPadRequest[]> {
    return this.db('launchpad_requests')
      .select('*')
      .orderBy('created_at', 'desc');
  }

  async getRequestsByStatus(
    status: string,
  ): Promise<LaunchPadRequest[]> {
    return this.db('launchpad_requests')
      .where({ status })
      .orderBy('created_at', 'desc');
  }

  async getSummaryStats(): Promise<{
    total: number;
    pending: number;
    provisioning: number;
    provisioned: number;
    failed: number;
    avgSubmitToApprove: number | null;
    avgApproveToProvision: number | null;
    avgEndToEnd: number | null;
  }> {
    const counts = await this.db('launchpad_requests')
      .select('status')
      .count('* as count')
      .groupBy('status');

    const countMap = Object.fromEntries(
      counts.map((r: any) => [r.status, parseInt(r.count, 10)]),
    );

    // Average stage durations in minutes
    const durations = await this.db('launchpad_requests')
      .whereNotNull('approved_at')
      .whereNotNull('submitted_at')
      .select(
        this.db.raw(
          `AVG(EXTRACT(EPOCH FROM (approved_at - submitted_at)) / 60)
           AS avg_submit_to_approve`,
        ),
        this.db.raw(
          `AVG(EXTRACT(EPOCH FROM (provisioned_at - approved_at)) / 60)
           FILTER (WHERE provisioned_at IS NOT NULL)
           AS avg_approve_to_provision`,
        ),
        this.db.raw(
          `AVG(EXTRACT(EPOCH FROM (provisioned_at - submitted_at)) / 60)
           FILTER (WHERE provisioned_at IS NOT NULL)
           AS avg_end_to_end`,
        ),
      )
      .first();

    const total = Object.values(countMap).reduce(
      (a: number, b: any) => a + b,
      0,
    );

    return {
      total,
      pending: countMap['pending'] ?? 0,
      provisioning: countMap['provisioning'] ?? 0,
      provisioned: countMap['provisioned'] ?? 0,
      failed: countMap['failed'] ?? 0,
      avgSubmitToApprove: durations?.avg_submit_to_approve
        ? parseFloat(durations.avg_submit_to_approve)
        : null,
      avgApproveToProvision: durations?.avg_approve_to_provision
        ? parseFloat(durations.avg_approve_to_provision)
        : null,
      avgEndToEnd: durations?.avg_end_to_end
        ? parseFloat(durations.avg_end_to_end)
        : null,
    };
  }

  // ✅ Correct — full generic type on one line
async getRequestsByTeam(): Promise<Array<{ owner_team: string; count: number }>> {
    const rows = await this.db('launchpad_requests')
      .select('owner_team')
      .count('* as count')
      .groupBy('owner_team')
      .orderBy('count', 'desc');

    return rows.map((r: any) => ({
      owner_team: r.owner_team ?? 'unassigned',
      count: parseInt(r.count, 10),
    }));
  }

  async getRecentRequests(limit = 20): Promise<LaunchPadRequest[]> {
    return this.db('launchpad_requests')
      .select('*')
      .orderBy('created_at', 'desc')
      .limit(limit);
  }
}

// ── Singleton store instance (shared with repoProvisioner) ───────────────────
// Export so repoProvisioner.ts can import and call write methods

let _store: LaunchPadStore | null = null;

export function getLaunchPadStore(): LaunchPadStore {
  if (!_store) throw new Error('LaunchPadStore not initialized');
  return _store;
}

// ── Plugin definition ──────────────────────────────────────────────────────────

export const launchPadPlugin = createBackendPlugin({
  pluginId: 'launchpad',
  register(env) {
    env.registerInit({
      deps: {
        logger: coreServices.logger,
        database: coreServices.database,
        httpRouter: coreServices.httpRouter,
      },
      async init({ logger, database, httpRouter }) {

        // ── Initialize DB ───────────────────────────────────────────────────
        const client = await database.getClient();
        const store = new LaunchPadStore(client as unknown as Knex);
        await store.migrate();
        _store = store;

        logger.info('LaunchPad: Database initialized');

        // ── API Router ──────────────────────────────────────────────────────
        const router = Router();
        router.use(require('express').json());

        // GET /api/launchpad/requests — all requests
        router.get('/requests', async (_req, res) => {
          try {
            const requests = await store.getAllRequests();
            res.json({ requests });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`LaunchPad: GET /requests failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // GET /api/launchpad/requests/recent — last 20
        router.get('/requests/recent', async (_req, res) => {
          try {
            const requests = await store.getRecentRequests(20);
            res.json({ requests });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // GET /api/launchpad/stats — summary stats for dashboard KPIs
        router.get('/stats', async (_req, res) => {
          try {
            const stats = await store.getSummaryStats();
            res.json(stats);
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`LaunchPad: GET /stats failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // GET /api/launchpad/stats/by-team — requests grouped by owner team
        router.get('/stats/by-team', async (_req, res) => {
          try {
            const data = await store.getRequestsByTeam();
            res.json({ data });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // GET /api/launchpad/requests/:status — filter by status
        router.get('/requests/:status', async (req, res) => {
          try {
            const { status } = req.params;
            const valid = ['pending', 'provisioning', 'provisioned', 'failed'];
            if (!valid.includes(status)) {
              res.status(400).json({
                error: `Invalid status. Must be one of: ${valid.join(', ')}`,
              });
              return;
            }
            const requests = await store.getRequestsByStatus(status);
            res.json({ requests });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        httpRouter.use(router);

        // All LaunchPad API routes are authenticated via Backstage token
        // (no unauthenticated policy needed — only the dashboard frontend calls these)

        logger.info('LaunchPad: API listening at /api/launchpad');
      },
    });
  },
});