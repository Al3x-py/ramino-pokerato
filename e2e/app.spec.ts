import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SHOTS_DIR = process.env.SHOTS_DIR ?? join(process.cwd(), 'docs', 'screenshots');
mkdirSync(SHOTS_DIR, { recursive: true });

async function accept(page: import('@playwright/test').Page) {
  await expect(page.getByTestId('consent-continue')).toBeDisabled();
  await expect(page.getByTestId('auth-username-input')).toHaveCount(0);
  await page.getByTestId('consent-checkbox').check();
  await page.getByTestId('consent-continue').click();
}
async function skipLesson(page: import('@playwright/test').Page) {
  for (const step of [1,2,3]) {
    await expect(page.getByTestId('maestro')).toHaveAttribute('data-step',String(step));
    await expect(page.getByTestId('skip-tutorial')).toHaveCount(0);
    await page.getByTestId('lesson-action').click();
  }
  await page.getByTestId('skip-tutorial').click();
}
async function seedAccount(page: import('@playwright/test').Page, username = 'AleClub') {
  await page.addInitScript((name) => {
    if (!localStorage.getItem('ramino-pokerato-store-v1')) {
      localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
        version: 2,
        state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() },
          playerName: name, stats: { unlockedAchievements: ['tutorial_done'] },
          account: { id: 'acc-test-1', username: name, provider: 'guest', createdAt: Date.now(), onboarded: true }
        }
      }));
    }
  }, username);
}

test('full Ramino Pokerato flow and screenshots', async ({ page }, testInfo) => {
  const name = testInfo.project.name;
  const isMobile = name !== 'macbook-pro';
  const prefix = name === 'iphone-15' ? 'iphone' : name === 'iphone-16-landscape' ? 'iphone-landscape' : 'mac';

  await seedAccount(page);
  await page.goto('/');
  await expect(page.locator('#boot')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /^Ramino Pokerato$/i })).toBeVisible();
  // Verify 300 Bot tab is removed from navigation
  await expect(page.getByRole('button', { name: /300 Bot/i })).toHaveCount(0);
  if (name === 'iphone-16-landscape') {
    await expect(page.getByRole('button', { name: /Partita Veloce/ })).toBeInViewport({ ratio: 1 });
  }
  await page.screenshot({ path: join(SHOTS_DIR, `${prefix}-lobby.png`), fullPage: false });

  // Return to Lobby and start 8-hand game
  await page.getByRole('button', { name: /Gioca/i }).first().click();
  await page.getByRole('button', { name: /Partita Completa \(8 Mani\)/i }).click();
  await expect(page.getByText('Prepariamo il tavolo')).toBeVisible();
  await expect(page.locator('.table-shell')).toHaveCount(0);
  await expect(page.locator('.flying-card')).toHaveCount(52);
  await page.getByRole('button', { name: 'Annulla', exact: true }).click();
  await page.getByRole('button', { name: /Partita Completa/ }).click();
  if (name === 'iphone-16-landscape') {
    await page.waitForTimeout(1700);
    await page.screenshot({path:join(SHOTS_DIR, 'deal.png')});
  }
  await expect(page.getByText(/Mano 1\/8/i)).toBeVisible();

  const coach = page.getByRole('button', { name: 'Coach automatico' });
  await expect(coach).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.coach-bar, .coach-card-badge')).toHaveCount(0);
  await coach.click();
  await expect(coach).toHaveAttribute('aria-pressed', 'true');
  await coach.click();
  await expect(coach).toHaveAttribute('aria-pressed', 'false');

  // Wait briefly for first bot turns if human is not dealer+1
  await page.waitForTimeout(1600);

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

import { createDeck, createGame } from '@ramino/engine';

for (const gesture of ['tap', 'drag']) {
  test('discard pile – ' + gesture, async ({ page }, info) => {
    const game = createGame({ seed: 'pile-test', players: [
      { id: 'opp', name: 'Luca', isBot: true },
      { id: 'human', name: 'Tu' }
    ] });
    await page.addInitScript(saved => {
      localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
        version: 0, state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame: saved, autoCoachEnabled: false, soundOn: false }
      }));
    }, game);
    await page.goto('/');
    await page.getByRole('button', { name: /Riprendi Mano/ }).click();
    await expect(page.locator('.turn-clock')).toHaveCount(1);
    await page.getByRole('button', { name: /Pesca dal mazzo \(/ }).click();
    const cards = page.locator('[data-card-id]');
    await expect(cards).toHaveCount(14);
    const pile = page.locator('.discard-target');
    // Pick a non-honor card so Hand 1 (PAIR) opening honor guard allows discarding it
    const card = cards.locator(':scope:not([data-card-id^="joker"]):not([data-card-id$="-11"]):not([data-card-id$="-12"]):not([data-card-id$="-13"]):not([data-card-id$="-14"])').first();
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

test('group, separate, drag opening and close the hand', async ({page}, info) => {
  const game = createGame({seed:'group',players:[{id:'opp', name:'Luca', isBot:true},{id:'human',name:'Tu'}]});
  const deck = createDeck();
  game.phase = 'PLAY';
  game.players[1]!.hand = ['d0-H-13','d0-D-4','d0-S-13'].map(id => deck.find(c => c.id === id)!);
  await page.addInitScript(saved => {
    localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
      version:0, state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame:saved, handOrder:saved.players[1]!.hand.map(c => c.id), autoCoachEnabled:false, soundOn:false }
    }));
  },game);
  await page.goto('/');
  await page.getByRole('button',{name:/Riprendi Mano/}).click();
  const hand = page.locator('[data-card-id]');
  await expect(hand).toHaveCount(3);
  await expect(page.locator('.turn-clock text')).toHaveText(/\d+/);
  const pick = async (id:string) => page.locator(`[data-card-id="${id}"]`).click({position:{x:9,y:25}});
  for (let i=0;i<2;i++) {
    await pick('d0-H-13');
    await pick('d0-S-13');
    await page.getByRole('button',{name:'Raggruppa'}).click();
    await expect(page.locator('[data-group]')).toHaveCount(2);
    await expect(hand.nth(1)).toHaveAttribute('data-card-id','d0-S-13');
    if (!i) {
      await pick('d0-S-13');
      await page.getByRole('button',{name:'Separa'}).click();
      await expect(page.locator('[data-group]')).toHaveCount(0);
    }
  }
  const card = hand.first();
  const destination = page.locator('.melds-showcase');
  if (info.project.use.hasTouch) {
    const session = await page.context().newCDPSession(page);
    const a = (await card.boundingBox())!;
    const z = (await destination.boundingBox())!;
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x+10,y:a.y+25}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+10,y:a.y-20}]});
    await expect(page.locator('.drop-caption')).toContainText('Apri');
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:z.x+z.width/2,y:z.y+z.height/2}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else await card.dragTo(destination,{sourcePosition:{x:10,y:22}});
  await expect(page.locator('.meld-group')).toHaveCount(1);
  await expect(hand).toHaveCount(1);
  await hand.click();
  await page.locator('.discard-target').click();
  await expect(page.getByRole('dialog',{name:'Riepilogo mano'})).toBeVisible();
  if (info.project.name === 'iphone-16-landscape') {
    await page.waitForTimeout(800);
    await page.screenshot({path:join(SHOTS_DIR,'score.png')});
  }
});

