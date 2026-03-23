// packages/app/src/components/AppTracker/hooks/useEntries.ts
//
// Shared data hooks for the App Tracker plugin.
// useAppTrackerData  — loads roles + env-config once at page level
// useEntries         — loads entries with filters
// useHeatmap         — loads heatmap summary data

import { useState, useEffect, useCallback } from 'react';
import {
  AppTrackerRole,
  AppTrackerRoleEnvConfig,
  AppTrackerEntry,
  HeatmapCell,
  EntryFilters,
  RolesResponse,
  RoleEnvConfigResponse,
  EntriesResponse,
  HeatmapResponse,
} from '../types';

// ── Base URL helper ───────────────────────────────────────────────────────────
// Uses direct path — bypasses discoveryApi which can hang before resolving.
// Backstage automatically proxies /api/<pluginId> to the backend plugin.

function useBaseUrl() {
  return '/api/app-tracker';
}

// ── useAppTrackerData — roles + env-config (shared at page level) ─────────────

export function useAppTrackerData() {
  const baseUrl = useBaseUrl();

  const [roles, setRoles] = useState<AppTrackerRole[]>([]);
  const [envConfig, setEnvConfig] = useState<AppTrackerRoleEnvConfig[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [rolesError, setRolesError] = useState<Error | undefined>(undefined);

  const fetchRoles = useCallback(async () => {
    if (!baseUrl) return;
    try {
      setRolesLoading(true);
      setRolesError(undefined);

      const [rolesRes, configRes] = await Promise.all([
        fetch(`${baseUrl}/roles`),
        fetch(`${baseUrl}/roles/env-config`),
      ]);

      if (!rolesRes.ok) throw new Error(`Failed to load roles: ${rolesRes.status}`);
      if (!configRes.ok) throw new Error(`Failed to load env config: ${configRes.status}`);

      const rolesData: RolesResponse = await rolesRes.json();
      const configData: RoleEnvConfigResponse = await configRes.json();

      setRoles(rolesData.roles);
      setEnvConfig(configData.config);
    } catch (err: unknown) {
      setRolesError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setRolesLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    fetchRoles();
  }, [fetchRoles]);

  return {
    roles,
    envConfig,
    rolesLoading,
    rolesError,
    refreshRoles: fetchRoles,
  };
}

// ── useEntries — entries with optional filters ────────────────────────────────

export function useEntries(filters?: Partial<EntryFilters>) {
  const baseUrl = useBaseUrl();

  const [entries, setEntries] = useState<AppTrackerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | undefined>(undefined);

  const fetchEntries = useCallback(async () => {
    if (!baseUrl) return;
    try {
      setLoading(true);
      setError(undefined);

      // Build query string from non-empty filters
      const params = new URLSearchParams();
      if (filters?.category)       params.set('category', filters.category);
      if (filters?.appFamilyGroup) params.set('app_family_group', filters.appFamilyGroup);
      if (filters?.appFamily)      params.set('app_family', filters.appFamily);
      if (filters?.env)            params.set('env', filters.env);
      if (filters?.status)         params.set('status', filters.status);
      if (filters?.priority)       params.set('priority', filters.priority);
      if (filters?.releaseVersion) params.set('release_version', filters.releaseVersion);

      const qs = params.toString();
      const res = await fetch(`${baseUrl}/entries${qs ? `?${qs}` : ''}`);

      if (!res.ok) throw new Error(`Failed to load entries: ${res.status}`);

      const data: EntriesResponse = await res.json();
      setEntries(data.entries);
    } catch (err: unknown) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  }, [
    baseUrl,
    filters?.category,
    filters?.appFamilyGroup,
    filters?.appFamily,
    filters?.env,
    filters?.status,
    filters?.priority,
    filters?.releaseVersion,
  ]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  return { entries, loading, error, refresh: fetchEntries };
}

// ── useHeatmap — heatmap summary data ────────────────────────────────────────

export function useHeatmap(filters?: {
  category?: string;
  appFamilyGroup?: string;
  appFamily?: string;
  priority?: string;
  releaseVersion?: string;
}) {
  const baseUrl = useBaseUrl();

  const [cells, setCells] = useState<HeatmapCell[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | undefined>(undefined);

  const fetchHeatmap = useCallback(async () => {
    if (!baseUrl) return;
    try {
      setLoading(true);
      setError(undefined);

      const params = new URLSearchParams();
      if (filters?.category)       params.set('category', filters.category);
      if (filters?.appFamilyGroup) params.set('app_family_group', filters.appFamilyGroup);
      if (filters?.appFamily)      params.set('app_family', filters.appFamily);
      if (filters?.priority)       params.set('priority', filters.priority);
      if (filters?.releaseVersion) params.set('release_version', filters.releaseVersion);

      const qs = params.toString();
      const res = await fetch(`${baseUrl}/entries/summary${qs ? `?${qs}` : ''}`);

      if (!res.ok) throw new Error(`Failed to load heatmap: ${res.status}`);

      const data: HeatmapResponse = await res.json();
      setCells(data.data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  }, [
    baseUrl,
    filters?.category,
    filters?.appFamilyGroup,
    filters?.appFamily,
    filters?.priority,
    filters?.releaseVersion,
  ]);

  useEffect(() => {
    fetchHeatmap();
  }, [fetchHeatmap]);

  return { cells, loading, error, refresh: fetchHeatmap };
}