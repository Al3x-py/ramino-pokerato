import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SHOTS_DIR = process.env.SHOTS_DIR ?? join(process.cwd(), 'docs', 'screenshots');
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
  await expect(page.locator('.flying-card')).toHaveCount(52);
  await page.getByRole('button', { name: 'Annulla', exact: true }).click();
  await page.getByRole('button', { name: /Partita Completa/ }).click();
  if (name === 'iphone-16-landscape') {
    await page.waitForTimeout(1700);
    await page.screenshot({path:join(SHOTS_DIR, 'deal.png')});
  }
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

import { createDeck, createGame } from '@ramino/engine';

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

test('group, separate, drag opening and close the hand', async ({page}, info) => {
  const game = createGame({seed:'group',players:[{id:'opp', name:'Luca', isBot:true},{id:'human',name:'Tu'}]});
  const deck = createDeck();
  game.phase = 'PLAY';
  game.players[1]!.hand = ['d0-H-13','d0-D-4','d0-S-13'].map(id => deck.find(c => c.id === id)!);
  await page.addInitScript(saved => {
    localStorage.setItem('ramino-pokerato-store-v1', JSON.stringify({
      version:0, state:{ localGame:saved, handOrder:saved.players[1]!.hand.map(c => c.id), autoCoachEnabled:false, soundOn:false }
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
    version:0, state:{ localGame:saved,handOrder:saved.players[1]!.hand.map(c=>c.id),autoCoachEnabled:false,soundOn:false }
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