test('landscape groups persist, protect against discards and play a set', async ({page},info) => {
  test.skip(info.project.name !== 'iphone-16-landscape');
  const game = createGame({seed:'sets',players:[
    {id:'opp',name:'Elisa',isBot:true},{id:'human',name:'Tu'},
    {id:'opp2',name:'Marco',isBot:true},{id:'opp3',name:'Paola',isBot:true}
  ]});
  game.phase = 'PLAY';
  const player = game.players[1]!;
  player.hasOpened = true;
  const deck = createDeck();
  player.hand = ['H-8','D-4','S-8','S-2','S-3','S-4','D-8','C-6','C-7','H-10','H-11','D-13','D-14','S-12']
    .map(t => deck.find(c => c.id === 'd0-' + t)!);
  await page.goto('/');
  await page.evaluate(saved => localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
    version:0, state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame:saved,handOrder:saved.players[1]!.hand.map(c=>c.id),autoCoachEnabled:false,soundOn:false }
  })),game);
  await page.reload();
  const resume = page.getByRole('button',{name:/Riprendi Mano/});
  await resume.click();
  const card = (id:string) => page.locator(`[data-card-id="d0-${id}"]`);
  for (const group of [['H-8','S-8','D-8'],['S-2','S-3','S-4']]) {
    for (const id of group) await card(id).tap({position:{x:10,y:22}});
    await page.getByRole('button',{name:'Raggruppa'}).tap();
  }
  await page.reload();
  await resume.click();
  await expect(page.locator('[data-group]')).toHaveCount(6);
  await expect(page.locator('[data-card-id]').last()).toBeInViewport({ratio:0.99});
  await page.waitForTimeout(1600);
  await page.screenshot({path:join(SHOTS_DIR,'hand.png')});
  const session = await page.context().newCDPSession(page);
  for (const dest of ['.discard-target','.melds-showcase']) {
    const a = (await card('H-8').boundingBox())!;
    const b = (await page.locator(dest).boundingBox())!;
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x+10,y:a.y+25}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+10,y:a.y-25}]});
    await expect(page.locator('.drag-preview .playing-card')).toHaveCount(3);
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect(page.locator('[data-card-id]')).toHaveCount(dest === '.discard-target' ? 14 : 11);
  }
  await expect(page.locator('.meld-group')).toHaveCount(1);
  await page.waitForTimeout(500);
  await page.screenshot({path:join(SHOTS_DIR,'groups.png')});
});

import { createSingleMatchRules } from '@ramino/engine';
import type { TableMeld, Suit, Rank } from '@ramino/shared';

test('single match extraction, persistence, HUD indicator, end summary, rematch & new draw', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone-16-landscape');

  await seedAccount(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Partita Singola/i }).click();
  await expect(page.getByText('PARTITA SINGOLA')).toBeVisible();
  await expect(page.getByText('Apertura estratta')).toBeVisible();
  await expect(page.locator('.table-shell')).toHaveCount(0);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(SHOTS_DIR, 'single-extract.png') });

  await page.getByRole('button', { name: 'Inizia partita' }).click();
  await expect(page.getByText('Prepariamo il tavolo')).toBeVisible();
  await expect(page.locator('.hud-hand-label')).toContainText(/Singola · /i, { timeout: 6000 });
  const initialLabel = (await page.locator('.hud-hand-label').textContent())?.trim();

  // Reload and verify the exact same drawn contract persists
  await page.reload();
  await page.getByRole('button', { name: /Riprendi Singola/i }).click();
  await expect(page.locator('.hud-hand-label')).toHaveText(initialLabel!);

  // Inject a near-close Single Match (FULL_HOUSE) and close it to test MATCH_END modal + 3 buttons
  const rules = createSingleMatchRules('FULL_HOUSE');
  const game = createGame({
    seed: 'single-end',
    players: [
      { id: 'opp', name: 'Luca', isBot: true },
      { id: 'human', name: 'Tu' }
    ],
    rules
  });
  const deck = createDeck();
  game.phase = 'PLAY';
  game.players[1]!.hand = ['d0-H-13', 'd0-C-13', 'd0-D-13', 'd0-S-8', 'd0-H-8', 'd0-C-2']
    .map((id) => deck.find((c) => c.id === id)!);
  await page.evaluate((saved) => localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
    version: 1,
    state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame: saved, handOrder: saved.players[1]!.hand.map((c: { id: string }) => c.id), autoCoachEnabled: false, soundOn: false }
  })), game);
  await page.reload();
  await page.getByRole('button', { name: /Riprendi Singola · Full/i }).click();
  await page.locator('[data-card-id="d0-H-13"]').tap({ position: { x: 10, y: 20 } });
  await page.locator('[data-card-id="d0-C-13"]').tap({ position: { x: 10, y: 20 } });
  await page.locator('[data-card-id="d0-D-13"]').tap({ position: { x: 10, y: 20 } });
  await page.locator('[data-card-id="d0-S-8"]').tap({ position: { x: 10, y: 20 } });
  await page.locator('[data-card-id="d0-H-8"]').tap({ position: { x: 10, y: 20 } });
  await page.getByRole('button', { name: /Apri/i }).tap();
  await page.locator('[data-card-id="d0-C-2"]').tap({ position: { x: 10, y: 20 } });
  await page.locator('.discard-target').tap();

  const summary = page.getByRole('dialog', { name: 'Riepilogo mano' });
  await expect(summary).toBeVisible();
  await expect(summary.getByText(/Apertura estratta: Full/i)).toBeVisible();
  await expect(summary.getByRole('button', { name: 'Rivincita con stessa apertura' })).toBeVisible();
  await expect(summary.getByRole('button', { name: 'Nuova apertura casuale' })).toBeVisible();
  await expect(summary.getByRole('button', { name: 'Torna alla lobby' })).toBeVisible();
  await page.screenshot({ path: join(SHOTS_DIR, 'single-end.png') });

  // Test rematch keeps same contract
  await summary.getByRole('button', { name: 'Rivincita con stessa apertura' }).click();
  await expect(page.locator('.hud-hand-label')).toContainText(/Singola · Full/i, { timeout: 6000 });
  await expect(page.locator('[data-card-id]')).toHaveCount(13);

  // Also test starting a new random opening via lobby
  await page.getByRole('button', { name: 'Torna alla lobby' }).first().click();
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('ramino-pokerato-store-v1')!);
    raw.state.localGame.phase = 'MATCH_END';
    localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.getByRole('button', { name: /Partita Singola/i }).click();
  await expect(page.getByText('PARTITA SINGOLA')).toBeVisible();
});

