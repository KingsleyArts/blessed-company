// The units in the room (ATolUnit + ACombatManager::SyncActors): party members are spheres in their class colour, enemies and summons are
// cubes, the Goblin Grunt is an animated sprite (idle / walk / attack / hurt / dead, facing its target; a corpse keeps its side). A body
// shrinks a little with its HP, a dead one is a flat marker. Bars, cast bars, shield frames and floating numbers are drawn over them.
import { characterById } from '../core/characters';
import Phaser from 'phaser';
import { CastKind, FightState, type CombatSim, type Unit } from '../core/combatSim';
import { DamageTag, kNoUnit, type ExecuteFx } from '../core/eventBus';
import { kExecuteVfxBase, kExecuteVfxCombo } from '../core/executeSeq';
import { kBasicClassFxByAbility, kBasicProjectiles, kExecuteStripByKey, kShieldStripByKey, type BasicClassFx } from './executeFxAssets';
import { kArcaneStripByKey, kLeapStripByKey, kSearingStripByKey } from './executeFxAssets';
import { arcaneCastFrame, arcaneImpactFrame, arcaneProjFrame, kArcaneFps, kArcaneVfx } from '../core/arcaneVfx';
import { kSearingVfx, searingCastFrame, searingImpactFrame, searingTravelFrame } from '../core/searingVfx';
import { kShieldNone, kShieldVfx, shieldFrame, stepShield, type ShieldState } from '../core/shieldVfx';
import type { RunManager } from '../core/runManager';
import { StatId } from '../core/statResolver';
import { formatAmount } from '../core/uiText';
import { fillFraction, floatAnimAt, jitter } from '../ui/hudLayout';
import { barVisible, kHealOffsetPx, kHealSize, pushFloat, readability, type FloatEntry, type FloatKind } from './combatText';
import { TextPool, classColor, lin } from './draw';
import { enemyKoTextureKey, enemyTextureKey, kEnemyKoFacesLeft, kEnemyKoNames, heroKoTextureKey, heroPose, kHeroFootDropPx, heroTextureKey, kEnemySpriteNames, kHeroKoClasses, kHeroKoFacesLeft, spiritTextureKey, kHeroMotion, kSpriteFacesLeft, newHeroFx, promotedLook, sideArt, spriteSizes, unitSpriteSize, kBossSpriteScale, type HeroFx } from './heroMotion';
import type { RoomView } from './roomView';
import { tacticIcon } from './tacticIcons';
import { kIntentFadeSeconds } from './combatLines';

const kBodyXY = 1.7;
const kBodyZ = 2.2;
const kRoundZ = 1.9;
const kWalkHoldSeconds = 0.15;
/** Testing-only tuning values (the pause menu in Unreal): hurt frame time, hurt cooldown, sprite size (uu per frame pixel). */
export const spriteTuning = { hurtSeconds: 0.3, hurtCooldown: 1.0, scale: 1.15 };
/** Testing-only size multipliers for each sprite effect (tuning menu, tab 3). */
export const vfxScale = { chorus: 1, bloom: 1, execReticle: 1, execSlash: 1.85, execGround: 1, shield: 1.6, searingBuildup: 1, searingCharge: 1, searingRelease: 1, searingTravel: 1, searingImpact: 1, searingCastX: 23, searingCastY: -80, searingProjX: 36, searingProjY: 0, searingImpactY: 0, arcaneCast: 1, arcaneProj: 1.2, arcaneImpact: 1, arcaneCastX: 32, arcaneCastY: -80, arcaneProjX: 32, arcaneProjY: -80, arcaneImpactY: 0, arcaneProjFps: kArcaneFps.proj, arcaneImpactFps: kArcaneFps.impact };
/** The shipped effect sizes and offsets, kept apart because the testing menu overwrites vfxScale. */
export const kVfxShipped: Readonly<typeof vfxScale> = { ...vfxScale };

const kLifeSeconds = 1.0;
const kRisePx = 56;
const kJitterPx = 14;
const kBarWidthPx = 92;
const kBarHeightPx = 12;
const kBarLiftPx = 60;
const kTacticLiftPx = 92;   // clear of the health and cast bars, so the icon never moves when they appear
const kTextScaleBase = 1.15;

/** The name an enemy's art is filed under: its own if the data names one, else its base's. */
const artName = (u: { enemy: boolean; art: string; kit: string; name: string }): string => (u.enemy ? u.art || u.kit || u.name : u.name);

export const goblinFrames: Record<string, string[]> = {
  Idle_R: ['13_Idle_R_1', '14_Idle_R_2'], Idle_L: ['15_Idle_L_1', '16_Idle_L_2'],
  Walk_R: ['03_Walk_R_1', '04_Walk_R_2', '05_Walk_R_3'], Walk_L: ['06_Walk_L_1', '07_Walk_L_2', '08_Walk_L_3'],
  Attack_R: ['09_Attack_R_1', '10_Attack_R_2'], Attack_L: ['11_Attack_L_1', '12_Attack_L_2'],
  Hurt_R: ['01_Hurt_R'], Hurt_L: ['02_Hurt_L'], Dead_R: ['18_Dead_R'], Dead_L: ['17_Dead_L'],
};
const kAnimFps: Record<string, number> = { Idle: 2.5, Walk: 8, Attack: 6, Hurt: 1, Dead: 1 };

interface Visual {
  gfx: Phaser.GameObjects.Graphics;
  sprite?: Phaser.GameObjects.Sprite;
  /** A hero's chibi sprite or a still enemy sprite (moved by heroMotion); without one the unit is a sphere or cube. */
  hero?: Phaser.GameObjects.Image;
  hurtClock: number;
  moveClock: number;
  lastX: number;
  lastY: number;
  lastHp: number;
  faceRight: boolean;
  anim: string;
  seen: boolean;
}


const kBloomSeconds = 0.8;
/** The dungeon enemies' specials, named over the caster as they land. */
const kEnemySpecialNames: Record<string, string> = { WarChant: 'War Chant', PackHowl: 'Pack Howl', WebShot: 'Web Shot', RootSlam: 'Root Slam', SpiritBloom: 'Bloom', GraspingRoots: 'Grasping Roots', FireBurst: 'Fire Burst', TailSweep: 'Tail Sweep', FireBreath: 'Fire Breath', DragonsBreath: "Dragon's Breath" };
const kGroupHealSeconds = 1.0;
/** The Healing Chorus art is always this wide (world units), whatever the party's spread (director Nov 29). */
const kGroupHealWidth = 900;
/** One Assassin's Execute on screen (see drawExecute). */
interface ExecView {
  combo: boolean; t0: number; duration: number; plan: number[]; x: number; y: number;
  reticles: Map<number, { x: number; y: number; born: number; remaining: number; fadeAt?: number; img?: Phaser.GameObjects.Image }>;
  slashes: { index: number; target: number; t0: number; x: number; y: number; img?: Phaser.GameObjects.Image }[];
  ground?: Phaser.GameObjects.Image;
  /** Sim time the sequence was cut short (no enemy left, the Assassin down, fight over); the leftovers fade from here. */
  cutAt?: number; cutFrame: number;   // cutAt is on the view's own clock: the sim stops ticking once a fight is over
}
const kSlashSeconds = 0.32;
/** The leap landing burst: seconds it plays, world units per strip pixel, and how high above the floor its centre sits. */
const kLeapImpact = { seconds: 0.5, uuPerPx: 3.6, liftUu: 40 };

export class UnitView {
  private visuals = new Map<string, Visual>();
  private entries: FloatEntry[] = [];
  private jitterCounter = 0;
  private subscribedSim: CombatSim | undefined;
  private overlay: Phaser.GameObjects.Graphics;
  /** The treasure chest of the current room (closed, then open once the party has opened it). */
  private chestImg: Phaser.GameObjects.Image | undefined;
  private crystalImg: Phaser.GameObjects.Image | undefined;
  private crystalShadow: Phaser.GameObjects.Graphics | undefined;
  private chestShadow: Phaser.GameObjects.Graphics | undefined;
  private shopImgs: { goblin?: Phaser.GameObjects.Image; anvil?: Phaser.GameObjects.Image; shadow?: Phaser.GameObjects.Graphics } = {};
  /** Recent hits, lunges and casts per sprite unit id (reset with each new fight's sim). */
  private fx = new Map<number, HeroFx>();
  /** The clock time each unit was last damaged (fewer health bars). */
  private lastHit = new Map<number, number>();
  private clock = 0;
  private placedAt = -99;   // the last time the party was still being placed
  private switchedAt = new Map<number, number>();   // sim time a behavior last made a unit leave its target
  private readonly reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  smiteFlash: { x: number; y: number; age: number } = { x: 0, y: 0, age: 99 };
  /** Set by the HUD while Smite is armed and the pointer is over the room: the ground point to ring. */
  smiteAim: { x: number; y: number } | undefined;
  /** Set by the HUD while a hero is picked up for hex placement: that hero is drawn above the grid, the rest below it. */
  raisedHero: string | undefined;
  /** Arcane Bloom strikes still blooming (violet petals, unlike Smite's golden ring). */
  private blooms: { x: number; y: number; radius: number; age: number; img?: Phaser.GameObjects.Image }[] = [];
  /** Healing Chorus bursts (director Nov 29): one over the party, 8 frames of art played over kGroupHealSeconds. */
  /** Execute sequences playing, by caster. */
  private execViews = new Map<number, ExecView>();
  private execSim: CombatSim | undefined;
  /** Holy Shield bubbles by hero id (Priestess Mercy), and the sim time each was last stepped. */
  private shields = new Map<number, { st: ShieldState; img?: Phaser.GameObjects.Image }>();
  private shieldSim: CombatSim | undefined;
  private shieldT = 0;
  /** Roster class effects playing once (sim clock), and casts still waiting for the first enemy their ability hits (same tick). */
  private classFx: { fx: BasicClassFx; unit: number; t0: number; img?: Phaser.GameObjects.Image }[] = [];
  private classFxPending = new Map<number, BasicClassFx>();
  private classFxSim: CombatSim | undefined;
  /** Roster basic-attack projectile sprites in flight, by projectile id. */
  private projImgs = new Map<number, Phaser.GameObjects.Image>();
  /** Priestess Searing Light: a casting effect per Priestess, a fireball per projectile in flight, and impacts (sim time). */
  private searCast = new Map<number, Phaser.GameObjects.Image>();
  private searProj = new Map<number, { img: Phaser.GameObjects.Image; x0: number; y0: number }>();
  private searImpacts: { target: number; t0: number; img?: Phaser.GameObjects.Image }[] = [];
  private searSim: CombatSim | undefined;
  /** Mage Arcane Shot: the same three layers as Searing Light, for the Mage. */
  private arcCast = new Map<number, Phaser.GameObjects.Image>();
  private arcProj = new Map<number, { img: Phaser.GameObjects.Image; x0: number; y0: number }>();
  private arcImpacts: { target: number; t0: number; img?: Phaser.GameObjects.Image }[] = [];
  private chorus: { x: number; y: number; w: number; age: number; img?: Phaser.GameObjects.Image }[] = [];
  /** Leap landings (sim time): the impact burst at the landing spot. */
  private leapImpacts: { x: number; y: number; t0: number; img?: Phaser.GameObjects.Image }[] = [];
  private leapSim: CombatSim | undefined;
  /** Placeholder effects of the Dec 16 advanced classes: lightning arcs, each with its sim start time. */
  private arcs: { points: { x: number; y: number }[]; t0: number }[] = [];
  private advSim: CombatSim | undefined;
  /** Blade effects: Steel Arc (a crescent sweeping around the Warrior) and Execute (two crossing cuts through the struck enemy). */
  private slashes: { kind: 'arc' | 'cross'; x: number; y: number; radius: number; flip: number; age: number }[] = [];
  /** Assassins whose Execute was just cast and whose damage has not landed yet (unit id -> seconds waited). */
  private executePending = new Map<number, number>();

