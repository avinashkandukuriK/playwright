const { test } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { renameSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

test('keeps running with a helper process', async () => {
  const forever = 'setInterval(() => {}, 1000)';
  // Like a browser: separate group on POSIX, plain child on Windows.
  const helper = spawn(process.execPath, ['-e', forever], {
    detached: process.platform !== 'win32', stdio: 'ignore', windowsHide: true
  });
  const file = join(process.env.LONG_RUN_DIR, 'pids.json');
  writeFileSync(file + '.tmp', JSON.stringify([process.ppid, process.pid, helper.pid]));
  renameSync(file + '.tmp', file);
  await new Promise(() => {});
});