function buildTestMelds(count: number): TableMeld[] {
  const owners = ['human', 'opp1', 'opp2', 'opp3'];
  const suits: Suit[] = ['S', 'H', 'D', 'C'];
  const melds: TableMeld[] = [];
  for (let i = 0; i < count; i++) {
    const ownerId = owners[i % owners.length]!;
    if (i === 0) {
      // Meld with a Joker to verify tapping inspects instead of auto-swapping
      melds.push({
        id: 'm-joker',
        ownerId,
        kind: 'RUN',
        handNumber: 1,
        cards: [
          { card: { id: 'mj-1', deck: 0, suit: 'H', rank: 5, isJoker: false }, asRank: 5, asSuit: 'H' },
          { card: { id: 'joker-0', deck: 0, suit: null, rank: null, isJoker: true }, asRank: 6, asSuit: 'H' },
          { card: { id: 'mj-3', deck: 0, suit: 'H', rank: 7, isJoker: false }, asRank: 7, asSuit: 'H' }
        ]
      });
    } else if (i === 1) {
      // 11-card long straight run!
      melds.push({
        id: 'm-long-run',
        ownerId,
        kind: 'RUN',
        handNumber: 1,
        cards: ([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as Rank[]).map((r) => ({
          card: { id: `mlr-${r}`, deck: 0, suit: 'S', rank: r, isJoker: false },
          asRank: r,
          asSuit: 'S'
        }))
      });
    } else {
      const rank = ((i % 10) + 2) as Rank;
      melds.push({
        id: `m-test-${i}`,
        ownerId,
        kind: 'SET',
        handNumber: 1,
        cards: suits.slice(0, 3 + (i % 2)).map((suit, si) => ({
          card: { id: `mt-${i}-${si}`, deck: 0, suit, rank, isJoker: false },
          asRank: rank,
          asSuit: suit
        }))
      });
    }
  }
  return melds;
}

test('dynamic zero-scroll table (3,6,9,12,14 melds + long run), magnification & panoramic across 6 viewports', async ({ page }, info) => {
  test.skip(info.project.name !== 'macbook-pro');
  test.setTimeout(90_000);
  const viewports = [
    { name: '852x393', width: 852, height: 393 },
    { name: '932x430', width: 932, height: 430 },
    { name: '667x375', width: 667, height: 375 },
    { name: '393x852', width: 393, height: 852 },
    { name: '1180x820', width: 1180, height: 820 },
    { name: '1440x900', width: 1440, height: 900 }
  ];

  const baseDeck = createDeck();
  const game = createGame({
    seed: 'crowded-v13',
    players: [
      { id: 'opp1', name: 'Marco', isBot: true },
      { id: 'human', name: 'Tu' },
      { id: 'opp2', name: 'Elisa', isBot: true },
      { id: 'opp3', name: 'Daniele', isBot: true }
    ]
  });
  game.phase = 'PLAY';
  game.players[1]!.hasOpened = true;
  game.players[1]!.hand = ['d0-H-6', 'd0-S-13', 'd0-C-2', 'd0-D-4', 'd0-H-9', 'd0-C-10', 'd0-D-11', 'd0-S-12']
    .map((id) => baseDeck.find((c) => c.id === id)!);

  await page.goto('/');
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const count of [3, 6, 9, 12, 14]) {
      const stateCopy = { ...game, tableMelds: buildTestMelds(count) };
      await page.evaluate((saved) => localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
        version: 1,
        state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame: saved, handOrder: saved.players[1]!.hand.map((c: { id: string }) => c.id), autoCoachEnabled: false, soundOn: false }
      })), stateCopy);
      await page.reload();
      await page.getByRole('button', { name: /Riprendi Mano/i }).click();
      await expect(page.locator('.meld-group')).toHaveCount(count);
      await page.waitForTimeout(160);

      const metrics = await page.evaluate(() => {
        const sc = document.querySelector('.melds-showcase')!;
        const scRect = sc.getBoundingClientRect();
        const groups = Array.from(sc.querySelectorAll('.meld-group')).map((g) => {
          const r = g.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        });
        let overlaps = 0;
        for (let i = 0; i < groups.length; i++) {
          for (let j = i + 1; j < groups.length; j++) {
            const a = groups[i]!, b = groups[j]!;
            const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ix > 1.5 && iy > 1.5) overlaps++;
          }
        }
        const clipped = groups.filter((g) =>
          g.left < scRect.left - 2 || g.right > scRect.right + 2 || g.top < scRect.top - 2 || g.bottom > scRect.bottom + 2
        ).length;
        return {
          scrollOverflowH: sc.scrollHeight - sc.clientHeight,
          scrollOverflowW: sc.scrollWidth - sc.clientWidth,
          overlaps,
          clipped
        };
      });

      expect(metrics.scrollOverflowH, `${vp.name} count=${count} scrollOverflowH`).toBeLessThanOrEqual(2);
      expect(metrics.scrollOverflowW, `${vp.name} count=${count} scrollOverflowW`).toBeLessThanOrEqual(2);
      expect(metrics.overlaps, `${vp.name} count=${count} overlaps`).toBe(0);
      expect(metrics.clipped, `${vp.name} count=${count} clipped`).toBe(0);

      if (vp.name === '852x393' && count === 12) {
        await page.screenshot({ path: join(SHOTS_DIR, 'crowded-852x393.png') });
      }
      if (vp.name === '1440x900' && count === 12) {
        await page.screenshot({ path: join(SHOTS_DIR, 'crowded-mac.png') });
      }
    }

    // Verify smart magnification & no auto-joker-swap + Escape close + panoramic mode on 852x393
    if (vp.name === '852x393') {
      await page.locator('[data-meld-id="m-joker"]').click();
      await expect(page.getByRole('dialog', { name: /Dettaglio combinazione/i })).toBeVisible();
      // Confirm Joker was NOT swapped automatically (human hand still has 8 cards)
      await expect(page.locator('[data-card-id]')).toHaveCount(8);
      await page.screenshot({ path: join(SHOTS_DIR, 'meld-zoom-852x393.png') });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: /Dettaglio combinazione/i })).toHaveCount(0);

      const beforeArea = await page.locator('.melds-showcase').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.width * r.height;
      });
      await page.getByRole('button', { name: 'Tavolo panoramico' }).click();
      await page.waitForTimeout(160);
      const afterArea = await page.locator('.melds-showcase').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.width * r.height;
      });
      expect(afterArea).toBeGreaterThan(beforeArea);
      await expect(page.locator('[data-card-id]').first()).toBeInViewport();
      await page.screenshot({ path: join(SHOTS_DIR, 'panoramic-852x393.png') });
      await page.getByRole('button', { name: 'Riduci tavolo panoramico' }).click();
    }
  }
});

