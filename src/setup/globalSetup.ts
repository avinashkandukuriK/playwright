import { existsSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

import { reportRoot } from '../config/env';
import { startDemo } from './demo';

export default async function globalSetup() {
  prepareReports();
  return startDemo();
}

function prepareReports(): void {
  const dir = join(reportRoot, 'allure-results');
  if (!existsSync(dir)) return;
  for (const file of readdirSync(dir, { withFileTypes: true })) {
    if (
      file.isFile() &&
      /^(?:[a-f0-9-]+-(?:result|container)\.json|[a-f0-9-]+-attachment\..+|environment\.properties|categories\.json)$/i.test(
        file.name
      )
    ) {
      unlinkSync(join(dir, file.name));
    }
  }
}
