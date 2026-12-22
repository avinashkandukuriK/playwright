import { test as ui } from './ui.fixture';
import { env } from '../config/env';

type Role = 'standard' | 'locked';

// Login and checkout intentionally exercise fresh browser contexts.
export const test = ui.extend<{ signInAs: (role: Role) => Promise<void> }>({
  signInAs: async ({ app }, use) => {
    await use(async (role) => {
      const username = role === 'locked' ? 'locked_out_user' : env.credentials.username;
      await app.signIn(username, env.credentials.password);
    });
  }
});
