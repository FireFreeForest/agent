import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { DuckDBStore } from '@mastra/duckdb';
import { MastraCompositeStore } from '@mastra/core/storage';
import {
  MastraStorageExporter,
  MastraPlatformExporter,
  Observability,
  SensitiveDataFilter,
} from '@mastra/observability';
import { dataAnalyst } from './agents/data-analyst';
import { createServerAuth } from './auth';
import { PrivateGateway, validatePrivateGatewayModels } from './gateways/private-gateway';

await validatePrivateGatewayModels();

function getCorsOptions() {
  const origins = (process.env.CORS_ORIGIN ?? '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const origin = origins.includes('*')
    ? '*'
    : origins.length === 1
      ? origins[0]
      : origins;

  return {
    origin,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: [
      'Content-Type',
      'Authorization',
      'A2A-Version',
      'x-mastra-client-type',
      'x-mastra-dev-playground',
    ],
    exposeHeaders: ['Content-Length', 'X-Requested-With'],
    credentials: origin !== '*',
  };
}

export const mastra = new Mastra({
  bundler: {
    externals: ['@duckdb/node-bindings'],
  },
  server: {
    auth: createServerAuth(),
    cors: getCorsOptions(),
  },
  agents: { dataAnalyst },
  gateways: {
    private: new PrivateGateway(),
  },
  storage: new MastraCompositeStore({
    id: 'composite-storage',
    default: new LibSQLStore({
      id: 'mastra-storage',
      url: process.env.TURSO_DATABASE_URL || 'file:./mastra.db',
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    }),
    domains: {
      observability: await new DuckDBStore().getStore('observability'),
    },
  }),
  observability: new Observability({
    configs: {
      default: {
        serviceName: 'mastra',
        exporters: [new MastraStorageExporter(), new MastraPlatformExporter()],
        spanOutputProcessors: [new SensitiveDataFilter()],
      },
    },
  }),
});
