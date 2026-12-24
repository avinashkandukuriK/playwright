// Used by stop.test.cjs. This run never finishes on its own.
module.exports = { testDir: __dirname, testMatch: 'long.spec.cjs', timeout: 0, workers: 1, reporter: 'line',
  outputDir: process.env.LONG_RUN_DIR };
