// packages/app/src/components/AppTracker/hooks/useRoles.ts
//
// Hook for role and env-config CRUD — used by ConfigureRolesTab.

import { useState, useCallback } from 'react';
import {
  AppTrackerRole,
  AppTrackerRoleEnvConfig,
  Env,
} from '../types';

// ── Base URL helper ───────────────────────────────────────────────────────────

function useBaseUrl() {
  return '/api/app-tracker';
}

// ── useRoleMutations — create / update / delete roles ────────────────────────

export function useRoleMutations(onSuccess: () => void) {
  const baseUrl = useBaseUrl();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Create role ─────────────────────────────────────────────────────────────
  const createRole = useCallback(
    async (params: {
      roleName: string;
      parentRoleId: number | null;
      scope: string;
      scopeValue: string | null;
      keycloakGroup: string | null;
      sortOrder: number;
    }) => {
      if (!baseUrl) return;
      try {
        setSaving(true);
        setError(null);
        const res = await fetch(`${baseUrl}/roles`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roleName:      params.roleName,
            parentRoleId:  params.parentRoleId,
            scope:         params.scope,
            scopeValue:    params.scopeValue,
            keycloakGroup: params.keycloakGroup,
            sortOrder:     params.sortOrder,
            createdBy:     'platform-team',
          }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error ?? 'Failed to create role');
        }
        onSuccess();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [baseUrl, onSuccess],
  );

  // ── Update role ─────────────────────────────────────────────────────────────
  const updateRole = useCallback(
    async (
      id: number,
      params: Partial<{
        roleName: string;
        parentRoleId: number | null;
        scope: string;
        scopeValue: string | null;
        keycloakGroup: string | null;
        sortOrder: number;
      }>,
    ) => {
      if (!baseUrl) return;
      try {
        setSaving(true);
        setError(null);
        const res = await fetch(`${baseUrl}/roles/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error ?? 'Failed to update role');
        }
        onSuccess();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [baseUrl, onSuccess],
  );

  // ── Delete role ─────────────────────────────────────────────────────────────
  const deleteRole = useCallback(
    async (id: number) => {
      if (!baseUrl) return;
      try {
        setSaving(true);
        setError(null);
        const res = await fetch(`${baseUrl}/roles/${id}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error ?? 'Failed to delete role');
        }
        onSuccess();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [baseUrl, onSuccess],
  );

  // ── Save env-config matrix ──────────────────────────────────────────────────
  const saveEnvConfig = useCallback(
    async (
      updates: Array<{ role_id: number; env: Env; required: boolean }>,
    ) => {
      if (!baseUrl) return;
      try {
        setSaving(true);
        setError(null);
        const res = await fetch(`${baseUrl}/roles/env-config`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            updates,
            updatedBy: 'platform-team',
          }),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error ?? 'Failed to save env config');
        }
        onSuccess();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [baseUrl, onSuccess],
  );

  return { createRole, updateRole, deleteRole, saveEnvConfig, saving, error };
}

// ── useEntryMutations — create / update / delete entries ─────────────────────

export function useEntryMutations(onSuccess: () => void) {
  const baseUrl = useBaseUrl();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createEntry = useCallback(
    async (params: Record<string, unknown>) => {
      if (!baseUrl) return;
      try {
        setSaving(true);
        setError(null);
        const res = await fetch(`${baseUrl}/entries`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error ?? 'Failed to create entry');
        }
        onSuccess();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [baseUrl, onSuccess],
  );

  const updateEntry = useCallback(
    async (id: number, params: Record<string, unknown>) => {
      if (!baseUrl) return;
      try {
        setSaving(true);
        setError(null);
        const res = await fetch(`${baseUrl}/entries/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error ?? 'Failed to update entry');
        }
        onSuccess();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [baseUrl, onSuccess],
  );

  const deleteEntry = useCallback(
    async (id: number) => {
      if (!baseUrl) return;
      try {
        setSaving(true);
        setError(null);
        const res = await fetch(`${baseUrl}/entries/${id}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error ?? 'Failed to delete entry');
        }
        onSuccess();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [baseUrl, onSuccess],
  );

  return { createEntry, updateEntry, deleteEntry, saving, error };
}