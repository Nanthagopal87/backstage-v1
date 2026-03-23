// packages/app/src/components/LaunchPad/KpiCards.tsx

import React from 'react';
import { makeStyles } from '@material-ui/core/styles';
import { Grid, Paper, Typography, CircularProgress } from '@material-ui/core';
import CheckCircleOutlineIcon from '@material-ui/icons/CheckCircleOutline';
import HourglassEmptyIcon from '@material-ui/icons/HourglassEmpty';
import ErrorOutlineIcon from '@material-ui/icons/ErrorOutline';
import StorageIcon from '@material-ui/icons/Storage';
import TimerIcon from '@material-ui/icons/Timer';
import { SummaryStats } from './api';

const useStyles = makeStyles(theme => ({
  card: {
    padding: theme.spacing(3),
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    borderRadius: 12,
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
    boxShadow: '0 2px 8px rgba(0,0,0,0.10)',
  },
  iconWrapper: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    borderRadius: 12,
    marginBottom: theme.spacing(2),
  },
  icon: {
    fontSize: 28,
    color: '#fff',
  },
  value: {
    fontSize: 36,
    fontWeight: 700,
    lineHeight: 1,
    marginBottom: theme.spacing(0.5),
  },
  label: {
    fontSize: 13,
    color: theme.palette.text.secondary,
    fontWeight: 500,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  subtext: {
    fontSize: 12,
    color: theme.palette.text.secondary,
    marginTop: theme.spacing(1),
  },
  accent: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 80,
    height: 80,
    borderRadius: '0 0 0 80px',
    opacity: 0.08,
  },
  loading: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    height: 120,
  },
}));

interface KpiCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  iconBg: string;
  accentColor: string;
}

const KpiCard = ({
  label,
  value,
  subtext,
  icon,
  iconBg,
  accentColor,
}: KpiCardProps) => {
  const classes = useStyles();
  return (
    <Paper className={classes.card} elevation={2}>
      <div
        className={classes.accent}
        style={{ backgroundColor: accentColor }}
      />
      <div
        className={classes.iconWrapper}
        style={{ backgroundColor: iconBg }}
      >
        {icon}
      </div>
      <Typography className={classes.value} style={{ color: accentColor }}>
        {value}
      </Typography>
      <Typography className={classes.label}>{label}</Typography>
      {subtext && (
        <Typography className={classes.subtext}>{subtext}</Typography>
      )}
    </Paper>
  );
};

interface Props {
  stats: SummaryStats | null;
  loading: boolean;
}

function formatMinutes(mins: number | null): string {
  if (mins === null) return '—';
  if (mins < 1) return `${Math.round(mins * 60)}s`;
  if (mins < 60) return `${mins.toFixed(1)}m`;
  return `${(mins / 60).toFixed(1)}h`;
}

export const KpiCards = ({ stats, loading }: Props) => {
  const classes = useStyles();

  if (loading) {
    return (
      <div className={classes.loading}>
        <CircularProgress />
      </div>
    );
  }

  if (!stats) return null;

  return (
    <Grid container spacing={3}>
      {/* Total */}
      <Grid item xs={12} sm={6} md={2}>
        <KpiCard
          label="Total Requests"
          value={stats.total}
          icon={<StorageIcon className={classes.icon} />}
          iconBg="#1976d2"
          accentColor="#1976d2"
        />
      </Grid>

      {/* Pending */}
      <Grid item xs={12} sm={6} md={2}>
        <KpiCard
          label="Pending Approval"
          value={stats.pending}
          subtext="Awaiting platform team"
          icon={<HourglassEmptyIcon className={classes.icon} />}
          iconBg="#f57c00"
          accentColor="#f57c00"
        />
      </Grid>

      {/* Provisioned */}
      <Grid item xs={12} sm={6} md={2}>
        <KpiCard
          label="Provisioned"
          value={stats.provisioned}
          icon={<CheckCircleOutlineIcon className={classes.icon} />}
          iconBg="#388e3c"
          accentColor="#388e3c"
        />
      </Grid>

      {/* Failed */}
      <Grid item xs={12} sm={6} md={2}>
        <KpiCard
          label="Failed"
          value={stats.failed}
          icon={<ErrorOutlineIcon className={classes.icon} />}
          iconBg="#d32f2f"
          accentColor="#d32f2f"
        />
      </Grid>

      {/* Avg Submit to Approve */}
      <Grid item xs={12} sm={6} md={2}>
        <KpiCard
          label="Avg Approval Time"
          value={formatMinutes(stats.avgSubmitToApprove)}
          subtext="Submit → Approve"
          icon={<TimerIcon className={classes.icon} />}
          iconBg="#7b1fa2"
          accentColor="#7b1fa2"
        />
      </Grid>

      {/* Avg End to End */}
      <Grid item xs={12} sm={6} md={2}>
        <KpiCard
          label="Avg End-to-End"
          value={formatMinutes(stats.avgEndToEnd)}
          subtext="Submit → Provisioned"
          icon={<TimerIcon className={classes.icon} />}
          iconBg="#0097a7"
          accentColor="#0097a7"
        />
      </Grid>
    </Grid>
  );
};