test('shows cleared Pokers pill when natural 4-card Pokers are swept off the table', async ({ page }, info) => {
  test.skip(info.project.name !== 'macbook-pro');
  await page.setViewportSize({ width: 852, height: 393 });
  const game = createGame({
    seed: 'cleared-poker-ui',
    players: [
      { id: 'opp1', name: 'Marco', isBot: true },
      { id: 'human', name: 'Tu' },
      { id: 'opp2', name: 'Elisa', isBot: true },
      { id: 'opp3', name: 'Daniele', isBot: true }
    ]
  });
  game.phase = 'PLAY';
  game.currentTurnIndex = 1;
  game.players[1]!.hasOpened = true;
  game.tableMelds = buildTestMelds(3);
  game.clearedMelds = [
    {
      id: 'cp-1',
      ownerId: 'opp1',
      kind: 'SET',
      handNumber: 1,
      cards: (['S', 'H', 'D', 'C'] as Suit[]).map((s) => ({
        card: { id: `pk-${s}`, deck: 0, suit: s, rank: 13 as Rank, isJoker: false },
        asRank: 13 as Rank,
        asSuit: s
      }))
    }
  ];
  await page.addInitScript((state) => {
    localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({ state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame: state }, version: 1 }));
  }, game);
  await page.goto('/');
  await page.getByRole('button', { name: /Riprendi Mano/i }).click();
  await expect(page.getByTestId('poker-stacks-cluster')).toBeVisible();
  await expect(page.getByTestId('cleared-pokers-pill')).toContainText('×1');
  const stack = page.getByTestId('poker-stack').first();
  await expect(stack.locator('.playing-card')).toHaveCount(4);
  await stack.click();
  await expect(page.getByRole('dialog', { name: /Dettaglio combinazione/i })).toBeVisible();
  await expect(page.getByRole('dialog', { name: /Dettaglio combinazione/i }).locator('.playing-card')).toHaveCount(4);
  await page.keyboard.press('Escape');
});

test('creates and joins a private room via live WebSocket server', async ({ page }, info) => {
  test.skip(info.project.name !== 'macbook-pro');
  const { createRaminoServer } = await import('../apps/server/src/server.js');
  const srv = createRaminoServer();
  await new Promise<void>((resolve) => srv.server.listen(0, '127.0.0.1', () => resolve()));
  const addr = srv.server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    await page.routeWebSocket('**/ws', async (ws) => {
      const { WebSocket: NodeWs } = await import('ws');
      const upstream = new NodeWs(`ws://127.0.0.1:${port}/ws`);
      upstream.on('message', (d) => ws.send(String(d)));
      upstream.on('close', () => ws.close());
      ws.onMessage((msg) => {
        if (upstream.readyState === NodeWs.OPEN) upstream.send(String(msg));
        else upstream.once('open', () => upstream.send(String(msg)));
      });
      ws.onClose(() => upstream.close());
    });
    await seedAccount(page);
    await page.goto('/');
    await page.getByRole('button', { name: /^Online$/i }).click();
    await expect(page.getByText(/Come creare una stanza privata/i)).toBeVisible();
    await page.getByRole('button', { name: /Crea Stanza Privata/i }).click();
    await expect(page.getByRole('link', { name: /Invita su WhatsApp/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Copia link/i })).toBeVisible();
  } finally {
    srv.shutdown();
  }
});

test('iOS follows real orientation without horizontal lobby overflow', async ({ browser }, info) => {
  test.skip(info.project.name !== 'macbook-pro');
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await seedAccount(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /^Ramino Pokerato$/i })).toBeVisible();
  await page.addStyleTag({ content: '@media (orientation:landscape) {#root {--sa-left:44px;--sa-right:44px;--sa-bottom:21px}}' });
  for (const [width, height] of [[393,852],[852,393],[667,375],[932,430],[820,1180],[1180,820],[393,852]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => {
      const root = document.getElementById('root')!;
      const overflow = [...document.querySelectorAll('html,body,.app-shell,.lobby-main')]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.tagName);
      return [root.offsetWidth, root.offsetHeight, getComputedStyle(root).transform, overflow];
    })).toEqual([width, height, 'none', []]);
  }
  await ctx.close();
});

