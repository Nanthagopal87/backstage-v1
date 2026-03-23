// packages/app/src/components/AppTracker/HeatmapTab.tsx
//
// Tab 1 — Status Heatmap
// Renders app × env grid where each cell shows display_status as a colour.
// Clicking a cell opens the SignoffPanel slide-out for that entry.

import React, { useState, useMemo, useCallback } from 'react';
import {
  makeStyles,
  Box,
  Typography,
  Grid,
  TextField,
  MenuItem,
  Paper,
  Tooltip,
  CircularProgress,
  Chip,
  IconButton,
  Collapse,
} from '@material-ui/core';
import FilterListIcon from '@material-ui/icons/FilterList';
import ClearIcon from '@material-ui/icons/Clear';
import RefreshIcon from '@material-ui/icons/Refresh';
import { Alert } from '@material-ui/lab';

import {
  ENVS,
  VALID_PRIORITIES,
  STATUS_COLOURS,
  AppTrackerRole,
  AppTrackerRoleEnvConfig,
  HeatmapCell,
  HeatmapData,
  buildHeatmapData,
} from './types';
import { useHeatmap } from './hooks/useEntries';
import { SignoffPanel } from './SignoffPanel';

// ── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(theme => ({
  root: {
    width: '100%',
  },
  filterBar: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    flexWrap: 'wrap',
    padding: theme.spacing(2),
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.shape.borderRadius,
    marginBottom: theme.spacing(2),
    border: `1px solid ${theme.palette.divider}`,
  },
  filterField: {
    minWidth: 160,
  },
  filterActions: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    marginLeft: 'auto',
  },
  legendBar: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    flexWrap: 'wrap',
    marginBottom: theme.spacing(2),
  },
  legendItem: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.75),
  },
  legendDot: {
    width: 14,
    height: 14,
    borderRadius: 3,
    flexShrink: 0,
  },
  legendLabel: {
    fontSize: '0.75rem',
    color: theme.palette.text.secondary,
  },
  tableWrapper: {
    overflowX: 'auto',
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
  },
  table: {
    borderCollapse: 'collapse',
    width: '100%',
    minWidth: 700,
  },
  headerRow: {
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[800]
      : theme.palette.grey[100],
  },
  headerCell: {
    padding: theme.spacing(1.25, 2),
    textAlign: 'center',
    fontWeight: 700,
    fontSize: '0.8rem',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: theme.palette.text.secondary,
    borderBottom: `2px solid ${theme.palette.divider}`,
    borderRight: `1px solid ${theme.palette.divider}`,
    whiteSpace: 'nowrap',
    '&:last-child': { borderRight: 'none' },
  },
  appHeaderCell: {
    textAlign: 'left',
    minWidth: 200,
    paddingLeft: theme.spacing(2),
  },
  bodyRow: {
    '&:hover': {
      backgroundColor: theme.palette.type === 'dark'
        ? 'rgba(255,255,255,0.04)'
        : 'rgba(0,0,0,0.02)',
    },
    '&:not(:last-child)': {
      borderBottom: `1px solid ${theme.palette.divider}`,
    },
  },
  appCell: {
    padding: theme.spacing(1.25, 2),
    borderRight: `1px solid ${theme.palette.divider}`,
    minWidth: 200,
  },
  appName: {
    fontWeight: 600,
    fontSize: '0.875rem',
  },
  appFamily: {
    fontSize: '0.72rem',
    color: theme.palette.text.secondary,
    marginTop: 2,
  },
  envCell: {
    padding: theme.spacing(0.75),
    textAlign: 'center',
    borderRight: `1px solid ${theme.palette.divider}`,
    width: 120,
    '&:last-child': { borderRight: 'none' },
  },
  statusChip: {
    width: '100%',
    maxWidth: 110,
    height: 32,
    cursor: 'pointer',
    borderRadius: 6,
    fontSize: '0.7rem',
    fontWeight: 600,
    color: '#fff',
    border: 'none',
    transition: 'transform 0.1s ease, box-shadow 0.1s ease',
    '&:hover': {
      transform: 'scale(1.05)',
      boxShadow: theme.shadows[3],
    },
  },
  emptyCell: {
    width: 110,
    height: 32,
    borderRadius: 6,
    backgroundColor: theme.palette.type === 'dark'
      ? 'rgba(255,255,255,0.05)'
      : 'rgba(0,0,0,0.04)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBar: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    flexWrap: 'wrap',
    marginBottom: theme.spacing(2),
  },
  summaryChip: {
    fontWeight: 600,
    fontSize: '0.75rem',
  },
  emptyState: {
    textAlign: 'center',
    padding: theme.spacing(8, 0),
    color: theme.palette.text.secondary,
  },
  loadingState: {
    display: 'flex',
    justifyContent: 'center',
    padding: theme.spacing(8, 0),
  },
}));

