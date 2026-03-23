// packages/app/src/components/LaunchPad/TimelineChart.tsx

import React from 'react';
import ReactECharts from 'echarts-for-react';
import {
  Paper,
  Typography,
  makeStyles,
  CircularProgress,
  Chip,
} from '@material-ui/core';
import { LaunchPadRequest } from './api';

const useStyles = makeStyles(theme => ({
  card: {
    padding: theme.spacing(3),
    borderRadius: 12,
    boxShadow: '0 2px 8px rgba(0,0,0,0.10)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing(2),
  },
  title: {
    fontSize: 15,
    fontWeight: 600,
    color: theme.palette.text.primary,
  },
  subtitle: {
    fontSize: 12,
    color: theme.palette.text.secondary,
    marginBottom: theme.spacing(2),
    marginTop: -theme.spacing(1),
  },
  legend: {
    display: 'flex',
    gap: theme.spacing(1),
    flexWrap: 'wrap',
    marginBottom: theme.spacing(2),
  },
  loading: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    height: 300,
  },
  empty: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    height: 300,
    color: theme.palette.text.secondary,
  },
}));

const STATUS_COLORS: Record<string, string> = {
  pending: '#f57c00',
  provisioning: '#7b1fa2',
  provisioned: '#388e3c',
  failed: '#d32f2f',
};

const STAGE_COLORS = {
  waitApproval: '#7b1fa2',
  provisioning: '#f57c00',
  total: '#1976d2',
};

interface Props {
  requests: LaunchPadRequest[];
  loading: boolean;
}

function diffMinutes(start: string | null, end: string | null): number {
  if (!start || !end) return 0;
  return (new Date(end).getTime() - new Date(start).getTime()) / 60000;
}

function formatMinutes(mins: number): string {
  if (mins < 1) return `${Math.round(mins * 60)}s`;
  if (mins < 60) return `${mins.toFixed(1)}m`;
  return `${(mins / 60).toFixed(1)}h`;
}

export const TimelineChart = ({ requests, loading }: Props) => {
  const classes = useStyles();

  if (loading) {
    return (
      <Paper className={classes.card}>
        <Typography className={classes.title}>Request Timeline</Typography>
        <div className={classes.loading}>
          <CircularProgress />
        </div>
      </Paper>
    );
  }

  if (!requests || requests.length === 0) {
    return (
      <Paper className={classes.card}>
        <Typography className={classes.title}>Request Timeline</Typography>
        <div className={classes.empty}>
          <Typography>No requests to display</Typography>
        </div>
      </Paper>
    );
  }

  // Build per-request data for the Gantt
  // Each request gets up to 2 bars:
  //   Bar 1: Submit → Approve  (waiting for approval)
  //   Bar 2: Approve → Provision (provisioning time)
  const repoNames = requests.map(r => r.repo_name);

  const waitApprovalData = requests.map((r, i) => {
    const duration = diffMinutes(r.submitted_at, r.approved_at ?? r.updated_at);
    return {
      value: [i, 0, duration > 0 ? duration : 0.1],
      itemStyle: { color: STAGE_COLORS.waitApproval, borderRadius: 4 },
      label: {
        show: duration > 0.5,
        formatter: () => formatMinutes(duration),
        fontSize: 10,
        color: '#fff',
      },
    };
  });

  const provisioningData = requests.map((r, i) => {
    const duration = diffMinutes(r.approved_at, r.provisioned_at);
    return {
      value: [i, diffMinutes(r.submitted_at, r.approved_at ?? r.updated_at), duration > 0 ? duration : 0],
      itemStyle: {
        color:
          r.status === 'failed'
            ? STATUS_COLORS.failed
            : STAGE_COLORS.provisioning,
        borderRadius: 4,
      },
      label: {
        show: duration > 0.01,
        formatter: () => formatMinutes(duration),
        fontSize: 10,
        color: '#fff',
      },
    };
  });

  const option = {
    tooltip: {
      trigger: 'item',
      formatter: (params: any) => {
        const idx = params.value[0];
        const r = requests[idx];
        const stageDuration = params.value[2];
        const stageName =
          params.seriesName === 'Waiting Approval'
            ? 'Waiting Approval'
            : r.status === 'failed'
            ? 'Failed'
            : 'Provisioning';

        return `
          <b>${r.repo_name}</b><br/>
          Stage: ${stageName}<br/>
          Duration: <b>${formatMinutes(stageDuration)}</b><br/>
          Status: <b>${r.status}</b><br/>
          ${r.owner_team ? `Owner: ${r.owner_team.replace('group:default/', '')}` : ''}
        `;
      },
    },
    grid: {
      left: '2%',
      right: '5%',
      top: '5%',
      bottom: '8%',
      containLabel: true,
    },
    xAxis: {
      type: 'value',
      name: 'Minutes',
      nameLocation: 'end',
      nameTextStyle: { fontSize: 11, color: '#888' },
      axisLabel: {
        fontSize: 11,
        formatter: (val: number) =>
          val < 1 ? `${Math.round(val * 60)}s` : `${val}m`,
      },
      splitLine: {
        lineStyle: { type: 'dashed', color: '#e0e0e0' },
      },
    },
    yAxis: {
      type: 'category',
      data: repoNames,
      axisLabel: {
        fontSize: 12,
        color: '#555',
        fontWeight: 500,
      },
      axisTick: { show: false },
      axisLine: { show: false },
    },
    series: [
      {
        name: 'Waiting Approval',
        type: 'bar',
        stack: 'timeline',
        barWidth: 24,
        label: { show: false },
        data: waitApprovalData,
      },
      {
        name: 'Provisioning',
        type: 'bar',
        stack: 'timeline',
        barWidth: 24,
        label: { show: false },
        data: provisioningData,
      },
    ],
  };

  const chartHeight = Math.max(300, requests.length * 52 + 80);

  return (
    <Paper className={classes.card}>
      <div className={classes.header}>
        <Typography className={classes.title}>Request Timeline</Typography>
      </div>
      <Typography className={classes.subtitle}>
        Time spent at each stage per request
      </Typography>

      {/* Legend */}
      <div className={classes.legend}>
        <Chip
          size="small"
          label="Waiting Approval"
          style={{
            backgroundColor: STAGE_COLORS.waitApproval,
            color: '#fff',
            fontWeight: 600,
            fontSize: 11,
          }}
        />
        <Chip
          size="small"
          label="Provisioning"
          style={{
            backgroundColor: STAGE_COLORS.provisioning,
            color: '#fff',
            fontWeight: 600,
            fontSize: 11,
          }}
        />
        <Chip
          size="small"
          label="Failed"
          style={{
            backgroundColor: STATUS_COLORS.failed,
            color: '#fff',
            fontWeight: 600,
            fontSize: 11,
          }}
        />
      </div>

      <ReactECharts
        option={option}
        style={{ height: chartHeight }}
        notMerge
        lazyUpdate
      />
    </Paper>
  );
};
