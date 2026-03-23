// packages/app/src/components/AppTracker/SignoffPanel.tsx
//
// Shared slide-out drawer shown when:
//   - A heatmap cell is clicked (Tab 1)
//   - A table row is expanded (Tab 2)
//
// Shows the full sign-off chain for one app+env+version entry.
// Supports: add assignee, approve, reject, edit remarks, delete signoff.
// Auto-status recalculates on the backend after every mutation.

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  makeStyles,
  Drawer,
  Box,
  Typography,
  IconButton,
  Divider,
  Chip,
  Button,
  CircularProgress,
  TextField,
  MenuItem,
  Tooltip,
  Collapse,
} from '@material-ui/core';
import CloseIcon from '@material-ui/icons/Close';
import CheckCircleIcon from '@material-ui/icons/CheckCircle';
import CancelIcon from '@material-ui/icons/Cancel';
import AddIcon from '@material-ui/icons/Add';
import DeleteIcon from '@material-ui/icons/Delete';
import EditIcon from '@material-ui/icons/Edit';
import SaveIcon from '@material-ui/icons/Save';
import ExpandMoreIcon from '@material-ui/icons/ExpandMore';
import ExpandLessIcon from '@material-ui/icons/ExpandLess';
import { Alert } from '@material-ui/lab';
import Autocomplete from '@material-ui/lab/Autocomplete';

import {
  AppTrackerRole,
  AppTrackerRoleEnvConfig,
  AppTrackerSignoff,
  AppTrackerRoleWithChildren,
  SignoffsByRole,
  VALID_STATUSES,
  STATUS_COLOURS,
  SIGNOFF_STATUS_COLOURS,
  buildRoleTree,
  groupSignoffsByRole,
  Env,
  EntryStatus,
} from './types';
import { useSignoffs, useCatalogUsers } from './hooks/useSignoffs';

// ── Styles ────────────────────────────────────────────────────────────────────

const DRAWER_WIDTH = 680;

const useStyles = makeStyles(theme => ({
  drawer: {
    width: DRAWER_WIDTH,
    flexShrink: 0,
  },
  drawerPaper: {
    width: DRAWER_WIDTH,
  },
  header: {
    padding: theme.spacing(2, 3),
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[900]
      : theme.palette.grey[50],
    borderBottom: `1px solid ${theme.palette.divider}`,
  },
  headerTop: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headerMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    flexWrap: 'wrap',
    marginTop: theme.spacing(1),
  },
  metaChip: {
    height: 22,
    fontSize: '0.72rem',
    fontWeight: 600,
  },
  statusOverride: {
    marginTop: theme.spacing(1.5),
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
  },
  body: {
    flex: 1,
    overflowY: 'auto',
    padding: theme.spacing(2, 3),
  },
  // ── Role section ────────────────────────────────────────────────────────────
  roleSection: {
    marginBottom: theme.spacing(1),
  },
  parentRoleHeader: {
    display: 'flex',
    alignItems: 'center',
    padding: theme.spacing(1, 1.5),
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[800]
      : theme.palette.grey[100],
    borderRadius: theme.shape.borderRadius,
    marginBottom: theme.spacing(0.5),
    cursor: 'pointer',
    userSelect: 'none',
  },
  parentRoleName: {
    fontWeight: 700,
    fontSize: '0.85rem',
    flex: 1,
  },
  parentRoleStatus: {
    marginLeft: 'auto',
    marginRight: theme.spacing(1),
  },
  leafRoleRow: {
    display: 'flex',
    flexDirection: 'column',
    padding: theme.spacing(1, 1.5),
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    marginBottom: theme.spacing(0.75),
  },
  leafRoleHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing(0.5),
  },
  roleName: {
    fontWeight: 600,
    fontSize: '0.82rem',
  },
  roleRequired: {
    fontSize: '0.68rem',
    color: theme.palette.text.secondary,
    marginLeft: theme.spacing(1),
  },
  // ── Assignee rows ────────────────────────────────────────────────────────────
  assigneeRow: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    padding: theme.spacing(0.5, 0),
    borderTop: `1px solid ${theme.palette.divider}`,
  },
  assigneeName: {
    flex: 1,
    fontSize: '0.82rem',
    fontWeight: 500,
  },
  assigneeEmail: {
    fontSize: '0.72rem',
    color: theme.palette.text.secondary,
  },
  signoffDate: {
    fontSize: '0.7rem',
    color: theme.palette.text.secondary,
    whiteSpace: 'nowrap',
  },
  statusBadge: {
    height: 22,
    fontSize: '0.68rem',
    fontWeight: 700,
    color: '#fff',
    minWidth: 72,
  },
  naChip: {
    height: 22,
    fontSize: '0.68rem',
    fontWeight: 600,
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[700]
      : theme.palette.grey[200],
    color: theme.palette.text.secondary,
  },
  remarksText: {
    fontSize: '0.72rem',
    color: theme.palette.text.secondary,
    fontStyle: 'italic',
  },
  // ── Add assignee form ────────────────────────────────────────────────────────
  addAssigneeForm: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1),
    marginTop: theme.spacing(0.75),
    padding: theme.spacing(1),
    backgroundColor: theme.palette.type === 'dark'
      ? 'rgba(255,255,255,0.03)'
      : 'rgba(0,0,0,0.02)',
    borderRadius: theme.shape.borderRadius,
    border: `1px dashed ${theme.palette.divider}`,
  },
  // ── Edit remarks form ────────────────────────────────────────────────────────
  editRemarksForm: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    marginTop: theme.spacing(0.5),
    padding: theme.spacing(0.5, 0),
  },
  footer: {
    padding: theme.spacing(2, 3),
    borderTop: `1px solid ${theme.palette.divider}`,
    display: 'flex',
    justifyContent: 'flex-end',
  },
}));

