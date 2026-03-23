// packages/app/src/plugin.ts
//
// Backstage frontend plugin registration for App Tracker.
// This file registers the plugin and its route extension so Backstage
// can discover and render the AppTrackerPage at /app-tracker.

import {
  createPlugin,
  createRoutableExtension,
  createRouteRef,
} from '@backstage/core-plugin-api';

// ── Route ref ─────────────────────────────────────────────────────────────────
// Used internally for navigation and link generation within the plugin.

export const appTrackerRouteRef = createRouteRef({
  id: 'app-tracker',
});

// ── Plugin registration ───────────────────────────────────────────────────────

export const appTrackerPlugin = createPlugin({
  id: 'app-tracker',
  routes: {
    root: appTrackerRouteRef,
  },
});

// ── Routable extension ────────────────────────────────────────────────────────
// Creates the page component that Backstage loads when navigating to /app-tracker.
// The component is lazy-loaded — only fetched when the route is first visited.

export const AppTrackerPage = appTrackerPlugin.provide(
  createRoutableExtension({
    name: 'AppTrackerPage',
    component: () =>
      import('./components/AppTracker').then(m => m.AppTrackerPage),
    mountPoint: appTrackerRouteRef,
  }),
);