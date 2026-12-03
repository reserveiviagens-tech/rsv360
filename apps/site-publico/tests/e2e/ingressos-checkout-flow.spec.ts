import { test, expect } from '@playwright/test';

test.describe('Ingressos Checkout E2E — Fluxo completo de compra e rascunho', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('seleciona data, adiciona ingressos e carrega tela de checkout com dados válidos', async ({ page }) => {
    await page.goto('/ingressos?city=caldas-novas');
    await expect(page.getByTestId('rsv-ingressos-shell')).toBeVisible({ timeout: 30_000 });

    // 1. Abrir seletor de data
    await page.getByTestId('ingressos-hero-date-trigger').click();
    await expect(page.getByTestId('ingressos-hero-demand-calendar')).toBeVisible();

    // 2. Escolher um dia disponível
    const selectable = page.locator('[data-testid^="ingressos-hero-demand-day-"]:not([disabled])').first();
    await expect(selectable).toBeVisible();
    await selectable.click();
    await page.keyboard.press('Escape');

    // 3. Adicionar quantidade de ingresso
    const incBtn = page.getByRole('button', { name: 'Aumentar quantidade' }).first();
    await expect(incBtn).toBeVisible();
    await incBtn.click();

    // 4. Iniciar checkout
    await page.getByTestId('ingressos-begin-checkout').click();

    // Se houver upsell modal, avança
    const upsell = page.getByTestId('ingressos-pre-checkout-upsell-modal');
    if (await upsell.isVisible().catch(() => false)) {
      await page.getByTestId('ingressos-upsell-continue').click();
    }

    // 5. Validar que chegamos na tela de checkout com layout e resumo corretos
    await expect(page).toHaveURL(/\/ingressos\/checkout/, { timeout: 15_000 });
    await expect(page.getByTestId('ingressos-checkout-page')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: /Checkout de ingressos/i })).toBeVisible();
  });
});