  constructor(private readonly scene: Phaser.Scene, private readonly rm: RunManager, private readonly room: RoomView,
    private readonly texts: TextPool, private readonly hasGoblin: boolean) {
    this.overlay = scene.add.graphics().setDepth(400);
  }

  private keyOf(u: Unit): string {
    return !u.enemy && !u.summon ? `P:${u.name}` : `E:${this.rm.fightSerial}:${u.id}`;
  }

  /** The unit is drawn as one still sprite moved in code: a hero with a chibi, or Archer / Brute / Shaman. */
  private hasStill(u: Unit): boolean {
    if (u.summon) return !u.enemy && this.scene.textures.exists(spiritTextureKey(u.greater));
    return this.scene.textures.exists(u.enemy ? enemyTextureKey(artName(u)) : heroTextureKey(u.name))
      && (!u.enemy || (kEnemySpriteNames as readonly string[]).includes(artName(u)));
  }
  /** The still texture to show now: a spirit's, a hero's knocked-out sprite when it has one and is down, else the idle sprite. */
  private stillKey(u: Unit, faceRight: boolean): string {
    if (u.summon) return spiritTextureKey(u.greater);
    if (u.enemy) return !u.alive && (kEnemyKoNames as readonly string[]).includes(artName(u)) && this.scene.textures.exists(enemyKoTextureKey(artName(u))) ? enemyKoTextureKey(artName(u)) : enemyTextureKey(artName(u));
    const look = promotedLook(u.name, u.advancedClass);
    if (look) return (u.alive ? heroTextureKey : heroKoTextureKey)(sideArt(look, faceRight));
    return !u.alive && (kHeroKoClasses as readonly string[]).includes(u.name) ? heroKoTextureKey(u.name) : heroTextureKey(u.name);
  }

  /** The front-most living unit drawn under the pointer (for the laboratory's inspection panel): by the sprite's own box, narrowed to
   *  its middle since the art has empty margins. */
  unitAt(sim: CombatSim, x: number, y: number): number | undefined {
    let best: number | undefined, front = -Infinity;
    for (const u of sim.getUnits()) {
      if (u.summon || u.removed || !u.alive || !this.rm.unitShown(u)) continue;
      const v = this.visuals.get(this.keyOf(u)), image = v?.hero ?? v?.sprite;
      if (!image) continue;
      const box = image.getBounds();
      if (x < box.x + 0.2 * box.width || x > box.x + 0.8 * box.width || y < box.y + 0.1 * box.height || y > box.bottom || image.depth <= front) continue;
      best = u.id;
      front = image.depth;
    }
    return best;
  }

  private imageOf(sim: CombatSim, id: number): Phaser.GameObjects.Sprite | Phaser.GameObjects.Image | undefined {
    const u = sim.getUnit(id);
    const v = u && this.visuals.get(this.keyOf(u));
    return v?.hero ?? v?.sprite;
  }

  /** The picture the unit is drawn with now, for a portrait. */
  frameOf(sim: CombatSim, id: number): { key: string; frame: string | number; width: number; height: number } | undefined {
    const image = this.imageOf(sim, id);
    return image && { key: image.texture.key, frame: image.frame.name, width: image.frame.width, height: image.frame.height };
  }

  /** The box the unit's sprite takes on screen. */
  boundsOf(sim: CombatSim, id: number): Phaser.Geom.Rectangle | undefined { return this.imageOf(sim, id)?.getBounds(); }

  /** Where the unit stands now (the room view walks the party between rooms; staged enemies stand in the next room). */
  worldPos(u: Unit): { x: number; y: number } {
    if (!u.enemy && !u.summon) {
      const w = this.room.walkerPos(u.name);
      if (w) return w;
      return { x: u.x, y: u.y };
    }
    if (this.rm.isStaged()) {
      const o = this.room.stagedOffset();
      return { x: u.x + o.x, y: u.y + o.y };
    }
    return { x: u.x, y: u.y };
  }

  private subscribe(sim: CombatSim): void {
    if (this.subscribedSim === sim) return;
    this.subscribedSim = sim;
    this.entries = [];
    this.fx.clear();
    const heroFx = (id: number): HeroFx | undefined => {
      const u = sim.getUnit(id);
      if (!u || !this.hasStill(u)) return undefined;
      let f = this.fx.get(id);
      if (!f) this.fx.set(id, (f = newHeroFx()));
      return f;
    };
    const dirFrom = (a: number, b: number): number => {
      const ua = sim.getUnit(a), ub = sim.getUnit(b);
      return ua && ub && ub.x < ua.x ? -1 : 1;
    };
    sim.getBus().subscribe('DamageDealt', (ev) => {
      // A hero that lands a hit lunges toward the target; a hero that is hit flashes white and is pushed back.
      const src = heroFx(ev.source);
      if (src && ev.source !== ev.target) { src.lunge = 0; src.lungeDir = dirFrom(ev.source, ev.target); }
      const dst = heroFx(ev.target);
      if (dst && ev.amount > 0) {
        dst.flash = 0;
        dst.knock = 0;
        dst.knockDir = -dirFrom(ev.target, ev.source);
        const t = sim.getUnit(ev.target);
        if (t && !this.reducedMotion && (ev.crit || ev.amount >= 0.15 * sim.maxHp(t))) this.scene.cameras.main.shake(110, 0.005);
      }
    });
    sim.getBus().subscribe('HealApplied', (ev) => { const f = heroFx(ev.source); if (f) f.cast = 0; });
    sim.getBus().subscribe('AbilityCast', (ev) => {
      const f = heroFx(ev.caster);
      if (f) f.cast = 0;
      if (ev.abilityId === 'Cleave') {
        const c = sim.getUnit(ev.caster);
        if (c) this.slashes.push({ kind: 'arc', x: c.x, y: c.y, radius: 170, flip: this.slashes.length % 2 === 0 ? 1 : -1, age: 0 });
      } else if (ev.abilityId === 'Execute') this.executePending.set(ev.caster, 0);
      else if (kBasicClassFxByAbility.has(ev.abilityId)) this.startClassFx(sim, ev.caster, kBasicClassFxByAbility.get(ev.abilityId)!);
      else if (ev.abilityId === 'GroupHeal') {
        const party = sim.getUnits().filter((u) => !u.enemy && !u.summon && !u.removed && u.alive);
        if (party.length > 0) {
          const xs = party.map((u) => u.x), ys = party.map((u) => u.y);
          const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
          this.chorus.push({ x: cx, y: cy, w: kGroupHealWidth, age: 0 });
        }
      }
      const word = kEnemySpecialNames[ev.abilityId];
      if (word) this.addLabel(ev.caster, word, lin(1, 0.6, 0.35), 1.2);
      if (ev.x !== undefined && ev.y !== undefined && ev.radius !== undefined) this.blooms.push({ x: ev.x, y: ev.y, radius: ev.radius, age: 0 });
    });
    this.switchedAt.clear();
    sim.getBus().subscribe('TargetChanged', (ev) => { if (ev.switched) this.switchedAt.set(ev.unit, sim.getTime()); });
    sim.getBus().subscribe('DamageDealt', (ev) => this.onSearingHit(sim, ev.source, ev.target));
    sim.getBus().subscribe('DamageDealt', (ev) => {   // a roster class ability's first hit: its effect plays on that enemy
      const fx = this.classFxPending.get(ev.source);
      if (fx && (ev.tags & DamageTag.Ability) !== 0) { this.classFxPending.delete(ev.source); this.classFx.push({ fx, unit: ev.target, t0: sim.getTime() }); }
    });
    sim.getBus().subscribe('ExecuteFx', (ev) => this.onExecuteFx(sim, ev));
    sim.getBus().subscribe('LeapFx', (ev) => { this.leapImpacts.push({ x: ev.x, y: ev.y, t0: sim.getTime() }); });
    sim.getBus().subscribe('ChainFx', (ev) => { this.arcs.push({ points: ev.points.map((p) => ({ x: p.x, y: p.y })), t0: sim.getTime() }); });
    sim.getBus().subscribe('ParryFx', (ev) => { this.startClassFx(sim, ev.unit, kBasicClassFxByAbility.get('Parry')!); });
    sim.getBus().subscribe('FightEnded', () => { for (const q of this.execViews.values()) q.cutAt ??= this.clock; });
    sim.getBus().subscribe('UnitDied', (ev) => { const f = heroFx(ev.unit); if (f) f.ko = 0; });
    sim.getBus().subscribe('DamageDealt', (ev) => {
      if (this.executePending.has(ev.source) && (ev.tags & DamageTag.Ability) !== 0) {
        this.executePending.delete(ev.source);
        const t = sim.getUnit(ev.target);
        if (t) {
          this.slashes.push({ kind: 'cross', x: t.x, y: t.y, radius: 90, flip: 1, age: 0 });
        }
      }
      if (ev.amount > 0) this.lastHit.set(ev.target, this.clock);
      const t = sim.getUnit(ev.target);
      let color = t && !t.enemy ? lin(1, 0.35, 0.3) : lin(1, 1, 1);
      if (ev.crit) color = lin(1, 0.9, 0.1);
      this.addEntry(ev.target, ev.crit ? 'crit' : 'damage', ev.amount, color, ev.crit ? 1.5 : 1);
    });
    sim.getBus().subscribe('HealApplied', (ev) => {
      this.addEntry(ev.target, 'heal', ev.effectiveAmount, lin(0.3, 1, 0.4), 1);
    });
  }

  /** A word floating over a unit (a miracle's name). */
  addLabel(unitId: number, text: string, color: number, size: number): void {
    const u = this.rm.getSim()?.getUnit(unitId);
    if (!u) return;
    const p = this.worldPos(u);
    pushFloat(this.entries, { unit: unitId, kind: 'label', amount: 0, x: p.x, y: p.y, text, color, age: 0, jitter: jitter(this.jitterCounter++, kJitterPx), size, dx: 0 },
      readability.mergeNumbers, () => text);
  }

  private addEntry(unitId: number, kind: FloatKind, amount: number, color: number, size: number): void {
    const u = this.rm.getSim()?.getUnit(unitId);
    if (!u) return;
    const merge = readability.mergeNumbers;
    // Small hits that round to nothing still add into a merged number, so they are only dropped when they would show alone.
    const text = formatAmount(amount, kind === 'heal', kind === 'crit');
    if (text === '' && !merge) return;
    const p = this.worldPos(u);
    const heal = merge && kind === 'heal';
    pushFloat(this.entries, {
      unit: unitId, kind, amount, x: p.x, y: p.y, text, color, age: 0, jitter: jitter(this.jitterCounter++, kJitterPx),
      size: heal ? size * kHealSize : size, dx: heal ? kHealOffsetPx : 0,
    }, merge, (a, k) => formatAmount(a, k === 'heal', k === 'crit'));
  }