test('casino chips economy: 4h free bonus, locked salons, entry fee, level win bonus & level-up', async ({ page }, info) => {
  test.skip(info.project.name !== 'macbook-pro');
  await page.evaluate(() => {}).catch(() => {});
  await page.route('**/api/auth/guest', route => route.fulfill({ status:503,json:{error:'offline'} }));
  await page.goto('/');
  await accept(page);
  await page.getByTestId('auth-username-input').fill('EconPlayer');
  await page.getByTestId('auth-submit-btn').click();
  await expect(page.getByTestId('auth-onboarding-modal')).toHaveCount(0);
  await skipLesson(page);
  // Starts with 400 chips & Lv.1
  await expect(page.getByTestId('wallet-chips').first()).toContainText(/\b400\b/);
  await expect(page.getByTestId('wallet-level').first()).toContainText('Lv. 1');

  // Claim +300 4-hour free bonus -> 700 and cooldown timer appears
  await page.getByTestId('claim-free-chips').first().click();
  await expect(page.getByTestId('wallet-chips').first()).toContainText(/\b700\b/);
  await expect(page.getByTestId('claim-free-chips').first()).toBeDisabled();
  await expect(page.getByTestId('claim-free-chips').first()).toContainText(/03:59/);

  // Open Option A dedicated 5-table picker modal
  await page.getByTestId('open-table-picker').click();
  const picker = page.getByTestId('table-picker-modal');
  await expect(picker).toBeVisible();

  // Exactly 5 casino tables
  await expect(picker.locator('[data-testid^="saloon-card-"]')).toHaveCount(5);
  for (const id of ['sanremo', 'venezia', 'milano', 'cortina', 'montecarlo']) {
    await expect(picker.getByTestId(`saloon-card-${id}`)).toBeVisible();
  }

  // Higher-level salon is locked
  await expect(picker.getByTestId('saloon-card-venezia')).toContainText(/Livello 3/i);
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);

  // Inject near-win Single Match on Sanremo (entry 200 already paid -> 500 chips)
  const rules = createSingleMatchRules('FULL_HOUSE');
  const game = createGame({
    seed: 'econ-win-test',
    players: [
      { id: 'opp', name: 'Luca', isBot: true },
      { id: 'human', name: 'Tu' }
    ],
    rules
  });
  const deck = createDeck();
  game.phase = 'PLAY';
  game.players[1]!.hand = ['d0-H-13', 'd0-C-13', 'd0-D-13', 'd0-S-8', 'd0-H-8', 'd0-C-2']
    .map((id) => deck.find((c) => c.id === id)!);
  await page.evaluate((saved) => localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
    version: 2,
    state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() },
      localGame: saved,
      account: { id: 'acc-econ-1', username: 'EconPlayer', provider: 'guest', createdAt: Date.now(), onboarded: true },
      playerName: 'EconPlayer',
      handOrder: saved.players[1]!.hand.map((c: { id: string }) => c.id),
      autoCoachEnabled: false,
      soundOn: false,
      activeMatchStake: { tableId: 'sanremo', entryFee: 200, matchId: saved.matchId },
      wallet: {
        chips: 500,
        trophies: 0,
        level: 1,
        lastFreeClaimAt: Date.now(),
        selectedTableId: 'sanremo',
        totalChipsWon: 0,
        totalChipsSpent: 200,
        lastSettledMatchId: null
      }
    }
  })), game);
  await page.reload();
  await page.getByRole('button', { name: /Riprendi Singola · Full/i }).click();
  await page.locator('[data-card-id="d0-H-13"]').click({ position: { x: 10, y: 20 } });
  await page.locator('[data-card-id="d0-C-13"]').click({ position: { x: 10, y: 20 } });
  await page.locator('[data-card-id="d0-D-13"]').click({ position: { x: 10, y: 20 } });
  await page.locator('[data-card-id="d0-S-8"]').click({ position: { x: 10, y: 20 } });
  await page.locator('[data-card-id="d0-H-8"]').click({ position: { x: 10, y: 20 } });
  await page.getByRole('button', { name: /Apri/i }).click();
  await page.locator('[data-card-id="d0-C-2"]').click({ position: { x: 10, y: 20 } });
  await page.locator('.discard-target').click();

  const rewardBanner = page.getByTestId('match-reward-banner');
  await expect(rewardBanner).toBeVisible();
  await expect(rewardBanner).toContainText(/380/);
  await expect(rewardBanner).toContainText(/XP/i);
  await expect(rewardBanner).toContainText(/45/);
  await expect(rewardBanner).toContainText('SALITO AL LIVELLO 2');
  await expect(page.getByTestId('level-progress-bar')).toBeVisible();

  // Return to lobby and confirm centered slow XP / level-up overlay appears + updated persisted chips & level
  await page.getByRole('dialog', { name: 'Riepilogo mano' }).getByRole('button', { name: 'Torna alla lobby' }).click();
  const lobbyReward = page.getByTestId('lobby-reward-overlay');
  await expect(lobbyReward).toBeVisible();
  await expect(lobbyReward).toContainText(/LIVELLO 2/i, { timeout: 3500 });
  await lobbyReward.getByRole('button', { name: /Continua/i }).click();
  await expect(lobbyReward).toHaveCount(0);
  await expect(page.getByTestId('wallet-chips').first()).toContainText(/\b880\b/);
  await expect(page.getByTestId('wallet-level').first()).toContainText('Lv. 2');
});

