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
  await expect(page.locator('#boot')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /^Ramino Pokerato$/i })).toBeVisible();
  if (name === 'iphone-16-landscape') {
    await expect(page.getByRole('button', { name: /Partita Veloce/ })).toBeInViewport({ ratio: 1 });
  }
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
  await expect(page.getByText('Prepariamo il tavolo')).toBeVisible();
  await expect(page.locator('.table-shell')).toHaveCount(0);
  await page.getByRole('button', { name: 'Annulla', exact: true }).click();
  await page.getByRole('button', { name: /Partita Completa/ }).click();
  await expect(page.getByText(/Mano 1\/8/i)).toBeVisible();

  const coach = page.getByRole('button', { name: 'Coach automatico' });
  await coach.click();
  await expect(coach).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.coach-bar, .coach-card-badge')).toHaveCount(0);
  await coach.click();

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

import { createGame } from '@ramino/engine';

for (const gesture of ['tap', 'drag']) {
  test('discard pile – ' + gesture, async ({ page }, info) => {
    const game = createGame({ seed: 'pile-test', players: [
      { id: 'opp', name: 'Luca', isBot: true },
      { id: 'human', name: 'Tu' }
    ] });
    await page.addInitScript(saved => {
      localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
        version: 0, state: { localGame: saved, autoCoachEnabled: false, soundOn: false }
      }));
    }, game);
    await page.goto('/');
    await page.getByRole('button', { name: /Riprendi Mano/ }).click();
    await expect(page.locator('.turn-clock')).toHaveCount(1);
    await page.getByRole('button', { name: /Pesca dal mazzo \(/ }).click();
    const cards = page.locator('[data-card-id]');
    await expect(cards).toHaveCount(14);
    const pile = page.locator('.discard-target');
    const card = cards.first();
    const id = await card.getAttribute('data-card-id');
    await expect(pile).toBeDisabled();
    if (gesture === 'tap') {
      await card.click({ position: { x: 10, y: 25 } });
      await expect(pile).toBeEnabled();
      await pile.click();
    } else if (info.project.use.hasTouch) {
      const session = await page.context().newCDPSession(page);
      const a = (await card.boundingBox())!;
      const z = (await pile.boundingBox())!;
      for (const [type,x,y] of [
        ['touchStart', a.x+9, a.y+28], ['touchMove', a.x+9, a.y-25],
        ['touchMove', z.x+12, z.y+20], ['touchEnd', 0, 0]
      ] as const) {
        await session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      }
    } else {
      await card.dragTo(pile, { sourcePosition: { x: 10, y: 26 } });
    }
    await expect(cards).toHaveCount(13);
    await expect(page.locator('.bot-think-bar,.seat-bubble')).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ramino-pokerato-store-v1')!).state.localGame.discard.at(-1).id)).toBe(id);
  });
}