  update(dt: number, scale: number, hideOverlays: boolean): void {
    const sim = this.rm.getSim();
    for (const v of this.visuals.values()) v.seen = false;
    this.clock += dt;
    for (const f of this.fx.values()) { f.lunge += dt; f.knock += dt; f.flash += dt; f.cast += dt; f.ko += dt; }
    this.overlay.clear();
    if (sim) {
      this.subscribe(sim);
      for (const u of sim.getUnits()) {
        if (!this.rm.unitShown(u)) continue;
        this.drawUnit(sim, u, dt);
      }
    }
    for (const [k, v] of this.visuals) {
      if (!v.seen) {
        v.gfx.destroy();
        v.sprite?.destroy();
        v.hero?.destroy();
        this.visuals.delete(k);
      }
    }
    for (const e of this.entries) e.age += dt;
    this.entries = this.entries.filter((e) => e.age < kLifeSeconds);
    if (!sim) this.lastHit.clear();
    this.smiteFlash.age += dt;
    for (const b of this.blooms) b.age += dt;
    for (const s of this.slashes) s.age += dt;
    this.slashes = this.slashes.filter((s) => s.age < kSlashSeconds);
    for (const [id, w] of this.executePending) { if (w > 1.5) this.executePending.delete(id); else this.executePending.set(id, w + dt); }
    if (!sim) { this.slashes = []; this.executePending.clear(); }
    for (const b of this.blooms) if (b.age >= kBloomSeconds || !sim) b.img?.destroy();
    this.blooms = this.blooms.filter((b) => b.age < kBloomSeconds);
    if (!sim) this.blooms = [];
    this.drawChorus(dt, !!sim);
    this.drawExecute(sim);
    this.drawShields(sim, dt);
    this.drawSearing(sim);
    this.drawArcane(sim);
    this.drawLeap(sim);
    this.drawAdvancedFx(sim);
    this.drawClassFx(sim);
    if (!hideOverlays && sim) this.drawOverlays(sim, scale);
    else this.clearProjImgs();
    this.drawChest(scale);
    this.drawShopNpc();
    this.drawCrystal();
  }

