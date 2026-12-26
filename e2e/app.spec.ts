import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SHOTS_DIR = join(process.cwd(), 'docs', 'screenshots');
mkdirSync(SHOTS_DIR, { recursive: true });

test('full Ramino Pokerato flow and screenshots', async ({ page }, testInfo) => {
  const name = testInfo.project.name;
  const isMobile = name !== 'macbook-pro';
  const prefix = name === 'iphone-15' ? 'iphone' : name === 'iphone-16-landscape' ? 'iphone-landscape' : 'mac';

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Il vero Ramino Pokerato/i })).toBeVisible();
  await page.screenshot({ path: join(SHOTS_DIR, `${prefix}-lobby.png`), fullPage: false });

  // Browse 300 bots view
  await page.getByRole('button', { name: /300 Bot/i }).click();
  await expect(page.getByText(/300 Bot Unici/i)).toBeVisible();
  if (!isMobile) {
    await page.screenshot({ path: join(SHOTS_DIR, `${prefix}-bots.png`), fullPage: false });
  }

  // Return to Lobby and start 8-hand game
  await page.getByRole('button', { name: /Gioca/i }).first().click();
  await page.getByRole('button', { name: /Partita Completa \(8 Mani\)/i }).click();
  await expect(page.getByText(/Mano 1\/8/i)).toBeVisible();

  // Wait briefly for first bot turns if human is not dealer+1
  await page.waitForTimeout(1600);

  // Trigger Tutor hint
  await page.getByRole('button', { name: /Suggerimento Tutor/i }).click();
  await page.waitForTimeout(300);

  await page.screenshot({ path: join(SHOTS_DIR, `${prefix}-table.png`), fullPage: false });

  // Open scoreboard dialog
  await page.getByRole('button', { name: /Tabellone punteggi/i }).click();
  await expect(page.getByRole('heading', { name: /Tabellone Punteggi/i })).toBeVisible();
  if (!isMobile) {
    await page.screenshot({ path: join(SHOTS_DIR, `${prefix}-scoreboard.png`), fullPage: false });
  }
  await page.getByRole('button', { name: 'Chiudi', exact: true }).click();

  // Sort cards
  await page.getByRole('button', { name: /Valore/i }).click();
  await expect(page.getByText(/Mano 1\/8/i)).toBeVisible();
});