// ── Signoff status badge ──────────────────────────────────────────────────────

function SignoffBadge({ status }: { status: string }) {
  const classes = useStyles();
  const colour = SIGNOFF_STATUS_COLOURS[status] ?? '#9E9E9E';
  return (
    <Chip
      label={status}
      size="small"
      className={classes.statusBadge}
      style={{ backgroundColor: colour }}
    />
  );
}

// ── Assignee search autocomplete ──────────────────────────────────────────────

interface AssigneePickerProps {
  value: string;
  onChange: (value: string, email?: string) => void;
  roleId?: number;
  label?: string;
}

function AssigneePicker({
  value,
  onChange,
  roleId,
  label = 'Search user',
}: AssigneePickerProps) {
  const [search, setSearch] = useState('');
  const { users, loading } = useCatalogUsers(search, roleId);

  return (
    <Autocomplete
      freeSolo
      size="small"
      options={users}
      getOptionLabel={u => (typeof u === 'string' ? u : u.displayName || u.name)}
      inputValue={value}
      onInputChange={(_e, val) => {
        setSearch(val);
        onChange(val);
      }}
      onChange={(_e, val) => {
        if (val && typeof val !== 'string') {
          onChange(val.displayName || val.name, val.email);
        }
      }}
      loading={loading}
      noOptionsText={
        roleId
          ? 'No users found in this role\'s Keycloak group'
          : 'No users found — type to search or enter a name'
      }
      renderOption={(option: any) => (
        <Box>
          <Typography style={{ fontSize: '0.85rem', fontWeight: 600 }}>
            {option.displayName || option.name}
          </Typography>
          {option.email && (
            <Typography style={{ fontSize: '0.72rem', color: '#9E9E9E' }}>
              {option.email}
            </Typography>
          )}
        </Box>
      )}
      renderInput={params => (
        <TextField
          {...params}
          label={label}
          variant="outlined"
          size="small"
          style={{ minWidth: 220 }}
          InputProps={{
            ...params.InputProps,
            endAdornment: (
              <>
                {loading && <CircularProgress size={16} />}
                {params.InputProps.endAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}

// ── Add assignee inline form ──────────────────────────────────────────────────

interface AddAssigneeFormProps {
  roleId: number;
  onAdd: (roleId: number, name: string, email?: string) => Promise<void>;
  onCancel: () => void;
}

function AddAssigneeForm({ roleId, onAdd, onCancel }: AddAssigneeFormProps) {
  const classes = useStyles();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleAdd = async () => {
    if (!name.trim()) {
      setError('Assignee name is required');
      return;
    }
    try {
      setSaving(true);
      setError('');
      await onAdd(roleId, name.trim(), email.trim() || undefined);
      onCancel();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add assignee');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box className={classes.addAssigneeForm}>
      <AssigneePicker
        value={name}
        roleId={roleId}
        onChange={(val, em) => {
          setName(val);
          if (em) setEmail(em);
        }}
        label="Search user *"
      />
      {error && (
        <Typography style={{ fontSize: '0.72rem', color: '#C62828' }}>
          {error}
        </Typography>
      )}
      <Button
        size="small"
        variant="contained"
        color="primary"
        onClick={handleAdd}
        disabled={saving || !name.trim()}
        startIcon={saving ? <CircularProgress size={12} /> : <SaveIcon />}
      >
        Add
      </Button>
      <Button size="small" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
    </Box>
  );
}

// ── Single assignee row ───────────────────────────────────────────────────────

interface AssigneeRowProps {
  signoff: AppTrackerSignoff;
  isRequired: boolean;
  onApprove: (id: number) => Promise<void>;
  onReject: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onSaveRemarks: (id: number, remarks: string) => Promise<void>;
}

function AssigneeRow({
  signoff,
  isRequired,
  onApprove,
  onReject,
  onDelete,
  onSaveRemarks,
}: AssigneeRowProps) {
  const classes = useStyles();
  const [editingRemarks, setEditingRemarks] = useState(false);
  const [remarks, setRemarks] = useState(signoff.remarks ?? '');
  const [saving, setSaving] = useState(false);

  const handleSaveRemarks = async () => {
    try {
      setSaving(true);
      await onSaveRemarks(signoff.id, remarks);
      setEditingRemarks(false);
    } finally {
      setSaving(false);
    }
  };

  const formattedDate = signoff.signoff_date
    ? new Date(signoff.signoff_date).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

  return (
    <Box className={classes.assigneeRow}>
      {/* Name + email */}
      <Box flex={1} minWidth={0}>
        <Typography className={classes.assigneeName} noWrap>
          {signoff.assignee_name}
        </Typography>
        {signoff.assignee_email && (
          <Typography className={classes.assigneeEmail} noWrap>
            {signoff.assignee_email}
          </Typography>
        )}
      </Box>

      {/* Date */}
      <Typography className={classes.signoffDate}>{formattedDate}</Typography>

      {/* Status badge */}
      <SignoffBadge status={signoff.status} />

      {/* Action buttons */}
      {signoff.status === 'Pending' && isRequired && (
        <>
          <Tooltip title="Approve" arrow>
            <IconButton
              size="small"
              style={{ color: SIGNOFF_STATUS_COLOURS['Approved'] }}
              onClick={() => onApprove(signoff.id)}
            >
              <CheckCircleIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Reject" arrow>
            <IconButton
              size="small"
              style={{ color: SIGNOFF_STATUS_COLOURS['Rejected'] }}
              onClick={() => onReject(signoff.id)}
            >
              <CancelIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </>
      )}

      {/* Edit remarks */}
      <Tooltip title="Edit remarks" arrow>
        <IconButton
          size="small"
          onClick={() => setEditingRemarks(e => !e)}
        >
          <EditIcon fontSize="small" />
        </IconButton>
      </Tooltip>

      {/* Delete */}
      <Tooltip title="Remove assignee" arrow>
        <IconButton
          size="small"
          onClick={() => onDelete(signoff.id)}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>

      {/* Remarks edit inline */}
      {editingRemarks && (
        <Box className={classes.editRemarksForm} width="100%">
          <TextField
            size="small"
            variant="outlined"
            label="Remarks"
            value={remarks}
            onChange={e => setRemarks(e.target.value)}
            fullWidth
            multiline
            rows={2}
          />
          <IconButton
            size="small"
            color="primary"
            onClick={handleSaveRemarks}
            disabled={saving}
          >
            {saving ? <CircularProgress size={16} /> : <SaveIcon />}
          </IconButton>
          <IconButton size="small" onClick={() => setEditingRemarks(false)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      )}

      {/* Show remarks if set and not editing */}
      {!editingRemarks && signoff.remarks && (
        <Typography className={classes.remarksText} style={{ width: '100%' }}>
          "{signoff.remarks}"
        </Typography>
      )}
    </Box>
  );
}

// ── Leaf role block ───────────────────────────────────────────────────────────

interface LeafRoleBlockProps {
  role: AppTrackerRoleWithChildren;
  signoffs: AppTrackerSignoff[];
  isRequired: boolean;
  isIndented: boolean;
  onApprove: (id: number) => Promise<void>;
  onReject: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onSaveRemarks: (id: number, remarks: string) => Promise<void>;
  onAddAssignee: (roleId: number, name: string, email?: string) => Promise<void>;
}

function LeafRoleBlock({
  role,
  signoffs,
  isRequired,
  isIndented,
  onApprove,
  onReject,
  onDelete,
  onSaveRemarks,
  onAddAssignee,
}: LeafRoleBlockProps) {
  const classes = useStyles();
  const [showAddForm, setShowAddForm] = useState(false);

  // Derive leaf role status
  const leafStatus = useMemo(() => {
    if (!isRequired) return 'N/A';
    if (signoffs.length === 0) return 'Not Started';
    if (signoffs.every(s => s.status === 'Approved')) return 'Approved';
    if (signoffs.some(s => s.status === 'Rejected')) return 'Rejected';
    return 'In Progress';
  }, [signoffs, isRequired]);

  return (
    <Box
      className={classes.leafRoleRow}
      style={{ marginLeft: isIndented ? 24 : 0 }}
    >
      {/* Role header */}
      <Box className={classes.leafRoleHeader}>
        <Typography className={classes.roleName}>
          {role.role_name}
          <span className={classes.roleRequired}>
            {isRequired ? '(required)' : '(N/A in this env)'}
          </span>
        </Typography>
        {!isRequired ? (
          <Chip label="N/A" size="small" className={classes.naChip} />
        ) : (
          <SignoffBadge status={leafStatus} />
        )}
      </Box>

      {/* Assignee rows */}
      {isRequired && signoffs.map(s => (
        <AssigneeRow
          key={s.id}
          signoff={s}
          isRequired={isRequired}
          onApprove={onApprove}
          onReject={onReject}
          onDelete={onDelete}
          onSaveRemarks={onSaveRemarks}
        />
      ))}

      {/* Add assignee */}
      {isRequired && (
        <>
          {showAddForm ? (
            <AddAssigneeForm
              roleId={role.id}
              onAdd={onAddAssignee}
              onCancel={() => setShowAddForm(false)}
            />
          ) : (
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() => setShowAddForm(true)}
              style={{ marginTop: 4, fontSize: '0.72rem' }}
            >
              Add Assignee
            </Button>
          )}
        </>
      )}
    </Box>
  );
}

// ── Parent role block (Security / Platform Team) ──────────────────────────────

interface ParentRoleBlockProps {
  role: AppTrackerRoleWithChildren;
  signoffsByRole: SignoffsByRole;
  envConfig: AppTrackerRoleEnvConfig[];
  env: Env;
  onApprove: (id: number) => Promise<void>;
  onReject: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onSaveRemarks: (id: number, remarks: string) => Promise<void>;
  onAddAssignee: (roleId: number, name: string, email?: string) => Promise<void>;
}

function ParentRoleBlock({
  role,
  signoffsByRole,
  envConfig,
  env,
  onApprove,
  onReject,
  onDelete,
  onSaveRemarks,
  onAddAssignee,
}: ParentRoleBlockProps) {
  const classes = useStyles();
  const [expanded, setExpanded] = useState(true);

  // Build config map for this env
  const configMap = useMemo(() => {
    const m = new Map<number, boolean>();
    for (const cfg of envConfig) {
      if (cfg.env === env) m.set(cfg.role_id, cfg.required);
    }
    return m;
  }, [envConfig, env]);

  // Derive parent status from required children
  const parentStatus = useMemo(() => {
    const requiredChildren = role.children.filter(
      c => configMap.get(c.id) !== false,
    );
    if (requiredChildren.length === 0) return 'N/A';

    const childStatuses = requiredChildren.map(c => {
      const childSignoffs = signoffsByRole[c.id] ?? [];
      if (childSignoffs.length === 0) return 'Not Started';
      if (childSignoffs.every(s => s.status === 'Approved')) return 'Approved';
      if (childSignoffs.some(s => s.status === 'Rejected')) return 'Rejected';
      return 'In Progress';
    });

    if (childStatuses.every(s => s === 'Approved')) return 'Approved';
    if (childStatuses.some(s => s === 'Rejected')) return 'Rejected';
    if (childStatuses.every(s => s === 'Not Started')) return 'Not Started';
    return 'In Progress';
  }, [role.children, signoffsByRole, configMap]);

  return (
    <Box className={classes.roleSection}>
      {/* Parent header — clickable to expand/collapse */}
      <Box
        className={classes.parentRoleHeader}
        onClick={() => setExpanded(e => !e)}
      >
        <Typography className={classes.parentRoleName}>
          {role.role_name}
        </Typography>
        <Box className={classes.parentRoleStatus}>
          <SignoffBadge status={parentStatus} />
        </Box>
        {expanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
      </Box>

      {/* Child roles */}
      <Collapse in={expanded}>
        <Box pl={1}>
          {role.children.map(child => {
            const isRequired = configMap.get(child.id) !== false;
            return (
              <LeafRoleBlock
                key={child.id}
                role={child}
                signoffs={signoffsByRole[child.id] ?? []}
                isRequired={isRequired}
                isIndented
                onApprove={onApprove}
                onReject={onReject}
                onDelete={onDelete}
                onSaveRemarks={onSaveRemarks}
                onAddAssignee={onAddAssignee}
              />
            );
          })}
        </Box>
      </Collapse>
    </Box>
  );
}

// ── Main SignoffPanel ─────────────────────────────────────────────────────────

interface SignoffPanelProps {
  open: boolean;
  onClose: () => void;
  app: string;
  env: Env;
  releaseVersion: string;
  roles: AppTrackerRole[];
  envConfig: AppTrackerRoleEnvConfig[];
  // Optional — if entryId is known directly (from DetailedTableTab)
  entryId?: number;
}

export function SignoffPanel({
  open,
  onClose,
  app,
  env,
  releaseVersion,
  roles,
  envConfig,
  entryId: propEntryId,
}: SignoffPanelProps) {
  const classes = useStyles();

  const [entryId, setEntryId] = useState<number | null>(propEntryId ?? null);
  const [entryData, setEntryData] = useState<{
    auto_status: string;
    manual_status: string | null;
    priority: string;
    target_date: string | null;
  } | null>(null);
  const [manualStatusEdit, setManualStatusEdit] = useState(false);
  const [manualStatus, setManualStatus] = useState<string>('');
  const [savingManual, setSavingManual] = useState(false);
  const [panelError, setPanelError] = useState('');

  // ── Resolve entryId from app+env+version if not provided directly ──────────
  useEffect(() => {
    if (!open) return;
    if (propEntryId) {
      setEntryId(propEntryId);
      return;
    }

    const resolve = async () => {
      try {
        const baseUrl = '/api/app-tracker';
        const params = new URLSearchParams({ app, env, release_version: releaseVersion });
        const res = await fetch(`${baseUrl}/entries?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        const entry = data.entries?.[0];
        if (entry) {
          setEntryId(entry.id);
          setEntryData({
            auto_status: entry.auto_status,
            manual_status: entry.manual_status,
            priority: entry.priority,
            target_date: entry.target_date,
          });
          setManualStatus(entry.manual_status ?? '');
        }
      } catch {
        setPanelError('Failed to load entry details');
      }
    };

    resolve();
  }, [open, app, env, releaseVersion, propEntryId]);

  // ── Load signoffs ──────────────────────────────────────────────────────────
  const {
    signoffs,
    loading: signoffsLoading,
    error: signoffsError,
    addSignoff,
    updateSignoff,
    deleteSignoff,
    refresh: refreshSignoffs,
  } = useSignoffs(entryId);

  // ── Role tree + signoffs map ───────────────────────────────────────────────
  const roleTree = useMemo(() => buildRoleTree(roles), [roles]);
  const signoffsByRole = useMemo(
    () => groupSignoffsByRole(signoffs),
    [signoffs],
  );

  // ── Config map for this env ────────────────────────────────────────────────
  const configMap = useMemo(() => {
    const m = new Map<number, boolean>();
    for (const cfg of envConfig) {
      if (cfg.env === env) m.set(cfg.role_id, cfg.required);
    }
    return m;
  }, [envConfig, env]);

  // ── Mutations ──────────────────────────────────────────────────────────────
  const handleApprove = useCallback(
    async (signoffId: number) => {
      await updateSignoff(signoffId, { status: 'Approved' });
    },
    [updateSignoff],
  );

  const handleReject = useCallback(
    async (signoffId: number) => {
      await updateSignoff(signoffId, { status: 'Rejected' });
    },
    [updateSignoff],
  );

  const handleDelete = useCallback(
    async (signoffId: number) => {
      await deleteSignoff(signoffId);
    },
    [deleteSignoff],
  );

  const handleSaveRemarks = useCallback(
    async (signoffId: number, remarks: string) => {
      await updateSignoff(signoffId, { remarks });
    },
    [updateSignoff],
  );

  const handleAddAssignee = useCallback(
    async (roleId: number, name: string, email?: string) => {
      await addSignoff({ roleId, assigneeName: name, assigneeEmail: email });
    },
    [addSignoff],
  );

  // ── Save manual status override ────────────────────────────────────────────
  const handleSaveManualStatus = useCallback(async () => {
    if (!entryId) return;
    try {
      setSavingManual(true);
      const res = await fetch(`/api/app-tracker/entries/${entryId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manualStatus: manualStatus || null,
        }),
      });
      if (!res.ok) throw new Error('Failed to save manual status');
      const data = await res.json();
      setEntryData(prev =>
        prev ? { ...prev, manual_status: data.entry.manual_status } : prev,
      );
      setManualStatusEdit(false);
    } catch (err: unknown) {
      setPanelError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingManual(false);
    }
  }, [entryId, manualStatus]);

  // ── Compute overall display_status ────────────────────────────────────────
  const displayStatus = entryData?.manual_status || entryData?.auto_status || '—';
  const displayColour = STATUS_COLOURS[displayStatus] ?? '#9E9E9E';

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      className={classes.drawer}
      classes={{ paper: classes.drawerPaper }}
    >
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <Box className={classes.header}>
        <Box className={classes.headerTop}>
          <Box>
            <Typography variant="h6" style={{ fontWeight: 700 }}>
              {app}
            </Typography>
          </Box>
          <IconButton size="small" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Box>

        {/* Meta chips */}
        <Box className={classes.headerMeta}>
          <Chip
            label={env.toUpperCase()}
            size="small"
            className={classes.metaChip}
            style={{ backgroundColor: '#1565C0', color: '#fff' }}
          />
          <Chip
            label={releaseVersion}
            size="small"
            className={classes.metaChip}
            variant="outlined"
          />
          {entryData?.priority && (
            <Chip
              label={entryData.priority}
              size="small"
              className={classes.metaChip}
              style={{
                backgroundColor:
                  entryData.priority === 'Critical'
                    ? '#C62828'
                    : entryData.priority === 'High'
                    ? '#E65100'
                    : entryData.priority === 'Medium'
                    ? '#1976D2'
                    : '#388E3C',
                color: '#fff',
              }}
            />
          )}
          {entryData?.target_date && (
            <Typography variant="caption" color="textSecondary">
              Target:{' '}
              {new Date(entryData.target_date).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </Typography>
          )}
        </Box>

        {/* Status row */}
        <Box className={classes.statusOverride}>
          <Typography variant="caption" style={{ fontWeight: 600 }}>
            Auto Status:
          </Typography>
          <Chip
            label={entryData?.auto_status ?? '—'}
            size="small"
            className={classes.metaChip}
            style={{
              backgroundColor: STATUS_COLOURS[entryData?.auto_status ?? ''] ?? '#9E9E9E',
              color: '#fff',
            }}
          />

          <Divider orientation="vertical" flexItem style={{ mx: 1 }} />

          <Typography variant="caption" style={{ fontWeight: 600 }}>
            Display:
          </Typography>
          <Chip
            label={displayStatus}
            size="small"
            className={classes.metaChip}
            style={{ backgroundColor: displayColour, color: '#fff' }}
          />

          {/* Manual override toggle */}
          {!manualStatusEdit ? (
            <Tooltip title="Override status manually" arrow>
              <Button
                size="small"
                variant="outlined"
                startIcon={<EditIcon style={{ fontSize: 13 }} />}
                style={{ fontSize: '0.7rem', height: 24, marginLeft: 'auto' }}
                onClick={() => setManualStatusEdit(true)}
              >
                Override
              </Button>
            </Tooltip>
          ) : (
            <Box display="flex" alignItems="center" gap={1} ml="auto">
              <TextField
                select
                size="small"
                value={manualStatus}
                onChange={e => setManualStatus(e.target.value)}
                variant="outlined"
                style={{ minWidth: 140 }}
                label="Manual status"
              >
                <MenuItem value="">— Clear override —</MenuItem>
                {VALID_STATUSES.map(s => (
                  <MenuItem key={s} value={s}>{s}</MenuItem>
                ))}
              </TextField>
              <IconButton
                size="small"
                color="primary"
                onClick={handleSaveManualStatus}
                disabled={savingManual}
              >
                {savingManual ? <CircularProgress size={16} /> : <SaveIcon />}
              </IconButton>
              <IconButton
                size="small"
                onClick={() => setManualStatusEdit(false)}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
          )}
        </Box>
      </Box>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      <Box className={classes.body}>
        {panelError && (
          <Alert severity="error" style={{ marginBottom: 12 }}>
            {panelError}
          </Alert>
        )}

        {signoffsError && (
          <Alert severity="error" style={{ marginBottom: 12 }}>
            Failed to load sign-offs: {signoffsError.message}
          </Alert>
        )}

        {signoffsLoading ? (
          <Box display="flex" justifyContent="center" py={4}>
            <CircularProgress size={32} />
          </Box>
        ) : (
          <Box>
            {roleTree.map(role => {
              if (role.isParent) {
                // Security / Platform Team — parent with children
                return (
                  <ParentRoleBlock
                    key={role.id}
                    role={role}
                    signoffsByRole={signoffsByRole}
                    envConfig={envConfig}
                    env={env}
                    onApprove={handleApprove}
                    onReject={handleReject}
                    onDelete={handleDelete}
                    onSaveRemarks={handleSaveRemarks}
                    onAddAssignee={handleAddAssignee}
                  />
                );
              }

              // Standalone roles — Product Team, App Arch, etc.
              const isRequired = configMap.get(role.id) !== false;
              return (
                <LeafRoleBlock
                  key={role.id}
                  role={role}
                  signoffs={signoffsByRole[role.id] ?? []}
                  isRequired={isRequired}
                  isIndented={false}
                  onApprove={handleApprove}
                  onReject={handleReject}
                  onDelete={handleDelete}
                  onSaveRemarks={handleSaveRemarks}
                  onAddAssignee={handleAddAssignee}
                />
              );
            })}
          </Box>
        )}
      </Box>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <Box className={classes.footer}>
        <Button variant="outlined" onClick={onClose}>
          Close
        </Button>
      </Box>
    </Drawer>
  );
}

export default SignoffPanel;
