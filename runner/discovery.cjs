// A list-only Playwright reporter. Do not send absolute paths, source or fixture values.
const path = require('node:path');
const tags = new Set(['@smoke', '@api', '@ui', '@web', '@reference', '@negative', '@regression']);
class InventoryReporter {
  onError() { this.failed = true; }
  onBegin(config, suite) {
    const items = new Map();
    for (const test of suite.allTests()) {
      const project = test.parent.project()?.name;
      const matching = test.tags.filter(t => tags.has(t));
      if (!matching.length || !project || project === 'framework') continue;
      const key = [path.relative(config.rootDir, test.location.file), test.location.line, test.title].join(':');
      const item = items.get(key) || { name: test.title, tags: matching, projects: [] };
      if (!item.projects.includes(project)) item.projects.push(project);
      items.set(key, item);
    }
    this.items = [...items.values()];
  }
  onEnd(result) {
    if (!this.failed && result.status === 'passed') {
      console.log('TESTMATE_INVENTORY=' + JSON.stringify(this.items));
    }
  }
}
module.exports = InventoryReporter;
