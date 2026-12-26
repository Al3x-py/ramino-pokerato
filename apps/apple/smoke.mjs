import assert from 'node:assert/strict';
import { play, save } from './bridge.js';

for (const mode of ['new4', 'new8']) {
  const step = (action, cards = [], data = '') => JSON.parse(play(action, cards, false, false, data));
  let b = step(mode);
  assert.equal(b.cards.length, 13);
  assert.deepEqual(step('load', [], save()), b);
  let discards = 0;
  for (let i = 0; i < 2500 && b.phase !== 'MATCH_END'; i++) {
    const actions = { BOT: 'tick', PRIORITY: 'PASS_DISCARD_PRIORITY', BUY: 'PASS_BUY',
      DRAW: 'DRAW_STOCK', PLAY: 'DISCARD', HAND_END: 'START_NEXT_HAND' };
    const action = actions[b.phase];
    assert.ok(action, b.phase);
    if (action === 'DISCARD') discards++;
    const next = step(action, action === 'DISCARD' ? [b.cards[0].id] : []);
    assert.equal(next.error, '', JSON.stringify([i, b.phase, action, b.turn, next.error]));
    b = next;
  }
  assert.equal(b.phase, 'MATCH_END');
  assert.ok(discards > 0);
  console.log(mode, b.phase, b.title, discards);
}
