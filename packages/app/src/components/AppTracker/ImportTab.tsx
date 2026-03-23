// packages/app/src/components/AppTracker/ImportTab.tsx
//
// Tab 3 — Import
// Supports bulk upload of app_tracker_entries from CSV or XLSX files.
// Flow:
//   1. Drag & drop or click to select file
//   2. Preview first 10 rows with column mapping
//   3. Validation errors highlighted inline
//   4. Confirm → POST /api/app-tracker/import
//   5. Result summary (inserted / updated / failed)
//   6. Import log history table below

import React, { useState, useCallback, useRef } from 'react';
import {
  makeStyles,
  Box,
  Typography,
  Button,
  Paper,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Chip,
  CircularProgress,
  LinearProgress,
  Divider,
  Tooltip,
  IconButton,
} from '@material-ui/core';
import CloudUploadIcon from '@material-ui/icons/CloudUpload';
import CheckCircleIcon from '@material-ui/icons/CheckCircle';
import ErrorIcon from '@material-ui/icons/Error';
import WarningIcon from '@material-ui/icons/Warning';
import RefreshIcon from '@material-ui/icons/Refresh';
import InsertDriveFileIcon from '@material-ui/icons/InsertDriveFile';
import ClearIcon from '@material-ui/icons/Clear';
import GetAppIcon from '@material-ui/icons/GetApp';
import { Alert } from '@material-ui/lab';

import {
  AppTrackerImportLog,
  ImportResult,
  ImportLogsResponse,
} from './types';

// ── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(theme => ({
  root: { width: '100%' },

  // ── Upload zone ─────────────────────────────────────────────────────────────
  uploadZone: {
    border: `2px dashed ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius * 2,
    padding: theme.spacing(6, 4),
    textAlign: 'center',
    cursor: 'pointer',
    transition: 'border-color 0.2s, background 0.2s',
    backgroundColor: theme.palette.background.paper,
    '&:hover': {
      borderColor: theme.palette.primary.main,
      backgroundColor: theme.palette.type === 'dark'
        ? 'rgba(25,118,210,0.06)'
        : 'rgba(25,118,210,0.03)',
    },
  },
  uploadZoneDragging: {
    borderColor: theme.palette.primary.main,
    backgroundColor: theme.palette.type === 'dark'
      ? 'rgba(25,118,210,0.12)'
      : 'rgba(25,118,210,0.06)',
  },
  uploadIcon: {
    fontSize: 52,
    color: theme.palette.text.disabled,
    marginBottom: theme.spacing(1),
  },
  uploadTitle: {
    fontWeight: 600,
    marginBottom: theme.spacing(0.5),
  },
  uploadSubtitle: {
    color: theme.palette.text.secondary,
    fontSize: '0.85rem',
  },

  // ── File selected card ──────────────────────────────────────────────────────
  fileCard: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    padding: theme.spacing(2),
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    marginBottom: theme.spacing(2),
    backgroundColor: theme.palette.background.paper,
  },
  fileIcon: {
    fontSize: 36,
    color: theme.palette.primary.main,
  },
  fileName: {
    fontWeight: 600,
    fontSize: '0.9rem',
  },
  fileMeta: {
    fontSize: '0.75rem',
    color: theme.palette.text.secondary,
  },

  // ── Preview table ───────────────────────────────────────────────────────────
  previewSection: {
    marginTop: theme.spacing(3),
  },
  sectionTitle: {
    fontWeight: 700,
    fontSize: '0.9rem',
    marginBottom: theme.spacing(1.5),
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  },
  previewWrapper: {
    overflowX: 'auto',
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    maxHeight: 320,
    overflowY: 'auto',
  },
  previewHead: {
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[800]
      : theme.palette.grey[100],
  },
  previewHeadCell: {
    fontWeight: 700,
    fontSize: '0.72rem',
    whiteSpace: 'nowrap',
    padding: theme.spacing(0.75, 1.25),
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  previewCell: {
    fontSize: '0.78rem',
    padding: theme.spacing(0.75, 1.25),
    whiteSpace: 'nowrap',
    maxWidth: 140,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  missingCell: {
    backgroundColor: theme.palette.type === 'dark'
      ? 'rgba(198,40,40,0.15)'
      : 'rgba(198,40,40,0.08)',
    color: '#C62828',
  },
  requiredChip: {
    height: 16,
    fontSize: '0.62rem',
    backgroundColor: '#C62828',
    color: '#fff',
    marginLeft: 4,
    verticalAlign: 'middle',
  },

  // ── Validation errors ───────────────────────────────────────────────────────
  validationSection: {
    marginTop: theme.spacing(2),
  },
  errorItem: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(1),
    padding: theme.spacing(0.5, 0),
    fontSize: '0.8rem',
    color: '#C62828',
  },

  // ── Action bar ──────────────────────────────────────────────────────────────
  actionBar: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    marginTop: theme.spacing(3),
    padding: theme.spacing(2),
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
  },

  // ── Result summary ──────────────────────────────────────────────────────────
  resultCard: {
    padding: theme.spacing(3),
    marginTop: theme.spacing(3),
    borderRadius: theme.shape.borderRadius,
    border: `1px solid ${theme.palette.divider}`,
  },
  resultTitle: {
    fontWeight: 700,
    fontSize: '1rem',
    marginBottom: theme.spacing(2),
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  },
  resultMetric: {
    textAlign: 'center',
    padding: theme.spacing(1.5),
  },
  metricValue: {
    fontSize: '2rem',
    fontWeight: 700,
    lineHeight: 1.1,
  },
  metricLabel: {
    fontSize: '0.75rem',
    color: theme.palette.text.secondary,
    marginTop: 4,
  },

  // ── Import log ──────────────────────────────────────────────────────────────
  logSection: {
    marginTop: theme.spacing(4),
  },
  logHead: {
    backgroundColor: theme.palette.type === 'dark'
      ? theme.palette.grey[800]
      : theme.palette.grey[50],
  },
  logHeadCell: {
    fontWeight: 700,
    fontSize: '0.78rem',
    padding: theme.spacing(1, 1.5),
  },
  logCell: {
    fontSize: '0.8rem',
    padding: theme.spacing(0.75, 1.5),
  },
  statusPill: {
    height: 20,
    fontSize: '0.68rem',
    fontWeight: 700,
    color: '#fff',
  },
}));

// ── Expected CSV columns ──────────────────────────────────────────────────────

const REQUIRED_COLS = [
  'category',
  'sub_category',
  'app_family_group',
  'app_family',
  'app',
  'env',
  'release_version',
];

const OPTIONAL_COLS = [
  'priority',
  'business_owner',
  'tech_owner',
  'dev_team',
  'platform_contact',
  'start_date',
  'target_date',
  'delivered_date',
  'manual_status',
  'remarks',
];

const ALL_COLS = [...REQUIRED_COLS, ...OPTIONAL_COLS];

// ── CSV template download ─────────────────────────────────────────────────────

function downloadTemplate() {
  const header = ALL_COLS.join(',');
  const example = [
    'Banking',
    'Retail',
    'FinTech-Group',
    'Payments',
    'payment-service',
    'dev',
    'v1.0.0',
    'High',
    'John B',
    'Raj K',
    'infra-team',
    'Nantha P',
    '2026-03-01',
    '2026-03-15',
    '',
    '',
    'Initial deployment',
  ].join(',');
  const csv = `${header}\n${example}`;
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'app_tracker_import_template.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// ── File size formatter ───────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// ── Preview table ─────────────────────────────────────────────────────────────

interface PreviewTableProps {
  rows: Record<string, string>[];
  headers: string[];
}

function PreviewTable({ rows, headers }: PreviewTableProps) {
  const classes = useStyles();
  const preview = rows.slice(0, 10);

  return (
    <Box className={classes.previewWrapper}>
      <Table size="small" stickyHeader>
        <TableHead className={classes.previewHead}>
          <TableRow>
            <TableCell className={classes.previewHeadCell} style={{ width: 40 }}>
              #
            </TableCell>
            {headers.map(h => (
              <TableCell key={h} className={classes.previewHeadCell}>
                {h}
                {REQUIRED_COLS.includes(h) && (
                  <Chip label="req" size="small" className={classes.requiredChip} />
                )}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {preview.map((row, i) => (
            <TableRow key={i}>
              <TableCell className={classes.previewCell}>{i + 2}</TableCell>
              {headers.map(h => {
                const val = row[h] ?? '';
                const isMissing = REQUIRED_COLS.includes(h) && !val.trim();
                return (
                  <TableCell
                    key={h}
                    className={`${classes.previewCell} ${isMissing ? classes.missingCell : ''}`}
                  >
                    <Tooltip title={val} arrow>
                      <span>{val || (isMissing ? '⚠ missing' : '—')}</span>
                    </Tooltip>
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}

// ── Import log table ──────────────────────────────────────────────────────────

interface ImportLogTableProps {
  logs: AppTrackerImportLog[];
  loading: boolean;
  onRefresh: () => void;
}

function ImportLogTable({ logs, loading, onRefresh }: ImportLogTableProps) {
  const classes = useStyles();

  const statusColour = (s: string) => {
    if (s === 'success') return '#2E7D32';
    if (s === 'partial') return '#E65100';
    return '#C62828';
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <Box className={classes.logSection}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={1.5}>
        <Typography className={classes.sectionTitle}>
          Import History
        </Typography>
        <Tooltip title="Refresh log" arrow>
          <IconButton size="small" onClick={onRefresh} disabled={loading}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      {loading ? (
        <LinearProgress />
      ) : logs.length === 0 ? (
        <Typography variant="body2" color="textSecondary">
          No imports yet.
        </Typography>
      ) : (
        <Paper variant="outlined">
          <Table size="small">
            <TableHead className={classes.logHead}>
              <TableRow>
                {[
                  'File', 'Imported By', 'Date', 'Total', 'Inserted',
                  'Updated', 'Failed', 'Status', 'Errors',
                ].map(h => (
                  <TableCell key={h} className={classes.logHeadCell}>{h}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {logs.map(log => (
                <TableRow key={log.id}>
                  <TableCell className={classes.logCell}>
                    {log.file_name ?? '—'}
                  </TableCell>
                  <TableCell className={classes.logCell}>
                    {log.imported_by ?? '—'}
                  </TableCell>
                  <TableCell className={classes.logCell}>
                    {formatDate(log.imported_at)}
                  </TableCell>
                  <TableCell className={classes.logCell}>
                    {log.row_count ?? 0}
                  </TableCell>
                  <TableCell className={classes.logCell}
                    style={{ color: '#2E7D32', fontWeight: 600 }}>
                    {log.inserted ?? 0}
                  </TableCell>
                  <TableCell className={classes.logCell}
                    style={{ color: '#1976D2', fontWeight: 600 }}>
                    {log.updated ?? 0}
                  </TableCell>
                  <TableCell className={classes.logCell}
                    style={{ color: (log.failed ?? 0) > 0 ? '#C62828' : undefined, fontWeight: 600 }}>
                    {log.failed ?? 0}
                  </TableCell>
                  <TableCell className={classes.logCell}>
                    <Chip
                      label={log.status}
                      size="small"
                      className={classes.statusPill}
                      style={{ backgroundColor: statusColour(log.status) }}
                    />
                  </TableCell>
                  <TableCell className={classes.logCell}>
                    {log.error_message ? (
                      <Tooltip title={log.error_message} arrow>
                        <Typography
                          style={{
                            fontSize: '0.72rem',
                            color: '#C62828',
                            maxWidth: 200,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            cursor: 'help',
                          }}
                        >
                          {log.error_message}
                        </Typography>
                      </Tooltip>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}
    </Box>
  );
}

// ── Main ImportTab ────────────────────────────────────────────────────────────

type ImportState = 'idle' | 'preview' | 'importing' | 'done';

export function ImportTab() {
  const classes = useStyles();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const BASE_URL = '/api/app-tracker';

  // ── File & preview state ──────────────────────────────────────────────────
  const [state, setState] = useState<ImportState>('idle');
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, string>[]>([]);
  const [previewHeaders, setPreviewHeaders] = useState<string[]>([]);
  const [parseError, setParseError] = useState('');
  const [missingCols, setMissingCols] = useState<string[]>([]);

  // ── Import result state ───────────────────────────────────────────────────
  const [result, setResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState('');

  // ── Import log state ──────────────────────────────────────────────────────
  const [logs, setLogs] = useState<AppTrackerImportLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  // ── Load import logs ──────────────────────────────────────────────────────
  const fetchLogs = useCallback(async () => {
    try {
      setLogsLoading(true);
      const res = await fetch(`${BASE_URL}/import/logs`);
      if (!res.ok) return;
      const data: ImportLogsResponse = await res.json();
      setLogs(data.logs);
    } finally {
      setLogsLoading(false);
    }
  }, []);

  // Load logs on mount
  React.useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  // ── Client-side CSV/XLSX parse using browser FileReader + manual CSV parse ──
  // We parse on the client for preview only — the actual import sends the raw
  // file to the backend which uses the xlsx npm package for reliable parsing.
  const parseFileForPreview = useCallback((file: File) => {
    setParseError('');
    setMissingCols([]);

    const reader = new FileReader();
    reader.onload = e => {
      try {
        const text = e.target?.result as string;

        // Simple CSV parser for preview (handles comma-separated with quotes)
        const lines = text
          .split('\n')
          .map(l => l.trim())
          .filter(l => l.length > 0);

        if (lines.length < 2) {
          setParseError('File appears to be empty or has no data rows.');
          return;
        }

        // Parse header
        const parseCSVLine = (line: string): string[] => {
          const result: string[] = [];
          let current = '';
          let inQuotes = false;
          for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
              inQuotes = !inQuotes;
            } else if (ch === ',' && !inQuotes) {
              result.push(current.trim());
              current = '';
            } else {
              current += ch;
            }
          }
          result.push(current.trim());
          return result;
        };

        const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().trim());
        setPreviewHeaders(headers);

        // Check for missing required columns
        const missing = REQUIRED_COLS.filter(c => !headers.includes(c));
        setMissingCols(missing);

        // Parse data rows
        const rows = lines.slice(1).map(line => {
          const values = parseCSVLine(line);
          const row: Record<string, string> = {};
          headers.forEach((h, i) => {
            row[h] = values[i] ?? '';
          });
          return row;
        });

        setPreviewRows(rows);
        setState('preview');
      } catch (err: unknown) {
        setParseError(
          err instanceof Error
            ? err.message
            : 'Failed to parse file. Ensure it is a valid CSV or XLSX.',
        );
      }
    };

    // Read as text for CSV; for XLSX, backend handles parsing
    if (file.name.endsWith('.csv')) {
      reader.readAsText(file);
    } else {
      // For XLSX — skip client parse, just show file info
      setPreviewRows([]);
      setPreviewHeaders(ALL_COLS);
      setMissingCols([]);
      setState('preview');
    }
  }, []);

  // ── File selection ────────────────────────────────────────────────────────
  const handleFileSelect = useCallback(
    (file: File) => {
      const valid =
        file.name.endsWith('.csv') ||
        file.name.endsWith('.xlsx') ||
        file.name.endsWith('.xls');

      if (!valid) {
        setParseError('Unsupported file type. Please upload a .csv or .xlsx file.');
        return;
      }

      setSelectedFile(file);
      setResult(null);
      setImportError('');
      parseFileForPreview(file);
    },
    [parseFileForPreview],
  );

  // ── Drag & drop ───────────────────────────────────────────────────────────
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) handleFileSelect(file);
    },
    [handleFileSelect],
  );

  // ── File input change ─────────────────────────────────────────────────────
  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFileSelect(file);
      // Reset input so same file can be re-selected
      e.target.value = '';
    },
    [handleFileSelect],
  );

  // ── Clear selection ───────────────────────────────────────────────────────
  const handleClear = useCallback(() => {
    setSelectedFile(null);
    setPreviewRows([]);
    setPreviewHeaders([]);
    setMissingCols([]);
    setParseError('');
    setResult(null);
    setImportError('');
    setState('idle');
  }, []);

  // ── Confirm import ────────────────────────────────────────────────────────
  const handleImport = useCallback(async () => {
    if (!selectedFile) return;

    try {
      setState('importing');
      setImportError('');

      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('importedBy', 'platform-team');

      const res = await fetch(`${BASE_URL}/import`, {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? `Import failed: ${res.status}`);
      }

      setResult({
        status: data.failed === previewRows.length ? 'failed' : 'success',
        inserted: data.inserted ?? 0,
        updated: data.updated ?? 0,
        failed: data.failed ?? 0,
        errors: data.errors ?? [],
      });

      setState('done');
      fetchLogs();
    } catch (err: unknown) {
      setImportError(
        err instanceof Error ? err.message : 'Import failed. Please try again.',
      );
      setState('preview');
    }
  }, [selectedFile, previewRows.length, fetchLogs]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <Box className={classes.root}>

      {/* ── Section header ─────────────────────────────────────────────── */}
      <Box
        display="flex"
        alignItems="center"
        justifyContent="space-between"
        mb={2}
      >
        <Typography variant="h6" style={{ fontWeight: 700 }}>
          Bulk Import Entries
        </Typography>
        <Tooltip title="Download CSV template" arrow>
          <Button
            size="small"
            variant="outlined"
            startIcon={<GetAppIcon />}
            onClick={downloadTemplate}
          >
            Download Template
          </Button>
        </Tooltip>
      </Box>

      {/* ── Column reference ───────────────────────────────────────────── */}
      <Alert severity="info" style={{ marginBottom: 20 }}>
        <Typography variant="caption" display="block" style={{ fontWeight: 700, marginBottom: 4 }}>
          Expected columns — upsert key: <code>app + env + release_version</code>
        </Typography>
        <Typography variant="caption" display="block">
          <strong>Required:</strong>{' '}
          {REQUIRED_COLS.join(', ')}
        </Typography>
        <Typography variant="caption" display="block" style={{ marginTop: 2 }}>
          <strong>Optional:</strong>{' '}
          {OPTIONAL_COLS.join(', ')}
        </Typography>
        <Typography variant="caption" display="block" style={{ marginTop: 2 }}>
          <strong>env values:</strong> dev, uat, stg, box, prd &nbsp;|&nbsp;
          <strong>priority values:</strong> Critical, High, Medium, Low
        </Typography>
      </Alert>

      {/* ── Upload zone (shown when idle or after clear) ────────────────── */}
      {state === 'idle' && (
        <Box
          className={`${classes.uploadZone} ${dragging ? classes.uploadZoneDragging : ''}`}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <CloudUploadIcon className={classes.uploadIcon} />
          <Typography className={classes.uploadTitle} variant="h6">
            Drop your file here
          </Typography>
          <Typography className={classes.uploadSubtitle}>
            or click to browse — supports <strong>.csv</strong> and <strong>.xlsx</strong>
          </Typography>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            style={{ display: 'none' }}
            onChange={handleInputChange}
          />
        </Box>
      )}

      {/* ── File selected card ──────────────────────────────────────────── */}
      {selectedFile && state !== 'idle' && (
        <Box className={classes.fileCard}>
          <InsertDriveFileIcon className={classes.fileIcon} />
          <Box flex={1}>
            <Typography className={classes.fileName}>
              {selectedFile.name}
            </Typography>
            <Typography className={classes.fileMeta}>
              {formatBytes(selectedFile.size)} &nbsp;·&nbsp;{' '}
              {previewRows.length > 0
                ? `${previewRows.length} data rows detected`
                : 'XLSX — row count will be determined on upload'}
            </Typography>
          </Box>
          {state !== 'importing' && (
            <Tooltip title="Clear selection" arrow>
              <IconButton size="small" onClick={handleClear}>
                <ClearIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}

      {/* ── Parse error ─────────────────────────────────────────────────── */}
      {parseError && (
        <Alert severity="error" style={{ marginBottom: 16 }}>
          {parseError}
        </Alert>
      )}

      {/* ── Missing required columns warning ───────────────────────────── */}
      {missingCols.length > 0 && (
        <Alert severity="warning" style={{ marginBottom: 16 }}>
          <Typography variant="caption" display="block" style={{ fontWeight: 700 }}>
            Missing required columns:
          </Typography>
          {missingCols.map(c => (
            <Chip
              key={c}
              label={c}
              size="small"
              style={{
                margin: '2px 4px',
                backgroundColor: '#E65100',
                color: '#fff',
                fontSize: '0.68rem',
              }}
            />
          ))}
        </Alert>
      )}

      {/* ── Preview table ───────────────────────────────────────────────── */}
      {state === 'preview' && previewRows.length > 0 && (
        <Box className={classes.previewSection}>
          <Typography className={classes.sectionTitle}>
            Preview — first {Math.min(10, previewRows.length)} of{' '}
            {previewRows.length} rows
          </Typography>
          <PreviewTable rows={previewRows} headers={previewHeaders} />
        </Box>
      )}

      {/* ── XLSX notice (no client-side parse) ─────────────────────────── */}
      {state === 'preview' &&
        selectedFile?.name.match(/\.xlsx?$/) &&
        previewRows.length === 0 && (
          <Alert severity="info" style={{ marginTop: 16 }}>
            XLSX files are parsed on the server. Preview is not available for
            .xlsx files — click Import to proceed.
          </Alert>
        )}

      {/* ── Import action bar ───────────────────────────────────────────── */}
      {state === 'preview' && (
        <>
          {importError && (
            <Alert severity="error" style={{ marginTop: 16 }}>
              {importError}
            </Alert>
          )}
          <Box className={classes.actionBar}>
            <Box>
              <Typography variant="body2" style={{ fontWeight: 600 }}>
                Ready to import
              </Typography>
              <Typography variant="caption" color="textSecondary">
                Existing rows matching <code>app + env + release_version</code> will
                be overwritten.
              </Typography>
            </Box>
            <Box ml="auto" display="flex" gap={1}>
              <Button variant="outlined" onClick={handleClear}>
                Cancel
              </Button>
              <Button
                variant="contained"
                color="primary"
                startIcon={<CloudUploadIcon />}
                onClick={handleImport}
                disabled={missingCols.length > 0}
              >
                Confirm Import
              </Button>
            </Box>
          </Box>
        </>
      )}

      {/* ── Importing progress ──────────────────────────────────────────── */}
      {state === 'importing' && (
        <Box
          display="flex"
          flexDirection="column"
          alignItems="center"
          py={4}
          gap={2}
        >
          <CircularProgress size={48} />
          <Typography variant="body2" color="textSecondary">
            Uploading and processing{' '}
            {selectedFile?.name}…
          </Typography>
          <LinearProgress style={{ width: '60%' }} />
        </Box>
      )}

      {/* ── Result summary ──────────────────────────────────────────────── */}
      {state === 'done' && result && (
        <Paper className={classes.resultCard} elevation={0}>
          {/* Title */}
          <Typography className={classes.resultTitle}>
            {result.failed === 0 ? (
              <>
                <CheckCircleIcon style={{ color: '#2E7D32' }} />
                Import Complete
              </>
            ) : result.inserted + result.updated > 0 ? (
              <>
                <WarningIcon style={{ color: '#E65100' }} />
                Import Completed with Errors
              </>
            ) : (
              <>
                <ErrorIcon style={{ color: '#C62828' }} />
                Import Failed
              </>
            )}
          </Typography>

          {/* Metrics row */}
          <Box
            display="flex"
            justifyContent="space-around"
            mb={2}
            style={{
              backgroundColor:
                result.failed === 0 ? 'rgba(46,125,50,0.06)' : 'rgba(230,81,0,0.06)',
              borderRadius: 8,
              padding: '12px 0',
            }}
          >
            <Box className={classes.resultMetric}>
              <Typography
                className={classes.metricValue}
                style={{ color: '#2E7D32' }}
              >
                {result.inserted}
              </Typography>
              <Typography className={classes.metricLabel}>Inserted</Typography>
            </Box>
            <Divider orientation="vertical" flexItem />
            <Box className={classes.resultMetric}>
              <Typography
                className={classes.metricValue}
                style={{ color: '#1976D2' }}
              >
                {result.updated}
              </Typography>
              <Typography className={classes.metricLabel}>Updated</Typography>
            </Box>
            <Divider orientation="vertical" flexItem />
            <Box className={classes.resultMetric}>
              <Typography
                className={classes.metricValue}
                style={{ color: result.failed > 0 ? '#C62828' : '#9E9E9E' }}
              >
                {result.failed}
              </Typography>
              <Typography className={classes.metricLabel}>Failed</Typography>
            </Box>
            <Divider orientation="vertical" flexItem />
            <Box className={classes.resultMetric}>
              <Typography
                className={classes.metricValue}
                style={{ color: '#424242' }}
              >
                {result.inserted + result.updated + result.failed}
              </Typography>
              <Typography className={classes.metricLabel}>Total</Typography>
            </Box>
          </Box>

          {/* Per-row errors */}
          {result.errors.length > 0 && (
            <Box className={classes.validationSection}>
              <Typography
                variant="caption"
                style={{ fontWeight: 700, color: '#C62828' }}
              >
                Row errors (first {Math.min(10, result.errors.length)} shown):
              </Typography>
              {result.errors.slice(0, 10).map((e, i) => (
                <Box key={i} className={classes.errorItem}>
                  <ErrorIcon style={{ fontSize: 14, marginTop: 1, flexShrink: 0 }} />
                  <Typography variant="caption">{e}</Typography>
                </Box>
              ))}
            </Box>
          )}

          {/* Import another */}
          <Box mt={2} display="flex" justifyContent="flex-end">
            <Button
              variant="outlined"
              startIcon={<CloudUploadIcon />}
              onClick={handleClear}
            >
              Import Another File
            </Button>
          </Box>
        </Paper>
      )}

      {/* ── Import log ──────────────────────────────────────────────────── */}
      <Divider style={{ margin: '32px 0 0' }} />
      <ImportLogTable
        logs={logs}
        loading={logsLoading}
        onRefresh={fetchLogs}
      />
    </Box>
  );
}

export default ImportTab;