// ── Legend ────────────────────────────────────────────────────────────────────

function HeatmapLegend() {
  const classes = useStyles();
  return (
    <Box className={classes.legendBar}>
      <Typography variant="caption" style={{ fontWeight: 600, marginRight: 4 }}>
        Status:
      </Typography>
      {Object.entries(STATUS_COLOURS)
        .filter(([key]) => key !== 'N/A')
        .map(([status, colour]) => (
          <Box key={status} className={classes.legendItem}>
            <Box
              className={classes.legendDot}
              style={{ backgroundColor: colour }}
            />
            <Typography className={classes.legendLabel}>{status}</Typography>
          </Box>
        ))}
      <Box className={classes.legendItem}>
        <Box
          className={classes.legendDot}
          style={{
            backgroundColor: '#EEEEEE',
            border: '1px dashed #BDBDBD',
          }}
        />
        <Typography className={classes.legendLabel}>No Data</Typography>
      </Box>
    </Box>
  );
}

// ── Status cell ───────────────────────────────────────────────────────────────

interface StatusCellProps {
  cell: HeatmapCell | null;
  env: string;
  onClick: (cell: HeatmapCell) => void;
}

function StatusCell({ cell, env, onClick }: StatusCellProps) {
  const classes = useStyles();

  if (!cell) {
    return (
      <Tooltip title={`No data for ${env}`} arrow>
        <Box className={classes.emptyCell}>
          <Typography style={{ fontSize: '0.65rem', color: '#BDBDBD' }}>
            —
          </Typography>
        </Box>
      </Tooltip>
    );
  }

  const colour = STATUS_COLOURS[cell.display_status] ?? STATUS_COLOURS['Not Started'];

  return (
    <Tooltip
      title={
        <Box>
          <Typography variant="caption" display="block" style={{ fontWeight: 700 }}>
            {cell.app} / {env}
          </Typography>
          <Typography variant="caption" display="block">
            Version: {cell.release_version}
          </Typography>
          <Typography variant="caption" display="block">
            Status: {cell.display_status}
          </Typography>
          <Typography variant="caption" display="block">
            Priority: {cell.priority}
          </Typography>
          <Typography
            variant="caption"
            display="block"
            style={{ marginTop: 4, opacity: 0.8 }}
          >
            Click to view sign-offs
          </Typography>
        </Box>
      }
      arrow
    >
      <Box
        className={classes.statusChip}
        style={{ backgroundColor: colour }}
        onClick={() => onClick(cell)}
        role="button"
        tabIndex={0}
        onKeyPress={e => e.key === 'Enter' && onClick(cell)}
        aria-label={`${cell.app} ${env} ${cell.display_status}`}
        display="inline-flex"
        alignItems="center"
        justifyContent="center"
      >
        <Typography
          style={{
            fontSize: '0.68rem',
            fontWeight: 700,
            color: '#fff',
            lineHeight: 1.2,
            textAlign: 'center',
            padding: '0 4px',
            textShadow: '0 1px 2px rgba(0,0,0,0.3)',
          }}
        >
          {cell.display_status === 'Not Started'
            ? 'Not Started'
            : cell.display_status}
        </Typography>
      </Box>
    </Tooltip>
  );
}

// ── Filter bar ────────────────────────────────────────────────────────────────

interface FilterState {
  category: string;
  appFamilyGroup: string;
  appFamily: string;
  priority: string;
  releaseVersion: string;
}

const EMPTY_FILTER: FilterState = {
  category: '',
  appFamilyGroup: '',
  appFamily: '',
  priority: '',
  releaseVersion: '',
};

interface FilterBarProps {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  uniqueValues: {
    categories: string[];
    appFamilyGroups: string[];
    appFamilies: string[];
  };
  onRefresh: () => void;
}

