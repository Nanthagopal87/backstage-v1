// packages/app/src/components/AppTracker/ConfigureRolesTab.tsx
//
// Tab 4 — Configure Roles (Platform Team only)
//
// Section 1: Role List
//   — shows role tree (parent → children) with add/edit/delete
//   — supports global and app-family-group scoped roles
//
// Section 2: Env Requirement Matrix
//   — checkbox grid: role × env → required toggle
//   — parent roles show as derived (no checkbox)
//   — Save triggers recalculation of all affected entries

import React, { useState, useMemo, useCallback } from 'react';
import {
  makeStyles,
  Box,
  Typography,
  Button,
  IconButton,
  Tooltip,
  Paper,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Chip,
  Checkbox,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Divider,
  CircularProgress,
  Collapse,
} from '@material-ui/core';
import AddIcon from '@material-ui/icons/Add';
import EditIcon from '@material-ui/icons/Edit';
import DeleteIcon from '@material-ui/icons/Delete';
import SaveIcon from '@material-ui/icons/Save';
import ExpandMoreIcon from '@material-ui/icons/ExpandMore';
import ExpandLessIcon from '@material-ui/icons/ExpandLess';
import InfoOutlinedIcon from '@material-ui/icons/InfoOutlined';
import { Alert } from '@material-ui/lab';

import {
  ENVS,
  ROLE_SCOPES,
  AppTrackerRole,
  AppTrackerRoleEnvConfig,
  AppTrackerRoleWithChildren,
  RoleEnvMatrix,
  Env,
  buildRoleTree,
  buildRoleEnvMatrix,
} from './types';
import { useRoleMutations } from './hooks/useRoles';

// ── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(theme => ({
  root: { width: '100%' },
  sectionTitle: {
    fontWeight: 700,
    fontSize: '1rem',
    marginBottom: theme.spacing(1.5),
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  },
  sectionDesc: {
    fontSize: '0.82rem',
    color: theme.palette.text.secondary,
    marginBottom: theme.spacing(2),
  },
  divider: {
    margin: theme.spacing(4, 0),
  },

  // ── Role list table ──────────────────────────────────────────────────────────
  roleTableWrapper: {
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    marginBottom: theme.spacing(2),
  },
  roleTableHead: {
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[800]
      : theme.palette.grey[100],
  },
  roleHeadCell: {
    fontWeight: 700,
    fontSize: '0.78rem',
    padding: theme.spacing(1, 1.5),
  },
  roleRow: {
    '&:hover': {
      backgroundColor: theme.palette.type === 'dark'
        ? 'rgba(255,255,255,0.03)'
        : 'rgba(0,0,0,0.02)',
    },
  },
  roleCell: {
    fontSize: '0.82rem',
    padding: theme.spacing(0.75, 1.5),
  },
  parentRoleRow: {
    backgroundColor: theme.palette.type === 'dark'
      ? 'rgba(255,255,255,0.04)'
      : 'rgba(25,118,210,0.04)',
  },
  childRoleRow: {
    paddingLeft: theme.spacing(4),
  },
  roleName: {
    fontWeight: 600,
    fontSize: '0.85rem',
  },
  childRoleName: {
    fontWeight: 500,
    fontSize: '0.82rem',
    paddingLeft: theme.spacing(3),
    '&::before': {
      content: '"└ "',
      color: theme.palette.text.disabled,
    },
  },
  parentBadge: {
    height: 18,
    fontSize: '0.62rem',
    fontWeight: 700,
    backgroundColor: '#1565C0',
    color: '#fff',
    marginLeft: theme.spacing(1),
  },
  derivedNote: {
    fontSize: '0.7rem',
    color: theme.palette.text.disabled,
    fontStyle: 'italic',
  },
  scopeChip: {
    height: 18,
    fontSize: '0.62rem',
    fontWeight: 600,
  },

  // ── Matrix table ─────────────────────────────────────────────────────────────
  matrixWrapper: {
    overflowX: 'auto',
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
  },
  matrixTable: {
    borderCollapse: 'collapse',
    width: '100%',
    minWidth: 600,
  },
  matrixHead: {
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[800]
      : theme.palette.grey[100],
  },
  matrixHeadCell: {
    padding: theme.spacing(1.25, 2),
    fontWeight: 700,
    fontSize: '0.78rem',
    borderBottom: `2px solid ${theme.palette.divider}`,
    borderRight: `1px solid ${theme.palette.divider}`,
    textAlign: 'center',
    '&:first-child': { textAlign: 'left', minWidth: 220 },
    '&:last-child': { borderRight: 'none' },
  },
  matrixRoleCell: {
    padding: theme.spacing(0.75, 1.5),
    borderBottom: `1px solid ${theme.palette.divider}`,
    borderRight: `1px solid ${theme.palette.divider}`,
    fontSize: '0.82rem',
    fontWeight: 500,
  },
  matrixParentCell: {
    fontWeight: 700,
    fontSize: '0.85rem',
    backgroundColor: theme.palette.type === 'dark'
      ? 'rgba(255,255,255,0.04)'
      : 'rgba(25,118,210,0.04)',
  },
  matrixChildCell: {
    paddingLeft: theme.spacing(4),
    fontWeight: 400,
  },
  matrixCheckCell: {
    padding: theme.spacing(0.5, 1),
    textAlign: 'center',
    borderBottom: `1px solid ${theme.palette.divider}`,
    borderRight: `1px solid ${theme.palette.divider}`,
    width: 80,
    '&:last-child': { borderRight: 'none' },
  },
  derivedCell: {
    textAlign: 'center',
    color: theme.palette.text.disabled,
    fontSize: '0.7rem',
    fontStyle: 'italic',
    padding: theme.spacing(0.5, 1),
    borderBottom: `1px solid ${theme.palette.divider}`,
    borderRight: `1px solid ${theme.palette.divider}`,
    width: 80,
    '&:last-child': { borderRight: 'none' },
  },
  matrixActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: theme.spacing(2),
    marginTop: theme.spacing(2),
  },
  unsavedNote: {
    fontSize: '0.78rem',
    color: theme.palette.warning.main,
    fontWeight: 600,
  },

  // ── Modal ────────────────────────────────────────────────────────────────────
  formField: {
    marginBottom: theme.spacing(2),
  },
  modalTitle: { fontWeight: 700 },
}));

