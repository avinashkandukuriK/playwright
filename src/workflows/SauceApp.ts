import type { Page } from '@playwright/test';
import { SauceCartPage } from '../pages/cart/CartPage';
import { SauceCheckoutPage } from '../pages/checkout/CheckoutPage';
import { SauceInventoryPage } from '../pages/inventory/InventoryPage';
import { SauceLoginPage } from '../pages/login/LoginPage';

export class SauceApp {
  readonly login: SauceLoginPage;
  readonly inventory: SauceInventoryPage;
  readonly cart: SauceCartPage;
  readonly checkout: SauceCheckoutPage;

  async signIn(username: string, password: string) {
    await this.login.goto();
    await this.login.login(username, password);
  }

  constructor(page: Page) {
    this.login = new SauceLoginPage(page);
    this.inventory = new SauceInventoryPage(page);
    this.cart = new SauceCartPage(page);
    this.checkout = new SauceCheckoutPage(page);
  }
}
