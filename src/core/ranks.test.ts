// Director Nov 29: Essences are tuned at full power and earned in three ranks (50/75/100%); rank-ups come from the combat rhythm, copper chests and the shop.
import { describe, expect, it } from 'vitest';
import { CardDeck, cardRankFactor, cardRanked } from './cards';
import { Rng } from './rng';
import { data } from './combatTestKit';
import { FightResult } from './runFlow';
import { MemoryMetaStore, RunManager, makeRunManagerOptions } from './runManager';

describe('essence ranks', () => {
  it('scale 50/75/100 and a new essence starts at Rank I (behaviour-only essences stay full)', () => {
    expect([1, 2, 3].map(cardRankFactor)).toEqual([0.5, 0.75, 1]);
    expect(cardRanked('gravity_well')).toBe(false);
    const deck = new CardDeck();
    deck.pending = 1;
    deck.offer = deck.roll(new Rng(1n), ['Warrior', 'Priest', 'Mage'], 3, 0);
    const id = deck.offer[0];
    deck.take(0);
    expect(deck.rankOf(id)).toBe(cardRanked(id) ? 1 : 3);
  });
  it('a rank-up offer holds only owned essences below Rank III and raises the one chosen', () => {
    const deck = new CardDeck();
    const party = ['Warrior', 'Priest', 'Mage'];
    for (let i = 0; i < 3; ++i) { deck.pending = 1; deck.offer = deck.roll(new Rng(BigInt(i + 5)), party, 3, 0); deck.take(0); }
    const owned = deck.rankCandidates(party);
    const offer = deck.rollRank(new Rng(9n), party, 3);
    expect(offer.length).toBe(Math.min(3, owned.length));
    for (const id of offer) expect(owned).toContain(id);
    if (offer.length > 0) {
      deck.offer = offer; deck.offerKind = 'rank';
      deck.take(0);
      expect(deck.rankOf(offer[0])).toBe(2);
    }
  });
  it('in a run, the third combat room offers a rank-up (a new essence while none is owned), and it survives a save', () => {
    const rm = new RunManager(data, new MemoryMetaStore(), makeRunManagerOptions({ priestFromStart: true, cards: true }));
    rm.startRunWithFights(5);
    const flow = rm.getFlow();
    flow.grantPick(0);
    expect(flow.currentOffer().length).toBe(3);
    flow.pickCard(0);
    flow.grantPick(0, 'rank');
    const offer = flow.currentOffer();
    expect(offer.length).toBeGreaterThan(0);
    if (flow.getDeck().offerKind === 'rank') {
      const cp = flow.checkpoint();
      expect(cp.cards?.offerKind).toBe('rank');
      expect(flow.restore(cp)).toBe(true);
      expect(flow.getDeck().offerKind).toBe('rank');
      const id = flow.pickCard(0);
      expect(flow.getDeck().rankOf(id)).toBeGreaterThan(1);
    }
    void FightResult;
  });
});
