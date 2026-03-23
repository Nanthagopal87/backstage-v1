// packages/app/src/components/LaunchPad/api.ts

const BASE = '/api/launchpad';

async function getToken(): Promise<string> {
  try {
    const res = await fetch('/api/auth/guest/refresh');
    const data = await res.json();
    return data?.backstageIdentity?.token ?? '';
  } catch {
    return '';
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  const token = await getToken();
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`LaunchPad API error ${res.status}: ${path}`);
  return res.json();
}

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
  submitted_at: string | null;
  approved_at: string | null;
  provisioned_at: string | null;
  failed_at: string | null;
  status: 'pending' | 'provisioning' | 'provisioned' | 'failed';
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface SummaryStats {
  total: number;
  pending: number;
  provisioning: number;
  provisioned: number;
  failed: number;
  avgSubmitToApprove: number | null;
  avgApproveToProvision: number | null;
  avgEndToEnd: number | null;
}

export interface TeamStat {
  owner_team: string;
  count: number;
}

export const launchPadApi = {
  getStats: () =>
    fetchJson<SummaryStats>('/stats'),

  getRequests: () =>
    fetchJson<{ requests: LaunchPadRequest[] }>('/requests').then(
      r => r.requests,
    ),

  getRecentRequests: () =>
    fetchJson<{ requests: LaunchPadRequest[] }>('/requests/recent').then(
      r => r.requests,
    ),

  getByTeam: () =>
    fetchJson<{ data: TeamStat[] }>('/stats/by-team').then(r => r.data),

  getByStatus: (status: string) =>
    fetchJson<{ requests: LaunchPadRequest[] }>(`/requests/${status}`).then(
      r => r.requests,
    ),
};