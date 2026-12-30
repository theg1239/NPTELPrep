import { execFileSync } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const db = await PGlite.create();
const schema = execFileSync(
  'node_modules/.bin/prisma',
  ['migrate', 'diff', '--from-empty', '--to-schema', 'prisma/schema.prisma', '--script'],
  { encoding: 'utf8' }
);
await db.exec(schema);
const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 55439, maxConnections: 8 });
await server.start();
console.log('Local PostgreSQL listening on 127.0.0.1:55439');
async function stop() {
  await server.stop();
  await db.close();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