  /** The Assassin's Execute (director Nov 29): reticle on each marked enemy, one slash per strike on its target, and one ground effect under the caster.
   *  Everything is timed off the sim clock (so pause and fast-forward carry over) and the sim says when and where each phase happens; damage is the sim's. */
  private drawExecute(sim: CombatSim | undefined): void {
    const exist = (k: string): boolean => this.scene.textures.exists(k);
    if (!sim || !exist('fx_execute_reticle')) { this.clearExecute(); return; }
    if (this.execSim !== sim) { this.clearExecute(); this.execSim = sim; }   // a new room's sim: nothing of the old one carries over
    const t = sim.getTime();
    const over = sim.getState() !== FightState.Running;   // the fight ended (the sim no longer ticks): whatever is left fades out on the view's clock
    for (const [caster, seq] of this.execViews) {
      if (over) seq.cutAt ??= this.clock;
      const vc = seq.combo ? kExecuteVfxCombo : kExecuteVfxBase;
      const unitAt = (id: number, keep: { x: number; y: number }): { x: number; y: number } => { const u = sim.getUnit(id); if (u) { keep.x = u.x; keep.y = u.y; } return keep; };
      const place = (img: Phaser.GameObjects.Image, p: { x: number; y: number }, z: number, uuPerPx: number, depthBias: number, alpha: number): void => {
        const foot = this.room.project(p.x, p.y, z);
        if (foot.depth <= 0) { img.setVisible(false); return; }
        const side = this.room.project(p.x + 100, p.y, z);
        const pxPerUu = Math.abs(side.x - foot.x) / 100;
        img.setVisible(true).setPosition(foot.x, foot.y).setScale(uuPerPx * pxPerUu).setAlpha(alpha).setDepth(100 + (p.y + 5000) / 100 + depthBias);
      };
      const fade = (cutAt: number | undefined): number => (cutAt === undefined ? 1 : Math.max(0, 1 - (this.clock - cutAt) / vc.cancelFade));
      // Reticles
      const rk = seq.combo ? 'fx_dance_reticle' : 'fx_execute_reticle';
      for (const [id, r] of seq.reticles) {
        const life = r.fadeAt === undefined ? 1 : Math.max(0, 1 - (t - r.fadeAt) / vc.reticleFade);
        const a = Math.min(life, fade(seq.cutAt));
        if (a <= 0 || !exist(rk)) { r.img?.destroy(); seq.reticles.delete(id); continue; }
        unitAt(id, r);
        r.img ??= this.scene.add.image(0, 0, rk, 0);
        r.img.setFrame(Math.max(0, Math.min(4, Math.floor(((t - r.born) / vc.reticleExpand) * 5))));
        place(r.img, r, vc.centerHeight, vc.uuPerPx.reticle * vfxScale.execReticle, 0.4, a * vc.opacity.reticle);
      }
      // Slashes
      for (let k = seq.slashes.length - 1; k >= 0; --k) {
        const s = seq.slashes[k];
        const key = seq.combo ? `fx_dance_slash${Math.min(3, s.index + 1)}` : 'fx_execute_slash';
        const age = t - s.t0;
        const a = fade(seq.cutAt);
        if (age >= vc.slashDuration || a <= 0 || !exist(key)) { s.img?.destroy(); seq.slashes.splice(k, 1); continue; }
        unitAt(s.target, s);
        s.img ??= this.scene.add.image(0, 0, key, 0).setFlipX(seq.combo && s.index === 1);   // the second Blade Dance slash is mirrored so it crosses the first
        s.img.setFrame(Math.max(0, Math.min(6, Math.floor((age / vc.slashDuration) * 7))));
        place(s.img, s, vc.centerHeight, vc.uuPerPx.slash * vfxScale.execSlash, 0.8, a * vc.opacity.slash);
      }
      // The caster's ground effect: plays once, beneath the Assassin, following her
      const gk = seq.combo ? 'fx_dance_ground' : 'fx_execute_ground';
      const strip = kExecuteStripByKey.get(gk);
      const age = t - seq.t0;
      const gone = seq.cutAt !== undefined ? this.clock - seq.cutAt >= vc.cancelFade : age >= seq.duration;
      if (strip && exist(gk) && !gone) {
        let frame = Math.min(strip.n - 1, Math.floor((age / seq.duration) * strip.n));
        if (seq.cutAt !== undefined) frame = Math.round(seq.cutFrame + (strip.n - 1 - seq.cutFrame) * Math.min(1, (this.clock - seq.cutAt) / vc.cancelFade));   // settle into the last frames
        seq.ground ??= this.scene.add.image(0, 0, gk, 0).setOrigin(strip.px / strip.w, strip.py / strip.h);
        seq.ground.setFrame(frame);
        seq.cutFrame = seq.cutAt === undefined ? frame : seq.cutFrame;
        const c = unitAt(caster, seq);
        place(seq.ground, { x: c.x + vc.groundOffset.x, y: c.y + vc.groundOffset.y }, 0, vc.uuPerPx.ground * vfxScale.execGround, -0.5, vc.opacity.ground);
      } else if (seq.ground) { seq.ground.destroy(); seq.ground = undefined; }
      if (gone && seq.reticles.size === 0 && seq.slashes.length === 0) this.execViews.delete(caster);
    }
  }
  /** Holy Shield (director Nov 29): one bubble per hero whose Mercy shield is up, driven by the real shield state (`mercyShield`), never granting anything.
   *  Timed on sim time while the fight runs (pause and fast-forward carry over) and on the view clock once it has ended, so leftovers fade out. */
  private drawShields(sim: CombatSim | undefined, dt: number): void {
    if (!sim || !this.scene.textures.exists('fx_shield_in')) { this.clearShields(); return; }
    if (this.shieldSim !== sim) { this.clearShields(); this.shieldSim = sim; this.shieldT = sim.getTime(); }
    const running = sim.getState() === FightState.Running;
    const t = sim.getTime();
    const step = running ? Math.max(0, t - this.shieldT) : dt;
    this.shieldT = t;
    for (const u of sim.getUnits()) {
      if (u.enemy || u.summon) continue;
      const shielded = running && u.alive && (u.mercyShield > 0 || u.ess.ward > 0) && this.rm.unitShown(u);
      let e = this.shields.get(u.id);
      if (!e) { if (!shielded) continue; e = { st: kShieldNone }; this.shields.set(u.id, e); }
      e.st = stepShield(e.st, shielded, step);
      if (e.st.phase === 'none') { e.img?.destroy(); this.shields.delete(u.id); continue; }
      const key = e.st.phase === 'in' ? 'fx_shield_in' : e.st.phase === 'loop' ? 'fx_shield_loop' : 'fx_shield_out';
      const strip = kShieldStripByKey.get(key);
      if (!strip || !this.scene.textures.exists(key)) continue;
      e.img ??= this.scene.add.image(0, 0, key, 0);
      if (e.img.texture.key !== key) e.img.setTexture(key, 0);
      e.img.setOrigin(strip.px / strip.w, strip.py / strip.h).setFrame(shieldFrame(e.st));
      const p = this.worldPos(u);
      const foot = this.room.project(p.x + kShieldVfx.offset.x, p.y + kShieldVfx.offset.y, 0);
      if (foot.depth <= 0) { e.img.setVisible(false); continue; }
      const side = this.room.project(p.x + 100, p.y, 0);
      const pxPerUu = Math.abs(side.x - foot.x) / 100;
      e.img.setVisible(true).setPosition(foot.x, foot.y).setScale(kShieldVfx.uuPerPx * vfxScale.shield * pxPerUu).setAlpha(kShieldVfx.opacity).setDepth(100 + (p.y + 5000) / 100 + 0.45);
    }
    // a hero who left the sim altogether
    for (const [id, e] of this.shields) if (!sim.getUnit(id)) { e.img?.destroy(); this.shields.delete(id); }
  }
  /** A screen point `share` of the way up a unit's sprite (its overhead is the top of the image) and the screen size of a world unit there. */
  private bodyScreen(u: Unit, share: number): { x: number; y: number; pxPerUu: number; h: number } | undefined {
    const p = this.worldPos(u), foot = this.room.project(p.x, p.y, 0);
    if (foot.depth <= 0) return undefined;
    const pxPerUu = Math.abs(this.room.project(p.x + 100, p.y, 0).x - foot.x) / 100;
    const v = this.visuals.get(this.keyOf(u));
    const top = v && (v.sprite ?? v.hero)?.getTopCenter();
    const h = top ? Math.max(20, foot.y - top.y) : 200 * pxPerUu;
    return { x: top ? top.x : foot.x, y: foot.y - h * share, pxPerUu, h };
  }
  /** A strip image on `key` showing `frame`, created on first use and pivoted on its core. */
  private searImage(img: Phaser.GameObjects.Image | undefined, key: string, frame: number): Phaser.GameObjects.Image | undefined {
    const st = kSearingStripByKey.get(key) ?? kArcaneStripByKey.get(key);
    if (!st) return undefined;
    if (img && img.texture.key !== key) img.setTexture(key);
    img ??= this.scene.add.image(0, 0, key, 0);
    return img.setOrigin(st.px / st.w, st.py / st.h).setFrame(frame);
  }
  /** The Searing Light fireball landed: the sim's DamageDealt is the hit, the matching projectile still in flight is the one that landed. */
  private onSearingHit(sim: CombatSim, sourceId: number, targetId: number): void {
    const src = sim.getUnit(sourceId);
    if (!src || src.enemy || (src.name !== 'Priest' && src.name !== 'Mage')) return;
    const p = sim.getProjectiles().find((q) => q.source === sourceId && q.target === targetId);
    if (!p) return;   // a jump, a pulse, a bounce or an explosion, not the shot itself
    const mage = src.name === 'Mage', proj = mage ? this.arcProj : this.searProj;
    proj.get(p.id)?.img.destroy();
    proj.delete(p.id);
    (mage ? this.arcImpacts : this.searImpacts).push({ target: targetId, t0: sim.getTime() });
  }
  private clearSearing(): void {
    for (const i of this.searCast.values()) i.destroy();
    for (const q of this.searProj.values()) q.img.destroy();
    for (const q of this.searImpacts) q.img?.destroy();
    this.searCast.clear(); this.searProj.clear(); this.searImpacts = [];
  }
  private clearArcane(): void {
    for (const i of this.arcCast.values()) i.destroy();
    for (const q of this.arcProj.values()) q.img.destroy();
    for (const q of this.arcImpacts) q.img?.destroy();
    this.arcCast.clear(); this.arcProj.clear(); this.arcImpacts = [];
  }
  /** Arcane Shot (director Nov 29): the cast frames follow the real cast, the bolt follows the real projectile, the impact plays on the real hit. */
  private drawArcane(sim: CombatSim | undefined): void {
    if (!sim || !this.scene.textures.exists('fx_arcane_proj')) { this.clearArcane(); return; }
    if (this.searSim !== sim) this.clearArcane();
    if (sim.getState() !== FightState.Running) { this.clearArcane(); return; }
    const c = kArcaneVfx, t = sim.getTime();
    const depthOf = (u: Unit, bias: number): number => 100 + (this.worldPos(u).y + 5000) / 100 + bias;
    for (const u of sim.getUnits()) {
      const cur = this.arcCast.get(u.id);
      const casting = !u.enemy && !u.summon && u.name === 'Mage' && u.alive && !u.removed && u.castKind === CastKind.Auto && u.castTotal > 0 && this.rm.unitShown(u);
      const a = casting ? this.bodyScreen(u, c.cast.heightShare) : undefined;
      if (!casting || !a) { cur?.destroy(); this.arcCast.delete(u.id); continue; }
      const dir = (this.visuals.get(this.keyOf(u))?.faceRight ?? true) ? 1 : -1;
      const img = this.searImage(cur, 'fx_arcane_cast', arcaneCastFrame(1 - u.castLeft / u.castTotal, c));
      if (!img) continue;
      img.setPosition(a.x + dir * (c.cast.x + vfxScale.arcaneCastX) * a.pxPerUu, a.y - vfxScale.arcaneCastY * a.pxPerUu)
        .setScale(c.uuPerPx.cast * vfxScale.arcaneCast * a.pxPerUu).setFlipX(false).setRotation(0).setDepth(depthOf(u, 0.6));
      this.arcCast.set(u.id, img);
    }
    const live = new Set<number>();
    for (const p of sim.getProjectiles()) {
      const src = sim.getUnit(p.source), tgt = sim.getUnit(p.target);
      if (!src || !tgt || src.enemy || src.name !== 'Mage') continue;
      live.add(p.id);
      const rec = this.arcProj.get(p.id) ?? { img: undefined as unknown as Phaser.GameObjects.Image, x0: p.x, y0: p.y };
      const foot = this.room.project(p.x, p.y, 0);
      const sa = this.bodyScreen(src, c.travelHeightShare), ta = this.bodyScreen(tgt, c.travelHeightShare);
      if (!sa || !ta || foot.depth <= 0) { rec.img?.setVisible(false); continue; }
      const total = Math.hypot(tgt.x - rec.x0, tgt.y - rec.y0) || 1, prog = Math.max(0, Math.min(1, 1 - Math.hypot(tgt.x - p.x, tgt.y - p.y) / total));
      const lift = (sa.h + (ta.h - sa.h) * prog) * c.travelHeightShare;
      const cx = foot.x, cy = foot.y - lift, dx = ta.x - cx, dy = ta.y - cy, right = dx >= 0;
      const img = this.searImage(rec.img, 'fx_arcane_proj', arcaneProjFrame(t, vfxScale.arcaneProjFps, c));
      if (!img) continue;
      img.setPosition(cx + (right ? 1 : -1) * vfxScale.arcaneProjX * ta.pxPerUu, cy - vfxScale.arcaneProjY * ta.pxPerUu).setScale(c.uuPerPx.proj * vfxScale.arcaneProj * ta.pxPerUu)
        .setFlipX(!right).setVisible(true).setDepth(depthOf(src, 0.7));
      if (Math.hypot(dx, dy) > 1) img.setRotation(right ? Math.atan2(dy, dx) : Math.atan2(-dy, -dx));
      rec.img = img;
      this.arcProj.set(p.id, rec);
    }
    for (const [id, q] of this.arcProj) if (!live.has(id)) { q.img.destroy(); this.arcProj.delete(id); }
    this.arcImpacts = this.arcImpacts.filter((q) => {
      const u = sim.getUnit(q.target), frame = arcaneImpactFrame(t - q.t0, vfxScale.arcaneImpactFps, c);
      const a = u && frame >= 0 ? this.bodyScreen(u, c.impactHeightShare) : undefined;
      if (!u || !a) { q.img?.destroy(); return false; }
      q.img = this.searImage(q.img, 'fx_arcane_impact', frame);
      q.img?.setPosition(a.x, a.y - vfxScale.arcaneImpactY * a.pxPerUu).setScale(c.uuPerPx.impact * vfxScale.arcaneImpact * a.pxPerUu).setFlipX(false).setRotation(0).setDepth(depthOf(u, 0.9));
      return true;
    });
  }
  /** Searing Light (director Nov 29): the cast phases follow the real cast, the fireball follows the real projectile, the impact plays on the real hit. */
  private drawSearing(sim: CombatSim | undefined): void {
    if (!sim || !this.scene.textures.exists('fx_searing_travel')) { this.clearSearing(); return; }
    if (this.searSim !== sim) { this.clearSearing(); this.searSim = sim; }
    if (sim.getState() !== FightState.Running) { this.clearSearing(); return; }
    const c = kSearingVfx, t = sim.getTime();
    const depthOf = (u: Unit, bias: number): number => 100 + (this.worldPos(u).y + 5000) / 100 + bias;
    // Casting effects: one per Priestess mid-cast
    for (const u of sim.getUnits()) {
      const cur = this.searCast.get(u.id);
      const casting = !u.enemy && !u.summon && u.name === 'Priest' && u.alive && !u.removed && u.castKind === CastKind.Auto && u.castTotal > 0 && this.rm.unitShown(u);
      const a = casting ? this.bodyScreen(u, c.cast.heightShare) : undefined;
      if (!casting || !a) { cur?.destroy(); this.searCast.delete(u.id); continue; }
      const { phase, frame } = searingCastFrame(1 - u.castLeft / u.castTotal, u.castTotal, c);
      const faceRight = this.visuals.get(this.keyOf(u))?.faceRight ?? true, dir = faceRight ? 1 : -1;
      const img = this.searImage(cur, `fx_searing_${phase}`, frame);
      if (!img) continue;
      // The release frames are a fireball: they already point along the shot (toward the target's core), so the fireball in flight takes over with no turn.
      const tu = phase === 'release' ? sim.getUnit(u.target) : undefined, ta = tu && this.bodyScreen(tu, c.travelHeightShare);
      const k = phase === 'buildup' ? vfxScale.searingBuildup : phase === 'charge' ? vfxScale.searingCharge : vfxScale.searingRelease;
      img.setPosition(a.x + dir * (c.cast.x + vfxScale.searingCastX) * a.pxPerUu, a.y - vfxScale.searingCastY * a.pxPerUu)
        .setScale(c.uuPerPx[phase] * k * a.pxPerUu).setFlipX(phase === 'release' && !faceRight).setRotation(0).setDepth(depthOf(u, 0.6));
      if (ta) {
        const ddx = ta.x - img.x, ddy = ta.y - img.y, right = ddx >= 0;
        img.setFlipX(!right);
        if (Math.hypot(ddx, ddy) > 1) img.setRotation(right ? Math.atan2(ddy, ddx) : Math.atan2(-ddy, -ddx));
      }
      this.searCast.set(u.id, img);
    }
    // Fireballs in flight
    const live = new Set<number>();
    for (const p of sim.getProjectiles()) {
      const src = sim.getUnit(p.source), tgt = sim.getUnit(p.target);
      if (!src || !tgt || src.enemy || src.name !== 'Priest') continue;
      live.add(p.id);
      const e = this.searProj.get(p.id);
      const rec = e ?? { img: undefined as unknown as Phaser.GameObjects.Image, x0: p.x, y0: p.y };
      const foot = this.room.project(p.x, p.y, 0);
      const sa = this.bodyScreen(src, c.travelHeightShare), ta = this.bodyScreen(tgt, c.travelHeightShare);
      if (!sa || !ta || foot.depth <= 0) { rec.img?.setVisible(false); continue; }
      const total = Math.hypot(tgt.x - rec.x0, tgt.y - rec.y0) || 1, prog = Math.max(0, Math.min(1, 1 - Math.hypot(tgt.x - p.x, tgt.y - p.y) / total));
      const lift = (sa.h + (ta.h - sa.h) * prog) * c.travelHeightShare;
      const pxPerUu = ta.pxPerUu;
      const cx = foot.x, cy = foot.y - lift;
      const dx = ta.x - cx, dy = ta.y - cy;   // toward the target's core
      const right = dx >= 0, len = Math.hypot(dx, dy);
      const img = this.searImage(rec.img, 'fx_searing_travel', searingTravelFrame(t, c));
      if (!img) continue;
      img.setPosition(cx + (right ? 1 : -1) * vfxScale.searingProjX * pxPerUu, cy - vfxScale.searingProjY * pxPerUu).setScale(c.uuPerPx.travel * vfxScale.searingTravel * pxPerUu)
        .setFlipX(!right).setVisible(true).setDepth(depthOf(src, 0.7));
      if (len > 1) img.setRotation(right ? Math.atan2(dy, dx) : Math.atan2(-dy, -dx));   // flipped art faces left, so aim its nose along (dx, dy)
      rec.img = img;
      this.searProj.set(p.id, rec);
    }
    for (const [id, q] of this.searProj) if (!live.has(id)) { q.img.destroy(); this.searProj.delete(id); }   // landed (the impact is already queued) or lost
    // Impacts
    this.searImpacts = this.searImpacts.filter((q) => {
      const u = sim.getUnit(q.target), frame = searingImpactFrame(t - q.t0, c);
      const a = u && frame >= 0 ? this.bodyScreen(u, c.impactHeightShare) : undefined;
      if (!u || !a) { q.img?.destroy(); return false; }
      q.img = this.searImage(q.img, 'fx_searing_impact', frame);
      q.img?.setPosition(a.x, a.y - vfxScale.searingImpactY * a.pxPerUu).setScale(c.uuPerPx.impact * vfxScale.searingImpact * a.pxPerUu).setFlipX(false).setRotation(0).setDepth(depthOf(u, 0.9));
      return true;
    });
  }
  /** Placeholder effects for the advanced classes of Dec 16, drawn as shapes until they have art: Arc Lightning's bolt from enemy to enemy. All on sim time. */
  private drawAdvancedFx(sim: CombatSim | undefined): void {
    if (this.advSim !== sim || !sim || sim.getState() !== FightState.Running) { this.arcs = []; this.advSim = sim; if (!sim || sim.getState() !== FightState.Running) return; }
    const g = this.overlay, t = sim.getTime();
    const off = this.rm.isStaged() ? this.room.stagedOffset() : { x: 0, y: 0 };
    const scr = (x: number, y: number, lift: number): { x: number; y: number; depth: number } => this.room.project(x + off.x, y + off.y, lift);
    this.arcs = this.arcs.filter((q) => {
      const age = t - q.t0;
      if (age < 0 || age >= 0.3) return false;
      const alpha = 1 - age / 0.3, pts = q.points.map((p) => scr(p.x, p.y, 90));
      for (const [width, colour, a] of [[9, 0x6aa8ff, 0.35], [3.5, 0xeaf4ff, 1]] as const) {
        g.lineStyle(width, colour, a * alpha);
        for (let i = 1; i < pts.length; ++i) {
          const a0 = pts[i - 1], b0 = pts[i];
          if (a0.depth <= 0 || b0.depth <= 0) continue;
          const nx = -(b0.y - a0.y), ny = b0.x - a0.x, len = Math.hypot(nx, ny) || 1;
          g.beginPath();
          g.moveTo(a0.x, a0.y);
          for (let s = 1; s < 5; ++s) {   // a fixed zigzag per segment (no flicker between frames)
            const f = s / 5, j = (((i * 7 + s * 13) % 5) - 2) * 0.035 * len;
            g.lineTo(a0.x + (b0.x - a0.x) * f + (nx / len) * j, a0.y + (b0.y - a0.y) * f + (ny / len) * j);
          }
          g.lineTo(b0.x, b0.y);
          g.strokePath();
        }
      }
      return true;
    });
  }
  /** Leaps: the 6-frame impact burst plays once where the hero lands, centred on the burst, on sim time (pause and fast-forward carry over). */
  private drawLeap(sim: CombatSim | undefined): void {
    const strip = kLeapStripByKey.get('fx_leap_impact');
    if (this.leapSim !== sim) { for (const q of this.leapImpacts) q.img?.destroy(); this.leapImpacts = []; this.leapSim = sim; }
    if (!sim || !strip || !this.scene.textures.exists(strip.key)) { for (const q of this.leapImpacts) q.img?.destroy(); this.leapImpacts = []; return; }
    const t = sim.getTime();
    this.leapImpacts = this.leapImpacts.filter((q) => {
      const age = t - q.t0, foot = this.room.project(q.x, q.y, kLeapImpact.liftUu);
      if (age >= kLeapImpact.seconds || age < 0 || foot.depth <= 0 || sim.getState() !== FightState.Running) { q.img?.destroy(); return false; }
      const pxPerUu = Math.abs(this.room.project(q.x + 100, q.y, kLeapImpact.liftUu).x - foot.x) / 100;
      q.img ??= this.scene.add.image(0, 0, strip.key, 0).setOrigin(strip.px / strip.w, strip.py / strip.h);
      q.img.setFrame(Math.min(strip.n - 1, Math.floor((age / kLeapImpact.seconds) * strip.n))).setVisible(true).setPosition(foot.x, foot.y)
        .setScale(kLeapImpact.uuPerPx * pxPerUu).setDepth(100 + (q.y + 5000) / 100 + 0.9);
      return true;
    });
  }
  /** A roster class ability was cast (before its effects apply): play its shared effect on the caster, at each living ally, or on the first enemy it hits. */
  private startClassFx(sim: CombatSim, caster: number, fx: BasicClassFx): void {
    const t = sim.getTime();
    if (fx.at === 'self') this.classFx.push({ fx, unit: caster, t0: t });
    else if (fx.at === 'allies') for (const u of sim.getUnits()) { if (!u.enemy && !u.summon && !u.removed && u.alive) this.classFx.push({ fx, unit: u.id, t0: t }); }
    else this.classFxPending.set(caster, fx);
  }
  private drawClassFx(sim: CombatSim | undefined): void {
    this.classFxPending.clear();   // the ability's damage lands in the same tick as its cast; a cast that hit nobody shows nothing
    if (this.classFxSim !== sim || !sim || sim.getState() !== FightState.Running) { for (const q of this.classFx) q.img?.destroy(); this.classFx = []; this.classFxSim = sim; return; }
    const t = sim.getTime();
    this.classFx = this.classFx.filter((q) => {
      const u = sim.getUnit(q.unit), age = t - q.t0, st = q.fx.strip;
      if (!u || u.removed || age < 0 || age >= q.fx.seconds || !this.scene.textures.exists(st.key)) { q.img?.destroy(); return false; }
      const p = this.worldPos(u), bottom = st.py >= st.h * 0.75;
      const at = this.room.project(p.x, p.y, bottom ? 0 : 40), pxPerUu = Math.abs(this.room.project(p.x + 100, p.y, 0).x - this.room.project(p.x, p.y, 0).x) / 100;
      q.img ??= this.scene.add.image(0, 0, st.key, 0).setOrigin(st.px / st.w, st.py / st.h);
      q.img.setFrame(Math.min(st.n - 1, Math.floor((age / q.fx.seconds) * st.n))).setVisible(at.depth > 0).setPosition(at.x, at.y)
        .setScale(q.fx.uuPerPx * pxPerUu).setDepth(100 + (p.y + 5000) / 100 + 0.9);
      return true;
    });
  }
  private clearShields(): void {
    for (const e of this.shields.values()) e.img?.destroy();
    this.shields.clear();
  }
  private clearExecute(): void {
    for (const seq of this.execViews.values()) { seq.ground?.destroy(); for (const r of seq.reticles.values()) r.img?.destroy(); for (const s of seq.slashes) s.img?.destroy(); }
    this.execViews.clear();
  }
  /** The sim's word on an Execute sequence. A strike whose enemy died arrives with a new target: the reticle count moves with it. */
  private onExecuteFx(sim: CombatSim, ev: ExecuteFx): void {
    const t = sim.getTime();
    const mark = (seq: ExecView, id: number): void => {
      const r = seq.reticles.get(id);
      if (r) { r.remaining++; r.fadeAt = undefined; } else { const u = sim.getUnit(id); seq.reticles.set(id, { x: u?.x ?? 0, y: u?.y ?? 0, born: t, remaining: 1 }); }
    };
    const unmark = (seq: ExecView, id: number): void => {
      const r = seq.reticles.get(id);
      if (r && --r.remaining <= 0) r.fadeAt = t;
    };
    if (ev.phase === 'start') {
      this.executePending.delete(ev.caster);
      this.clearExecuteFor(ev.caster);
      const seq: ExecView = { combo: ev.combo, t0: t, duration: ev.duration, plan: [...ev.plan], x: 0, y: 0, reticles: new Map(), slashes: [], cutFrame: 0 };
      this.execViews.set(ev.caster, seq);
      for (const id of seq.plan) mark(seq, id);
      return;
    }
    const seq = this.execViews.get(ev.caster);
    if (!seq) return;
    if (ev.phase === 'end') { if (ev.cancelled) seq.cutAt ??= this.clock; return; }
    if (seq.plan[ev.index] !== ev.target) { unmark(seq, seq.plan[ev.index]); mark(seq, ev.target); seq.plan[ev.index] = ev.target; }
    if (ev.phase === 'slash') seq.slashes.push({ index: ev.index, target: ev.target, t0: t, x: 0, y: 0 });
    else { unmark(seq, ev.target); for (const s of seq.slashes) if (s.index === ev.index) s.target = ev.target; }
  }
  private clearExecuteFor(caster: number): void {
    const seq = this.execViews.get(caster);
    if (!seq) return;
    seq.ground?.destroy(); for (const r of seq.reticles.values()) r.img?.destroy(); for (const s of seq.slashes) s.img?.destroy();
    this.execViews.delete(caster);
  }

