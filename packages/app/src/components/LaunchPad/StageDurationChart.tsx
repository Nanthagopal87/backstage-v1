// packages/app/src/components/LaunchPad/StageDurationChart.tsx

import React from 'react';
import ReactECharts from 'echarts-for-react';
import { Paper, Typography, makeStyles, CircularProgress } from '@material-ui/core';
import { SummaryStats } from './api';

const useStyles = makeStyles(theme => ({
  card: {
    padding: theme.spacing(3),
    borderRadius: 12,
    boxShadow: '0 2px 8px rgba(0,0,0,0.10)',
    height: '100%',
  },
  title: {
    fontSize: 15,
    fontWeight: 600,
    marginBottom: theme.spacing(2),
    color: theme.palette.text.primary,
  },
  subtitle: {
    fontSize: 12,
    color: theme.palette.text.secondary,
    marginBottom: theme.spacing(1),
    marginTop: -theme.spacing(1),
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

interface Props {
  stats: SummaryStats | null;
  loading: boolean;
}

function formatMinutes(mins: number | null): string {
  if (mins === null || mins === undefined) return '0';
  return parseFloat(mins.toFixed(2)) as unknown as string;
}

function formatLabel(mins: number | null): string {
  if (mins === null || mins === undefined) return '—';
  if (mins < 1) return `${Math.round(mins * 60)}s`;
  if (mins < 60) return `${mins.toFixed(1)}m`;
  return `${(mins / 60).toFixed(1)}h`;
}

export const StageDurationChart = ({ stats, loading }: Props) => {
  const classes = useStyles();

  if (loading) {
    return (
      <Paper className={classes.card}>
        <Typography className={classes.title}>Avg Stage Duration</Typography>
        <div className={classes.loading}>
          <CircularProgress />
        </div>
      </Paper>
    );
  }

  if (!stats) {
    return (
      <Paper className={classes.card}>
        <Typography className={classes.title}>Avg Stage Duration</Typography>
        <div className={classes.empty}>
          <Typography>No data available</Typography>
        </div>
      </Paper>
    );
  }

  const stages = [
    {
      name: 'Submit → Approve',
      value: formatMinutes(stats.avgSubmitToApprove),
      label: formatLabel(stats.avgSubmitToApprove),
      color: '#7b1fa2',
    },
    {
      name: 'Approve → Provision',
      value: formatMinutes(stats.avgApproveToProvision),
      label: formatLabel(stats.avgApproveToProvision),
      color: '#f57c00',
    },
    {
      name: 'End-to-End',
      value: formatMinutes(stats.avgEndToEnd),
      label: formatLabel(stats.avgEndToEnd),
      color: '#1976d2',
    },
  ];

  const option = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const p = params[0];
        const stage = stages[p.dataIndex];
        return `${p.name}<br/><b>${stage.label}</b>`;
      },
    },
    grid: {
      left: '3%',
      right: '8%',
      bottom: '3%',
      top: '8%',
      containLabel: true,
    },
    xAxis: {
      type: 'value',
      name: 'Minutes',
      nameLocation: 'end',
      nameTextStyle: {
        fontSize: 11,
        color: '#888',
      },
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
      data: stages.map(s => s.name),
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
        name: 'Duration',
        type: 'bar',
        barWidth: 32,
        data: stages.map((s, i) => ({
          value: s.value,
          itemStyle: {
            color: s.color,
            borderRadius: [0, 6, 6, 0],
          },
          label: {
            show: true,
            position: 'right',
            formatter: () => stages[i].label,
            fontSize: 12,
            fontWeight: 600,
            color: s.color,
          },
        })),
        label: {
          show: true,
          position: 'right',
        },
      },
    ],
  };

  return (
    <Paper className={classes.card}>
      <Typography className={classes.title}>Avg Stage Duration</Typography>
      <Typography className={classes.subtitle}>
        Average time spent at each stage across all requests
      </Typography>
      <ReactECharts
        option={option}
        style={{ height: 300 }}
        notMerge
        lazyUpdate
      />
    </Paper>
  );
};
