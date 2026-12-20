// The playable run (ATolGameMode + ACombatManager + ATolHud wired together): the run manager ticks in real time, the room view draws the
// floor modules and walks the party between rooms, the unit view draws bodies and bars, the HUD draws on top and takes input.
import Phaser from 'phaser';
import { loadCombatData, type CombatData } from '../core/combatData';
import { MemoryMetaStore, RunChange, RunManager, liveRunManagerOptions } from '../core/runManager';
import { LabView } from '../ui/labView';
import { labNumberRows } from '../core/labNumbers';
import { amountValue, formatResultLines, type ResultLine } from '../core/uiText';
import { AbilityDataCsv, AbilityEffectDataCsv, ClassDataCsv, EnemyDataCsv } from '../data/generated';
import { Overlay } from '../ui/overlay';
import { TextPool } from './draw';
import { Hud } from './hud';
import { RunOutcome, roomTypeName, runOutcomeName } from '../core/runFlow';
import { coachArea } from '../ui/hudLayout';
import type { SlotCard } from '../ui/saves';
import { classColor, hex } from './draw';
import { heroLabel } from '../core/heroSheet';
import { parseMeta } from '../core/metaSave';
import { heroPath } from '../core/promotion';
import { heroArtId, unitSpriteSize } from './heroMotion';
import type { FloorSizeDebug } from '../ui/debugMenu';
import { parseReport, serializeReport, type ExpeditionReport } from '../core/expeditionReport';
import { loadDismissedTips, loadFloorSize, loadSettings, saveDismissedTips, saveFloorSize, saveSettings, type Settings } from './localStore';
import { TipTracker, type TipContext } from '../core/helpTips';
import { HelpTipView } from '../ui/helpTipView';
import { CoachView } from '../ui/coachView';
import { MeterView } from '../ui/meterView';
import { HeroTabView } from '../ui/heroTabView';
import { CombatMeter } from '../core/combatMeter';
import { SlotStore, defaultSlotName, kSlotCount, kSlotsPerPage, type SlotInfo } from './saveSlots';
import { Music } from './music';
import type { Params } from './params';
import { RoomView } from './roomView';
import { RoomCanvas } from './roomCanvas';
import { UnitView, createGoblinAnims } from './unitView';
import { FramePacer } from './framePacer';
import { kDebugBuild } from './buildFlags';
import { unitSheet } from '../core/unitSheet';
import { LabInspectView } from '../ui/labInspect';
import { tacticIcon } from './tacticIcons';

/** Paused and untouched for this long: the frame rate drops to the idle pace. */
const kIdleAfterMs = 1500;

export class RunScene extends Phaser.Scene {
  rm!: RunManager;
  private room!: RoomView;
  private units!: UnitView;
  private hud!: Hud;
  private roomCanvas!: RoomCanvas;
  private unitTexts!: TextPool;
  private hudTexts!: TextPool;
  private overlay!: Overlay;
  private lab: LabView | undefined;
  /** The laboratory's inspection panel and the unit it shows. */
  private inspect: LabInspectView | undefined;
  private inspected: number | undefined;
  private combatData!: CombatData;
  private tips!: HelpTipView;
  private coach!: CoachView;
  private readonly meter = new CombatMeter();
  private meterView!: MeterView;
  private heroTab!: HeroTabView;
  /** The hero panel's state last frame: when it opens (its tab or a portrait tap), the meter closes. One side panel at a time. */
  private heroesWereOpen = false;
  private params!: Params;
  private store!: SlotStore;
  /** Play time not yet written to the slot card (seconds), and when it was last written. */
  private playPending = 0;
  private infoClock = 0;
  private dprNow = 1;
  private pacer: FramePacer | undefined;
  private music!: Music;
  private settings!: Settings;

  constructor() {
    super('Run');
  }

