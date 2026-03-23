// packages/app/src/components/AppTracker/AppTrackerPage.tsx
//
// Main App Tracker page — 4 tabs:
//   Tab 1: Heatmap      — app × env status grid
//   Tab 2: Table        — detailed rows with expand + edit
//   Tab 3: Import       — CSV/XLSX bulk upload
//   Tab 4: Roles        — configure roles + env requirement matrix

import React, { useState, useCallback } from 'react';
import {
  Page,
  Header,
  Content,
  Progress,
  ResponseErrorPanel,
} from '@backstage/core-components';
import {
  makeStyles,
  Tabs,
  Tab,
  Box,
  Typography,
  Chip,
} from '@material-ui/core';
import TrackChangesIcon from '@material-ui/icons/TrackChanges';
import GridOnIcon from '@material-ui/icons/GridOn';
import TableChartIcon from '@material-ui/icons/TableChart';
import CloudUploadIcon from '@material-ui/icons/CloudUpload';
import SettingsIcon from '@material-ui/icons/Settings';
import { HeatmapTab } from './HeatmapTab';
import { DetailedTableTab } from './DetailedTableTab'; 
import { ImportTab } from './ImportTab';
import { ConfigureRolesTab } from './ConfigureRolesTab';
import { useAppTrackerData } from './hooks/useEntries';

// ── Styles ────────────────────────────────────────────────────────────────────

const useStyles = makeStyles(theme => ({
  tabsRoot: {
    borderBottom: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
  },
  tabRoot: {
    minWidth: 140,
    textTransform: 'none',
    fontWeight: 500,
    fontSize: '0.875rem',
  },
  tabIcon: {
    marginRight: theme.spacing(0.75),
    fontSize: '1.1rem',
    verticalAlign: 'middle',
  },
  tabPanel: {
    padding: theme.spacing(3),
  },
  headerSubtitle: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    marginTop: theme.spacing(0.5),
  },
  envChip: {
    height: 20,
    fontSize: '0.7rem',
    fontWeight: 600,
  },
}));

// ── Tab panel helper ──────────────────────────────────────────────────────────

interface TabPanelProps {
  children: React.ReactNode;
  value: number;
  index: number;
}

function TabPanel({ children, value, index }: TabPanelProps) {
  const classes = useStyles();
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`app-tracker-tabpanel-${index}`}
      aria-labelledby={`app-tracker-tab-${index}`}
    >
      {value === index && (
        <Box className={classes.tabPanel}>{children}</Box>
      )}
    </div>
  );
}

function a11yProps(index: number) {
  return {
    id: `app-tracker-tab-${index}`,
    'aria-controls': `app-tracker-tabpanel-${index}`,
  };
}

// ── Header subtitle ───────────────────────────────────────────────────────────

function HeaderSubtitle() {
  const classes = useStyles();
  const envs = ['dev', 'uat', 'stg', 'box', 'prd'];

  return (
    <Box className={classes.headerSubtitle}>
      <Typography variant="caption" style={{ color: 'rgba(255,255,255,0.8)' }}>
        Tracking delivery across
      </Typography>
      {envs.map(env => (
        <Chip
          key={env}
          label={env}
          size="small"
          className={classes.envChip}
          style={{
            backgroundColor: 'rgba(255,255,255,0.15)',
            color: 'white',
          }}
        />
      ))}
    </Box>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export function AppTrackerPage() {
  const classes = useStyles();
  const [activeTab, setActiveTab] = useState(0);

  // ── Shared data loaded once at page level ─────────────────────────────────
  // Roles and env-config are shared across Heatmap, Table, SignoffPanel,
  // and ConfigureRoles — load once here and pass down as props.
  const {
    roles,
    envConfig,
    rolesLoading,
    rolesError,
    refreshRoles,
  } = useAppTrackerData();

  const handleTabChange = useCallback(
    (_event: React.ChangeEvent<{}>, newValue: number) => {
      setActiveTab(newValue);
    },
    [],
  );

  // ── Loading / error state for shared data ─────────────────────────────────
  if (rolesLoading) {
    return (
      <Page themeId="tool">
        <Header
          title="App Tracker"
          subtitle={<HeaderSubtitle />}
        />
        <Content>
          <Progress />
        </Content>
      </Page>
    );
  }

  if (rolesError) {
    return (
      <Page themeId="tool">
        <Header
          title="App Tracker"
          subtitle={<HeaderSubtitle />}
        />
        <Content>
          <ResponseErrorPanel error={rolesError} />
        </Content>
      </Page>
    );
  }

  return (
    <Page themeId="tool">
      <Header
        title={
          <Box display="flex" alignItems="center" style={{ gap: 10 }}>
            <TrackChangesIcon style={{ fontSize: 28 }} />
            App Tracker
          </Box>
        }
        subtitle={<HeaderSubtitle />}
      />

      <Content noPadding>
        {/* ── Tab bar ───────────────────────────────────────────────────── */}
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          indicatorColor="primary"
          textColor="primary"
          className={classes.tabsRoot}
          aria-label="App Tracker tabs"
        >
          <Tab
            className={classes.tabRoot}
            label={
              <Box display="flex" alignItems="center">
                <GridOnIcon className={classes.tabIcon} />
                Status Heatmap
              </Box>
            }
            {...a11yProps(0)}
          />
          <Tab
            className={classes.tabRoot}
            label={
              <Box display="flex" alignItems="center">
                <TableChartIcon className={classes.tabIcon} />
                Detailed Table
              </Box>
            }
            {...a11yProps(1)}
          />
          <Tab
            className={classes.tabRoot}
            label={
              <Box display="flex" alignItems="center">
                <CloudUploadIcon className={classes.tabIcon} />
                Import
              </Box>
            }
            {...a11yProps(2)}
          />
          <Tab
            className={classes.tabRoot}
            label={
              <Box display="flex" alignItems="center">
                <SettingsIcon className={classes.tabIcon} />
                Configure Roles
              </Box>
            }
            {...a11yProps(3)}
          />
        </Tabs>

        {/* ── Tab 1: Heatmap ────────────────────────────────────────────── */}
        <TabPanel value={activeTab} index={0}>
          <HeatmapTab
            roles={roles}
            envConfig={envConfig}
          />
        </TabPanel>

        {/* ── Tab 2: Detailed Table ─────────────────────────────────────── */}
        <TabPanel value={activeTab} index={1}>
          <DetailedTableTab
            roles={roles}
            envConfig={envConfig}
          />
        </TabPanel>

        {/* ── Tab 3: Import ─────────────────────────────────────────────── */}
        <TabPanel value={activeTab} index={2}>
          <ImportTab />
        </TabPanel>

        {/* ── Tab 4: Configure Roles ────────────────────────────────────── */}
        <TabPanel value={activeTab} index={3}>
          <ConfigureRolesTab
            roles={roles}
            envConfig={envConfig}
            onRolesChanged={refreshRoles}
          />
        </TabPanel>
      </Content>
    </Page>
  );
}

export default AppTrackerPage;