  /** The Healing Chorus burst: the 8-frame art over the party, scaled to the party's spread, fading out as the last frame plays. */
  private drawChorus(dt: number, live: boolean): void {
    for (const c of this.chorus) c.age += dt;
    const done = (c: { age: number; img?: Phaser.GameObjects.Image }): boolean => c.age >= kGroupHealSeconds || !live;
    for (const c of this.chorus) if (done(c)) c.img?.destroy();
    this.chorus = this.chorus.filter((c) => !done(c));
    if (!this.scene.textures.exists('fx_group_heal')) return;
    for (const c of this.chorus) {
      const foot = this.room.project(c.x, c.y, 0);
      if (foot.depth <= 0) { c.img?.setVisible(false); continue; }
      const side = this.room.project(c.x + 100, c.y, 0);
      const pxPerUu = Math.abs(side.x - foot.x) / 100;
      const p = Math.min(0.999, c.age / kGroupHealSeconds);
      c.img ??= this.scene.add.image(0, 0, 'fx_group_heal', 0).setOrigin(0.5, 365 / 415);
      c.img.setFrame(Math.floor(p * 8)).setVisible(true).setPosition(foot.x, foot.y).setScale((c.w * vfxScale.chorus * pxPerUu) / 384).setDepth(100 + (c.y + 5000) / 100 + 0.5);
    }
  }

  /** The teleport crystal on its pedestal (director Nov 29): grey until the kill quota is met, lit once it is, and a bright beam while it charges. */
  private drawCrystal(): void {
    const info = this.rm.crystalInfo();
    this.crystalShadow?.clear();
    const key = info ? `npc_crystal_${info.state === 'idle' ? 'idle' : info.state === 'ready' ? 'ready' : 'charge'}` : '';
    if (!info || !this.scene.textures.exists(key)) { this.crystalImg?.setVisible(false); return; }
    const o = this.room.isTransitioning() ? this.room.stagedOffset() : { x: 0, y: 0 };
    const x = info.x + o.x, y = info.y + o.y;
    const foot = this.room.project(x, y, 0);
    if (foot.depth <= 0) { this.crystalImg?.setVisible(false); return; }
    const side = this.room.project(x + 100, y, 0);
    const pxPerUu = Math.abs(side.x - foot.x) / 100;
    const img = (this.crystalImg ??= this.scene.add.image(0, 0, key).setOrigin(0.5, 1));
    if (img.texture.key !== key) img.setTexture(key);
    const pulse = info.state === 'charging' ? 1 + 0.03 * Math.sin(this.clock * 18) : 1;
    img.setVisible(true).setPosition(foot.x, foot.y).setScale((330 * pxPerUu) / 430 * pulse).setDepth(100 + (y + 5000) / 100 - 0.5);
    this.crystalShadow ??= this.scene.add.graphics();
    this.crystalShadow.setDepth(100 + (y + 5000) / 100 - 0.6).fillStyle(0x000000, 0.3).fillEllipse(foot.x, foot.y, 250 * pxPerUu, 60 * pxPerUu);
  }

  /** The gold goblin and her anvil in a Shop room (director Nov 29). She is an NPC: no unit, no stats, never in a fight. */
  private drawShopNpc(): void {
    const info = this.rm.shopInfo();
    const si = this.shopImgs;
    si.shadow?.clear();
    const ok = info !== undefined && this.scene.textures.exists('npc_goblin_shop') && this.scene.textures.exists('npc_anvil');
    if (!ok) { si.goblin?.setVisible(false); si.anvil?.setVisible(false); return; }
    const o = this.room.isTransitioning() ? this.room.stagedOffset() : { x: 0, y: 0 };
    si.shadow ??= this.scene.add.graphics();
    const place = (who: 'goblin' | 'anvil', key: string, at: { x: number; y: number }, heightUu: number, srcH: number, bob: number): void => {
      const x = at.x + o.x, y = at.y + o.y;
      const foot = this.room.project(x, y, 0);
      if (foot.depth <= 0) { si[who]?.setVisible(false); return; }
      const side = this.room.project(x + 100, y, 0);
      const pxPerUu = Math.abs(side.x - foot.x) / 100;
      const img = (si[who] ??= this.scene.add.image(0, 0, key).setOrigin(0.5, 1));
      img.setVisible(true).setPosition(foot.x, foot.y - bob * pxPerUu).setScale((heightUu * pxPerUu) / srcH).setDepth(100 + (y + 5000) / 100 - 0.5);
      si.shadow?.setDepth(100 + (y + 5000) / 100 - 0.6).fillStyle(0x000000, 0.3).fillEllipse(foot.x, foot.y, heightUu * 0.7 * pxPerUu, heightUu * 0.2 * pxPerUu);
    };
    place('anvil', 'npc_anvil', info.anvil, 250, 305, 0);
    place('goblin', 'npc_goblin_shop', info.goblin, 330, 180, Math.max(0, Math.sin(this.clock * 3.2)) * 6);
  }

