/*
 * Hi!
 *
 * Note that this is an EXAMPLE Backstage backend. Please check the README.
 *
 * Happy hacking!
 */

import { createBackend } from '@backstage/backend-defaults';
import { KeycloakCustomProvider } from './keycloakProvider';
import { coreServices, createBackendModule } from '@backstage/backend-plugin-api';
import { catalogProcessingExtensionPoint } from '@backstage/plugin-catalog-node/alpha';

//import { repoProvisionerPlugin } from './plugins/repoProvisioner';
import { repoProvisionerPlugin } from './repoProvisioner';

import { launchPadPlugin } from './plugins/launchpad';
import { appTrackerPlugin } from './plugins/appTracker/appTracker';



const keycloakCustomModule = createBackendModule({
  pluginId: 'catalog',
  moduleId: 'keycloak-custom-provider',
  register(reg) {
    reg.registerInit({
      deps: {
        catalog: catalogProcessingExtensionPoint,
        logger: coreServices.logger,
        config: coreServices.rootConfig,
        scheduler: coreServices.scheduler,
      },
      async init({ catalog, logger, config, scheduler }) {
        const provider = new KeycloakCustomProvider({
          baseUrl: config.getString('catalog.providers.keycloakOrg.default.baseUrl'),
          realm: config.getString('catalog.providers.keycloakOrg.default.realm'),
          clientId: config.getString('catalog.providers.keycloakOrg.default.clientId'),
          clientSecret: config.getString('catalog.providers.keycloakOrg.default.clientSecret'),
          logger,
        });

        catalog.addEntityProvider(provider);

        await scheduler.scheduleTask({
          id: 'keycloak-custom-provider-refresh',
          frequency: { minutes: 5 },
          timeout: { minutes: 3 },
          initialDelay: { seconds: 15 },
          fn: async () => {
            await provider.refresh();
          },
        });
      },
    });
  },
});

const backend = createBackend();

backend.add(import('@backstage/plugin-app-backend'));
backend.add(import('@backstage/plugin-proxy-backend'));

// scaffolder plugin
backend.add(import('@backstage/plugin-scaffolder-backend'));
backend.add(import('@backstage/plugin-scaffolder-backend-module-github'));
backend.add(
  import('@backstage/plugin-scaffolder-backend-module-notifications'),
);

// techdocs plugin
backend.add(import('@backstage/plugin-techdocs-backend'));

// auth plugin
backend.add(import('@backstage/plugin-auth-backend'));
// See https://backstage.io/docs/backend-system/building-backends/migrating#the-auth-plugin
backend.add(import('@backstage/plugin-auth-backend-module-guest-provider'));
// See https://backstage.io/docs/auth/guest/provider

// catalog plugin
backend.add(import('@backstage/plugin-catalog-backend'));
backend.add(
  import('@backstage/plugin-catalog-backend-module-scaffolder-entity-model'),
);

// See https://backstage.io/docs/features/software-catalog/configuration#subscribing-to-catalog-errors
backend.add(import('@backstage/plugin-catalog-backend-module-logs'));

// permission plugin
backend.add(import('@backstage/plugin-permission-backend'));
// See https://backstage.io/docs/permissions/getting-started for how to create your own permission policy
backend.add(
  import('@backstage/plugin-permission-backend-module-allow-all-policy'),
);

// search plugin
backend.add(import('@backstage/plugin-search-backend'));

// search engine
// See https://backstage.io/docs/features/search/search-engines
backend.add(import('@backstage/plugin-search-backend-module-pg'));

// search collators
backend.add(import('@backstage/plugin-search-backend-module-catalog'));
backend.add(import('@backstage/plugin-search-backend-module-techdocs'));

// kubernetes plugin
backend.add(import('@backstage/plugin-kubernetes-backend'));

// notifications and signals plugins
backend.add(import('@backstage/plugin-notifications-backend'));
backend.add(import('@backstage/plugin-signals-backend'));

//keycloak plugin
//backend.add(import('@backstage-community/plugin-catalog-backend-module-keycloak'));
backend.add(keycloakCustomModule);
backend.add(import('@backstage/plugin-catalog-backend-module-gitlab'));

backend.add(import('@immobiliarelabs/backstage-plugin-gitlab-backend'));

// ✅ Add — must be registered BEFORE repoProvisionerPlugin
// so the store is initialized before the webhook handler tries to use it
backend.add(launchPadPlugin);
// ✅ Add repo provisioner
backend.add(repoProvisionerPlugin);

// ✅ Add this import
backend.add(
  import('@backstage/plugin-scaffolder-backend-module-gitlab')
);

// ── Repo Provisioner plugin ───────────────────────────────────────────────────
// Webhook listener — triggers repo creation on MR merge in platform/repo-requests
//backend.add(repoProvisionerPlugin);
 
// ── App Tracker plugin ────────────────────────────────────────────────────────
// Org-wide app delivery status tracking across dev→uat→stg→box→prd
// Includes: heatmap, signoff chain, CSV/XLSX import, configurable roles
backend.add(appTrackerPlugin);                                          // ← new

backend.start();
