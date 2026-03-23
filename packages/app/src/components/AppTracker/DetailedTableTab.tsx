// packages/app/src/components/AppTracker/DetailedTableTab.tsx
//
// Tab 2 — Detailed Table
// Shows all app_tracker_entries in a paginated, sortable, filterable table.
// Each row can be expanded to show the SignoffPanel inline.
// Supports: Add entry, Edit entry, Delete entry.

import React, { useState, useMemo, useCallback } from 'react';
import {
  makeStyles,
  Box,
  Typography,
  TextField,
  MenuItem,
  Paper,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableSortLabel,
  TablePagination,
  IconButton,
  Button,
  Chip,
  Tooltip,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
  Divider,
  Collapse,
} from '@material-ui/core';
import AddIcon from '@material-ui/icons/Add';
import EditIcon from '@material-ui/icons/Edit';
import DeleteIcon from '@material-ui/icons/Delete';
import ExpandMoreIcon from '@material-ui/icons/ExpandMore';
import ExpandLessIcon from '@material-ui/icons/ExpandLess';
import RefreshIcon from '@material-ui/icons/Refresh';
import FilterListIcon from '@material-ui/icons/FilterList';
import ClearIcon from '@material-ui/icons/Clear';
import HowToVoteIcon from '@material-ui/icons/HowToVote';
import { Alert } from '@material-ui/lab';

import {
  ENVS,
  VALID_STATUSES,
  VALID_PRIORITIES,
  STATUS_COLOURS,
  AppTrackerEntry,
  AppTrackerRole,
  AppTrackerRoleEnvConfig,
  EntryFormValues,
  EntryFilters,
  EMPTY_ENTRY_FORM,
  EMPTY_FILTERS,
  getDisplayStatus,
  Env,
  EntryStatus,
  Priority,
} from './types';
import { useEntries } from './hooks/useEntries';
import { useEntryMutations } from './hooks/useRoles';
import { SignoffPanel } from './SignoffPanel';

// ── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(theme => ({
  root: { width: '100%' },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
    marginBottom: theme.spacing(2),
  },
  filterBar: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    flexWrap: 'wrap',
    padding: theme.spacing(1.5, 2),
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
    marginBottom: theme.spacing(2),
  },
  filterField: { minWidth: 140 },
  tableWrapper: {
    overflowX: 'auto',
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
  },
  tableHead: {
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[800]
      : theme.palette.grey[100],
  },
  headCell: {
    fontWeight: 700,
    fontSize: '0.78rem',
    whiteSpace: 'nowrap',
    padding: theme.spacing(1, 1.5),
  },
  bodyRow: {
    cursor: 'pointer',
    '&:hover': {
      backgroundColor: theme.palette.type === 'dark'
        ? 'rgba(255,255,255,0.03)'
        : 'rgba(0,0,0,0.02)',
    },
  },
  expandedRow: {
    backgroundColor: theme.palette.type === 'dark'
      ? 'rgba(255,255,255,0.02)'
      : 'rgba(25,118,210,0.03)',
  },
  bodyCell: {
    fontSize: '0.82rem',
    padding: theme.spacing(0.75, 1.5),
    whiteSpace: 'nowrap',
    maxWidth: 180,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  expandCell: {
    width: 40,
    padding: theme.spacing(0.5, 1),
  },
  actionsCell: {
    width: 120,
    padding: theme.spacing(0.5, 1),
    whiteSpace: 'nowrap',
  },
  statusChip: {
    height: 22,
    fontSize: '0.68rem',
    fontWeight: 700,
    color: '#fff',
    minWidth: 86,
  },
  priorityChip: {
    height: 20,
    fontSize: '0.68rem',
    fontWeight: 600,
  },
  envChip: {
    height: 20,
    fontSize: '0.68rem',
    fontWeight: 700,
    color: '#fff',
    backgroundColor: '#1565C0',
  },
  signoffRowCell: {
    padding: 0,
    borderBottom: 'none',
  },
  signoffInline: {
    padding: theme.spacing(2, 3),
    backgroundColor: theme.palette.type === 'dark'
      ? 'rgba(255,255,255,0.02)'
      : 'rgba(25,118,210,0.02)',
    borderTop: `2px solid #1976D2`,
  },
  // ── Modal ────────────────────────────────────────────────────────────────────
  modalTitle: {
    fontWeight: 700,
  },
  formField: {
    marginBottom: theme.spacing(1.5),
  },
  sectionLabel: {
    fontSize: '0.75rem',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    color: theme.palette.text.secondary,
    marginBottom: theme.spacing(1),
    marginTop: theme.spacing(1.5),
  },
  emptyState: {
    textAlign: 'center',
    padding: theme.spacing(8, 0),
    color: theme.palette.text.secondary,
  },
}));

