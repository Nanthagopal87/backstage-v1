// packages/app/src/components/AppTracker/hooks/useSignoffs.ts
//
// Hook for loading and mutating signoffs for a specific entry.

import { useState, useEffect, useCallback } from 'react';
import {
  AppTrackerSignoff,
  SignoffsResponse,
  CatalogUser,
  UsersResponse,
} from '../types';

// ── Base URL helper ───────────────────────────────────────────────────────────

function useBaseUrl() {
  return '/api/app-tracker';
}

// ── useSignoffs — signoffs for a specific entry ───────────────────────────────

export function useSignoffs(entryId: number | null) {
  const baseUrl = useBaseUrl();

  const [signoffs, setSignoffs] = useState<AppTrackerSignoff[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | undefined>(undefined);

  const fetchSignoffs = useCallback(async () => {
    if (!baseUrl || entryId === null) return;
    try {
      setLoading(true);
      setError(undefined);

      const res = await fetch(`${baseUrl}/entries/${entryId}/signoffs`);
      if (!res.ok) throw new Error(`Failed to load signoffs: ${res.status}`);

      const data: SignoffsResponse = await res.json();
      setSignoffs(data.signoffs);
    } catch (err: unknown) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  }, [baseUrl, entryId]);

  useEffect(() => {
    fetchSignoffs();
  }, [fetchSignoffs]);

  // ── Add signoff ─────────────────────────────────────────────────────────────
  const addSignoff = useCallback(
    async (params: {
      roleId: number;
      assigneeName: string;
      assigneeEmail?: string;
      status?: string;
    }) => {
      if (!baseUrl || entryId === null) return;
      const res = await fetch(`${baseUrl}/entries/${entryId}/signoffs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleId: params.roleId,
          assigneeName: params.assigneeName,
          assigneeEmail: params.assigneeEmail,
          status: params.status ?? 'Pending',
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? 'Failed to add signoff');
      }
      await fetchSignoffs();
    },
    [baseUrl, entryId, fetchSignoffs],
  );

  // ── Update signoff (approve / reject / edit) ─────────────────────────────────
  const updateSignoff = useCallback(
    async (
      signoffId: number,
      params: {
        status?: string;
        remarks?: string;
        assigneeName?: string;
        assigneeEmail?: string;
      },
    ) => {
      if (!baseUrl) return;
      const res = await fetch(`${baseUrl}/signoffs/${signoffId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? 'Failed to update signoff');
      }
      await fetchSignoffs();
    },
    [baseUrl, fetchSignoffs],
  );

  // ── Delete signoff ──────────────────────────────────────────────────────────
  const deleteSignoff = useCallback(
    async (signoffId: number) => {
      if (!baseUrl) return;
      const res = await fetch(`${baseUrl}/signoffs/${signoffId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? 'Failed to delete signoff');
      }
      await fetchSignoffs();
    },
    [baseUrl, fetchSignoffs],
  );

  return {
    signoffs,
    loading,
    error,
    refresh: fetchSignoffs,
    addSignoff,
    updateSignoff,
    deleteSignoff,
  };
}

// ── useCatalogUsers — Keycloak-synced users filtered by role's keycloak_group ──

export function useCatalogUsers(search: string, roleId?: number) {
  const baseUrl = useBaseUrl();

  const [users, setUsers] = useState<CatalogUser[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchUsers = useCallback(async () => {
    if (!baseUrl) return;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (roleId !== undefined) params.set('roleId', String(roleId));
      const qs = params.toString();
      const res = await fetch(`${baseUrl}/users${qs ? `?${qs}` : ''}`);
      if (!res.ok) return;
      const data: UsersResponse = await res.json();
      setUsers(data.users);
    } finally {
      setLoading(false);
    }
  }, [baseUrl, search, roleId]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  return { users, loading };
}