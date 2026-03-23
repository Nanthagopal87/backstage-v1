import { createBackendPlugin, coreServices } from '@backstage/backend-plugin-api';
import { Router } from 'express';
import { getLaunchPadStore } from './plugins/launchpad';

// ── Skeleton file generators ──────────────────────────────────────────────────

function generateReadme(repoName: string, description: string): string {
  return `# ${repoName}

${description}

## Overview

Add your service overview here.

## Getting Started

Add setup instructions here.
`;
}

function generateCatalogInfo(
  repoName: string,
  description: string,
  ownerTeam: string,
): string {
  const owner = ownerTeam.startsWith('group:')
    ? ownerTeam
    : `group:default/${ownerTeam}`;

  return `apiVersion: backstage.io/v1alpha1
kind: Component
metadata:
  name: ${repoName}
  description: "${description}"
  annotations:
    gitlab.com/project-slug: cloudopsedge/${repoName}
    backstage.io/techdocs-ref: dir:.
spec:
  type: service
  lifecycle: experimental
  owner: ${owner}
`;
}

function generateMkdocs(repoName: string, description: string): string {
  return `site_name: '${repoName}'
site_description: '${description}'
docs_dir: .
nav:
  - Home: README.md
plugins:
  - techdocs-core
`;
}

// ── GitLab API helpers ────────────────────────────────────────────────────────

async function gitlabPost(
  path: string,
  body: Record<string, unknown>,
  token: string,
  baseUrl: string,
): Promise<Response> {
  return fetch(`${baseUrl}/api/v4${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'PRIVATE-TOKEN': token,
    },
    body: JSON.stringify(body),
  });
}

async function resolveNamespaceId(
  namespace: string,
  token: string,
  baseUrl: string,
): Promise<number> {
  const res = await fetch(
    `${baseUrl}/api/v4/namespaces?search=${namespace}`,
    { headers: { 'PRIVATE-TOKEN': token } },
  );
  const namespaces: Array<{ id: number; path: string }> = await res.json();
  const found = namespaces.find(n => n.path === namespace);
  if (!found) throw new Error(`Namespace not found: ${namespace}`);
  return found.id;
}

async function createRepo(
  repoName: string,
  description: string,
  namespace: string,
  token: string,
  baseUrl: string,
): Promise<{ id: number; web_url: string }> {
  const res = await gitlabPost(
    '/projects',
    {
      name: repoName,
      path: repoName,
      description,
      namespace_id: await resolveNamespaceId(namespace, token, baseUrl),
      visibility: 'private',
      initialize_with_readme: false,
      default_branch: 'main',
    },
    token,
    baseUrl,
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Failed to create repo: ${res.status} ${err}`);
  }

  return res.json();
}