function FilterBar({
  filters,
  onChange,
  uniqueValues,
  onRefresh,
}: FilterBarProps) {
  const classes = useStyles();
  const [open, setOpen] = useState(true);

  const hasFilters = Object.values(filters).some(v => v !== '');

  const handleClear = () => onChange(EMPTY_FILTER);

  return (
    <Box>
      <Box display="flex" alignItems="center" mb={1}>
        <IconButton size="small" onClick={() => setOpen(o => !o)}>
          <FilterListIcon fontSize="small" />
        </IconButton>
        <Typography variant="caption" style={{ marginLeft: 4, fontWeight: 600 }}>
          Filters
        </Typography>
        {hasFilters && (
          <Chip
            label="Clear all"
            size="small"
            onDelete={handleClear}
            deleteIcon={<ClearIcon />}
            style={{ marginLeft: 8, height: 20 }}
          />
        )}
        <Box ml="auto">
          <Tooltip title="Refresh heatmap" arrow>
            <IconButton size="small" onClick={onRefresh}>
              <RefreshIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      <Collapse in={open}>
        <Box className={classes.filterBar}>
          <TextField
            label="Category"
            select
            size="small"
            value={filters.category}
            onChange={e => onChange({ ...filters, category: e.target.value })}
            className={classes.filterField}
            variant="outlined"
          >
            <MenuItem value="">All</MenuItem>
            {uniqueValues.categories.map(c => (
              <MenuItem key={c} value={c}>{c}</MenuItem>
            ))}
          </TextField>

          <TextField
            label="App Family Group"
            select
            size="small"
            value={filters.appFamilyGroup}
            onChange={e =>
              onChange({ ...filters, appFamilyGroup: e.target.value })
            }
            className={classes.filterField}
            variant="outlined"
          >
            <MenuItem value="">All</MenuItem>
            {uniqueValues.appFamilyGroups.map(g => (
              <MenuItem key={g} value={g}>{g}</MenuItem>
            ))}
          </TextField>

          <TextField
            label="App Family"
            select
            size="small"
            value={filters.appFamily}
            onChange={e => onChange({ ...filters, appFamily: e.target.value })}
            className={classes.filterField}
            variant="outlined"
          >
            <MenuItem value="">All</MenuItem>
            {uniqueValues.appFamilies.map(f => (
              <MenuItem key={f} value={f}>{f}</MenuItem>
            ))}
          </TextField>

          <TextField
            label="Priority"
            select
            size="small"
            value={filters.priority}
            onChange={e => onChange({ ...filters, priority: e.target.value })}
            className={classes.filterField}
            variant="outlined"
          >
            <MenuItem value="">All</MenuItem>
            {VALID_PRIORITIES.map(p => (
              <MenuItem key={p} value={p}>{p}</MenuItem>
            ))}
          </TextField>

          <TextField
            label="Release Version"
            size="small"
            value={filters.releaseVersion}
            onChange={e =>
              onChange({ ...filters, releaseVersion: e.target.value })
            }
            className={classes.filterField}
            variant="outlined"
            placeholder="e.g. v1.2.0"
          />
        </Box>
      </Collapse>
    </Box>
  );
}

// ── Summary chips ─────────────────────────────────────────────────────────────

function SummaryBar({ cells }: { cells: HeatmapCell[] }) {
  const classes = useStyles();

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const cell of cells) {
      c[cell.display_status] = (c[cell.display_status] ?? 0) + 1;
    }
    return c;
  }, [cells]);

  if (cells.length === 0) return null;

  return (
    <Box className={classes.summaryBar}>
      <Typography variant="caption" style={{ fontWeight: 600 }}>
        {cells.length} records:
      </Typography>
      {Object.entries(counts).map(([status, count]) => (
        <Chip
          key={status}
          label={`${status}: ${count}`}
          size="small"
          className={classes.summaryChip}
          style={{
            backgroundColor: STATUS_COLOURS[status] ?? '#9E9E9E',
            color: '#fff',
          }}
        />
      ))}
    </Box>
  );
}

// ── Main HeatmapTab ───────────────────────────────────────────────────────────

interface HeatmapTabProps {
  roles: AppTrackerRole[];
  envConfig: AppTrackerRoleEnvConfig[];
}

