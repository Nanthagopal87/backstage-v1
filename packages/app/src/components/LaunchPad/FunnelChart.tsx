// packages/app/src/components/LaunchPad/FunnelChart.tsx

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

export const FunnelChart = ({ stats, loading }: Props) => {
  const classes = useStyles();

  if (loading) {
    return (
      <Paper className={classes.card}>
        <Typography className={classes.title}>Request Pipeline</Typography>
        <div className={classes.loading}>
          <CircularProgress />
        </div>
      </Paper>
    );
  }

  if (!stats) {
    return (
      <Paper className={classes.card}>
        <Typography className={classes.title}>Request Pipeline</Typography>
        <div className={classes.empty}>
          <Typography>No data available</Typography>
        </div>
      </Paper>
    );
  }

  const total = stats.total || 1; // avoid division by zero

  const option = {
    tooltip: {
      trigger: 'item',
      formatter: (params: any) =>
        `${params.name}: <b>${params.value}</b> requests`,
    },
    series: [
      {
        name: 'Request Pipeline',
        type: 'funnel',
        left: '10%',
        width: '80%',
        top: 20,
        bottom: 20,
        min: 0,
        max: total,
        minSize: '10%',
        maxSize: '100%',
        sort: 'none',
        gap: 6,
        label: {
          show: true,
          position: 'inside',
          formatter: (params: any) =>
            `${params.name}\n${params.value}`,
          fontSize: 13,
          fontWeight: 600,
          color: '#fff',
        },
        itemStyle: {
          borderWidth: 0,
          borderRadius: 6,
        },
        emphasis: {
          label: {
            fontSize: 15,
          },
        },
        data: [
          {
            value: stats.total,
            name: 'Submitted',
            itemStyle: { color: '#1976d2' },
          },
          {
            value: stats.provisioning + stats.provisioned + stats.failed,
            name: 'Approved',
            itemStyle: { color: '#7b1fa2' },
          },
          {
            value: stats.provisioned + stats.failed,
            name: 'Provisioning',
            itemStyle: { color: '#f57c00' },
          },
          {
            value: stats.provisioned,
            name: 'Provisioned',
            itemStyle: { color: '#388e3c' },
          },
        ],
      },
    ],
  };

  return (
    <Paper className={classes.card}>
      <Typography className={classes.title}>Request Pipeline</Typography>
      <ReactECharts
        option={option}
        style={{ height: 300 }}
        notMerge
        lazyUpdate
      />
    </Paper>
  );
};
