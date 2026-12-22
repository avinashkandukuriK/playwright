import checkout from '../../test-data/common/checkout.json';
import * as allure from 'allure-js-commons';
import { test } from '../../src/fixtures/auth.fixture';

test.describe('@ui @reference @web @regression @smoke SauceDemo checkout', () => {
  test('E2E-001 @e2e standard user can complete a checkout', async ({ app, signInAs }) => {
    await allure.feature('Shopping');
    await allure.story('Checkout');
    await allure.severity('critical');
    const { product, customer } = checkout;
    await test.step('Sign in and open inventory', async () => {
      await signInAs('standard');
      await app.inventory.expectLoaded();
    });
    await test.step('Verify the selected product in the cart', async () => {
      await app.inventory.addProduct(product);
      await app.inventory.openCart();
      await app.cart.expectProduct(product);
      await app.cart.checkout();
    });
    await test.step('Submit the order and verify confirmation', async () => {
      await app.checkout.enterCustomerInfo(customer.firstName, customer.lastName, customer.postalCode);
      await app.checkout.finishOrder();
      await app.checkout.expectOrderComplete();
    });
  });
});
