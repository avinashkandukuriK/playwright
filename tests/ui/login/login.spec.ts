import * as allure from 'allure-js-commons';
import { test } from '../../../src/fixtures/auth.fixture';

test.describe('@ui @reference @web @regression SauceDemo login', () => {
  test('UI-001 @smoke standard user can login and see inventory', async ({ app, signInAs }) => {
    await allure.feature('Login');
    await allure.story('Authentication');
    await signInAs('standard');
    await app.inventory.expectLoaded();
  });

  test('UI-002 @negative locked user cannot login', async ({ app, signInAs }) => {
    await allure.feature('Login');
    await allure.story('Authentication');
    await signInAs('locked');
    await app.login.expectLoginError('Sorry, this user has been locked out.');
  });
});
