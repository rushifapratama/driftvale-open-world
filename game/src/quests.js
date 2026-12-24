// quests.js — the courier's route across the vale. Five tasks chain the
// landmarks together so finishing the game means crossing the whole map:
// on foot, over bridges, and finally by sky-skiff to the peak.

import { landmark } from './world.js';

export const QUESTS = [
  {
    id: 'parcel',
    title: 'A Parcel for the Miller',
    text: 'Carry Mira\u2019s parcel from Emberport to Tallow Windmill.',
    target: 'windmill', reward: 40, kind: 'reach',
  },
  {
    id: 'crystals',
    title: 'Crystals of the Falls',
    text: 'Gather 3 star-crystals shining around Crystal Falls.',
    target: 'falls', reward: 70, kind: 'collect', need: 3,
  },
  {
    id: 'lamp',
    title: 'Oil for Gullspire',
    text: 'Ride the sky-skiff (E) across Moonlake and deliver lamp oil to Gullspire Light.',
    target: 'lighthouse', reward: 90, kind: 'reach',
  },
  {
    id: 'ruins',
    title: 'The Sunken Bell',
    text: 'Explore the Sunken Ruins and ring the drowned bell.',
    target: 'ruins', reward: 110, kind: 'reach',
  },
  {
    id: 'peak',
    title: 'Light the Sunspire',
    text: 'Climb the pilgrim road and light the beacon on Sunspire Peak.',
    target: 'peak', reward: 160, kind: 'reach',
  },
];

export class QuestLog {
  constructor() {
    this.index = 0;
    this.collected = 0;   // crystals gathered toward the current task
    this.gold = 0;
    this.done = [];       // ids of finished tasks, for the map's ticks
    this.banner = null;   // { text, until } — the "task complete" ribbon
  }

  get current() { return QUESTS[this.index] || null; }
  get finished() { return this.index >= QUESTS.length; }

  targetPoint() {
    const q = this.current;
    if (!q) return null;
    const l = landmark(q.target);
    return { x: l.x, y: l.y, name: l.name };
  }

  // Called when the traveller arrives somewhere or picks a crystal up.
  // Returns 'quest' when a task completes, 'crystal' for a pickup, else null.
  report(event, now) {
    const q = this.current;
    if (!q) return null;
    if (event.type === 'crystal' && q.kind === 'collect') {
      this.collected++;
      if (this.collected < q.need) return 'crystal';
      return this.complete(now);
    }
    if (event.type === 'arrive' && q.kind === 'reach' && event.id === q.target) {
      return this.complete(now);
    }
    return event.type === 'crystal' ? 'crystal' : null;
  }

  complete(now) {
    const q = this.current;
    this.gold += q.reward;
    this.done.push(q.id);
    this.index++;
    this.collected = 0;
    this.banner = {
      text: this.finished
        ? 'THE SUNSPIRE BURNS BRIGHT — THE VALE IS YOURS!'
        : `TASK COMPLETE  +${q.reward} gold`,
      until: now + 4.2,
    };
    return 'quest';
  }

  progressText() {
    const q = this.current;
    if (!q) return 'Free roam — the vale is yours to wander.';
    if (q.kind === 'collect') return `${q.text}  (${this.collected}/${q.need})`;
    return q.text;
  }
}