// ── Role form modal (Add / Edit) ──────────────────────────────────────────────

interface RoleFormValues {
  roleName: string;
  parentRoleId: number | '';
  scope: string;
  scopeValue: string;
  keycloakGroup: string;
  sortOrder: number;
}

const EMPTY_ROLE_FORM: RoleFormValues = {
  roleName: '',
  parentRoleId: '',
  scope: 'global',
  scopeValue: '',
  keycloakGroup: '',
  sortOrder: 0,
};

interface RoleModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  initial: RoleFormValues;
  roles: AppTrackerRole[];
  saving: boolean;
  error: string | null;
  onSave: (values: RoleFormValues) => void;
  onClose: () => void;
}

function RoleModal({
  open,
  mode,
  initial,
  roles,
  saving,
  error,
  onSave,
  onClose,
}: RoleModalProps) {
  const classes = useStyles();
  const [form, setForm] = useState<RoleFormValues>(initial);

  React.useEffect(() => {
    setForm(initial);
  }, [initial, open]);

  const set = (field: keyof RoleFormValues, value: string | number) =>
    setForm(f => ({ ...f, [field]: value }));

  const isValid = form.roleName.trim().length > 0;

  // Only top-level roles can be parents to avoid circular refs
  const parentOptions = roles.filter(r => r.parent_role_id === null);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Typography className={classes.modalTitle}>
          {mode === 'add' ? 'Add New Role' : 'Edit Role'}
        </Typography>
      </DialogTitle>

      <DialogContent dividers>
        {error && (
          <Alert severity="error" style={{ marginBottom: 12 }}>
            {error}
          </Alert>
        )}

        <TextField
          label="Role Name *"
          value={form.roleName}
          onChange={e => set('roleName', e.target.value)}
          fullWidth
          size="small"
          variant="outlined"
          className={classes.formField}
          placeholder="e.g. QA Lead"
          autoFocus
        />

        <TextField
          label="Parent Role"
          select
          value={form.parentRoleId}
          onChange={e =>
            set('parentRoleId', e.target.value === '' ? '' : Number(e.target.value))
          }
          fullWidth
          size="small"
          variant="outlined"
          className={classes.formField}
          helperText="Leave empty for a top-level / standalone role"
        >
          <MenuItem value="">— None (top-level role) —</MenuItem>
          {parentOptions.map(r => (
            <MenuItem key={r.id} value={r.id}>
              {r.role_name}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          label="Scope"
          select
          value={form.scope}
          onChange={e => set('scope', e.target.value)}
          fullWidth
          size="small"
          variant="outlined"
          className={classes.formField}
        >
          <MenuItem value="global">Global — applies to all apps</MenuItem>
          <MenuItem value="app-family-group">
            App-Family-Group — applies to a specific group only
          </MenuItem>
        </TextField>

        {form.scope === 'app-family-group' && (
          <TextField
            label="Scope Value (App Family Group name)"
            value={form.scopeValue}
            onChange={e => set('scopeValue', e.target.value)}
            fullWidth
            size="small"
            variant="outlined"
            className={classes.formField}
            placeholder="e.g. FinTech-Group"
          />
        )}

        <TextField
          label="Keycloak Approval Group"
          value={form.keycloakGroup}
          onChange={e => set('keycloakGroup', e.target.value)}
          fullWidth
          size="small"
          variant="outlined"
          className={classes.formField}
          placeholder="e.g. dev-fintech-em"
          helperText={
            form.parentRoleId === ''
              ? 'Leave empty for parent roles (status derived from children)'
              : 'Keycloak group whose members can sign off on this role'
          }
        />

        <TextField
          label="Sort Order"
          type="number"
          value={form.sortOrder}
          onChange={e => set('sortOrder', parseInt(e.target.value, 10) || 0)}
          fullWidth
          size="small"
          variant="outlined"
          className={classes.formField}
          helperText="Lower numbers appear first in sign-off panel"
        />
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
          startIcon={saving ? <CircularProgress size={14} /> : <SaveIcon />}
        >
          {mode === 'add' ? 'Add Role' : 'Save Changes'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ── Delete role confirmation ───────────────────────────────────────────────────

interface DeleteRoleDialogProps {
  open: boolean;
  role: AppTrackerRole | null;
  saving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

function DeleteRoleDialog({
  open,
  role,
  saving,
  onConfirm,
  onCancel,
}: DeleteRoleDialogProps) {
  return (
    <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>Delete Role</DialogTitle>
      <DialogContent>
        <Typography>
          Are you sure you want to delete the role{' '}
          <strong>{role?.role_name}</strong>?
        </Typography>
        <Typography
          variant="caption"
          color="error"
          style={{ marginTop: 8, display: 'block' }}
        >
          Any sign-off records referencing this role will also be deleted.
          This cannot be undone.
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

// ── Role list section ─────────────────────────────────────────────────────────

interface RoleListProps {
  roleTree: AppTrackerRoleWithChildren[];
  roles: AppTrackerRole[];
  onAdd: () => void;
  onEdit: (role: AppTrackerRole) => void;
  onDelete: (role: AppTrackerRole) => void;
}

function RoleList({
  roleTree,
  roles,
  onAdd,
  onEdit,
  onDelete,
}: RoleListProps) {
  const classes = useStyles();
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const toggleCollapse = (id: number) =>
    setCollapsed(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const renderRoleRow = (
    role: AppTrackerRoleWithChildren,
    isChild: boolean,
  ) => {
    const isCollapsed = collapsed.has(role.id);
    const hasChildren = role.children.length > 0;

    return (
      <React.Fragment key={role.id}>
        <TableRow
          className={`${classes.roleRow} ${!isChild ? classes.parentRoleRow : ''}`}
        >
          {/* Role name */}
          <TableCell className={classes.roleCell}>
            <Box display="flex" alignItems="center">
              {/* Collapse toggle for parent roles */}
              {hasChildren && (
                <IconButton
                  size="small"
                  onClick={() => toggleCollapse(role.id)}
                  style={{ marginRight: 4 }}
                >
                  {isCollapsed ? (
                    <ExpandMoreIcon fontSize="small" />
                  ) : (
                    <ExpandLessIcon fontSize="small" />
                  )}
                </IconButton>
              )}

              <Typography
                className={isChild ? classes.childRoleName : classes.roleName}
              >
                {role.role_name}
              </Typography>

              {hasChildren && (
                <Chip
                  label="parent"
                  size="small"
                  className={classes.parentBadge}
                />
              )}
            </Box>
          </TableCell>

          {/* Parent */}
          <TableCell className={classes.roleCell}>
            {role.parent_role_id
              ? roles.find(r => r.id === role.parent_role_id)?.role_name ?? '—'
              : '—'}
          </TableCell>

          {/* Keycloak Group */}
          <TableCell className={classes.roleCell}>
            {role.keycloak_group ? (
              <Chip
                label={role.keycloak_group}
                size="small"
                style={{
                  height: 18,
                  fontSize: '0.62rem',
                  fontWeight: 600,
                  backgroundColor: '#E3F2FD',
                  color: '#1565C0',
                  border: '1px solid #90CAF9',
                }}
              />
            ) : (
              <Typography style={{ fontSize: '0.72rem', color: '#9E9E9E', fontStyle: 'italic' }}>
                derived
              </Typography>
            )}
          </TableCell>

          {/* Scope */}
          <TableCell className={classes.roleCell}>
            <Chip
              label={
                role.scope === 'global'
                  ? 'Global'
                  : `Group: ${role.scope_value ?? '?'}`
              }
              size="small"
              className={classes.scopeChip}
              variant={role.scope === 'global' ? 'default' : 'outlined'}
              style={
                role.scope === 'global'
                  ? { backgroundColor: '#388E3C', color: '#fff' }
                  : {}
              }
            />
          </TableCell>

          {/* Sort order */}
          <TableCell className={classes.roleCell} style={{ width: 80 }}>
            {role.sort_order}
          </TableCell>

          {/* Actions */}
          <TableCell className={classes.roleCell} style={{ width: 100 }}>
            <Tooltip title="Edit role" arrow>
              <IconButton size="small" onClick={() => onEdit(role)}>
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Delete role" arrow>
              <IconButton
                size="small"
                onClick={() => onDelete(role)}
                disabled={hasChildren}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            {hasChildren && (
              <Tooltip
                title="Delete children first before deleting a parent role"
                arrow
              >
                <InfoOutlinedIcon
                  fontSize="small"
                  style={{ verticalAlign: 'middle', opacity: 0.4, marginLeft: 2 }}
                />
              </Tooltip>
            )}
          </TableCell>
        </TableRow>

        {/* Children — collapsible */}
        {hasChildren && !isCollapsed && (
          role.children.map(child => renderRoleRow(child, true))
        )}
      </React.Fragment>
    );
  };

  return (
    <Box>
      <Box
        display="flex"
        alignItems="center"
        justifyContent="space-between"
        mb={1}
      >
        <Typography className={useStyles().sectionTitle}>
          Role Definitions
        </Typography>
        <Button
          variant="contained"
          color="primary"
          size="small"
          startIcon={<AddIcon />}
          onClick={onAdd}
        >
          Add Role
        </Button>
      </Box>

      <Typography className={useStyles().sectionDesc}>
        Define stakeholder roles for the sign-off chain. Parent roles (Security,
        Platform Team) derive their status from their child roles — they cannot
        have direct sign-offs.
      </Typography>

      <Paper className={useStyles().roleTableWrapper} elevation={0}>
        <Table size="small">
          <TableHead className={useStyles().roleTableHead}>
            <TableRow>
              {['Role Name', 'Parent', 'Keycloak Group', 'Scope', 'Sort Order', 'Actions'].map(
                h => (
                  <TableCell key={h} className={useStyles().roleHeadCell}>
                    {h}
                  </TableCell>
                ),
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {roleTree.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} style={{ textAlign: 'center', padding: 32 }}>
                  <Typography variant="body2" color="textSecondary">
                    No roles defined. Click "Add Role" to get started.
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              roleTree.map(role => renderRoleRow(role, false))
            )}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  );
}

// ── Env requirement matrix section ────────────────────────────────────────────

interface EnvMatrixProps {
  roleTree: AppTrackerRoleWithChildren[];
  matrix: RoleEnvMatrix;
  onMatrixChange: (matrix: RoleEnvMatrix) => void;
  onSave: () => void;
  saving: boolean;
  hasUnsavedChanges: boolean;
}

function EnvMatrix({
  roleTree,
  matrix,
  onMatrixChange,
  onSave,
  saving,
  hasUnsavedChanges,
}: EnvMatrixProps) {
  const classes = useStyles();

  const handleToggle = useCallback(
    (roleId: number, env: Env) => {
      const updated = {
        ...matrix,
        [roleId]: {
          ...matrix[roleId],
          [env]: !matrix[roleId]?.[env],
        },
      };
      onMatrixChange(updated);
    },
    [matrix, onMatrixChange],
  );

  const renderRoleMatrixRow = (
    role: AppTrackerRoleWithChildren,
    isChild: boolean,
  ) => {
    const isParent = role.children.length > 0;

    return (
      <React.Fragment key={role.id}>
        <tr>
          {/* Role name cell */}
          <td
            className={`${classes.matrixRoleCell} ${
              isParent ? classes.matrixParentCell : ''
            } ${isChild ? classes.matrixChildCell : ''}`}
          >
            {isChild ? `└ ${role.role_name}` : role.role_name}
            {isParent && (
              <Typography className={classes.derivedNote}>
                &nbsp;(derived from children)
              </Typography>
            )}
          </td>

          {/* Env columns */}
          {ENVS.map(env => {
            if (isParent) {
              // Parent roles — show derived indicator, no checkbox
              return (
                <td key={env} className={classes.derivedCell}>
                  —
                </td>
              );
            }

            const checked = matrix[role.id]?.[env] ?? true;
            return (
              <td key={env} className={classes.matrixCheckCell}>
                <Checkbox
                  size="small"
                  checked={checked}
                  onChange={() => handleToggle(role.id, env)}
                  color="primary"
                  inputProps={{
                    'aria-label': `${role.role_name} required in ${env}`,
                  }}
                />
              </td>
            );
          })}
        </tr>

        {/* Children */}
        {isParent &&
          role.children.map(child => renderRoleMatrixRow(child, true))}
      </React.Fragment>
    );
  };

  return (
    <Box>
      <Typography className={useStyles().sectionTitle}>
        Env Requirement Matrix
      </Typography>
      <Typography className={useStyles().sectionDesc}>
        Toggle which roles are required in each environment. Unchecked roles
        show as <strong>N/A</strong> in the sign-off panel and are excluded
        from auto-status calculation. Changes take effect immediately after
        saving and will recalculate auto-status for all affected entries.
      </Typography>

      <Box className={classes.matrixWrapper}>
        <table className={classes.matrixTable}>
          <thead className={classes.matrixHead}>
            <tr>
              <th className={classes.matrixHeadCell} style={{ textAlign: 'left' }}>
                Role
              </th>
              {ENVS.map(env => (
                <th key={env} className={classes.matrixHeadCell}>
                  {env.toUpperCase()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roleTree.map(role => renderRoleMatrixRow(role, false))}
          </tbody>
        </table>
      </Box>

      {/* Save bar */}
      <Box className={classes.matrixActions}>
        {hasUnsavedChanges && (
          <Typography className={classes.unsavedNote}>
            ⚠ Unsaved changes
          </Typography>
        )}
        <Tooltip
          title="Saves the matrix and recalculates auto-status for all entries in affected envs"
          arrow
        >
          <span>
            <Button
              variant="contained"
              color="primary"
              startIcon={
                saving ? <CircularProgress size={14} /> : <SaveIcon />
              }
              onClick={onSave}
              disabled={saving || !hasUnsavedChanges}
            >
              Save Matrix
            </Button>
          </span>
        </Tooltip>
      </Box>
    </Box>
  );
}

// ── Main ConfigureRolesTab ────────────────────────────────────────────────────

interface ConfigureRolesTabProps {
  roles: AppTrackerRole[];
  envConfig: AppTrackerRoleEnvConfig[];
  onRolesChanged: () => void;
}

export function ConfigureRolesTab({
  roles,
  envConfig,
  onRolesChanged,
}: ConfigureRolesTabProps) {
  const classes = useStyles();

  // ── Role tree ─────────────────────────────────────────────────────────────
  const roleTree = useMemo(() => buildRoleTree(roles), [roles]);

  // ── Matrix state ──────────────────────────────────────────────────────────
  const [matrix, setMatrix] = useState<RoleEnvMatrix>(() =>
    buildRoleEnvMatrix(envConfig, roles),
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Rebuild matrix when envConfig or roles change from parent
  React.useEffect(() => {
    setMatrix(buildRoleEnvMatrix(envConfig, roles));
    setHasUnsavedChanges(false);
  }, [envConfig, roles]);

  const handleMatrixChange = useCallback((updated: RoleEnvMatrix) => {
    setMatrix(updated);
    setHasUnsavedChanges(true);
  }, []);

  // ── Mutations ─────────────────────────────────────────────────────────────
  const { createRole, updateRole, deleteRole, saveEnvConfig, saving, error } =
    useRoleMutations(onRolesChanged);

  // ── Role modal state ──────────────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [modalInitial, setModalInitial] = useState<RoleFormValues>(EMPTY_ROLE_FORM);
  const [editingRoleId, setEditingRoleId] = useState<number | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // ── Delete dialog state ───────────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<AppTrackerRole | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // ── Open add modal ────────────────────────────────────────────────────────
  const handleOpenAdd = useCallback(() => {
    setModalMode('add');
    setModalInitial(EMPTY_ROLE_FORM);
    setEditingRoleId(null);
    setModalError(null);
    setModalOpen(true);
  }, []);

  // ── Open edit modal ───────────────────────────────────────────────────────
  const handleOpenEdit = useCallback((role: AppTrackerRole) => {
    setModalMode('edit');
    setEditingRoleId(role.id);
    setModalInitial({
      roleName:      role.role_name,
      parentRoleId:  role.parent_role_id ?? '',
      scope:         role.scope,
      scopeValue:    role.scope_value ?? '',
      keycloakGroup: role.keycloak_group ?? '',
      sortOrder:     role.sort_order,
    });
    setModalError(null);
    setModalOpen(true);
  }, []);

  // ── Save role ─────────────────────────────────────────────────────────────
  const handleSaveRole = useCallback(
    async (values: RoleFormValues) => {
      try {
        setModalError(null);
        const payload = {
          roleName:      values.roleName.trim(),
          parentRoleId:
            values.parentRoleId === '' ? null : Number(values.parentRoleId),
          scope:         values.scope,
          scopeValue:
            values.scope === 'app-family-group'
              ? values.scopeValue.trim() || null
              : null,
          keycloakGroup: values.keycloakGroup.trim() || null,
          sortOrder:     values.sortOrder,
        };

        if (modalMode === 'add') {
          await createRole(payload);
        } else if (editingRoleId !== null) {
          await updateRole(editingRoleId, payload);
        }
        setModalOpen(false);
      } catch (err: unknown) {
        setModalError(
          err instanceof Error ? err.message : 'Failed to save role',
        );
      }
    },
    [modalMode, editingRoleId, createRole, updateRole],
  );

  // ── Delete role ───────────────────────────────────────────────────────────
  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await deleteRole(deleteTarget.id);
      setDeleteOpen(false);
      setDeleteTarget(null);
    } catch (err: unknown) {
      // Error shown via useRoleMutations error state
    }
  }, [deleteTarget, deleteRole]);

  // ── Save matrix ───────────────────────────────────────────────────────────
  const handleSaveMatrix = useCallback(async () => {
    // Build flat updates array from matrix
    const updates: Array<{ role_id: number; env: Env; required: boolean }> = [];
    for (const roleIdStr of Object.keys(matrix)) {
      const roleId = parseInt(roleIdStr, 10);
      const role = roles.find(r => r.id === roleId);
      if (!role) continue;
      // Only send leaf roles — parents are derived
      const isParent = roles.some(r => r.parent_role_id === roleId);
      if (isParent) continue;

      for (const env of ENVS) {
        updates.push({
          role_id: roleId,
          env,
          required: matrix[roleId]?.[env] ?? true,
        });
      }
    }

    await saveEnvConfig(updates);
    setHasUnsavedChanges(false);
  }, [matrix, roles, saveEnvConfig]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Box className={classes.root}>
      {/* Global error */}
      {error && (
        <Alert severity="error" style={{ marginBottom: 16 }}>
          {error}
        </Alert>
      )}

      {/* ── Section 1: Role List ────────────────────────────────────────── */}
      <RoleList
        roleTree={roleTree}
        roles={roles}
        onAdd={handleOpenAdd}
        onEdit={handleOpenEdit}
        onDelete={role => {
          setDeleteTarget(role);
          setDeleteOpen(true);
        }}
      />

      <Divider className={classes.divider} />

      {/* ── Section 2: Env Requirement Matrix ──────────────────────────── */}
      <EnvMatrix
        roleTree={roleTree}
        matrix={matrix}
        onMatrixChange={handleMatrixChange}
        onSave={handleSaveMatrix}
        saving={saving}
        hasUnsavedChanges={hasUnsavedChanges}
      />

      {/* ── Role add/edit modal ─────────────────────────────────────────── */}
      <RoleModal
        open={modalOpen}
        mode={modalMode}
        initial={modalInitial}
        roles={roles}
        saving={saving}
        error={modalError}
        onSave={handleSaveRole}
        onClose={() => setModalOpen(false)}
      />

      {/* ── Delete confirmation ─────────────────────────────────────────── */}
      <DeleteRoleDialog
        open={deleteOpen}
        role={deleteTarget}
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

export default ConfigureRolesTab;