  create(): void {
    this.params = this.registry.get('params') as Params;
    this.dprNow = (this.registry.get('dpr') as number) ?? 1;
    this.pacer = this.registry.get('pacer') as FramePacer | undefined;
    const data = loadCombatData(ClassDataCsv, EnemyDataCsv, AbilityDataCsv, AbilityEffectDataCsv);
    if (!data) throw new Error('combat data failed to load');
    this.store = new SlotStore();
    if (!this.params.lab) this.store.migrateLegacy();
    if (this.params.reset && !this.params.lab) for (let i = 0; i < kSlotCount; ++i) this.store.erase(i);
    this.combatData = data;
    this.rm = new RunManager(data, this.params.lab ? new MemoryMetaStore() : this.store, liveRunManagerOptions(this.params.enemyMult, this.params.castTimes));
    this.rm.setPlacementMode(true);   // fight rooms pause on a hex grid so the party can be placed (director Dec 8)
    this.rm.setWagerMode(true);   // trial, Dec 18: one optional wager per fight; the tuning menu can turn it off
    if (this.params.testing) this.rm.setFloorSize(loadFloorSize());
    this.rm.setProvisionalClasses(this.params.testing);   // the Trapper is offered in testing builds only (director Dec 16)
    this.room = new RoomView(this.rm);
    this.rm.setTransitionHook(this.room);
    this.roomCanvas = new RoomCanvas(this, 0);
    this.room.artImage = (key) => (this.textures.exists(key) ? this.textures.get(key).getSourceImage() as HTMLImageElement : undefined);
    this.unitTexts = new TextPool(this, 450, this.dprNow);
    this.hudTexts = new TextPool(this, 600, this.dprNow);
    this.units = new UnitView(this, this.rm, this.room, this.unitTexts, createGoblinAnims(this));
    this.hud = new Hud(this, this.rm, this.room, this.units, this.hudTexts, {
      testing: this.params.testing,
      volume: { get: () => this.music.getVolume(), set: (v) => { this.music.setVolume(v); this.settings.volume = v; saveSettings(this.settings); } },
      quit: () => { this.writeSlotInfo(); this.rm.leaveRun(); if (this.params.lab) this.lab?.open(); else this.showTitle(); },   // the run save stays in its slot; Continue picks it up
    });
    this.overlay = new Overlay(document.getElementById('ui-root')!);
    this.coach = new CoachView(document.getElementById('ui-root')!, () => this.rm.tutorialRetry());
    this.meterView = new MeterView(document.getElementById('ui-root')!, this.meter, heroLabel, () => this.hud.hideHeroInfo(), (h) => heroArtId(h, heroPath(this.rm.getMeta(), h)?.id ?? ''));
    this.heroTab = new HeroTabView(document.getElementById('ui-root')!, () => {
      this.hud.toggleHeroInfo();
      if (this.hud.heroInfoShown()) this.meterView.setOpen(false);   // one side panel at a time, settled at the click
    });
    this.tips = new HelpTipView(document.getElementById('ui-root')!, new TipTracker(loadDismissedTips()), saveDismissedTips);
    this.applyCamera();
    this.registry.events.on('changedata-dpr', () => this.applyCamera());
    this.scale.on('resize', () => this.applyCamera());

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.hud.pointerMove(p.worldX, p.worldY));
    this.input.on('pointerup', () => this.hud.pointerUp());
    this.input.on('wheel', (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => { this.hud.wheel(p.worldX, p.worldY, dy); });
    // A run-over card or the Temple covers the room view only (the DOM takes those clicks), so the HUD around it still works, as in
    // Unreal where the card's blocker hit box covers the room area only.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const sim = this.rm.getSim();   // in the laboratory a click on a unit also opens its panel (a hero is still picked up to be placed)
      if (this.inspect && sim && !this.hud.overlayOpen && !this.hud.ui.paused && !this.hud.overButton(p.worldX, p.worldY)) this.inspected = this.units.unitAt(sim, p.worldX, p.worldY) ?? this.inspected;
      this.hud.pointerDown(p.worldX, p.worldY);
    });
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      this.hud.key(e.code);
    });

    this.settings = loadSettings();
    this.music = new Music(this, this.settings.volume);
    this.overlay.onRerender = () => this.showTemple();
    this.rm.onChange((c) => {
      if (c === RunChange.RunStarted || c === RunChange.FloorChanged) this.room.rebuildForRun();
      if (c === RunChange.RunEnded && this.params.lab) this.lab?.open();   // giving up a test fight returns to the laboratory
      else if (c === RunChange.RunEnded) { this.currentReport(); this.showResults(); }   // currentReport() keeps the finished run's report in the slot
      if (c === RunChange.RunStarted) this.overlay.hide();
      if (c === RunChange.FightFinished && this.params.lab) this.lab?.showBar(this.rm.getLabResult());
      if (c === RunChange.MetaChanged && this.overlay.kind === 'temple') this.showTemple();
      // Save slots: the run save goes to the slot as soon as it is taken (or is removed when the run ends).
      if (c === RunChange.RunSaved && this.store.slot !== undefined) {
        this.store.setRunSave(this.store.slot, this.rm.getRunSave());
        this.writeSlotInfo();
      }
      if (c === RunChange.MetaChanged || c === RunChange.RunEnded) this.writeSlotInfo();
    });
    // Closing or hiding the app writes the play time; the run save is already stored (taken at the last safe moment).
    const flush = (): void => this.writeSlotInfo();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    if (kDebugBuild) (window as unknown as { bc: unknown }).bc = { rm: this.rm, hud: this.hud, scene: this };   // console access while testing
    // The title screen comes first (director, Nov 19); New Game and Continue lead to the Temple, the home screen (Nov 14).
    if (kDebugBuild) {
      this.lab = new LabView(document.getElementById('ui-root')!, {
        start: (config) => { if (this.hud.ui.paused) this.hud.ui.togglePause(); this.rm.startLab(config); },
        stop: () => { if (this.hud.ui.paused) this.hud.ui.togglePause(); this.rm.leaveRun(); },
        exit: () => this.reloadWith(false),
        numbers: (config) => labNumberRows(data, config, this.params.enemyMult).map((r) => ({ ...r, size: { key: `size:${r.id}`, value: unitSpriteSize(r.unit) } })),
      });
    }
    if (this.lab) {
      this.inspect = new LabInspectView(document.getElementById('ui-root')!, {
        face: (canvas, id) => { const sim = this.rm.getSim(); return !!sim && this.units.portrait(sim, id, canvas); },
        icon: (canvas, icon) => this.drawTacticIcon(canvas, icon),
        pick: (key, tactic) => this.lab!.setTactic(key, tactic),
        close: () => { this.inspected = undefined; },
      });
    }
    if (this.params.lab && this.lab) this.lab.open();
    else this.showTitle();
  }

  private drawTacticIcon(canvas: HTMLCanvasElement, icon: string): void {
    const key = `tactic-icon:${icon}`;
    if (!this.textures.exists(key)) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      tacticIcon(g, icon, 28, 28, 27);
      g.generateTexture(key, 56, 56);
      g.destroy();
    }
    canvas.getContext('2d')?.drawImage(this.textures.get(key).getSourceImage() as CanvasImageSource, 0, 0);
  }

  /** The inspection panel follows the unit that was clicked; it closes with the test fight. */
  private syncInspect(): void {
    if (!this.inspect) return;
    const sim = this.rm.getSim(), lab = this.rm.getLab();
    if (!sim || !lab || this.lab?.isOpen()) { this.inspected = undefined; this.inspect.sync(undefined, false); return; }
    this.inspect.sync(this.inspected === undefined ? undefined : unitSheet(sim, this.combatData, this.inspected, lab.level), this.rm.isPlacing());
  }

  /** The laboratory is its own page load, so nothing it does carries into the game or back. */
  private reloadWith(lab: boolean): void {
    this.writeSlotInfo();
    const q = new URLSearchParams(window.location.search);
    if (lab) q.set('lab', '1'); else q.delete('lab');
    q.delete('reset');
    window.location.search = q.toString();
  }

  /** The title screen: New Game (a fresh slot), Continue (the Load Save Data screen), Settings (music), Quit. */
  private showTitle(): void {
    this.overlay.showTitle({
      hasSave: () => false,   // New Game never erases here any more: it takes an empty slot (or asks which to replace)
      canContinue: () => this.store.anyUsed(),
      volume: () => this.music.getVolume(),
      newGame: () => {
        const free = this.store.firstEmpty();
        if (free !== undefined) this.startNewGame(free);
        else this.showSaves('replace');
      },
      continue: () => this.showSaves('load'),
      floorSize: this.floorSizeDebug(),
      setVolume: (v) => {
        this.music.setVolume(v);
        this.settings.volume = v;
        saveSettings(this.settings);
      },
    });
  }

  /** The Load Save Data screen (director's mockup, Nov 19), opened on the page of the slot played last. */
  private showSaves(mode: 'load' | 'replace'): void {
    const last = this.store.lastSlot() ?? 0;
    this.overlay.showSaves({
      slotCount: kSlotCount,
      perPage: kSlotsPerPage,
      cards: (slots) => slots.map((slot) => ({ slot, card: this.slotCard(slot) })),
      load: (slot) => this.loadSlot(slot),
      newGame: (slot) => this.startNewGame(slot),
      replace: (slot) => { this.store.erase(slot); this.startNewGame(slot); },
      erase: (slot) => this.store.erase(slot),
      rename: (slot, name) => {
        const info = this.store.info(slot);
        if (info) this.store.setInfo(slot, { ...info, name });
      },
      back: () => this.showTitle(),
    }, mode, Math.floor(last / kSlotsPerPage));
  }

  private slotCard(slot: number): SlotCard | undefined {
    const info = this.store.info(slot);
    if (!info) return undefined;
    const d = new Date(info.savedAt);
    const two = (n: number): string => String(n).padStart(2, '0');
    const when = info.savedAt > 0 ? `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}  ${two(d.getHours())}:${two(d.getMinutes())}` : '-';
    const t = Math.floor(info.playSeconds);
    const playTime = `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
    const colorOf = (c: string): string => {
      const [r, g, b] = classColor(c);
      return hex((Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255));
    };
    const saved = parseMeta(this.store.metaText(slot) ?? '');   // that slot's own promotions, for its faces
    const artOf = (c: string): string => heroArtId(c, saved.ok ? heroPath(saved.meta, c)?.id ?? '' : '');
    return {
      slot, name: info.name, location: info.location, when, playTime,
      picture: info.place === 'temple' ? `${import.meta.env.BASE_URL}assets/ui/temple_bg.webp` : '',
      party: info.party.map((c) => ({ name: heroLabel(c), letter: heroLabel(c).charAt(0), color: colorOf(c), face: `${import.meta.env.BASE_URL}assets/heroes/${artOf(c).toLowerCase()}_face.webp` })),
    };
  }

  /** Makes `slot` the one the game reads and writes, and reads its progress. */
  private useSlot(slot: number): void {
    this.writeSlotInfo();   // the previous slot's play time, if any
    this.store.slot = slot;
    this.store.setLastSlot(slot);
    this.playPending = 0;
    this.rm.reloadMeta();
  }

  /** New Game in `slot` (empty, or just erased): fresh progress, then the Temple. */
  private startNewGame(slot: number): void {
    this.useSlot(slot);
    const info: SlotInfo = { name: defaultSlotName(slot), savedAt: Date.now(), playSeconds: 0, location: 'Company Office', place: 'temple', party: [] };
    this.store.setInfo(slot, info);
    this.showTemple();
    this.writeSlotInfo();
  }

  /** Load: a run in progress continues where it was saved; otherwise the Temple. */
  private loadSlot(slot: number): void {
    this.useSlot(slot);
    const run = this.store.runSave(slot);
    if (run !== undefined && this.rm.resumeRun(run)) return;   // RunStarted hides the overlay
    if (run !== undefined) this.store.setRunSave(slot, undefined);   // damaged: dropped, progress kept
    this.showTemple();
  }

  /** Brings the slot card up to date: last saved, play time, where, party. */
  private writeSlotInfo(): void {
    const slot = this.store.slot;
    if (slot === undefined) return;
    const old = this.store.info(slot);
    if (!old) return;
    const flow = this.rm.getFlow();
    const run = flow.getRun();
    const active = flow.active();
    let location = 'Company Office';
    if (active) {
      const node = run.floor.nodes[run.currentNode];
      location = `Goblin Cave - Floor ${run.floorNumber}${node ? ` - ${roomTypeName(node.type)}` : ''}`;
    }
    const party = active ? [...run.party] : this.rm.getTempleSnapshot().roster.filter((r) => r.active).map((r) => r.className);
    this.store.setInfo(slot, {
      ...old, savedAt: Date.now(), playSeconds: old.playSeconds + this.playPending, location, place: active ? 'cave' : 'temple', party,
    });
    this.playPending = 0;
    this.infoClock = 0;
  }

  /** The report the Temple shows: the run that just ended (also written to the slot), else the last one kept there, until a new run ends. */
  private currentReport(): ExpeditionReport | undefined {
    const slot = this.store.slot;
    const r = this.rm.getRunResults();
    if (r.valid) {
      const report: ExpeditionReport = {
        victory: r.victory, lines: this.resultLines(),
        damage: r.damage, rooms: r.rooms,
      };
      if (slot !== undefined) {
        const text = serializeReport(report);
        if (this.store.report(slot) !== text) this.store.setReport(slot, text);
      }
      return report;
    }
    return slot === undefined ? undefined : parseReport(this.store.report(slot));
  }

  /** The Temple home screen; the last run's results show under its Expedition Report tab. */
  private showTemple(): void {
    this.rm.grantStartingPriest();
    const t = this.rm.getTempleSnapshot(amountValue(this.hud.ui.amountMode));
    if (!t.valid) return;
    const report = this.currentReport();
    this.overlay.showTemple(t, this.hud.ui.amountMode, this.music.getVolume(), report, {
      buy: (id) => this.rm.templeBuy(id, amountValue(this.hud.ui.amountMode)),
      recruit: () => this.rm.getRecruitView(),
      amount: (m) => { this.hud.ui.amountMode = m; this.showTemple(); },
      newRun: () => this.newRun(),
      reset: () => {
        this.rm.resetProgressOnly();
        this.showTemple();
      },
      volume: (v) => {
        this.music.setVolume(v);
        this.settings.volume = v;
        saveSettings(this.settings);
      },
      heroes: () => this.rm.getHeroes(),
      party: () => this.rm.getParty(),
      setParty: (list) => this.rm.setParty(list),
      autoParty: () => this.rm.autoParty(),
      floorSize: this.floorSizeDebug(),
    });
  }

  /** The Settings debug section; testing builds only. */
  private floorSizeDebug(): FloorSizeDebug | undefined {
    if (!this.params.testing) return undefined;
    return {
      get: loadFloorSize,
      set: (s) => {
        this.rm.setFloorSize(s);
        saveFloorSize(s);
      },
      promotionReady: () => this.rm.debugPromotionReady(),
    };
  }

  private applyCamera(): void {
    this.dprNow = (this.registry.get('dpr') as number) ?? 1;
    this.cameras.main.setOrigin(0, 0).setZoom(this.dprNow).setScroll(0, 0);
  }

  /** CSS-pixel size of the view. */
  private viewSize(): { w: number; h: number } {
    return { w: this.scale.width / this.dprNow, h: this.scale.height / this.dprNow };
  }

  newRun(): void {
    this.overlay.hide();
    if (this.params.boss && this.params.testing) this.rm.armFloor10({ bossHealthMult: this.params.bossHp, bossDamageMult: this.params.bossDmg });   // the Floor 10 debug start (testing builds only)
    else if (this.params.floor > 1 || this.params.priest) this.rm.armNextRun(this.params.floor, this.params.priest);
    this.rm.startRunWithFights(this.params.seed);
  }

  private showResults(): void {
    const r = this.rm.getRunResults();
    if (!r.valid) return;
    const lines = this.resultLines();
    this.overlay.showResults(r.victory, lines, r.tutorial ? [
      { label: 'Company Office', cls: 'go', onClick: () => this.showTemple() },
    ] : [
      { label: 'Company Office', cls: 'blue', onClick: () => this.showTemple() },
      { label: 'New Run', cls: 'go', onClick: () => this.newRun() },
    ]);
  }

  /** The results card's lines: Training's own summary, or the run's lines plus Renown, permits and the fourth slot (company roster). */
  private resultLines(): ResultLine[] {
    const r = this.rm.getRunResults();
    if (r.tutorial) {
      if (r.victory && r.trainingStage === 1) return [
        { label: 'First Training complete', value: '', wide: false },
        { label: '', value: 'Two new heroes have joined the company.', wide: true },
        { label: '', value: 'Next is Training 2: in the Office, swap a newcomer into your party, then take them on a short expedition.', wide: true },
      ];
      return r.victory ? [
        { label: 'Training complete', value: '', wide: false },
        { label: '', value: 'Recruitment is open and your free recruit is waiting: use your permit in the Recruit tab.', wide: true },
        { label: '', value: 'From now on, expeditions earn Renown, and Renown earns more permits.', wide: true },
      ] : [{ label: 'Training left unfinished', value: '', wide: false }, { label: '', value: 'Begin it again from the Office whenever you are ready.', wide: true }];
    }
    const lines = formatResultLines(r.causeOfDeath, r.killerName, r.floorReached, r.roomsCleared, r.kills, r.essenceEarned, r.goldEarned, r.bestFloor, r.xp, !r.victory && r.outcome !== runOutcomeName(RunOutcome.Abandoned));
    const rn = r.renown;
    if (rn) {
      lines.push({ label: 'Renown', value: `+${rn.gained}`, wide: false });
      if (rn.lines.length > 0) lines.push({ label: '', value: rn.lines.join(', '), wide: true });
      if (rn.permits > 0) lines.push({ label: 'Recruitment permits earned', value: `+${rn.permits}`, wide: false });
      lines.push({ label: 'Next permit', value: `${rn.have} / ${rn.need} Renown`, wide: false });
      if (rn.slotUnlocked) lines.push({ label: '', value: 'Milestone: a fourth party slot is open for good!', wide: true });
    }
    return lines;
  }

  /** What the first-run tips can see: the party screen, or an unpaused expedition with nothing over it. */
  private tipContext(): TipContext {
    if (this.params.lab || this.rm.isTutorialRun() || this.rm.trainingStage() > 0) return { screen: 'other', essencePick: false, miracleReady: false };   // Training's coach teaches instead
    const inRun = this.overlay.kind === 'none' && this.rm.getFlow().active() && !this.hud.ui.paused;
    return {
      screen: this.overlay.onHeroesTab() ? 'heroes' : inRun ? 'run' : 'other',
      essencePick: inRun && this.rm.cardsEnabled() && this.rm.getCardOffer().ids.length > 0,
      miracleReady: inRun && this.rm.buffSlots().some((b) => b.ready),
    };
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.1, Math.max(0, deltaMs / 1000));
    const { w, h } = this.viewSize();
    this.unitTexts.begin();
    this.hudTexts.begin();
    const labPage = this.lab?.isOpen() ?? false;
    this.lab?.showFizzles(this.rm.isPlacing() ? [] : this.rm.labFizzles());   // nothing to count yet, and the box would cover the hexes
    this.lab?.showEntry(this.overlay.kind === 'title', () => this.reloadWith(true));
    this.syncInspect();
    this.hud.overlayOpen = this.overlay.isOpen() || labPage;
    const menu = this.overlay.kind === 'title' || this.overlay.kind === 'saves';
    // Battery: a full-screen DOM page (title, saves, Temple) hides the canvas, so nothing is drawn and the loop slows to a crawl; a paused,
    // untouched game drops to a few frames a second (see framePacer.ts). Any touch or key brings the full pace back at once.
    const covered = menu || this.overlay.kind === 'temple' || labPage;
    this.sys.setVisible(!covered);
    this.pacer?.set(covered ? 'covered' : this.hud.ui.paused && this.pacer.sinceInput() > kIdleAfterMs ? 'idle' : 'active');
    this.hud.preRun = labPage || ((this.overlay.kind === 'temple' || menu) && !this.rm.getFlow().active());
    // Play time counts while a slot is being played (not on the title or Load screens); the card is updated every 15 s.
    if (this.store.slot !== undefined && !menu) {
      this.playPending += dt;
      this.infoClock += dt;
      if (this.infoClock >= 15) this.writeSlotInfo();
    }
    this.hud.update(dt, w, h);
    const area = this.hud.layout.roomArea;
    this.room.fit(area, w, h);
    this.room.syncToRun();
    this.room.update(dt);
    this.rm.tick(dt);
    if (!covered && this.room.needsRedraw()) this.room.draw(this.roomCanvas, area, this.dprNow);
    if (!covered) this.units.update(dt, this.hud.scale, false);
    if (!covered) this.hud.draw();
    this.overlay.setArea(area);
    this.tips.sync(this.tipContext());
    this.coach.sync(this.rm.isTutorialRun() ? this.rm.tutorialView() : undefined, this.overlay.isOpen() || covered || this.hud.ui.paused, coachArea(this.hud.layout));
    this.meter.watch(this.rm.getSim());
    // The side tabs (Meter, then Heroes) sit on the room's right edge, or on the open side panel's left edge.
    const sideTabs = !covered && !this.overlay.isOpen() && this.rm.getFlow().active();   // covered includes the laboratory page
    const heroesOpen = this.hud.heroInfoShown();
    if (heroesOpen && !this.heroesWereOpen) this.meterView.setOpen(false);
    this.heroesWereOpen = heroesOpen;
    const tabRight = heroesOpen ? this.hud.layout.essence.x : area.x + area.w;
    this.meterView.sync(sideTabs, area, tabRight);
    // Both tabs stay together on the left of whichever side panel is open: with the meter open, the Heroes tab lines up under the Meter tab.
    const heroTabRight = this.meterView.isOpen() ? this.meterView.handleRight() ?? tabRight : tabRight;
    this.heroTab.sync(sideTabs, heroTabRight, (this.meterView.handleBottom() ?? area.y + area.h * 0.12) + 8, heroesOpen);
    this.meterView.reachDownTo(this.heroTab.bottom() ?? 0);   // the lowest tab: a tab added under Heroes passes its own bottom here
    const run = this.rm.getFlow().getRun();
    this.music.update(this.rm.getFlow().active(), run.floorNumber);
    this.unitTexts.end();
    this.hudTexts.end();
  }
}