// ── Priority colour helper ────────────────────────────────────────────────────

function priorityColour(priority: string): string {
  switch (priority) {
    case 'Critical': return '#C62828';
    case 'High':     return '#E65100';
    case 'Medium':   return '#1976D2';
    case 'Low':      return '#388E3C';
    default:         return '#9E9E9E';
  }
}

// ── Entry form modal ──────────────────────────────────────────────────────────

interface EntryModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  initial: EntryFormValues;
  saving: boolean;
  error: string | null;
  onSave: (values: EntryFormValues) => void;
  onClose: () => void;
}

function EntryModal({
  open,
  mode,
  initial,
  saving,
  error,
  onSave,
  onClose,
}: EntryModalProps) {
  const classes = useStyles();
  const [form, setForm] = useState<EntryFormValues>(initial);

  // Reset form when modal opens with new initial values
  React.useEffect(() => {
    setForm(initial);
  }, [initial, open]);

  const set = (field: keyof EntryFormValues, value: string) =>
    setForm(f => ({ ...f, [field]: value }));

  const requiredFields: (keyof EntryFormValues)[] = [
    'category', 'subCategory', 'appFamilyGroup', 'appFamily',
    'app', 'env', 'releaseVersion',
  ];

  const isValid = requiredFields.every(f => (form[f] as string).trim() !== '');

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Typography className={classes.modalTitle}>
          {mode === 'add' ? 'Add New Entry' : 'Edit Entry'}
        </Typography>
      </DialogTitle>

      <DialogContent dividers>
        {error && (
          <Alert severity="error" style={{ marginBottom: 12 }}>
            {error}
          </Alert>
        )}

        {/* ── Hierarchy ─────────────────────────────────────────────────── */}
        <Typography className={classes.sectionLabel}>Hierarchy</Typography>
        <Grid container spacing={2}>
          {[
            { label: 'Category *',          field: 'category' as const },
            { label: 'Sub-Category *',      field: 'subCategory' as const },
            { label: 'App Family Group *',  field: 'appFamilyGroup' as const },
            { label: 'App Family *',        field: 'appFamily' as const },
            { label: 'App Name *',          field: 'app' as const },
          ].map(({ label, field }) => (
            <Grid item xs={12} sm={6} key={field}>
              <TextField
                label={label}
                value={form[field]}
                onChange={e => set(field, e.target.value)}
                fullWidth
                size="small"
                variant="outlined"
                className={classes.formField}
              />
            </Grid>
          ))}
        </Grid>

        <Divider style={{ margin: '8px 0' }} />

        {/* ── Ownership ─────────────────────────────────────────────────── */}
        <Typography className={classes.sectionLabel}>Ownership</Typography>
        <Grid container spacing={2}>
          {[
            { label: 'Business Owner',    field: 'businessOwner' as const },
            { label: 'Tech Owner',        field: 'techOwner' as const },
            { label: 'Dev Team',          field: 'devTeam' as const },
            { label: 'Platform Contact',  field: 'platformContact' as const },
          ].map(({ label, field }) => (
            <Grid item xs={12} sm={6} key={field}>
              <TextField
                label={label}
                value={form[field]}
                onChange={e => set(field, e.target.value)}
                fullWidth
                size="small"
                variant="outlined"
                className={classes.formField}
              />
            </Grid>
          ))}
        </Grid>

        <Divider style={{ margin: '8px 0' }} />

        {/* ── Delivery ──────────────────────────────────────────────────── */}
        <Typography className={classes.sectionLabel}>Delivery</Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Environment *"
              select
              value={form.env}
              onChange={e => set('env', e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              className={classes.formField}
            >
              {ENVS.map(e => (
                <MenuItem key={e} value={e}>{e.toUpperCase()}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Release Version *"
              value={form.releaseVersion}
              onChange={e => set('releaseVersion', e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              className={classes.formField}
              placeholder="e.g. v1.2.0"
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Priority"
              select
              value={form.priority}
              onChange={e => set('priority', e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              className={classes.formField}
            >
              {VALID_PRIORITIES.map(p => (
                <MenuItem key={p} value={p}>{p}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Start Date"
              type="date"
              value={form.startDate}
              onChange={e => set('startDate', e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              className={classes.formField}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Target Date"
              type="date"
              value={form.targetDate}
              onChange={e => set('targetDate', e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              className={classes.formField}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Delivered Date"
              type="date"
              value={form.deliveredDate}
              onChange={e => set('deliveredDate', e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              className={classes.formField}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
        </Grid>

        <Divider style={{ margin: '8px 0' }} />

        {/* ── Status & Remarks ──────────────────────────────────────────── */}
        <Typography className={classes.sectionLabel}>Status & Remarks</Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              label="Manual Status Override"
              select
              value={form.manualStatus}
              onChange={e => set('manualStatus', e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              className={classes.formField}
            >
              <MenuItem value="">— None (use auto-status) —</MenuItem>
              {VALID_STATUSES.map(s => (
                <MenuItem key={s} value={s}>{s}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12}>
            <TextField
              label="Remarks"
              value={form.remarks}
              onChange={e => set('remarks', e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              multiline
              rows={2}
              className={classes.formField}
            />
          </Grid>
        </Grid>
      </DialogContent>

      <DialogActions style={{ padding: '12px 24px' }}>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="primary"
          onClick={() => onSave(form)}
          disabled={saving || !isValid}
          startIcon={saving ? <CircularProgress size={14} /> : undefined}
        >
          {mode === 'add' ? 'Add Entry' : 'Save Changes'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ── Delete confirmation dialog ────────────────────────────────────────────────

interface DeleteDialogProps {
  open: boolean;
  entry: AppTrackerEntry | null;
  saving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

function DeleteDialog({
  open,
  entry,
  saving,
  onConfirm,
  onCancel,
}: DeleteDialogProps) {
  return (
    <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>Delete Entry</DialogTitle>
      <DialogContent>
        <Typography>
          Are you sure you want to delete the entry for{' '}
          <strong>{entry?.app}</strong> in{' '}
          <strong>{entry?.env?.toUpperCase()}</strong> (
          {entry?.release_version})?
        </Typography>
        <Typography
          variant="caption"
          color="error"
          style={{ marginTop: 8, display: 'block' }}
        >
          This will also delete all sign-off records for this entry.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="secondary"
          onClick={onConfirm}
          disabled={saving}
          startIcon={saving ? <CircularProgress size={14} /> : <DeleteIcon />}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ── Sort helper ───────────────────────────────────────────────────────────────

type SortField = keyof AppTrackerEntry;
type SortDirection = 'asc' | 'desc';

function sortEntries(
  entries: AppTrackerEntry[],
  field: SortField,
  direction: SortDirection,
): AppTrackerEntry[] {
  return [...entries].sort((a, b) => {
    const aVal = a[field] ?? '';
    const bVal = b[field] ?? '';
    const cmp = String(aVal).localeCompare(String(bVal));
    return direction === 'asc' ? cmp : -cmp;
  });
}

// ── Filter bar ────────────────────────────────────────────────────────────────

interface FilterBarProps {
  filters: EntryFilters;
  onChange: (f: EntryFilters) => void;
  onRefresh: () => void;
}

function FilterBar({ filters, onChange, onRefresh }: FilterBarProps) {
  const classes = useStyles();
  const [open, setOpen] = useState(true);
  const hasFilters = Object.values(filters).some(v => v !== '');

  return (
    <Box>
      <Box display="flex" alignItems="center" mb={0.5}>
        <IconButton size="small" onClick={() => setOpen(o => !o)}>
          <FilterListIcon fontSize="small" />
        </IconButton>
        <Typography variant="caption" style={{ marginLeft: 4, fontWeight: 600 }}>
          Filters
        </Typography>
        {hasFilters && (
          <Chip
            label="Clear"
            size="small"
            onDelete={() => onChange(EMPTY_FILTERS)}
            deleteIcon={<ClearIcon />}
            style={{ marginLeft: 8, height: 20 }}
          />
        )}
        <Box ml="auto">
          <Tooltip title="Refresh table" arrow>
            <IconButton size="small" onClick={onRefresh}>
              <RefreshIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      <Collapse in={open}>
        <Box className={classes.filterBar}>
          {/* Category */}
          <TextField
            label="Category"
            size="small"
            value={filters.category}
            onChange={e => onChange({ ...filters, category: e.target.value })}
            className={classes.filterField}
            variant="outlined"
          />
          {/* App Family Group */}
          <TextField
            label="App Family Group"
            size="small"
            value={filters.appFamilyGroup}
            onChange={e => onChange({ ...filters, appFamilyGroup: e.target.value })}
            className={classes.filterField}
            variant="outlined"
          />
          {/* App Family */}
          <TextField
            label="App Family"
            size="small"
            value={filters.appFamily}
            onChange={e => onChange({ ...filters, appFamily: e.target.value })}
            className={classes.filterField}
            variant="outlined"
          />
          {/* Env */}
          <TextField
            label="Env"
            select
            size="small"
            value={filters.env}
            onChange={e => onChange({ ...filters, env: e.target.value as Env | '' })}
            className={classes.filterField}
            variant="outlined"
          >
            <MenuItem value="">All</MenuItem>
            {ENVS.map(e => (
              <MenuItem key={e} value={e}>{e.toUpperCase()}</MenuItem>
            ))}
          </TextField>
          {/* Status */}
          <TextField
            label="Status"
            select
            size="small"
            value={filters.status}
            onChange={e =>
              onChange({ ...filters, status: e.target.value as EntryStatus | '' })
            }
            className={classes.filterField}
            variant="outlined"
          >
            <MenuItem value="">All</MenuItem>
            {VALID_STATUSES.map(s => (
              <MenuItem key={s} value={s}>{s}</MenuItem>
            ))}
          </TextField>
          {/* Priority */}
          <TextField
            label="Priority"
            select
            size="small"
            value={filters.priority}
            onChange={e =>
              onChange({ ...filters, priority: e.target.value as Priority | '' })
            }
            className={classes.filterField}
            variant="outlined"
          >
            <MenuItem value="">All</MenuItem>
            {VALID_PRIORITIES.map(p => (
              <MenuItem key={p} value={p}>{p}</MenuItem>
            ))}
          </TextField>
          {/* Release version */}
          <TextField
            label="Release Version"
            size="small"
            value={filters.releaseVersion}
            onChange={e => onChange({ ...filters, releaseVersion: e.target.value })}
            className={classes.filterField}
            variant="outlined"
            placeholder="e.g. v1.2.0"
          />
        </Box>
      </Collapse>
    </Box>
  );
}

// ── Main DetailedTableTab ─────────────────────────────────────────────────────

interface DetailedTableTabProps {
  roles: AppTrackerRole[];
  envConfig: AppTrackerRoleEnvConfig[];
}

export function DetailedTableTab({ roles, envConfig }: DetailedTableTabProps) {
  const classes = useStyles();

  // ── Filters & sort & pagination ───────────────────────────────────────────
  const [filters, setFilters] = useState<EntryFilters>(EMPTY_FILTERS);
  const [sortField, setSortField] = useState<SortField>('app');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  // ── Expanded row (signoff panel) ──────────────────────────────────────────
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // ── Modal state ───────────────────────────────────────────────────────────
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitial, setModalInitial] = useState<EntryFormValues>(EMPTY_ENTRY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);

  // ── Delete dialog ─────────────────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<AppTrackerEntry | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // ── Data ──────────────────────────────────────────────────────────────────
  const { entries, loading, error, refresh } = useEntries(filters);

  const { createEntry, updateEntry, deleteEntry, saving, error: mutError } =
    useEntryMutations(refresh);

  // ── Sorted + paginated entries ────────────────────────────────────────────
  const sorted = useMemo(
    () => sortEntries(entries, sortField, sortDir),
    [entries, sortField, sortDir],
  );

  const paginated = useMemo(
    () => sorted.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [sorted, page, rowsPerPage],
  );

  // ── Sort handler ──────────────────────────────────────────────────────────
  const handleSort = useCallback(
    (field: SortField) => {
      if (field === sortField) {
        setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortField(field);
        setSortDir('asc');
      }
      setPage(0);
    },
    [sortField],
  );

  // ── Add entry ─────────────────────────────────────────────────────────────
  const handleOpenAdd = useCallback(() => {
    setModalMode('add');
    setModalInitial(EMPTY_ENTRY_FORM);
    setEditingId(null);
    setModalOpen(true);
  }, []);

  // ── Edit entry ────────────────────────────────────────────────────────────
  const handleOpenEdit = useCallback((entry: AppTrackerEntry) => {
    setModalMode('edit');
    setEditingId(entry.id);
    setModalInitial({
      category: entry.category,
      subCategory: entry.sub_category,
      appFamilyGroup: entry.app_family_group,
      appFamily: entry.app_family,
      app: entry.app,
      businessOwner: entry.business_owner ?? '',
      techOwner: entry.tech_owner ?? '',
      devTeam: entry.dev_team ?? '',
      platformContact: entry.platform_contact ?? '',
      env: entry.env,
      releaseVersion: entry.release_version,
      priority: entry.priority,
      startDate: entry.start_date ?? '',
      targetDate: entry.target_date ?? '',
      deliveredDate: entry.delivered_date ?? '',
      manualStatus: entry.manual_status ?? '',
      remarks: entry.remarks ?? '',
    });
    setModalOpen(true);
  }, []);

  // ── Save entry ────────────────────────────────────────────────────────────
  const handleSave = useCallback(
    async (values: EntryFormValues) => {
      const payload = {
        category: values.category,
        subCategory: values.subCategory,
        appFamilyGroup: values.appFamilyGroup,
        appFamily: values.appFamily,
        app: values.app,
        businessOwner: values.businessOwner || undefined,
        techOwner: values.techOwner || undefined,
        devTeam: values.devTeam || undefined,
        platformContact: values.platformContact || undefined,
        env: values.env,
        releaseVersion: values.releaseVersion,
        priority: values.priority,
        startDate: values.startDate || undefined,
        targetDate: values.targetDate || undefined,
        deliveredDate: values.deliveredDate || undefined,
        manualStatus: values.manualStatus || null,
        remarks: values.remarks || undefined,
      };

      if (modalMode === 'add') {
        await createEntry(payload);
      } else if (editingId !== null) {
        await updateEntry(editingId, payload);
      }
      setModalOpen(false);
    },
    [modalMode, editingId, createEntry, updateEntry],
  );

  // ── Delete entry ──────────────────────────────────────────────────────────
  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget) return;
    await deleteEntry(deleteTarget.id);
    setDeleteOpen(false);
    setDeleteTarget(null);
    if (expandedId === deleteTarget.id) setExpandedId(null);
  }, [deleteTarget, deleteEntry, expandedId]);

  // ── Expand row (toggle signoff panel) ─────────────────────────────────────
  const handleToggleExpand = useCallback((id: number) => {
    setExpandedId(prev => (prev === id ? null : id));
  }, []);

  // ── Column definitions ────────────────────────────────────────────────────
  const columns: Array<{
    id: SortField;
    label: string;
    width?: number;
    sortable?: boolean;
  }> = [
    { id: 'category',         label: 'Category',         sortable: true },
    { id: 'sub_category',     label: 'Sub-Category',     sortable: true },
    { id: 'app_family_group', label: 'App Family Group',  sortable: true },
    { id: 'app_family',       label: 'App Family',        sortable: true },
    { id: 'app',              label: 'App',               sortable: true },
    { id: 'business_owner',   label: 'Business Owner',    sortable: true },
    { id: 'tech_owner',       label: 'Tech Owner',        sortable: true },
    { id: 'dev_team',         label: 'Dev Team',          sortable: true },
    { id: 'platform_contact', label: 'Platform Contact',  sortable: true },
    { id: 'env',              label: 'Env',               sortable: true, width: 70 },
    { id: 'release_version',  label: 'Version',           sortable: true },
    { id: 'priority',         label: 'Priority',          sortable: true, width: 90 },
    { id: 'start_date',       label: 'Start',             sortable: true },
    { id: 'target_date',      label: 'Target',            sortable: true },
    { id: 'delivered_date',   label: 'Delivered',         sortable: true },
    { id: 'auto_status',      label: 'Status',            sortable: true, width: 120 },
    { id: 'remarks',          label: 'Remarks',           sortable: false },
  ];

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Box className={classes.root}>
      {/* Toolbar */}
      <Box className={classes.toolbar}>
        <Typography variant="subtitle1" style={{ fontWeight: 700 }}>
          {entries.length} entr{entries.length !== 1 ? 'ies' : 'y'}
        </Typography>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={handleOpenAdd}
          size="small"
        >
          Add Entry
        </Button>
      </Box>

      {/* Filter bar */}
      <FilterBar filters={filters} onChange={setFilters} onRefresh={refresh} />

      {/* Error */}
      {error && (
        <Alert severity="error" style={{ marginBottom: 12 }}>
          Failed to load entries: {error.message}
        </Alert>
      )}

      {/* Loading */}
      {loading && (
        <Box display="flex" justifyContent="center" py={6}>
          <CircularProgress />
        </Box>
      )}

      {/* Table */}
      {!loading && !error && (
        <Paper className={classes.tableWrapper} elevation={0}>
          <Table size="small" stickyHeader>
            <TableHead className={classes.tableHead}>
              <TableRow>
                {/* Expand toggle */}
                <TableCell className={classes.headCell} style={{ width: 40 }} />

                {/* Data columns */}
                {columns.map(col => (
                  <TableCell
                    key={col.id}
                    className={classes.headCell}
                    style={{ width: col.width }}
                    sortDirection={sortField === col.id ? sortDir : false}
                  >
                    {col.sortable ? (
                      <TableSortLabel
                        active={sortField === col.id}
                        direction={sortField === col.id ? sortDir : 'asc'}
                        onClick={() => handleSort(col.id)}
                      >
                        {col.label}
                      </TableSortLabel>
                    ) : (
                      col.label
                    )}
                  </TableCell>
                ))}

                {/* Actions */}
                <TableCell className={classes.headCell} style={{ width: 110 }}>
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {paginated.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 2}
                    className={classes.emptyState}
                  >
                    <Typography variant="body2">
                      No entries match the current filters.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map(entry => {
                  const isExpanded = expandedId === entry.id;
                  const displayStatus = getDisplayStatus(entry);
                  const statusColour =
                    STATUS_COLOURS[displayStatus] ?? '#9E9E9E';

                  const formatDate = (d: string | null) =>
                    d
                      ? new Date(d).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: '2-digit',
                        })
                      : '—';

                  return (
                    <React.Fragment key={entry.id}>
                      {/* ── Main data row ─────────────────────────────── */}
                      <TableRow
                        className={`${classes.bodyRow} ${isExpanded ? classes.expandedRow : ''}`}
                        onClick={() => handleToggleExpand(entry.id)}
                      >
                        {/* Expand toggle */}
                        <TableCell className={classes.expandCell}>
                          <IconButton size="small">
                            {isExpanded ? (
                              <ExpandLessIcon fontSize="small" />
                            ) : (
                              <ExpandMoreIcon fontSize="small" />
                            )}
                          </IconButton>
                        </TableCell>

                        {/* Data cells */}
                        <TableCell className={classes.bodyCell}>{entry.category}</TableCell>
                        <TableCell className={classes.bodyCell}>{entry.sub_category}</TableCell>
                        <TableCell className={classes.bodyCell}>{entry.app_family_group}</TableCell>
                        <TableCell className={classes.bodyCell}>{entry.app_family}</TableCell>
                        <TableCell className={classes.bodyCell}>
                          <Typography style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                            {entry.app}
                          </Typography>
                        </TableCell>
                        <TableCell className={classes.bodyCell}>{entry.business_owner ?? '—'}</TableCell>
                        <TableCell className={classes.bodyCell}>{entry.tech_owner ?? '—'}</TableCell>
                        <TableCell className={classes.bodyCell}>{entry.dev_team ?? '—'}</TableCell>
                        <TableCell className={classes.bodyCell}>{entry.platform_contact ?? '—'}</TableCell>
                        <TableCell className={classes.bodyCell}>
                          <Chip
                            label={entry.env.toUpperCase()}
                            size="small"
                            className={classes.envChip}
                          />
                        </TableCell>
                        <TableCell className={classes.bodyCell}>{entry.release_version}</TableCell>
                        <TableCell className={classes.bodyCell}>
                          <Chip
                            label={entry.priority}
                            size="small"
                            className={classes.priorityChip}
                            style={{
                              backgroundColor: priorityColour(entry.priority),
                              color: '#fff',
                            }}
                          />
                        </TableCell>
                        <TableCell className={classes.bodyCell}>{formatDate(entry.start_date)}</TableCell>
                        <TableCell className={classes.bodyCell}>{formatDate(entry.target_date)}</TableCell>
                        <TableCell className={classes.bodyCell}>{formatDate(entry.delivered_date)}</TableCell>
                        <TableCell className={classes.bodyCell}>
                          <Chip
                            label={displayStatus}
                            size="small"
                            className={classes.statusChip}
                            style={{ backgroundColor: statusColour }}
                          />
                        </TableCell>
                        <TableCell className={classes.bodyCell}>
                          <Tooltip title={entry.remarks ?? ''} arrow>
                            <Typography
                              style={{
                                fontSize: '0.78rem',
                                maxWidth: 160,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {entry.remarks ?? '—'}
                            </Typography>
                          </Tooltip>
                        </TableCell>

                        {/* Actions */}
                        <TableCell
                          className={classes.actionsCell}
                          onClick={e => e.stopPropagation()}
                        >
                          <Tooltip title="View sign-offs" arrow>
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => handleToggleExpand(entry.id)}
                            >
                              <HowToVoteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Edit entry" arrow>
                            <IconButton
                              size="small"
                              onClick={() => handleOpenEdit(entry)}
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete entry" arrow>
                            <IconButton
                              size="small"
                              onClick={() => {
                                setDeleteTarget(entry);
                                setDeleteOpen(true);
                              }}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>

                      {/* ── Expanded sign-off panel ───────────────────── */}
                      {isExpanded && (
                        <TableRow>
                          <TableCell
                            colSpan={columns.length + 2}
                            className={classes.signoffRowCell}
                          >
                            <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                              <Box className={classes.signoffInline}>
                                <Typography
                                  variant="subtitle2"
                                  style={{ fontWeight: 700, marginBottom: 12 }}
                                >
                                  Sign-off Chain — {entry.app} / {entry.env.toUpperCase()} / {entry.release_version}
                                </Typography>
                                {/* Inline embedded signoff panel */}
                                <SignoffPanel
                                  open={isExpanded}
                                  onClose={() => setExpandedId(null)}
                                  app={entry.app}
                                  env={entry.env}
                                  releaseVersion={entry.release_version}
                                  roles={roles}
                                  envConfig={envConfig}
                                  entryId={entry.id}
                                />
                              </Box>
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>

          {/* Pagination */}
          <TablePagination
            component="div"
            count={sorted.length}
            page={page}
            rowsPerPage={rowsPerPage}
            rowsPerPageOptions={[10, 20, 50, 100]}
            onPageChange={(_e, newPage) => setPage(newPage)}
            onRowsPerPageChange={e => {
              setRowsPerPage(parseInt(e.target.value, 10));
              setPage(0);
            }}
          />
        </Paper>
      )}

      {/* Add/Edit modal */}
      <EntryModal
        open={modalOpen}
        mode={modalMode}
        initial={modalInitial}
        saving={saving}
        error={mutError}
        onSave={handleSave}
        onClose={() => setModalOpen(false)}
      />

      {/* Delete confirmation */}
      <DeleteDialog
        open={deleteOpen}
        entry={deleteTarget}
        saving={saving}
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          setDeleteOpen(false);
          setDeleteTarget(null);
        }}
      />
    </Box>
  );
}

export default DetailedTableTab;
