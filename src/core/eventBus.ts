// EventBus port (EventBus.h). Typed events, listeners in subscription order. Raise() from inside a listener is QUEUED and
// delivered after the current event has reached all of its listeners (no re-entrancy). Payloads are copied at raise time.

export type UnitId = number;
export const kNoUnit: UnitId = -1;

export const DamageTag = {
  None: 0,
  Auto: 1 << 0,
  Ability: 1 << 1,
  Summon: 1 << 2,
  Thorns: 1 << 3,
  Smite: 1 << 4,
  /** A hit a roguelite card added on top of another hit (it never triggers card effects itself). */
  Card: 1 << 5,
  /** The second hit of the Dragoon's Piercing Reach, on the enemy behind her thrust's target (it never triggers card effects). */
  Pierce: 1 << 6,
} as const;

export interface FightStarted { fightIndex: number }
export interface FightEnded { fightIndex: number; partyWon: boolean }
export interface AttackStarted { attacker: UnitId; target: UnitId }
/** `ability`: the AbilityData id when an ability's effect or Bloodrush's landing dealt it (reports name sources by it); '' for autos and the rest. */
export interface DamageDealt { source: UnitId; target: UnitId; amount: number; crit: boolean; tags: number; ability?: string }
export interface DamageTaken { target: UnitId; source: UnitId; amount: number; crit: boolean; tags: number }
export interface HealApplied { source: UnitId; target: UnitId; effectiveAmount: number }
/** x, y and radius are set when the ability strikes a point on the ground (Arcane Bloom), for the view's effect. */
export interface AbilityCast { caster: UnitId; abilityId: string; x?: number; y?: number; radius?: number }
/** One Execute sequence (Assassin), announced by the sim for the view. 'start': the cast landed, `plan` is the enemy for each strike; 'slash': strike `index` begins on `target`;
 *  'impact': its damage landed on `target`; 'end': the sequence is over (`cancelled` when it was cut short). A strike whose enemy died arrives with a new `target`. */
export interface ExecuteFx { caster: UnitId; phase: 'start' | 'slash' | 'impact' | 'end'; combo: boolean; index: number; target: UnitId; plan: UnitId[]; cancelled: boolean; /** Seconds the whole sequence lasts ('start' only). */ duration: number }
/** The Dragoon's Dragon Dive, announced for the view. 'leap': she took off from (fromX, fromY) and lands at (x, y) after `seconds`; 'land': she came down, (x, y) is where the dive target stood
 *  (its position when it fell, if it died). `target` is the enemy she dived on. */
export interface DiveFx { caster: UnitId; phase: 'leap' | 'land'; fromX: number; fromY: number; x: number; y: number; seconds: number; target: UnitId }
export interface UnitDied { unit: UnitId; killer: UnitId; wasEnemy: boolean }
export interface EnemyKilled { enemy: UnitId; killer: UnitId }
export interface EnrageTick { step: number; damageBonus: number }

export interface EventMap {
  FightStarted: FightStarted;
  FightEnded: FightEnded;
  AttackStarted: AttackStarted;
  DamageDealt: DamageDealt;
  DamageTaken: DamageTaken;
  HealApplied: HealApplied;
  AbilityCast: AbilityCast;
  ExecuteFx: ExecuteFx;
  DiveFx: DiveFx;
  UnitDied: UnitDied;
  EnemyKilled: EnemyKilled;
  EnrageTick: EnrageTick;
}
export type EventName = keyof EventMap;

/** Defaults matching the C++ payload structs, so tests and callers can write `{...defaults.DamageDealt, amount: 7}`. */
export const eventDefaults: { [K in EventName]: EventMap[K] } = {
  FightStarted: { fightIndex: 0 },
  FightEnded: { fightIndex: 0, partyWon: false },
  AttackStarted: { attacker: kNoUnit, target: kNoUnit },
  DamageDealt: { source: kNoUnit, target: kNoUnit, amount: 0, crit: false, tags: DamageTag.None },
  DamageTaken: { target: kNoUnit, source: kNoUnit, amount: 0, crit: false, tags: DamageTag.None },
  HealApplied: { source: kNoUnit, target: kNoUnit, effectiveAmount: 0 },
  AbilityCast: { caster: kNoUnit, abilityId: '' },
  ExecuteFx: { caster: kNoUnit, phase: 'start', combo: false, index: 0, target: kNoUnit, plan: [], cancelled: false, duration: 0 },
  DiveFx: { caster: kNoUnit, phase: 'leap', fromX: 0, fromY: 0, x: 0, y: 0, seconds: 0, target: kNoUnit },
  UnitDied: { unit: kNoUnit, killer: kNoUnit, wasEnemy: false },
  EnemyKilled: { enemy: kNoUnit, killer: kNoUnit },
  EnrageTick: { step: 0, damageBonus: 0 },
};

export type ListenerHandle = number;

interface Entry {
  handle: ListenerHandle;
  fn: (ev: never) => void;
  active: boolean;
}

export class EventBus {
  private lists = new Map<EventName, Entry[]>();
  private queue: (() => void)[] = [];
  private delivering = false;
  private needsCompact = false;
  private nextHandle = 1;

  private listFor(type: EventName): Entry[] {
    let l = this.lists.get(type);
    if (!l) this.lists.set(type, (l = []));
    return l;
  }

  subscribe<K extends EventName>(type: K, fn: (ev: Readonly<EventMap[K]>) => void): ListenerHandle {
    const handle = this.nextHandle++;
    this.listFor(type).push({ handle, fn: fn as (ev: never) => void, active: true });
    return handle;
  }

  /** Deactivates a listener. Safe to call from inside a listener. */
  unsubscribe(type: EventName, handle: ListenerHandle): boolean {
    for (const e of this.listFor(type)) {
      if (e.handle === handle && e.active) {
        e.active = false;
        this.needsCompact = true;
        if (!this.delivering) this.compact();
        return true;
      }
    }
    return false;
  }

  raise<K extends EventName>(type: K, ev: EventMap[K]): void {
    const copy = { ...ev };
    this.queue.push(() => this.deliver(type, copy));
    if (this.delivering) return; // the outer raise loop picks it up
    this.delivering = true;
    try {
      while (this.queue.length) this.queue.shift()!();
    } finally {
      this.delivering = false;
    }
    if (this.needsCompact) this.compact();
  }

  isDelivering(): boolean {
    return this.delivering;
  }
  pendingCount(): number {
    return this.queue.length;
  }

  private deliver<K extends EventName>(type: K, ev: EventMap[K]): void {
    // Size snapshot: listeners added during delivery wait for the next event.
    const list = this.listFor(type);
    const count = list.length;
    for (let i = 0; i < count; i++) {
      const cur = this.listFor(type);
      if (i >= cur.length || !cur[i].active) continue;
      (cur[i].fn as (e: EventMap[K]) => void)(ev);
    }
  }

  private compact(): void {
    for (const [k, l] of this.lists) this.lists.set(k, l.filter((e) => e.active));
    this.needsCompact = false;
  }
}
