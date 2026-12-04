/* eslint-disable no-console */
const fs = require('fs');
const crypto = require('crypto');
const { spawnSync, spawn } = require('child_process');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

async function start() {
  // Persist the signing key across image updates and container recreation.
  const secretPath = '/app/runtime/app-secret';
  if (!fs.existsSync(secretPath)) {
    fs.writeFileSync(secretPath, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  }
  process.env.APP_SECRET = fs.readFileSync(secretPath, 'utf8').trim();

  const prisma = new PrismaClient();
  try {
    const [result] = await prisma.$queryRaw`SELECT to_regclass('public."user"')::text AS name`;
    const freshDatabase = result.name === null;
    const migration = spawnSync('npm', ['run', 'check-db'], {
      stdio: 'inherit',
      env: process.env,
    });
    if (migration.status !== 0) throw new Error('Database migration failed');

    // Only a fresh database gets admin/admin. Never reset an existing password.
    if (freshDatabase) {
      await prisma.user.update({
        where: { username: 'admin' },
        data: { password: await bcrypt.hash('admin', 10) },
      });
      console.log('Initial administrator account created: admin');
    }
  } finally {
    await prisma.$disconnect();
  }

  for (const script of ['check-env', 'update-tracker', 'set-routes-manifest']) {
    const result = spawnSync('npm', ['run', script], { stdio: 'inherit', env: process.env });
    if (result.status !== 0) throw new Error(`Startup step failed: ${script}`);
  }
  const server = spawn(process.execPath, ['server.js'], {
    stdio: 'inherit',
    env: process.env,
  });
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => server.kill(signal));
  }
  server.on('error', error => {
    console.error(error);
    process.exit(1);
  });
  server.on('exit', code => process.exit(code ?? 1));
}

start().catch(error => {
  console.error(error);
  process.exit(1);
});