test('natural poker stays grouped as a compact 4-card stack on table and a joker cannot open', async ({page}, info) => {
  test.skip(info.project.name !== 'iphone-16-landscape');
  const game = createGame({seed:'natural-poker', players:[{id:'opp', name:'Ada', isBot:true},{id:'human',name:'Tu'}]});
  game.phase = 'PLAY';
  game.handNumber = 6;
  game.currentTurnIndex = 1;
  const deck = createDeck();
  const ids = ['d0-H-13','d0-D-13','d0-S-13','joker-0','d0-C-13','d0-D-4','d0-S-8'];
  game.players[1]!.hand = ids.map(id => deck.find(c => c.id === id)!);
  await page.addInitScript(saved => {
    localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
      version:2, state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame:saved, handOrder:saved.players[1]!.hand.map(c => c.id), autoCoachEnabled:false, soundOn:false }
    }));
  },game);
  await page.goto('/');
  await page.getByRole('button',{name:/Riprendi Mano/}).click();
  // Coach is OFF, yet all 4 cards of the playable natural Poker are highlighted in blue
  await expect(page.locator('.playable-meld')).toHaveCount(4);
  await expect(page.locator('.coach-card-badge')).toHaveCount(0);
  const pick = (id:string) => page.locator(`[data-card-id="${id}"]`).click({position:{x:8,y:25}});
  const open = page.getByRole('button',{name:/Apri il gioco/});
  for (const id of ids.slice(0,4)) await pick(id);
  await open.click();
  await expect(page.locator('.toast-float')).toContainText('senza jolly');
  await pick('joker-0');
  await pick('d0-C-13');
  await open.click();
  await page.getByTestId('card-flight').first().waitFor({ state: 'visible' });
  // Wait for slower one-by-one flight animation to finish so screenshot shows final clean grouped stack
  await page.waitForTimeout(1600);
  const cluster = page.getByTestId('poker-stacks-cluster');
  await expect(cluster).toBeVisible();
  await expect(page.getByTestId('cleared-pokers-pill')).toContainText('×1');
  await expect(page.getByTestId('poker-stack').first().locator('.playing-card')).toHaveCount(4);
  await page.screenshot({path:join(SHOTS_DIR,'iphone-poker.png')});
});

test('hand close with joker and final discard closes the hand, and pair honor guard blocks discarding figures', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone-16-landscape');
  const deck = createDeck();

  // 1) Verify Hand 1 (PAIR) blocks discarding a King while someone has not opened
  const pairGame = createGame({ seed: 'honor-guard', players: [{ id: 'opp', name: 'Ada', isBot: true }, { id: 'human', name: 'Tu' }] });
  pairGame.phase = 'PLAY';
  pairGame.handNumber = 1;
  pairGame.currentTurnIndex = 1;
  pairGame.players[1]!.hand = ['d0-H-13', 'd0-C-4', 'd0-D-7'].map((id) => deck.find((c) => c.id === id)!);
  await page.goto('/');
  await page.evaluate((saved) => {
    localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
      version: 2,
      state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame: saved, handOrder: saved.players[1]!.hand.map((c: { id: string }) => c.id), autoCoachEnabled: false, soundOn: false }
    }));
  }, pairGame);
  await page.reload();
  await page.getByRole('button', { name: /Riprendi Mano/i }).click();
  await page.locator('[data-card-id="d0-H-13"]').click({ position: { x: 8, y: 24 } });
  await page.locator('.discard-target').click();
  await expect(page.locator('.toast-float')).toContainText(/figure o Assi/i);
  await expect(page.locator('[data-card-id]')).toHaveCount(3);

  // 2) Verify Hand 8 (HAND_CLOSE) with 14 cards (tris + poker + run with Joker + 1 discard) closes cleanly
  const closeGame = createGame({ seed: 'hand-close-e2e', players: [{ id: 'opp', name: 'Ada', isBot: true }, { id: 'human', name: 'Tu' }] });
  closeGame.phase = 'PLAY';
  closeGame.handNumber = 8;
  closeGame.currentTurnIndex = 1;
  const closeIds = [
    'd0-H-9', 'd0-D-9', 'd0-S-9',
    'd0-H-5', 'd0-D-5', 'd0-S-5', 'd0-C-5',
    'd0-C-7', 'joker-0', 'd0-C-9',
    'd0-H-12', 'd0-D-12', 'd0-C-12',
    'd0-S-2'
  ];
  closeGame.players[1]!.hand = closeIds.map((id) => deck.find((c) => c.id === id)!);
  await page.evaluate((saved) => {
    localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
      version: 2,
      state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame: saved, handOrder: saved.players[1]!.hand.map((c: { id: string }) => c.id), autoCoachEnabled: false, soundOn: false }
    }));
  }, closeGame);
  await page.reload();
  await page.getByRole('button', { name: /Riprendi Mano/i }).click();
  await page.getByRole('button', { name: /Chiudi in mano/i }).click();
  await expect(page.locator('[data-card-id]')).toHaveCount(1);
  await page.locator('[data-card-id="d0-S-2"]').click({ position: { x: 8, y: 24 } });
  await page.locator('.discard-target').click();
  await expect(page.getByRole('dialog', { name: 'Riepilogo mano' })).toBeVisible();
});

test('blue shadow highlights all playable melds in hand and flights fire on draw/discard', async ({ page }, info) => {
  test.skip(info.project.name !== 'iphone-16-landscape');
  const game = createGame({ seed: 'blue-melds', players: [{ id: 'opp', name: 'Ada', isBot: true }, { id: 'human', name: 'Tu' }] });
  const deck = createDeck();
  game.phase = 'DRAW';
  game.currentTurnIndex = 1;
  game.players[1]!.hasOpened = true;
  game.players[1]!.openedThisTurn = false;
  // Tris of 7s + Scala 4-5-6 of hearts + 2 loose cards
  const handIds = ['d0-S-7', 'd0-H-7', 'd0-D-7', 'd0-H-4', 'd0-H-5', 'd0-H-6', 'd0-C-2', 'd0-S-11'];
  game.players[1]!.hand = handIds.map((id) => deck.find((c) => c.id === id)!);
  await page.addInitScript((saved) => {
    localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
      version: 2,
      state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() }, localGame: saved, handOrder: saved.players[1]!.hand.map((c: { id: string }) => c.id), autoCoachEnabled: false, soundOn: false }
    }));
  }, game);
  await page.goto('/');
  await page.getByRole('button', { name: /Riprendi Mano/ }).click();
  // Both Tris (3 cards) and Scala (3 cards) highlighted in blue even with Coach OFF
  for (const id of ['d0-S-7', 'd0-H-7', 'd0-D-7', 'd0-H-4', 'd0-H-5', 'd0-H-6']) {
    await expect(page.locator(`[data-card-id="${id}"]`)).toHaveClass(/playable-meld/);
  }
  await expect(page.locator('.coach-card-badge')).toHaveCount(0);
  await page.screenshot({ path: join(SHOTS_DIR, 'iphone-blue-melds.png') });
  // Draw from stock triggers a directional card flight
  await page.locator('[data-flight-anchor="stock"]').click();
  await expect(page.locator('[data-testid="card-flight"][data-flight-type="DRAW_STOCK"]')).toHaveCount(1);
  // Discarding a loose card triggers a directional DISCARD flight
  await page.locator('[data-card-id="d0-C-2"]').click({ position: { x: 8, y: 25 } });
  await page.locator('.discard-target').click();
  await expect(page.locator('[data-testid="card-flight"][data-flight-type="DISCARD"]')).toHaveCount(1);
});

