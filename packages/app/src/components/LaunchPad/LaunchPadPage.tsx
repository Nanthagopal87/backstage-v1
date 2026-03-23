// packages/app/src/components/LaunchPad/LaunchPadPage.tsx

import React, { useEffect, useState } from 'react';
import {
  makeStyles,
  Typography,
  Grid,
  Tab,
  Tabs,
  Box,
  IconButton,
  Tooltip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
} from '@material-ui/core';
import RefreshIcon from '@material-ui/icons/Refresh';
import OpenInNewIcon from '@material-ui/icons/OpenInNew';
import { Page, Header, Content } from '@backstage/core-components';
import { FunnelChart } from './FunnelChart';
import { StageDurationChart } from './StageDurationChart';
import { TimelineChart } from './TimelineChart';
import { TeamChart } from './TeamChart';
import { launchPadApi, SummaryStats, LaunchPadRequest, TeamStat } from './api';
import { KpiCards } from './Kpicards';

// ── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(theme => ({
  root: {
    backgroundColor: theme.palette.background.default,
    minHeight: '100vh',
  },
  headerRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing(3),
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 700,
    color: theme.palette.text.primary,
  },
  headerSub: {
    fontSize: 13,
    color: theme.palette.text.secondary,
    marginTop: 2,
  },
  tabsWrapper: {
    marginBottom: theme.spacing(3),
    borderBottom: `1px solid ${theme.palette.divider}`,
  },
  tab: {
    fontWeight: 600,
    fontSize: 13,
    minWidth: 120,
    textTransform: 'none',
  },
  tabPanel: {
    paddingTop: theme.spacing(3),
  },
  lastRefreshed: {
    fontSize: 11,
    color: theme.palette.text.secondary,
    marginTop: 2,
  },
  // Table styles
  tableContainer: {
    borderRadius: 12,
    boxShadow: '0 2px 8px rgba(0,0,0,0.10)',
  },
  tableHead: {
    backgroundColor: '#f5f5f5',
  },
  tableHeadCell: {
    fontWeight: 700,
    fontSize: 12,
    color: '#555',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    padding: '12px 16px',
  },
  tableRow: {
    '&:hover': {
      backgroundColor: '#fafafa',
    },
  },
  tableCell: {
    fontSize: 13,
    padding: '10px 16px',
  },
  repoName: {
    fontWeight: 600,
    color: theme.palette.primary.main,
    fontSize: 13,
  },
  mrLink: {
    color: theme.palette.primary.main,
    cursor: 'pointer',
    fontSize: 12,
  },
  statusChip: {
    fontWeight: 600,
    fontSize: 11,
    height: 22,
  },
  errorText: {
    fontSize: 11,
    color: '#d32f2f',
    maxWidth: 200,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  duration: {
    fontSize: 12,
    color: theme.palette.text.secondary,
    fontFamily: 'monospace',
  },
}));

// ── Status chip helper ────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  string,
  { label: string; bg: string; color: string }
> = {
  pending: { label: 'Pending', bg: '#fff3e0', color: '#f57c00' },
  provisioning: { label: 'Provisioning', bg: '#f3e5f5', color: '#7b1fa2' },
  provisioned: { label: 'Provisioned', bg: '#e8f5e9', color: '#388e3c' },
  failed: { label: 'Failed', bg: '#ffebee', color: '#d32f2f' },
};

const StatusChip = ({ status }: { status: string }) => {
  const cfg = STATUS_CONFIG[status] ?? {
    label: status,
    bg: '#f5f5f5',
    color: '#555',
  };
  return (
    <Chip
      label={cfg.label}
      size="small"
      style={{
        backgroundColor: cfg.bg,
        color: cfg.color,
        fontWeight: 600,
        fontSize: 11,
        height: 22,
      }}
    />
  );
};

// ── Duration helpers ──────────────────────────────────────────────────────────

function diffMinutes(
  start: string | null,
  end: string | null,
): string {
  if (!start || !end) return '—';
  const mins =
    (new Date(end).getTime() - new Date(start).getTime()) / 60000;
  if (mins < 1) return `${Math.round(mins * 60)}s`;
  if (mins < 60) return `${mins.toFixed(1)}m`;
  return `${(mins / 60).toFixed(1)}h`;
}