async function pushSkeletonFiles(
  projectId: number,
  files: Array<{ filePath: string; content: string }>,
  token: string,
  baseUrl: string,
): Promise<void> {
  const res = await gitlabPost(
    `/projects/${projectId}/repository/commits`,
    {
      branch: 'main',
      commit_message: 'chore: initial scaffold by Backstage',
      actions: files.map(f => ({
        action: 'create',
        file_path: f.filePath,
        content: Buffer.from(f.content).toString('base64'),
        encoding: 'base64',
      })),
    },
    token,
    baseUrl,
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Failed to push skeleton files: ${res.status} ${err}`);
  }
}

async function postMrComment(
  mrIid: number,
  message: string,
  token: string,
  baseUrl: string,
  requestsProjectId: string,
): Promise<void> {
  await gitlabPost(
    `/projects/${encodeURIComponent(requestsProjectId)}/merge_requests/${mrIid}/notes`,
    { body: message },
    token,
    baseUrl,
  );
}

async function readRequestFile(
  mrIid: number,
  token: string,
  baseUrl: string,
  requestsProjectId: string,
  ref = 'main',
): Promise<Record<string, string>> {
  const res = await fetch(
    `${baseUrl}/api/v4/projects/${encodeURIComponent(requestsProjectId)}/merge_requests/${mrIid}/changes`,
    { headers: { 'PRIVATE-TOKEN': token } },
  );
  const data: { changes: Array<{ new_path: string; diff: string }> } =
    await res.json();

  const requestChange = data.changes.find(c =>
    c.new_path.startsWith('requests/') && c.new_path.endsWith('.yaml'),
  );
  if (!requestChange) throw new Error('No request file found in MR changes');

  const fileRes = await fetch(
    `${baseUrl}/api/v4/projects/${encodeURIComponent(requestsProjectId)}/repository/files/${encodeURIComponent(requestChange.new_path)}/raw?ref=${ref}`,
    { headers: { 'PRIVATE-TOKEN': token } },
  );
  const content = await fileRes.text();

  const extract = (key: string): string => {
    const match = content.match(new RegExp(`${key}:\\s*(.+)`));
    return match ? match[1].trim().replace(/^["']|["']$/g, '') : '';
  };

  return {
    repoName: extract('repoName'),
    description: extract('description'),
    ownerTeam: extract('ownerTeam'),
    namespace: extract('namespace'),
  };
}

// ── Plugin definition ─────────────────────────────────────────────────────────

export const repoProvisionerPlugin = createBackendPlugin({
  pluginId: 'repo-provisioner',
  register(env) {
    env.registerInit({
      deps: {
        logger: coreServices.logger,
        config: coreServices.rootConfig,
        httpRouter: coreServices.httpRouter,
      },
      async init({ logger, config, httpRouter }) {
        const router = Router();
        router.use(require('express').json());

        // Read GitLab token via getConfigArray
        // NOTE: bracket notation integrations.gitlab[0].token is NOT supported
        const gitlabConfigs = config.getConfigArray('integrations.gitlab');
        const gitlabToken = gitlabConfigs[0].getString('token');
        const gitlabBaseUrl =
          gitlabConfigs[0].getOptionalString('baseUrl') ?? 'https://gitlab.com';

        const webhookSecret = config.getOptionalString(
          'repoProvisioner.webhookSecret',
        );

        // Using getString — fails loudly at startup if missing from config
        const requestsProjectId = config.getString(
          'repoProvisioner.requestsProjectId',
        );

        router.post('/webhook', async (req, res) => {
          // Declare at handler scope — accessible everywhere including catch
          let mrIid: number | undefined;

          try {
            // ── 1. Verify webhook secret ──────────────────────────────────
            if (webhookSecret) {
              const incoming = req.headers['x-gitlab-token'];
              if (incoming !== webhookSecret) {
                logger.warn('RepoProvisioner: Invalid webhook secret');
                res.status(401).json({ error: 'Unauthorized' });
                return;
              }
            }

            const event = req.body;
            const mrState = event.object_attributes?.state;
            const mrAction = event.object_attributes?.action;

            // ── 2. Only process events from the correct project ───────────
            if (
              event.object_kind !== 'merge_request' ||
              event.project?.path_with_namespace !== requestsProjectId
            ) {
              res.status(200).json({ status: 'ignored' });
              return;
            }

            mrIid = event.object_attributes.iid;

            // ── 3. MR OPENED — record pending submission ──────────────────
            // Extract repo name directly from branch name:
            // "request/repo-test-09" → "repo-test-09"
            // No need to read the YAML file — avoids failure when file
            // is not yet accessible on GitLab API
            if (mrAction === 'open') {
              logger.info(
                `RepoProvisioner: MR !${mrIid} opened — recording submission`,
              );

              const sourceBranch =
                event.object_attributes?.source_branch ?? '';
              const repoName = sourceBranch.replace('request/', '').trim();

              if (repoName) {
                try {
                  await getLaunchPadStore().recordSubmission({
                    repoName,
                    namespace: 'cloudopsedge',
                    ownerTeam: 'pending',      // updated on merge with real value
                    requestedBy: 'via-template',
                    description: '',           // updated on merge with real value
                    mrIid: mrIid,
                    mrUrl: event.object_attributes.url ?? '',
                  });
                  logger.info(
                    `RepoProvisioner: Submission recorded for MR !${mrIid} — ${repoName}`,
                  );
                } catch (e) {
                  logger.warn(`LaunchPad: recordSubmission failed — ${e}`);
                }
              } else {
                logger.warn(
                  `RepoProvisioner: Could not extract repo name from branch — ${sourceBranch}`,
                );
              }

              res.status(200).json({ status: 'submission-recorded' });
              return;
            }

            // ── 4. OTHER MR EVENTS — ignore (update, reopen, close) ───────
            if (mrState !== 'merged') {
              res.status(200).json({ status: 'ignored' });
              return;
            }

            // ── 5. MR MERGED — provision the repo ────────────────────────
            logger.info(`RepoProvisioner: Processing merged MR !${mrIid}`);

            if (mrIid === undefined) {
              throw new Error('mrIid is undefined — cannot read request file');
            }

            // Read full params from merged MR (file is on main now)
            const params = await readRequestFile(
              mrIid,
              gitlabToken,
              gitlabBaseUrl,
              requestsProjectId,
              'main',
            );

            logger.info(
              `RepoProvisioner: Creating repo ${params.namespace}/${params.repoName}`,
            );

            // ── 6. Record submission with full details (upsert via store) ─
            // Updates existing pending row with real ownerTeam + description
            try {
              await getLaunchPadStore().recordSubmission({
                repoName: params.repoName,
                namespace: params.namespace,
                ownerTeam: params.ownerTeam,
                requestedBy: 'via-webhook',
                description: params.description,
                mrIid: mrIid,
                mrUrl: event.object_attributes.url ?? '',
              });
            } catch (e) {
              logger.warn(`LaunchPad: recordSubmission (upsert) failed — ${e}`);
            }

            // ── 7. Record provisioning started ────────────────────────────
            if (mrIid === undefined) {
              throw new Error('mrIid is undefined at provisioning step');
            }
            try {
              await getLaunchPadStore().recordProvisioning(mrIid);
            } catch (e) {
              logger.warn(`LaunchPad: recordProvisioning failed — ${e}`);
            }

            // ── 8. Create the GitLab repo ─────────────────────────────────
            const newRepo = await createRepo(
              params.repoName,
              params.description,
              params.namespace,
              gitlabToken,
              gitlabBaseUrl,
            );

            // ── 9. Push skeleton files ────────────────────────────────────
            await pushSkeletonFiles(
              newRepo.id,
              [
                {
                  filePath: 'README.md',
                  content: generateReadme(params.repoName, params.description),
                },
                {
                  filePath: 'catalog-info.yaml',
                  content: generateCatalogInfo(
                    params.repoName,
                    params.description,
                    params.ownerTeam,
                  ),
                },
                {
                  filePath: 'mkdocs.yml',
                  content: generateMkdocs(params.repoName, params.description),
                },
              ],
              gitlabToken,
              gitlabBaseUrl,
            );

            logger.info(
              `RepoProvisioner: Successfully created ${newRepo.web_url}`,
            );

            // ── 10. Record success ────────────────────────────────────────
            if (mrIid === undefined) {
              throw new Error('mrIid is undefined at recordSuccess step');
            }
            try {
              await getLaunchPadStore().recordSuccess(mrIid, newRepo.web_url);
            } catch (e) {
              logger.warn(`LaunchPad: recordSuccess failed — ${e}`);
            }

            // ── 11. Comment back on the MR ────────────────────────────────
            if (mrIid === undefined) {
              throw new Error('mrIid is undefined at postMrComment step');
            }
            await postMrComment(
              mrIid,
              `✅ **Repository created successfully**\n\n` +
                `- **Repo URL:** ${newRepo.web_url}\n` +
                `- **Catalog:** Will appear in Backstage on next discovery cycle (~30 min)\n` +
                `- **Owner:** ${params.ownerTeam}`,
              gitlabToken,
              gitlabBaseUrl,
              requestsProjectId,
            );

            res.status(200).json({
              status: 'created',
              repoUrl: newRepo.web_url,
            });

          } catch (err: unknown) {
            const message =
              err instanceof Error ? err.message : 'Unknown error';
            logger.error(`RepoProvisioner: ${message}`);

            if (mrIid !== undefined) {
              try {
                await getLaunchPadStore().recordFailure(mrIid, message);
              } catch (e) {
                logger.warn(`LaunchPad: recordFailure failed — ${e}`);
              }
            }

            res.status(500).json({ error: message });
          }
        });

        httpRouter.use(router);

        // Required — without this Backstage auth middleware blocks GitLab
        // webhook calls with AuthenticationError before reaching the handler
        httpRouter.addAuthPolicy({
          path: '/webhook',
          allow: 'unauthenticated',
        });

        logger.info(
          'RepoProvisioner: Webhook listening at /api/repo-provisioner/webhook',
        );
      },
    });
  },
});