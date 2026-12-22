import { test as base } from '@playwright/test';
import { EvidenceManager } from '../reporting/EvidenceManager';
import { CleanupManager } from '../data/cleanup/CleanupManager';

export const test = base.extend<{ evidence: EvidenceManager; cleanup: CleanupManager }>({
  evidence: async ({}, use, info) => {
    await use(new EvidenceManager(info));
  },
  cleanup: async ({}, use) => {
    const registry = new CleanupManager();
    try {
      await use(registry);
    } finally {
      await registry.run();
    }
  }
});
export { expect } from '@playwright/test';
