import { expect, type Page } from '@playwright/test';

export class SauceCartPage {
  constructor(private readonly page: Page) {}

  async expectProduct(productName: string): Promise<void> {
    await expect(this.page.locator('[data-test="title"]')).toHaveText('Your Cart');
    const products = this.page.locator('.cart_list [data-test="inventory-item-name"]');
    await expect(products).toContainText([productName]);
  }

  async checkout(): Promise<void> {
    await this.page.locator('[data-test="checkout"]').click();
  }
}
