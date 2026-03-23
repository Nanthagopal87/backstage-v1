// packages/app/src/components/LaunchPad/TeamChart.tsx

import React from 'react';
import ReactECharts from 'echarts-for-react';
import {
  Paper,
  Typography,
  makeStyles,
  CircularProgress,
} from '@material-ui/core';
import { TeamStat } from './api';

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

// Colour palette for teams — cycles if more than 8 teams
const TEAM_COLORS = [
  '#1976d2',
  '#388e3c',
  '#7b1fa2',
  '#f57c00',
  '#0097a7',
  '#d32f2f',
  '#5d4037',
  '#455a64',
  '#c2185b',
  '#fbc02d',
];

function cleanTeamName(name: string): string {
  return name
    .replace('group:default/', '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

interface Props {
  data: TeamStat[];
  loading: boolean;
}

export const TeamChart = ({ data, loading }: Props) => {
  const classes = useStyles();

  if (loading) {
    return (
      <Paper className={classes.card}>
        <Typography className={classes.title}>Requests by Team</Typography>
        <div className={classes.loading}>
          <CircularProgress />
        </div>
      </Paper>
    );
  }

  if (!data || data.length === 0) {
    return (
      <Paper className={classes.card}>
        <Typography className={classes.title}>Requests by Team</Typography>
        <div className={classes.empty}>
          <Typography>No team data available</Typography>
        </div>
      </Paper>
    );
  }

  const total = data.reduce((sum, d) => sum + d.count, 0);

  const pieData = data.map((d, i) => ({
    name: cleanTeamName(d.owner_team),
    value: d.count,
    itemStyle: {
      color: TEAM_COLORS[i % TEAM_COLORS.length],
    },
  }));

  const option = {
    tooltip: {
      trigger: 'item',
      formatter: (params: any) =>
        `<b>${params.name}</b><br/>` +
        `Repos: <b>${params.value}</b><br/>` +
        `Share: <b>${params.percent}%</b>`,
    },
    legend: {
      orient: 'vertical',
      right: '5%',
      top: 'center',
      itemGap: 10,
      textStyle: {
        fontSize: 12,
        color: '#555',
      },
      formatter: (name: string) => {
        const item = pieData.find(d => d.name === name);
        if (!item) return name;
        const pct = ((item.value / total) * 100).toFixed(1);
        return `${name}  (${item.value} · ${pct}%)`;
      },
    },
    series: [
      {
        name: 'Requests by Team',
        type: 'pie',
        radius: ['40%', '70%'],   // donut style
        center: ['35%', '50%'],   // shift left to give legend room
        avoidLabelOverlap: true,
        label: {
          show: false,            // labels on legend only
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 14,
            fontWeight: 700,
            formatter: (params: any) =>
              `${params.name}\n${params.value} repos`,
          },
          itemStyle: {
            shadowBlur: 10,
            shadowOffsetX: 0,
            shadowColor: 'rgba(0,0,0,0.3)',
          },
        },
        labelLine: {
          show: false,
        },
        data: pieData,
      },
    ],
  };

  return (
    <Paper className={classes.card}>
      <Typography className={classes.title}>Requests by Team</Typography>
      <Typography className={classes.subtitle}>
        Total repo requests per owning team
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
