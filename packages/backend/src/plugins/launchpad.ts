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

    await this.db.schema.raw(`
      CREATE INDEX IF NOT EXISTS idx_launchpad_repo_name
        ON launchpad_requests(repo_name)
    `);
  }

  // ── Write operations ────────────────────────────────────────────────────────

  // Upsert — called twice:
  //   1. On MR open: inserts with status=pending, minimal fields
  //   2. On MR merge: updates existing row with full details (ownerTeam, description)
  async recordSubmission(params: {
    repoName: string;
    namespace: string;
    ownerTeam: string;
    requestedBy: string;
    description: string;
    mrIid: number;
    mrUrl: string;
  }): Promise<number> {
    // Check if record already exists for this mrIid
    const existing = await this.db('launchpad_requests')
      .where({ mr_iid: params.mrIid })
      .first();

    if (existing) {
      // Update existing row with full details from merged MR
      await this.db('launchpad_requests')
        .where({ mr_iid: params.mrIid })
        .update({
          repo_name: params.repoName,
          namespace: params.namespace,
          owner_team: params.ownerTeam,
          requested_by: params.requestedBy,
          description: params.description,
          mr_url: params.mrUrl,
          updated_at: new Date(),
        });
      return existing.id;
    }

    // Insert new row — first time we see this mrIid (MR open event)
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

  // Called after MR is created to update mrIid (not known at submission time)
  async updateMrDetails(
    repoName: string,
    mrIid: number,
    mrUrl: string,
  ): Promise<void> {
    await this.db('launchpad_requests')
      .where({ repo_name: repoName, status: 'pending' })
      .update({
        mr_iid: mrIid,
        mr_url: mrUrl,
        updated_at: new Date(),
      });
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

  // ── Read operations ──────────────────────────────────────────────────────────

  async getAllRequests(): Promise<LaunchPadRequest[]> {
    return this.db('launchpad_requests')
      .select('*')
      .orderBy('created_at', 'desc');
  }

  async getRequestsByStatus(status: string): Promise<LaunchPadRequest[]> {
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
        config: coreServices.rootConfig,
      },
      async init({ logger, database, httpRouter, config }) {

        // ── Initialize DB ───────────────────────────────────────────────────
        const client = await database.getClient();
        const store = new LaunchPadStore(client as unknown as Knex);
        await store.migrate();
        _store = store;

        logger.info('LaunchPad: Database initialized');

        // ── API Router ──────────────────────────────────────────────────────
        const router = Router();
        router.use(require('express').json());

        // ── GET /api/launchpad/requests ─────────────────────────────────────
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

        // ── GET /api/launchpad/requests/recent ──────────────────────────────
        router.get('/requests/recent', async (_req, res) => {
          try {
            const requests = await store.getRecentRequests(20);
            res.json({ requests });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // ── GET /api/launchpad/stats ────────────────────────────────────────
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

        // ── GET /api/launchpad/stats/by-team ────────────────────────────────
        router.get('/stats/by-team', async (_req, res) => {
          try {
            const data = await store.getRequestsByTeam();
            res.json({ data });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            res.status(500).json({ error: message });
          }
        });

        // ── GET /api/launchpad/requests/:status ─────────────────────────────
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

        // ── POST /api/launchpad/submit ───────────────────────────────────────
        // Called by Backstage template after MR is opened
        // Records the pending submission
        router.post('/submit', async (req, res) => {
          try {
            const {
              repoName,
              namespace,
              ownerTeam,
              requestedBy,
              description,
              mrUrl,
            } = req.body;

            if (!repoName || !namespace) {
              res.status(400).json({ error: 'repoName and namespace are required' });
              return;
            }

            const id = await store.recordSubmission({
              repoName,
              namespace,
              ownerTeam: ownerTeam ?? 'unassigned',
              requestedBy: requestedBy ?? 'unknown',
              description: description ?? '',
              mrIid: 0,
              mrUrl: mrUrl ?? '',
            });

            logger.info(
              `LaunchPad: Submission recorded for ${namespace}/${repoName} — id=${id}`,
            );
            res.status(200).json({ status: 'recorded', id });

          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`LaunchPad: POST /submit failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── PATCH /api/launchpad/submit/:repoName ────────────────────────────
        // Updates mrIid on the pending record after MR is created
        router.patch('/submit/:repoName', async (req, res) => {
          try {
            const { repoName } = req.params;
            const { mrIid, mrUrl } = req.body;

            if (!mrIid) {
              res.status(400).json({ error: 'mrIid is required' });
              return;
            }

            await store.updateMrDetails(repoName, mrIid, mrUrl ?? '');

            logger.info(`LaunchPad: Updated mrIid=${mrIid} for ${repoName}`);
            res.status(200).json({ status: 'updated' });

          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Unknown error';
            logger.error(`LaunchPad: PATCH /submit failed — ${message}`);
            res.status(500).json({ error: message });
          }
        });

        // ── POST /api/launchpad/provision ────────────────────────────────────
        // Manual trigger — mimics the full webhook flow
        // Used for testing and retrying failed provisioning
        router.post('/provision', async (req, res) => {
          try {
            const {
              repoName,
              description,
              ownerTeam,
              namespace,
              requestedBy,
              mrIid,
            } = req.body;

            if (!repoName || !namespace) {
              res.status(400).json({ error: 'repoName and namespace are required' });
              return;
            }

            const effectiveMrIid: number = mrIid ?? 0;

            logger.info(
              `LaunchPad: Manual provision triggered for ${namespace}/${repoName}`,
            );

            const gitlabConfigs = config.getConfigArray('integrations.gitlab');
            const gitlabToken = gitlabConfigs[0].getString('token');
            const gitlabBaseUrl =
              gitlabConfigs[0].getOptionalString('baseUrl') ?? 'https://gitlab.com';

            // ── Step 1: Record submission ───────────────────────────────────
            try {
              await store.recordSubmission({
                repoName,
                namespace,
                ownerTeam: ownerTeam ?? 'unassigned',
                requestedBy: requestedBy ?? 'manual',
                description: description ?? '',
                mrIid: effectiveMrIid,
                mrUrl: effectiveMrIid
                  ? `manual-trigger-mr-${effectiveMrIid}`
                  : 'manual-trigger',
              });
            } catch (e) {
              logger.warn(`LaunchPad: recordSubmission failed — ${e}`);
            }

            // ── Step 2: Record provisioning started ─────────────────────────
            try {
              await store.recordProvisioning(effectiveMrIid);
            } catch (e) {
              logger.warn(`LaunchPad: recordProvisioning failed — ${e}`);
            }

            // ── Step 3: Resolve namespace ───────────────────────────────────
            const nsRes = await fetch(
              `${gitlabBaseUrl}/api/v4/namespaces?search=${namespace}`,
              { headers: { 'PRIVATE-TOKEN': gitlabToken } },
            );
            const namespaces: Array<{ id: number; path: string }> =
              await nsRes.json();
            const found = namespaces.find(n => n.path === namespace);
            if (!found) throw new Error(`Namespace not found: ${namespace}`);

            // ── Step 4: Create GitLab repo ──────────────────────────────────
            const createRes = await fetch(`${gitlabBaseUrl}/api/v4/projects`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'PRIVATE-TOKEN': gitlabToken,
              },
              body: JSON.stringify({
                name: repoName,
                path: repoName,
                description: description ?? '',
                namespace_id: found.id,
                visibility: 'private',
                initialize_with_readme: false,
                default_branch: 'main',
              }),
            });

            if (!createRes.ok) {
              const err = await createRes.text();
              throw new Error(`Failed to create repo: ${createRes.status} ${err}`);
            }

            const newRepo: { id: number; web_url: string } =
              await createRes.json();

            logger.info(`LaunchPad: Repo created — ${newRepo.web_url}`);

            // ── Step 5: Push skeleton files ─────────────────────────────────
            const owner = (ownerTeam ?? '').startsWith('group:')
              ? ownerTeam
              : `group:default/${ownerTeam ?? 'platform-common-team'}`;

            const readme =
              `# ${repoName}\n\n${description ?? ''}\n\n` +
              `## Overview\n\nAdd your service overview here.\n\n` +
              `## Getting Started\n\nAdd setup instructions here.\n`;

            const catalogInfo =
              `apiVersion: backstage.io/v1alpha1\n` +
              `kind: Component\n` +
              `metadata:\n` +
              `  name: ${repoName}\n` +
              `  description: "${description ?? ''}"\n` +
              `  annotations:\n` +
              `    gitlab.com/project-slug: ${namespace}/${repoName}\n` +
              `    backstage.io/techdocs-ref: dir:.\n` +
              `spec:\n` +
              `  type: service\n` +
              `  lifecycle: experimental\n` +
              `  owner: ${owner}\n`;

            const mkdocs =
              `site_name: '${repoName}'\n` +
              `site_description: '${description ?? ''}'\n` +
              `docs_dir: .\n` +
              `nav:\n` +
              `  - Home: README.md\n` +
              `plugins:\n` +
              `  - techdocs-core\n`;

            const skeletonRes = await fetch(
              `${gitlabBaseUrl}/api/v4/projects/${newRepo.id}/repository/commits`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'PRIVATE-TOKEN': gitlabToken,
                },
                body: JSON.stringify({
                  branch: 'main',
                  commit_message: 'chore: initial scaffold by Backstage LaunchPad',
                  actions: [
                    {
                      action: 'create',
                      file_path: 'README.md',
                      content: Buffer.from(readme).toString('base64'),
                      encoding: 'base64',
                    },
                    {
                      action: 'create',
                      file_path: 'catalog-info.yaml',
                      content: Buffer.from(catalogInfo).toString('base64'),
                      encoding: 'base64',
                    },
                    {
                      action: 'create',
                      file_path: 'mkdocs.yml',
                      content: Buffer.from(mkdocs).toString('base64'),
                      encoding: 'base64',
                    },
                  ],
                }),
              },
            );

            if (!skeletonRes.ok) {
              const err = await skeletonRes.text();
              throw new Error(
                `Failed to push skeleton files: ${skeletonRes.status} ${err}`,
              );
            }

            logger.info(`LaunchPad: Skeleton files pushed to ${newRepo.web_url}`);

            // ── Step 6: Record success ──────────────────────────────────────
            try {
              await store.recordSuccess(effectiveMrIid, newRepo.web_url);
            } catch (e) {
              logger.warn(`LaunchPad: recordSuccess failed — ${e}`);
            }

            res.status(200).json({
              status: 'provisioned',
              repoUrl: newRepo.web_url,
            });

          } catch (err: unknown) {
            const message =
              err instanceof Error ? err.message : 'Unknown error';
            logger.error(`LaunchPad: Manual provision failed — ${message}`);
            try {
              await store.recordFailure(req.body?.mrIid ?? 0, message);
            } catch (e) {
              logger.warn(`LaunchPad: recordFailure failed — ${e}`);
            }
            res.status(500).json({ error: message });
          }
        });

        httpRouter.use(router);

        // /submit is called by Backstage scaffolder action which does not
        // carry a Backstage token — must be unauthenticated
        httpRouter.addAuthPolicy({
          path: '/submit',
          allow: 'unauthenticated',
        });

        logger.info('LaunchPad: API listening at /api/launchpad');
      },
    });
  },
});