  /** The Treasure room's chest (director, Nov 28), standing in the room like an enemy would: in the next room while the party walks over. */
  private drawChest(scale: number): void {
    const info = this.rm.chestInfo();
    this.chestShadow?.clear();
    const key = info ? `chest_${info.silver ? 'silver_' : info.copper ? 'copper_' : ''}${info.open ? 'open' : 'closed'}` : '';
    if (!info || !this.scene.textures.exists(key)) { this.chestImg?.setVisible(false); return; }
    const o = this.room.isTransitioning() ? this.room.stagedOffset() : { x: 0, y: 0 };
    const x = info.x + o.x, y = info.y + o.y;
    const foot = this.room.project(x, y, 0);
    if (foot.depth <= 0) { this.chestImg?.setVisible(false); return; }
    const side = this.room.project(x + 100, y, 0);
    const pxPerUu = Math.abs(side.x - foot.x) / 100;
    if (!this.chestImg) this.chestImg = this.scene.add.image(0, 0, key).setOrigin(0.5, 1);
    const img = this.chestImg;
    if (img.texture.key !== key) img.setTexture(key);
    img.setVisible(true).setPosition(foot.x, foot.y).setScale((230 * pxPerUu) / img.width).setDepth(100 + (y + 5000) / 100 - 0.5);
    if (!this.chestShadow) this.chestShadow = this.scene.add.graphics();
    const depth = 100 + (y + 5000) / 100;
    this.chestShadow.setDepth(depth - 0.6).fillStyle(0x000000, 0.3).fillEllipse(foot.x, foot.y, 230 * pxPerUu, 70 * pxPerUu);
    if (info.phase === 'talk') this.texts.at('chest.say', '. . .', foot.x, foot.y - 200 * pxPerUu, 1.8 * 16 * scale, lin(1, 0.92, 0.6), 0.5, 1);
    else if (info.phase === 'open') this.texts.at('chest.say', '*click*', foot.x, foot.y - 230 * pxPerUu, 1.5 * 16 * scale, lin(1, 0.85, 0.3), 0.5, 1);
  }

  private drawUnit(sim: CombatSim, u: Unit, dt: number): void {
    const key = this.keyOf(u);
    let v = this.visuals.get(key);
    const party = !u.enemy && !u.summon;
    const sprite = u.enemy && artName(u) === 'Grunt' && this.hasGoblin;   // a Cutthroat (flanker) wears the goblin art, tinted
    if (!v) {
      v = { gfx: this.scene.add.graphics(), hurtClock: 99, moveClock: 99, lastX: u.x, lastY: u.y, lastHp: u.hp, faceRight: !u.enemy, anim: '', seen: true };
      if (sprite) v.sprite = this.scene.add.sprite(0, 0, 'gob_13_Idle_R_1').setOrigin(0.5, 1);
      if (this.hasStill(u)) v.hero = this.scene.add.image(0, 0, this.stillKey(u, v.faceRight)).setOrigin(0.5, 1);
      this.visuals.set(key, v);
    }
    v.seen = true;
    const p = this.worldPos(u);
    const maxHp = sim.maxHp(u);
    const fill = maxHp > 0 ? Math.min(1, Math.max(0, u.hp / maxHp)) : 0;
    // Hurt and walk clocks (sprite units).
    v.hurtClock += dt;
    v.moveClock += dt;
    if (u.alive && u.hp < v.lastHp - 0.001 && v.hurtClock >= spriteTuning.hurtCooldown) v.hurtClock = 0;
    if (Math.abs(p.x - v.lastX) > 0.5 || Math.abs(p.y - v.lastY) > 0.5) v.moveClock = 0;
    v.lastHp = u.hp;
    v.lastX = p.x;
    v.lastY = p.y;
    if (u.alive) {
      const t = sim.getUnit(u.target);
      v.faceRight = t ? t.x >= u.x : !u.enemy;   // no target: enemies look toward the party (left), heroes toward the enemies
    }
    const foot = this.room.project(p.x, p.y, 0);
    if (foot.depth <= 0) return;
    const side = this.room.project(p.x + 50 * kBodyXY, p.y, 0);
    const pxPerUu = Math.abs(side.x - foot.x) / (50 * kBodyXY);
    let depth = 100 + (p.y + 5000) / 100;
    if (!u.enemy && !u.summon && this.raisedHero !== undefined && u.name === this.raisedHero) depth += 300;   // above the raised grid (HUD depth 430)
    if (u.summon && !u.enemy) {
      // A spirit is never drawn over its Summoner, even when it stands nearer the camera, so she stays in view.
      const owner = sim.getUnit(u.owner);
      if (owner) depth = Math.min(depth, 100 + (this.worldPos(owner).y + 5000) / 100 - 0.02);
    }
    v.gfx.setDepth(depth);
    const g = v.gfx;
    g.clear();
    if (readability.footRings && u.alive) {
      // A ring on the floor in the unit's side colour: gold for the party and its summons, red for enemies (the floor under a pile-up
      // stays visible when the sprites overlap).
      const rx = 50 * kBodyXY * pxPerUu * 1.25;
      g.fillStyle(u.enemy ? lin(0.85, 0.15, 0.1) : lin(1, 0.8, 0.25), 0.22).fillEllipse(foot.x, foot.y, rx * 2, rx * 0.72);
      g.lineStyle(Math.max(1.5, rx * 0.09), u.enemy ? lin(1, 0.25, 0.15) : lin(1, 0.85, 0.3), 0.9).strokeEllipse(foot.x, foot.y, rx * 2, rx * 0.72);
    }
    if (v.sprite) {
      let anim = 'Idle';
      if (!u.alive) anim = 'Dead';
      else if (v.hurtClock < spriteTuning.hurtSeconds) anim = 'Hurt';
      else if (u.castKind !== CastKind.None) anim = 'Attack';
      else if (v.moveClock < kWalkHoldSeconds) anim = 'Walk';
      const full = `${anim}_${v.faceRight ? 'R' : 'L'}`;
      if (full !== v.anim) {
        v.anim = full;
        v.sprite.play(`gob_${full}`);
      }
      if (u.flanker) v.sprite.setTint(0xb79cff);
      v.sprite.setPosition(foot.x, foot.y).setScale(spriteTuning.scale * spriteSizes.enemy * unitSpriteSize(u.name) * this.labSize(u.name) * (u.boss ? kBossSpriteScale : 1) * pxPerUu).setDepth(depth);
      return;
    }
    if (v.hero) {
      this.drawHero(sim, u, v, v.hero, p, fill, pxPerUu, depth);
      return;
    }
    const zs = u.alive ? (party ? kRoundZ : kBodyZ) * (0.5 + 0.5 * fill) : 0.05;
    const hUu = 100 * zs;
    const r = 50 * kBodyXY;
    const rgb = party ? classColor(u.name) : u.summon ? [0.4, 0.9, 0.9] as [number, number, number] : [0.2, 0.65, 0.15] as [number, number, number];
    const deadTint = u.alive ? 1 : 0.35;
    if (party) {
      const head = this.room.project(p.x, p.y, hUu);
      const rx = r * pxPerUu;
      const ry = Math.max(2, (foot.y - head.y) / 2 + rx * 0.35);
      const cy = (foot.y + head.y) / 2;
      g.fillStyle(0x000000, 0.35);
      g.fillEllipse(foot.x, foot.y, rx * 2, rx * 0.7);
      g.fillStyle(lin(rgb[0] * deadTint, rgb[1] * deadTint, rgb[2] * deadTint), 1);
      g.fillEllipse(foot.x, cy, rx * 2, ry * 2);
      if (u.alive) {
        g.fillStyle(lin(Math.min(1, rgb[0] * 1.6 + 0.15), Math.min(1, rgb[1] * 1.6 + 0.15), Math.min(1, rgb[2] * 1.6 + 0.15)), 0.55);
        g.fillEllipse(foot.x - rx * 0.3, cy - ry * 0.35, rx * 0.7, ry * 0.6);
      }
      return;
    }
    // Cube: the camera-facing front, the side toward the screen centre and the top.
    const corner = (dx: number, dy: number, z: number): Phaser.Geom.Point => {
      const q = this.room.project(p.x + dx, p.y + dy, z);
      return new Phaser.Geom.Point(q.x, q.y);
    };
    const c = (k: number): number => lin(rgb[0] * k * deadTint, rgb[1] * k * deadTint, rgb[2] * k * deadTint);
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(foot.x, foot.y, r * pxPerUu * 2.2, r * pxPerUu * 0.8);
    const sideX = p.x > 0 ? -r : r;
    g.fillStyle(c(0.6), 1);
    g.fillPoints([corner(sideX, -r, 0), corner(sideX, r, 0), corner(sideX, r, hUu), corner(sideX, -r, hUu)], true);
    g.fillStyle(c(0.85), 1);
    g.fillPoints([corner(-r, r, 0), corner(r, r, 0), corner(r, r, hUu), corner(-r, r, hUu)], true);
    g.fillStyle(c(1.15), 1);
    g.fillPoints([corner(-r, -r, hUu), corner(r, -r, hUu), corner(r, r, hUu), corner(-r, r, hUu)], true);
  }

  /** The laboratory's sprite size change for this unit; 1 outside a test fight. */
  private labSize(name: string): number {
    const n = this.rm.getLab()?.numbers;
    return n ? (n['size:all'] ?? 1) * (n[`size:${characterById(name)?.Class ?? name}`] ?? 1) : 1;
  }

  /** A hero (chibi) or a still enemy sprite, moved by heroMotion: bob, hop, lunge, flash, knock-back, cast glow, weak pulse, lying down when out. */
  private drawHero(sim: CombatSim, u: Unit, v: Visual, img: Phaser.GameObjects.Image, p: { x: number; y: number }, fill: number,
    pxPerUu: number, depth: number): void {
    const fx = this.fx.get(u.id) ?? newHeroFx();
    if (!u.alive && !this.fx.has(u.id)) fx.ko = 99;   // already down when first seen: no fall animation
    const pose = heroPose({
      time: this.clock + u.id * 0.37, alive: u.alive, moving: v.moveClock < kWalkHoldSeconds,
      casting: u.castKind === CastKind.Ability || u.castKind === CastKind.AutoHeal, hpFraction: u.enemy ? 1 : fill,
      won: !u.enemy && sim.getState() === FightState.Won, faceRight: v.faceRight,
    }, fx);
    const foot = this.room.project(p.x + pose.dx, p.y, 0);
    const lifted = this.room.project(p.x + pose.dx, p.y, pose.lift);
    const sc = kHeroMotion.uuPerPx * (u.enemy ? spriteSizes.enemy : spriteSizes.party) * unitSpriteSize(u.name) * this.labSize(u.name) * (u.boss ? kBossSpriteScale : 1) * pxPerUu;
    // Shadow stays on the floor and shrinks a little as the hero rises.
    const g = v.gfx;
    const rx = 50 * kBodyXY * pxPerUu * (1 - Math.min(0.4, pose.lift / 120));
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(foot.x, foot.y, rx * 2, rx * 0.7);
    // Lying down turns about the sprite's middle, so lift it to sit on the floor.
    // A hero with a knocked-out sprite swaps to it instead of tipping over.
    const key = this.stillKey(u, v.faceRight);
    if (img.texture.key !== key) img.setTexture(key);
    const look = u.enemy || u.summon ? undefined : promotedLook(u.name, u.advancedClass);
    const koSprite = !u.alive && !u.summon && (u.enemy ? key === enemyKoTextureKey(artName(u)) : key !== heroTextureKey(u.name));
    if (koSprite) pose.angle = 0;
    const down = Math.abs(pose.angle) > 1;
    // A promoted look stands on its feet, which are off the middle of the picture; its knocked-out pictures are centred like any other.
    img.setOrigin(look && u.alive ? (v.faceRight ? look.footRight : look.footLeft) : 0.5, down ? 0.5 : 1);
    img.setPosition(lifted.x, down ? lifted.y - img.width * sc * 0.5 * Math.abs(Math.sin((pose.angle * Math.PI) / 180)) - (img.height * sc * 0.5) * Math.abs(Math.cos((pose.angle * Math.PI) / 180)) : lifted.y + (koSprite ? 0 : kHeroFootDropPx[u.name] ?? 0) * sc);   // the foot drop belongs to the standing art only
    img.setScale(sc, sc * pose.scaleY).setAngle(pose.angle).setAlpha(pose.alpha).setDepth(depth);
    const drawnLeft = koSprite ? (u.enemy ? kEnemyKoFacesLeft[artName(u)] === true : kHeroKoFacesLeft[u.name] === true) : kSpriteFacesLeft;   // KO art can face either way
    img.setFlipX(!look && drawnLeft === v.faceRight);   // a promoted look has a picture per side and is never mirrored
    if (pose.flash) img.setTintFill(0xffffff);
    else if (koSprite) img.setTint(0xffffff).setAlpha(1);   // KO art keeps normal brightness
    else img.setTint(u.enemy && u.flanker ? 0xb79cff : pose.tint);   // a flanker is tinted, as the goblin Cutthroat is
  }