export function HeatmapTab({ roles, envConfig }: HeatmapTabProps) {
  const classes = useStyles();

  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTER);
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);
  const [signoffPanelOpen, setSignoffPanelOpen] = useState(false);

  // ── Fetch heatmap data ────────────────────────────────────────────────────
  const { cells, loading, error, refresh } = useHeatmap({
    category: filters.category || undefined,
    appFamilyGroup: filters.appFamilyGroup || undefined,
    appFamily: filters.appFamily || undefined,
    priority: filters.priority || undefined,
    releaseVersion: filters.releaseVersion || undefined,
  });

  // ── Build heatmap grid ────────────────────────────────────────────────────
  const heatmapData: HeatmapData = useMemo(
    () => buildHeatmapData(cells),
    [cells],
  );

  const sortedApps = useMemo(
    () => Object.keys(heatmapData).sort(),
    [heatmapData],
  );

  // ── Unique filter values from data ────────────────────────────────────────
  const uniqueValues = useMemo(() => {
    const categories = [...new Set(cells.map(c => c.app_family_group))].sort();
    const appFamilyGroups = [
      ...new Set(cells.map(c => c.app_family_group)),
    ].sort();
    const appFamilies = [...new Set(cells.map(c => c.app_family))].sort();
    return { categories, appFamilyGroups, appFamilies };
  }, [cells]);

  // ── Cell click handler ────────────────────────────────────────────────────
  const handleCellClick = useCallback((cell: HeatmapCell) => {
    setSelectedCell(cell);
    setSignoffPanelOpen(true);
  }, []);

  const handlePanelClose = useCallback(() => {
    setSignoffPanelOpen(false);
    setSelectedCell(null);
    refresh(); // Refresh heatmap after any signoff changes
  }, [refresh]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Box className={classes.root}>
      {/* Filter bar */}
      <FilterBar
        filters={filters}
        onChange={setFilters}
        uniqueValues={uniqueValues}
        onRefresh={refresh}
      />

      {/* Error */}
      {error && (
        <Alert severity="error" style={{ marginBottom: 16 }}>
          Failed to load heatmap: {error.message}
        </Alert>
      )}

      {/* Loading */}
      {loading && (
        <Box className={classes.loadingState}>
          <CircularProgress size={40} />
        </Box>
      )}

      {/* Content */}
      {!loading && !error && (
        <>
          {/* Summary counts */}
          <SummaryBar cells={cells} />

          {/* Legend */}
          <HeatmapLegend />

          {/* Heatmap grid */}
          {sortedApps.length === 0 ? (
            <Box className={classes.emptyState}>
              <Typography variant="h6" gutterBottom>
                No data found
              </Typography>
              <Typography variant="body2">
                No entries match the current filters, or no entries have been
                added yet.
              </Typography>
            </Box>
          ) : (
            <Paper className={classes.tableWrapper} elevation={0}>
              <table className={classes.table}>
                {/* Header row */}
                <thead>
                  <tr className={classes.headerRow}>
                    <th
                      className={`${classes.headerCell} ${classes.appHeaderCell}`}
                    >
                      Application
                    </th>
                    {ENVS.map(env => (
                      <th key={env} className={classes.headerCell}>
                        {env.toUpperCase()}
                      </th>
                    ))}
                  </tr>
                </thead>

                {/* Body rows */}
                <tbody>
                  {sortedApps.map(app => {
                    const row = heatmapData[app];
                    // Get app-family from any available cell
                    const anyCell = Object.values(row).find(c => c !== null);

                    return (
                      <tr key={app} className={classes.bodyRow}>
                        {/* App name column */}
                        <td className={classes.appCell}>
                          <Typography className={classes.appName}>
                            {app}
                          </Typography>
                          {anyCell && (
                            <Typography className={classes.appFamily}>
                              {anyCell.app_family_group} /&nbsp;
                              {anyCell.app_family}
                            </Typography>
                          )}
                        </td>

                        {/* Env columns */}
                        {ENVS.map(env => (
                          <td key={env} className={classes.envCell}>
                            <StatusCell
                              cell={row[env]}
                              env={env}
                              onClick={handleCellClick}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Paper>
          )}

          {/* Row count footer */}
          {sortedApps.length > 0 && (
            <Box mt={1.5} display="flex" justifyContent="flex-end">
              <Typography variant="caption" color="textSecondary">
                Showing {sortedApps.length} application
                {sortedApps.length !== 1 ? 's' : ''}
              </Typography>
            </Box>
          )}
        </>
      )}

      {/* Signoff panel slide-out */}
      {selectedCell && (
        <SignoffPanel
          open={signoffPanelOpen}
          onClose={handlePanelClose}
          app={selectedCell.app}
          env={selectedCell.env}
          releaseVersion={selectedCell.release_version}
          roles={roles}
          envConfig={envConfig}
        />
      )}
    </Box>
  );
}

export default HeatmapTab;