test('semi-account onboarding supports Google/Apple/Guest with unique username validation', async ({ page }, info) => {
  test.skip(info.project.name !== 'macbook-pro');
  await page.route('**/api/config', r => r.fulfill({json:{googleClientId:'test',appleClientId:'test'}}));
  await page.route('https://accounts.google.com/gsi/client', r => r.fulfill({contentType:'text/javascript',body:`
    window.google={accounts:{id:{initialize(o){this.callback=o.callback},renderButton(el){
      const b=document.createElement('button');b.textContent='Google SDK';b.type='button';
      b.onclick=()=>this.callback({credential:'mock-google'});el.replaceChildren(b)
    }}}}`}));
  await page.route('https://appleid.cdn-apple.com/**',r=>r.fulfill({contentType:'text/javascript',body:`
    window.AppleID={auth:{init(o){this.state=o.state},async signIn(){return {authorization:{id_token:'mock-apple',state:this.state}}}}}`}));
  await page.route('**/api/auth/google', r => {
    expect(r.request().postDataJSON()).toMatchObject({username:'MarioRossi',idToken:'mock-google'});
    return r.fulfill({status:409,json:{error:'USERNAME_TAKEN'}});
  });
  await page.route('**/api/auth/apple', r => {
    expect(r.request().postDataJSON()).toMatchObject({username:'AleUnico',idToken:'mock-apple'});
    return r.fulfill({json:{token:'test',account:{id:'test',username:'AleUnico',provider:'apple',onboarded:true},wallet:{chips:400},elo:1300}});
  });
  await page.goto('/');
  await accept(page);
  const modal = page.getByTestId('auth-onboarding-modal');
  await expect(modal).toBeVisible();
  await page.getByTestId('auth-provider-google').click();
  await page.getByTestId('auth-username-input').fill('MarioRossi');
  await page.getByText('Google SDK').click();
  await expect(page.getByTestId('auth-error')).toContainText(/già in uso/i);
  await page.getByTestId('auth-provider-apple').click();
  await page.getByTestId('auth-username-input').fill('AleUnico');
  await page.locator('.aom-oauth').click();
  await expect(modal).toHaveCount(0);
  await skipLesson(page);
  await expect(page.getByRole('button', { name: /AleUnico · Apple/i })).toBeVisible();
});

test('smart card scaler enlarges cards on desktop compared to iPhone landscape', async ({ browser }, info) => {
  test.skip(info.project.name !== 'macbook-pro');
  const measureCardW = async (viewport: { width: number; height: number }, hasTouch: boolean) => {
    const ctx = await browser.newContext({ viewport, hasTouch, isMobile: hasTouch });
    const page = await ctx.newPage();
    const game = createGame({ seed: 'scale-test', players: [{ id: 'opp', name: 'Ada', isBot: true }, { id: 'human', name: 'Tu' }] });
    game.phase = 'PLAY';
    await page.addInitScript((saved) => {
      localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
        version: 2,
        state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() },
          localGame: saved,
          account: { id: 'acc-s', username: 'ScaleTest', provider: 'guest', createdAt: Date.now(), onboarded: true },
          autoCoachEnabled: false,
          soundOn: false
        }
      }));
    }, game);
    await page.goto('/');
    await page.getByRole('button', { name: /Riprendi Mano/i }).click();
    const w = await page.locator('[data-card-id]').first().evaluate((el) => el.getBoundingClientRect().width);
    await ctx.close();
    return w;
  };
  const phoneW = await measureCardW({ width: 852, height: 393 }, true);
  const desktopW = await measureCardW({ width: 1440, height: 900 }, false);
  expect(desktopW).toBeGreaterThan(phoneW + 15);
});

test('one continuous clock across bot draw and play', async ({page},info) => {
  test.skip(info.project.name !== 'iphone-16-landscape');
  const game = createGame({seed:'clock', players:[{id:'opp',name:'Ada',isBot:true},{id:'human',name:'Tu'}]});
  game.phase = 'DRAW';
  game.currentTurnIndex = 0;
  await page.addInitScript(saved => localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
    version:2, state: { consent: { privacyPolicyVersion: '1.0', termsAcceptedAt: Date.now() },localGame:saved, gamePace:'REALISTIC', soundOn:false}
  })),game);
  await page.goto('/');
  await page.getByRole('button',{name:/Riprendi Mano/}).click();
  const clock = page.locator('.clock-avatar .turn-clock');
  await expect(clock).toHaveCount(1);
  const original = await clock.elementHandle();
  await expect(clock.locator('text')).toHaveText('3',{timeout:4500});
  expect(await original!.evaluate(el => el.isConnected)).toBe(true);
  await expect(clock).toHaveCount(0,{timeout:4200});
});

test('secret ADMIN nickname grants infinite credits & unlocks all tables, and drag shows reorder glow', async ({ page }, info) => {
  test.skip(info.project.name !== 'macbook-pro');
  await page.route('**/api/auth/guest', route => route.fulfill({ status:503,json:{error:'offline'} }));
  await page.goto('/');
  await accept(page);
  await page.getByTestId('auth-username-input').fill('ADMIN');
  await page.getByTestId('auth-submit-btn').click();
  await expect(page.getByTestId('auth-onboarding-modal')).toHaveCount(0);
  await skipLesson(page);
  await expect(page.getByTestId('wallet-chips').first()).toContainText('∞');

  // Open dedicated 5-table picker modal: Monte Carlo Royal (normally Lv.20 / 1000 chips) is unlocked and selectable
  await page.getByTestId('open-table-picker').click();
  const monteCarlo = page.getByTestId('saloon-card-montecarlo');
  await expect(monteCarlo).toBeVisible();
  await monteCarlo.getByRole('button', { name: /Scegli Tavolo/i }).click();
  await expect(page.getByTestId('open-table-picker')).toContainText(/Monte/i);

  // Start a match with 0 chip restriction and test hand reorder drop indicator on desktop drag
  await page.getByRole('button', { name: /Partita Completa/i }).click();
  await expect(page.getByText(/Mano 1\/8/i)).toBeVisible({ timeout: 7000 });
  const cards = page.locator('.hand-cards-strip [data-card-id]');
  await expect(cards.first()).toBeVisible();
  const src = cards.nth(0);
  const dst = cards.nth(2);
  await src.dispatchEvent('dragstart', { dataTransfer: await page.evaluateHandle(() => new DataTransfer()) });
  await dst.dispatchEvent('dragover');
  await expect(dst).toHaveAttribute('data-drop-indicator', 'after');
  await dst.dispatchEvent('drop');
  await expect(page.locator('[data-drop-indicator]')).toHaveCount(0);
});