  /** Autos in flight: Arcane Shot (violet), Searing Light's bolt (gold) and Spirit Bolt (green), a bright core in a soft glow with a short trail. */
  private drawProjectiles(sim: CombatSim, scale: number): void {
    const g = this.overlay;
    const off = this.rm.isStaged() ? this.room.stagedOffset() : { x: 0, y: 0 };
    const flying = new Set<number>();
    for (const p of sim.getProjectiles()) {
      const src = sim.getUnit(p.source);
      const tgt = sim.getUnit(p.target);
      if (!src || !tgt) continue;
      const art = src.enemy ? undefined : kBasicProjectiles.get(src.kit);
      if (art && this.scene.textures.exists(art.key)) {   // a roster class's projectile: its sprite, turned along the flight, in place of the glow
        const here = this.room.project(p.x + off.x, p.y + off.y, 100);
        if (here.depth <= 0) continue;
        const dx = src.x - p.x, dy = src.y - p.y, d = Math.hypot(dx, dy) || 1;
        const back = this.room.project(p.x + off.x + (dx / d) * 40, p.y + off.y + (dy / d) * 40, 100);
        const pxPerUu = Math.abs(this.room.project(p.x + off.x + 100, p.y + off.y, 100).x - here.x) / 100;
        let img = this.projImgs.get(p.id);
        if (!img) this.projImgs.set(p.id, (img = this.scene.add.image(0, 0, art.key).setOrigin(0.5, 0.5)));
        img.setPosition(here.x, here.y).setRotation(Math.atan2(here.y - back.y, here.x - back.x)).setScale(kHeroMotion.uuPerPx * pxPerUu)
          .setDepth(100 + (p.y + 5000) / 100 + 0.8).setVisible(true);
        flying.add(p.id);
        continue;
      }
      const holy = src.name === 'Priest', spirit = src.name === 'Summoner';
      if (holy && this.scene.textures.exists('fx_searing_travel')) continue;
      if (src.name === 'Mage' && !src.enemy && this.scene.textures.exists('fx_arcane_proj')) continue;   // the fireball sprite replaces the glow
      const glow = holy ? 0xffd86b : spirit ? 0x4fe08a : 0x9d6bff, core = holy ? 0xfff7d6 : spirit ? 0xdcffe9 : 0xe6d6ff;
      const here = this.room.project(p.x + off.x, p.y + off.y, 100);
      if (here.depth <= 0) continue;
      // The trail points back toward the caster.
      const dx = src.x - p.x, dy = src.y - p.y, d = Math.hypot(dx, dy) || 1;
      const tail = this.room.project(p.x + off.x + (dx / d) * 90, p.y + off.y + (dy / d) * 90, 100);
      g.lineStyle(Math.max(2, 5 * scale), glow, 0.35).lineBetween(tail.x, tail.y, here.x, here.y);
      g.fillStyle(glow, 0.35).fillCircle(here.x, here.y, 13 * scale);
      g.fillStyle(core, 1).fillCircle(here.x, here.y, 6 * scale);
    }
    for (const [id, img] of this.projImgs) if (!flying.has(id)) { img.destroy(); this.projImgs.delete(id); }
  }
  private clearProjImgs(): void { for (const img of this.projImgs.values()) img.destroy(); this.projImgs.clear(); }