function formatDate(dt: string | null): string {
  if (!dt) return '—';
  return new Date(dt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function cleanTeam(name: string | null): string {
  if (!name) return '—';
  return name
    .replace('group:default/', '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

// ── Tab panel ─────────────────────────────────────────────────────────────────

interface TabPanelProps {
  children: React.ReactNode;
  value: number;
  index: number;
}

const TabPanel = ({ children, value, index }: TabPanelProps) => (
  <div hidden={value !== index}>
    {value === index && <Box className="">{children}</Box>}
  </div>
);

// ── Requests table ────────────────────────────────────────────────────────────

const RequestsTable = ({ requests }: { requests: LaunchPadRequest[] }) => {
  const classes = useStyles();

  if (requests.length === 0) {
    return (
      <Paper
        style={{
          padding: 40,
          textAlign: 'center',
          borderRadius: 12,
          color: '#888',
        }}
      >
        No requests found
      </Paper>
    );
  }

  return (
    <TableContainer className={classes.tableContainer} component={Paper}>
      <Table size="small">
        <TableHead className={classes.tableHead}>
          <TableRow>
            <TableCell className={classes.tableHeadCell}>Repo</TableCell>
            <TableCell className={classes.tableHeadCell}>Status</TableCell>
            <TableCell className={classes.tableHeadCell}>Owner Team</TableCell>
            <TableCell className={classes.tableHeadCell}>Submitted</TableCell>
            <TableCell className={classes.tableHeadCell}>
              Wait (Submit→Approve)
            </TableCell>
            <TableCell className={classes.tableHeadCell}>
              Provision Time
            </TableCell>
            <TableCell className={classes.tableHeadCell}>End-to-End</TableCell>
            <TableCell className={classes.tableHeadCell}>Links</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {requests.map(r => (
            <TableRow key={r.id} className={classes.tableRow}>
              <TableCell className={classes.tableCell}>
                <Typography className={classes.repoName}>
                  {r.repo_name}
                </Typography>
                {r.error_message && (
                  <Typography className={classes.errorText}>
                    ⚠ {r.error_message}
                  </Typography>
                )}
              </TableCell>
              <TableCell className={classes.tableCell}>
                <StatusChip status={r.status} />
              </TableCell>
              <TableCell className={classes.tableCell}>
                {cleanTeam(r.owner_team)}
              </TableCell>
              <TableCell className={classes.tableCell}>
                <Typography className={classes.duration}>
                  {formatDate(r.submitted_at)}
                </Typography>
              </TableCell>
              <TableCell className={classes.tableCell}>
                <Typography className={classes.duration}>
                  {diffMinutes(r.submitted_at, r.approved_at)}
                </Typography>
              </TableCell>
              <TableCell className={classes.tableCell}>
                <Typography className={classes.duration}>
                  {diffMinutes(r.approved_at, r.provisioned_at)}
                </Typography>
              </TableCell>
              <TableCell className={classes.tableCell}>
                <Typography className={classes.duration}>
                  {diffMinutes(r.submitted_at, r.provisioned_at)}
                </Typography>
              </TableCell>
              <TableCell className={classes.tableCell}>
                <Box display="flex" gridGap={4}>
                  {r.mr_url && r.mr_url !== 'manual-trigger' && (
                    <Tooltip title="View MR">
                      <IconButton
                        size="small"
                        onClick={() => window.open(r.mr_url!, '_blank')}
                      >
                        <OpenInNewIcon style={{ fontSize: 14 }} />
                      </IconButton>
                    </Tooltip>
                  )}
                  {r.repo_url && (
                    <Tooltip title="View Repo">
                      <IconButton
                        size="small"
                        onClick={() => window.open(r.repo_url!, '_blank')}
                      >
                        <OpenInNewIcon
                          style={{ fontSize: 14, color: '#388e3c' }}
                        />
                      </IconButton>
                    </Tooltip>
                  )}
                </Box>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

// ── Main page ─────────────────────────────────────────────────────────────────

export const LaunchPadPage = () => {
  const classes = useStyles();
  const [tab, setTab] = useState(0);
  const [stats, setStats] = useState<SummaryStats | null>(null);
  const [requests, setRequests] = useState<LaunchPadRequest[]>([]);
  const [teamData, setTeamData] = useState<TeamStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [s, r, t] = await Promise.all([
        launchPadApi.getStats(),
        launchPadApi.getRequests(),
        launchPadApi.getByTeam(),
      ]);
      setStats(s);
      setRequests(r);
      setTeamData(t);
      setLastRefreshed(new Date());
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error('LaunchPad: Failed to fetch data', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // Auto-refresh every 60 seconds
    const interval = setInterval(fetchAll, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <Page themeId="tool">
      <Header
        title="LaunchPad"
        subtitle="Repo creation pipeline — visibility across every stage"
      />
      <Content>
        {/* ── Top bar ── */}
        <div className={classes.headerRow}>
          <div>
            <Typography className={classes.headerTitle}>
              Repository Request Dashboard
            </Typography>
            {lastRefreshed && (
              <Typography className={classes.lastRefreshed}>
                Last refreshed: {lastRefreshed.toLocaleTimeString()} · auto-refreshes every 60s
              </Typography>
            )}
          </div>
          <Tooltip title="Refresh now">
            <IconButton onClick={fetchAll} size="small">
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </div>

        {/* ── KPI Cards ── */}
        <KpiCards stats={stats} loading={loading} />

        {/* ── Tabs ── */}
        <Box className={classes.tabsWrapper} mt={4}>
          <Tabs
            value={tab}
            onChange={(_e, v) => setTab(v)}
            indicatorColor="primary"
            textColor="primary"
          >
            <Tab className={classes.tab} label="Overview" />
            <Tab className={classes.tab} label="Timeline" />
            <Tab className={classes.tab} label="All Requests" />
          </Tabs>
        </Box>

        {/* ── Tab 0: Overview ── */}
        <TabPanel value={tab} index={0}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={5}>
              <FunnelChart stats={stats} loading={loading} />
            </Grid>
            <Grid item xs={12} md={7}>
              <StageDurationChart stats={stats} loading={loading} />
            </Grid>
            <Grid item xs={12} md={5}>
              <TeamChart data={teamData} loading={loading} />
            </Grid>
            <Grid item xs={12} md={7}>
              {/* Recent requests mini table */}
              <Paper
                style={{
                  padding: 24,
                  borderRadius: 12,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.10)',
                  height: '100%',
                }}
              >
                <Typography
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    marginBottom: 16,
                  }}
                >
                  Recent Requests
                </Typography>
                <RequestsTable requests={requests.slice(0, 5)} />
              </Paper>
            </Grid>
          </Grid>
        </TabPanel>

        {/* ── Tab 1: Timeline ── */}
        <TabPanel value={tab} index={1}>
          <TimelineChart requests={requests} loading={loading} />
        </TabPanel>

        {/* ── Tab 2: All Requests ── */}
        <TabPanel value={tab} index={2}>
          <RequestsTable requests={requests} />
        </TabPanel>
      </Content>
    </Page>
  );
};