test('first visit, guest API, six lessons, contextual bonus and removal', async ({page},info) => {
  test.skip(info.project.name !== 'iphone-16-landscape');
  const {createRaminoServer} = await import('../apps/server/src/server.js');
  const srv = createRaminoServer();
  await new Promise<void>(resolve => srv.server.listen(0,'127.0.0.1',resolve));
  const address = srv.server.address();
  if (!address || typeof address === 'string') throw Error('server failed');
  try {
    await page.route('**/api/**', async r => {
      const url = new URL(r.request().url());
      const response = await r.fetch({url:'http://127.0.0.1:'+address.port+url.pathname+url.search});
      await r.fulfill({response});
    });
    await page.goto('/');
    await page.waitForSelector('#boot',{state:'detached'});
    await page.screenshot({path:join(SHOTS_DIR,'consent.png')});
    await accept(page);
    await page.getByTestId('auth-username-input').fill('MaestroTest');
    await page.getByTestId('auth-submit-btn').click();
    for (const [i,step] of [1,2,3,4,5,5,5,5,5,5,6,6].entries()) {
      await expect(page.getByTestId('maestro')).toHaveAttribute('data-step',String(step));
      await expect(page.getByTestId('lesson-action')).toBeInViewport({ratio:1});
      if (i===1 || i===3) await page.screenshot({path:join(SHOTS_DIR,'maestro-'+step+'.png')});
      await page.getByTestId('lesson-action').click();
    }
    await expect(page.getByTestId('maestro')).toHaveCount(0);
    await expect(page.getByTestId('push-prompt')).toHaveCount(0);
    await page.getByTestId('claim-free-chips').first().click();
    await expect(page.getByTestId('push-prompt')).toBeVisible();
    await page.getByTestId('push-dismiss').click();
    await expect(page.getByTestId('wallet-chips').first()).toContainText('700');
    await page.reload();
    await expect(page.getByTestId('wallet-chips').first()).toContainText('700');
    await page.getByRole('button',{name:/Profilo di MaestroTest/}).click();
    for(const n of [0,1,2]) await page.getByTestId('delete-account-'+n).click();
    await expect(page.getByTestId('consent-modal')).toBeVisible();
  } finally { srv.shutdown(); }
});

test('discarded Joker is visibly locked',async ({page},info)=>{
  test.skip(info.project.name !== 'iphone-16-landscape');
  const game=createGame({seed:'locked',players:[{id:'opp',name:'Ada',isBot:true},{id:'human',name:'Tu'}]});
  game.phase='DRAW';
  game.currentTurnIndex=1;
  const joker=game.stock.findIndex(c=>c.isJoker);
  expect(joker).toBeGreaterThanOrEqual(0);
  game.discard.push(...game.stock.splice(joker,1));
  await page.addInitScript(saved=>localStorage.setItem('ramino-pokerato-store-v1',JSON.stringify({
    version:2,state:{consent:{privacyPolicyVersion:'1.0',termsAcceptedAt:Date.now()},localGame:saved,soundOn:false}
  })),game);
  await page.goto('/');
  await page.getByRole('button',{name:/Riprendi Mano/}).click();
  await expect(page.locator('.discard-target')).toBeDisabled();
  await expect(page.locator('.discard-target')).toContainText('⊘ Jolly');
});

test('Poker stacks leave melds and controls clear on landscape iPhones', async ({page},info)=>{
  test.skip(info.project.name !== 'iphone-16-landscape');
  const game=createGame({seed:'corner',players:['opp1','human','opp2','opp3'].map(id=>({id,name:id,isBot:id!=='human'}))});
  game.phase='PLAY';
  game.currentTurnIndex=1;
  game.players[1]!.hasOpened=true;
  game.tableMelds=buildTestMelds(9);
  game.clearedMelds=([12,13] as Rank[]).map(rank=>({
    id:'pk'+rank,ownerId:'opp1',kind:'SET',handNumber:1,
    cards:(['S','H','D','C'] as Suit[]).map(s=>({card:{id:'pk'+rank+s,deck:0,suit:s,rank,isJoker:false},asRank:rank,asSuit:s}))
  }));
  await page.addInitScript(saved=>localStorage.setItem('ramino-pokerato-store-v1',JSON.stringify({
    version:2,state:{consent:{privacyPolicyVersion:'1.0',termsAcceptedAt:Date.now()},localGame:saved,soundOn:false}
  })),game);
  await page.goto('/');
  await page.getByRole('button',{name:/Riprendi Mano/}).click();
  await expect(page.getByTestId('poker-stack')).toHaveCount(2);
  for(const [width,height] of [[667,375],[852,393],[932,430]] as const){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(500);
    await page.screenshot({path:join(SHOTS_DIR,'corner-'+width+'.png')});
    expect(await page.locator('.poker-stacks-cluster').evaluate(el=>{
      const r=el.getBoundingClientRect(), box=el.parentElement!.getBoundingClientRect();
      const errors:string[]=[];
      if(Math.abs(box.right-r.right-6)>2 || Math.abs(r.top-box.top-4)>2) errors.push('corner');
      for(const node of document.querySelectorAll('.meld-group,.oval-seat,button,.hand-cards-strip')){
        if(el.contains(node)) continue;
        const b=node.getBoundingClientRect();
        if(b.left<r.right && b.right>r.left && b.top<r.bottom && b.bottom>r.top) errors.push(node.className);
        if(node.matches('.meld-group') && (b.bottom>box.bottom+1 || b.top<box.top-1)) errors.push('clip');
      }
      return errors;
    })).toEqual([]);
  }
});