  private drawOverlays(sim: CombatSim, scale: number): void {
    const g = this.overlay;
    for (const z of sim.zoneViews()) {   // the enemy's ground patches (Grasping Roots): heroes standing inside are hurt and slowed
      if (!z.enemy) continue;
      const off = this.rm.isStaged() ? this.room.stagedOffset() : { x: 0, y: 0 };
      const pts: Phaser.Geom.Point[] = [];
      for (let k = 0; k <= 32; ++k) {
        const a = (2 * Math.PI * k) / 32;
        const q = this.room.project(z.x + off.x + z.radius * Math.cos(a), z.y + off.y + z.radius * Math.sin(a), 0);
        pts.push(new Phaser.Geom.Point(q.x, q.y));
      }
      const fade = Math.min(1, z.left);
      g.fillStyle(lin(0.25, 0.5, 0.12), 0.28 * fade).fillPoints(pts, true);
      g.lineStyle(Math.max(2, 3 * scale), lin(0.45, 0.8, 0.2), 0.8 * fade).strokePoints(pts, false);
    }
    this.drawProjectiles(sim, scale);
    if (this.rm.isPlacing()) this.placedAt = this.clock;
    const tacticAlpha = Math.max(0, 1 - (this.clock - this.placedAt) / kIntentFadeSeconds);
    // Fewer bars also draws them smaller.
    const thin = readability.fewerBars;
    const barW = kBarWidthPx * scale * (thin ? 0.75 : 1);
    const barH = kBarHeightPx * scale * (thin ? 0.6 : 1);
    const border = Math.max(1, Math.round(scale));
    for (const u of sim.getUnits()) {
      if (u.removed || !u.alive || !this.rm.unitShown(u)) continue;
      const p = this.worldPos(u);
      const s = this.room.project(p.x, p.y, 100);
      if (s.depth <= 0) continue;
      // Behavior icons (the laboratory): a unit with none keeps the default AI and shows nothing.
      // Mid-fight the icon comes back for a unit that has just arrived, or whose behavior has just made it switch, then fades.
      const since = this.switchedAt.get(u.id) ?? (u.spawnTime > 0 ? u.spawnTime : undefined);
      const recent = since === undefined ? 0 : 1 - (sim.getTime() - since - (this.rm.getLab()?.lineSeconds ?? 0)) / kIntentFadeSeconds;
      const iconAlpha = Math.max(tacticAlpha, Math.min(1, recent));
      if (iconAlpha > 0) sim.equippedTactics(u.id).forEach((t, i, all) => {
        const r = (all.length > 2 ? 12 : 19) * scale;   // smaller, so a full set stays over its own unit
        tacticIcon(g, t.icon, s.x + (i - (all.length - 1) / 2) * 2.3 * r, s.y - kTacticLiftPx * scale, r, iconAlpha);
      });
      // Health bar: only on a damaged unit (Nov 14); with fewer bars, an enemy hit in the last few seconds or a hero low on health.
      const prep = this.rm.getLab() !== undefined && this.rm.isPlacing();   // the laboratory's preparation shows no combat bars
      if (!prep && barVisible(u.enemy, fillFraction(u.hp, sim.maxHp(u)), this.clock - (this.lastHit.get(u.id) ?? -99), thin)) {
        const left = s.x - barW / 2;
        const top = s.y - kBarLiftPx * scale;
        const f = fillFraction(u.hp, sim.maxHp(u));
        g.fillStyle(0x000000, 0.85).fillRect(left - border, top - border, barW + 2 * border, barH + 2 * border);
        g.fillStyle(lin(0.18, 0.18, 0.18), 0.95).fillRect(left, top, barW, barH);
        if (f > 0) g.fillStyle(u.enemy ? lin(0.9, 0.12, 0.12) : lin(0.15, 0.8, 0.2), 1).fillRect(left, top, barW * f, barH);
        g.lineStyle(border, 0xffffff, 0.6).strokeRect(left - border / 2, top - border / 2, barW + border, barH + border);
      }
      // Cast bar: amber over a unit that is casting or winding up (no bar for a sprite unit's melee swing).
      if (u.castKind !== CastKind.None && u.castTotal > 0 && !sim.finished()) {
        const spriteMelee = u.castKind === CastKind.Auto && u.stats.get(StatId.Range) <= sim.config().tankMeleeFirstRange && u.enemy && artName(u) === 'Grunt' && this.hasGoblin;
        if (!spriteMelee) {
          const cw = barW;
          const chh = Math.max(2, 0.6 * barH);
          const left = s.x - cw / 2;
          const top = s.y - kBarLiftPx * scale - chh - 3 * scale;
          const done = Math.min(1, Math.max(0, 1 - u.castLeft / u.castTotal));
          g.fillStyle(0x000000, 0.8).fillRect(left - 1, top - 1, cw + 2, chh + 2);
          g.fillStyle(u.enemy ? lin(1, 0.45, 0.2) : lin(1, 0.8, 0.2), 1).fillRect(left, top, cw * done, chh);
        }
      }
      // Telegraphs. A single-target blow (a Brute's Crushing Blow, the Champion's Crushing Strike): a red ring on the hero it is aimed at that
      // tightens as the bar fills, and a line to the attacker. Sweeping Cleave: the whole danger circle around the Champion, filling in as the
      // windup runs. Call Reinforcements: a gold ring that closes in on the Champion.
      if (u.enemy && u.castKind === CastKind.Ability && u.castTotal > 0) {
        const done = Math.min(1, Math.max(0, 1 - u.castLeft / u.castTotal));
        const pulse = 0.55 + 0.35 * Math.sin(this.clock * 14);
        const circle = (cx: number, cy: number, r: number): Phaser.Geom.Point[] => {
          const pts: Phaser.Geom.Point[] = [];
          for (let k = 0; k <= 40; ++k) {
            const a = (2 * Math.PI * k) / 40;
            const q = this.room.project(cx + r * Math.cos(a), cy + r * Math.sin(a), 0);
            pts.push(new Phaser.Geom.Point(q.x, q.y));
          }
          return pts;
        };
        if (u.castAbility === 'CrushingBlow' || u.castAbility === 'CrushingStrike') {
          const t = sim.getUnit(u.castTarget);
          if (t && t.alive) {
            const tp = this.worldPos(t);
            const r = (u.boss ? 120 : 90) * (1.5 - 0.5 * done);
            g.lineStyle(Math.max(2, 4 * scale), lin(1, 0.15, 0.1), pulse).strokePoints(circle(tp.x, tp.y, r), false);
            const foot = this.room.project(tp.x, tp.y, 0);
            g.lineStyle(Math.max(1, 2 * scale), lin(1, 0.2, 0.1), 0.45).lineBetween(s.x, s.y, foot.x, foot.y);
          }
        } else if (u.castAbility === 'SweepingCleave' || u.castAbility === 'RootSlam' || u.castAbility === 'TailSweep') {
          const cp = this.worldPos(u);
          const R = sim.areaRadiusOf(u.castAbility);
          g.fillStyle(lin(1, 0.2, 0.1), 0.1 + 0.22 * done).fillPoints(circle(cp.x, cp.y, R * Math.max(0.15, done)), true);
          g.lineStyle(Math.max(2, 4 * scale), lin(1, 0.2, 0.1), pulse).strokePoints(circle(cp.x, cp.y, R), false);
        } else if (u.castAbility === 'DragonsBreath') {   // the half of the room it will burn, filling with the windup
          const hx = sim.config().arenaW / 2, hy = sim.config().arenaH / 2;
          const x0 = u.breathAxis === 'x' && u.breathSign > 0 ? 0 : -hx, x1 = u.breathAxis === 'x' && u.breathSign < 0 ? 0 : hx;
          const y0 = u.breathAxis === 'y' && u.breathSign > 0 ? 0 : -hy, y1 = u.breathAxis === 'y' && u.breathSign < 0 ? 0 : hy;
          const off = this.rm.isStaged() ? this.room.stagedOffset() : { x: 0, y: 0 };
          const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => { const q = this.room.project(x + off.x, y + off.y, 0); return new Phaser.Geom.Point(q.x, q.y); });
          g.fillStyle(lin(1, 0.35, 0.05), 0.12 + 0.3 * done).fillPoints(pts, true);
          g.lineStyle(Math.max(2, 4 * scale), lin(1, 0.45, 0.1), pulse).strokePoints(pts, false);
        } else if (u.castAbility === 'CallReinforcements') {
          const cp = this.worldPos(u);
          g.lineStyle(Math.max(2, 4 * scale), lin(1, 0.85, 0.25), pulse).strokePoints(circle(cp.x, cp.y, 420 * (1 - 0.7 * done)), false);
        }
      }
      // Reinforcements that just arrived: an expanding gold ring on each, so the call is easy to spot.
      if (u.enemy && u.callerId !== kNoUnit) {
        const age = sim.getTime() - u.spawnTime;
        if (age >= 0 && age < 1.2) {
          const cp = this.worldPos(u);
          const k = age / 1.2;
          const pts: Phaser.Geom.Point[] = [];
          for (let j = 0; j <= 24; ++j) {
            const a = (2 * Math.PI * j) / 24;
            const q = this.room.project(cp.x + 160 * k * Math.cos(a), cp.y + 160 * k * Math.sin(a), 0);
            pts.push(new Phaser.Geom.Point(q.x, q.y));
          }
          g.lineStyle(Math.max(2, 4 * scale), lin(1, 0.85, 0.25), 1 - k).strokePoints(pts, false);
        }
      }
      // Divine Shield: a blue frame and the seconds left.
      if (!u.enemy && u.shieldLeft > 0) {
        const side = 1.6 * kBarLiftPx * scale;
        g.lineStyle(3, lin(0.45, 0.8, 1), 0.95).strokeRect(s.x - side / 2, s.y - side * 0.6, side, side);
        this.texts.at(`shield${u.id}`, `${u.shieldLeft.toFixed(1)}s`, s.x, s.y + side * 0.4 + 2, 1.1 * 16 * scale, lin(0.6, 0.9, 1), 0.5, 0);
      } else if (!u.enemy && u.mercyShield > 0) {
        // Priest Mercy: the damage the shield still soaks.
        const side = 1.6 * kBarLiftPx * scale;
        this.texts.at(`mercy${u.id}`, `${Math.ceil(u.mercyShield)}`, s.x, s.y + side * 0.4 + 2, 1.0 * 16 * scale, lin(0.95, 0.9, 0.6), 0.5, 0);
      }
    }
    // Smite: the aiming ring and the flash.
    const ring = (cx: number, cy: number, color: number, alpha: number, thick: number): void => {
      const r = 400;
      const pts: Phaser.Geom.Point[] = [];
      for (let k = 0; k <= 40; ++k) {
        const a = (2 * Math.PI * k) / 40;
        const q = this.room.project(cx + r * Math.cos(a), cy + r * Math.sin(a), 100);
        pts.push(new Phaser.Geom.Point(q.x, q.y));
      }
      g.lineStyle(thick, color, alpha).strokePoints(pts, false);
    };
    if (this.smiteAim && sim.getState() === FightState.Running) ring(this.smiteAim.x, this.smiteAim.y, lin(1, 0.8, 0.25), 0.95, 3);
    if (this.smiteFlash.age < 0.6) {
      const fade = 1 - this.smiteFlash.age / 0.6;
      ring(this.smiteFlash.x, this.smiteFlash.y, lin(1, 0.95, 0.5), fade, 6 * fade + 1);
    }
    // Arcane Bloom: the aiming ring (violet) and the bloom itself, petals unfolding outward over the struck area.
    const circle = (cx: number, cy: number, r: number, color: number, alpha: number, thick: number): void => {
      const pts: Phaser.Geom.Point[] = [];
      for (let k = 0; k <= 40; ++k) {
        const a = (2 * Math.PI * k) / 40;
        const q = this.room.project(cx + r * Math.cos(a), cy + r * Math.sin(a), 100);
        pts.push(new Phaser.Geom.Point(q.x, q.y));
      }
      g.lineStyle(thick, color, alpha).strokePoints(pts, false);
    };
    for (const s of this.slashes) {
      const p = Math.min(1, s.age / kSlashSeconds);
      const fade = 1 - p * p;
      if (s.kind === 'arc') {
        // A crescent: the bright head races a full turn around the Warrior, trailing a tapering tail.
        const head = s.flip * (-Math.PI / 2 + 2 * Math.PI * (1 - (1 - p) * (1 - p)));
        const tail = 1.7 * Math.min(1, p * 3) * (1 - 0.5 * p);
        const outer: Phaser.Geom.Point[] = [];
        const inner: Phaser.Geom.Point[] = [];
        for (let j = 0; j <= 16; ++j) {
          const t = j / 16;   // 0 at the tail, 1 at the head
          const a = head - s.flip * tail * (1 - t);
          const w = Math.sin(Math.PI * Math.min(1, t * 0.5 + 0.5)) * 0.22 + 0.04 * t;
          const po = this.room.project(s.x + s.radius * Math.cos(a), s.y + s.radius * Math.sin(a), 100);
          const pi = this.room.project(s.x + s.radius * (1 - w * t) * Math.cos(a), s.y + s.radius * (1 - w * t) * Math.sin(a), 100);
          outer.push(new Phaser.Geom.Point(po.x, po.y));
          inner.push(new Phaser.Geom.Point(pi.x, pi.y));
        }
        const poly = [...outer, ...inner.reverse()];
        g.fillStyle(lin(0.75, 0.85, 1), 0.55 * fade).fillPoints(poly, true);
        g.lineStyle(3 * fade + 1, lin(1, 1, 1), fade).strokePoints(outer, false);
      } else {
        // Two quick diagonal cuts through the target, each drawn as a streak that grows and then thins out.
        for (let k = 0; k < 2; ++k) {
          const delay = k * 0.25;
          const q = Math.min(1, Math.max(0, (p - delay) / (1 - delay)));
          if (q <= 0) continue;
          const dir = k === 0 ? 1 : -1;
          const ext = Math.min(1, q * 2.5);
          const a = this.room.project(s.x - dir * s.radius, s.y - s.radius * 0.7, 100);
          const b = this.room.project(s.x - dir * s.radius + dir * 2 * s.radius * ext, s.y - s.radius * 0.7 + 1.4 * s.radius * ext, 100);
          const f = 1 - q * q;
          g.lineStyle(7 * f + 1, lin(1, 0.3, 0.35), 0.55 * f).lineBetween(a.x, a.y, b.x, b.y);
          g.lineStyle(3 * f + 1, lin(1, 1, 1), f).lineBetween(a.x, a.y, b.x, b.y);
        }
      }
    }
    const bloomArt = this.scene.textures.exists('fx_arcane_bloom');
    for (const b of this.blooms) {
      const p = Math.min(1, b.age / kBloomSeconds);
      if (bloomArt) {   // the 8-frame Arcane Bloom art (director Nov 29), its ring sized to the blast radius
        const foot = this.room.project(b.x, b.y, 0);
        if (foot.depth <= 0) { b.img?.setVisible(false); continue; }
        const side = this.room.project(b.x + 100, b.y, 0);
        const pxPerUu = Math.abs(side.x - foot.x) / 100;
        b.img ??= this.scene.add.image(0, 0, 'fx_arcane_bloom', 0).setOrigin(0.5, 325 / 430);
        b.img.setFrame(Math.min(7, Math.floor(p * 8))).setVisible(true).setPosition(foot.x, foot.y).setScale((b.radius * 2.3 * vfxScale.bloom * pxPerUu) / 384).setDepth(100 + (b.y + 5000) / 100 + 0.5);
        continue;
      }
      const open = 1 - (1 - p) * (1 - p);
      const fade = 1 - p;
      const petals = 8;
      for (let k = 0; k < petals; ++k) {
        const a0 = (2 * Math.PI * k) / petals + 0.9 * p;
        const pts: Phaser.Geom.Point[] = [];
        for (let side = 0; side < 2; ++side) {
          for (let j = 0; j <= 12; ++j) {
            const t = side === 0 ? j / 12 : 1 - j / 12;
            const wob = (side === 0 ? 1 : -1) * 0.3 * Math.sin(Math.PI * t);
            const r = b.radius * 0.95 * open * t;
            const q = this.room.project(b.x + r * Math.cos(a0 + wob), b.y + r * Math.sin(a0 + wob), 100);
            pts.push(new Phaser.Geom.Point(q.x, q.y));
          }
        }
        g.lineStyle(3 * fade + 1, k % 2 === 0 ? lin(0.8, 0.55, 1) : lin(0.55, 0.85, 1), fade).strokePoints(pts, true);
      }
      circle(b.x, b.y, b.radius * open, lin(0.9, 0.8, 1), fade * 0.8, 4 * fade + 1);
      circle(b.x, b.y, b.radius * 0.25 * (1 - fade * 0.4), lin(1, 0.95, 1), fade, 5 * fade + 1);
    }
    // Floating combat text.
    this.entries.forEach((e, i) => {
      const a = floatAnimAt(e.age, kLifeSeconds, kRisePx * scale);
      if (a.done) return;
      const s = this.room.project(e.x, e.y, 100);
      if (s.depth <= 0) return;
      const pop = e.kind === 'crit' && !this.reducedMotion ? 1 + 0.7 * Math.max(0, 1 - e.age / 0.18) : 1;   // a crit slams in large and settles
      const px = kTextScaleBase * 18 * scale * e.size * a.scale * pop;
      const y = s.y - (kBarLiftPx + 10) * scale - a.rise;
      if (e.text === '') return;
      const x = s.x + (e.jitter + e.dx) * scale;
      this.texts.at(`fl${i}s`, e.text, x + 1.5 * scale, y + 1.5 * scale, px, 0x000000, 0.5, 1, a.alpha * 0.9, true);
      this.texts.at(`fl${i}`, e.text, x, y, px, e.color, 0.5, 1, a.alpha, true);
    });
  }
}

/** Creates the goblin animations once the frames are loaded. */
export function createGoblinAnims(scene: Phaser.Scene): boolean {
  if (!scene.textures.exists('gob_13_Idle_R_1')) return false;
  for (const [name, frames] of Object.entries(goblinFrames)) {
    const kind = name.split('_')[0];
    if (scene.anims.exists(`gob_${name}`)) continue;
    scene.anims.create({
      key: `gob_${name}`, frames: frames.map((f) => ({ key: `gob_${f}` })), frameRate: kAnimFps[kind],
      repeat: kind === 'Hurt' || kind === 'Dead' ? 0 : -1,
    });
  }
  return true;
}
