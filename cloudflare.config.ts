import { bindings, defineConfig, defineWorker } from 'cf/config';

function hyperdrive(mode?: string) {
  if (!mode || mode === 'preview' || mode === 'development') {
    return bindings.hyperdrive({ id: '0'.repeat(32) });
  }
  const id = process.env['HYPERDRIVE_ID'];
  if (!id || !/^[a-f0-9]{32}$/i.test(id) || /^0+$/.test(id)) {
    throw new Error('Set HYPERDRIVE_ID to a provisioned Hyperdrive ID');
  }
  return bindings.hyperdrive({ id });
}

export default defineConfig(({ mode }) => ({
  worker: defineWorker({
    name: 'nptelprep',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-17',
    compatibilityFlags: ['nodejs_compat'],
    assets: { htmlHandling: 'none', notFoundHandling: 'none' },
    domains: ['nptelprep.in', 'www.nptelprep.in'],
    workersDev: true,
    env: {
      ASSETS: bindings.assets(),
      REPORT_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 10, period: 60 } }),
      COURSE_DATA: bindings.r2({ name: 'nptelprep-data' }),
      HYPERDRIVE: hyperdrive(mode),
      ...(process.env['ENABLE_GOOGLE_AUTH'] === 'true'
        ? {
            GOOGLE_CLIENT_ID: bindings.secret(),
            GOOGLE_CLIENT_SECRET: bindings.secret(),
            NEXTAUTH_URL: bindings.secret(),
            NEXTAUTH_SECRET: bindings.secret(),
            ...(process.env['ENABLE_ADMINS'] === 'true' ? { ADMIN_EMAILS: bindings.secret() } : {}),
          }
        : {}),
    },
  }),
}));
