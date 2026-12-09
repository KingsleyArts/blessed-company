// RunMapView port (Core/RunMapView.h): what the mini-map may show, with the fog rule applied, so the UI cannot leak hidden rooms.
//   * only known rooms are listed (visited ones plus their neighbours); type is shown for every known room
//   * a visited room shows all its doors; a known, unvisited room only the doors to visited rooms
//   * crystal icon only once the crystal is found
import { RoomType, kDirCount, liveNodes, type Reward } from './floorGenerator';
import type { RunFlow } from './runFlow';

export interface RoomView {
  id: number;
  gx: number;
  gy: number;
  type: RoomType;
  visited: boolean;
  known: boolean;
  cleared: boolean;
  current: boolean;
  /** N, E, S, W as visible on the map. */
  doors: [boolean, boolean, boolean, boolean];
  crystalIcon: boolean;
  /** A Treasure room with a silver chest (Essence) rather than gold (gear). */
  silver: boolean;
  /** A Treasure room with a copper chest (a rank-up). */
  copper: boolean;
}

export interface MapView {
  runActive: boolean;
  floorNumber: number;
  boss: boolean;
  cols: number;
  rows: number;
  rooms: RoomView[];
  currentRoom: number;
  kills: number;
  quota: number;
  quotaMet: boolean;
  /** Main rooms cleared and required on this floor (Elite and Shop rooms are optional). */
  /** The room the party is in, counted from 1 along the route ("Room 3/8"). */
  roomNumber: number;
  roomsCleared: number;
  roomsRequired: number;
  crystalFound: boolean;
  crystalRoom: number;
  bossKilled: boolean;
  canTeleport: boolean;
  inCrystalRoom: boolean;
  fightPending: boolean;
  gold: number;
  essence: number;
  /** The in-run currency (shop mode) and the shop buffs running. */
  gems: number;
  buffs: { id: string; name: string; stacks: number }[];
  /** The doors on from the current room, with the type of room behind each (the party can see what is through an open doorway). Empty until the room is cleared. */
  exits: ExitView[];
}

/** `reward` is what the room behind the door pays (undefined for the boss and exit rooms); `elite` marks a tougher pack paying double. */
export interface ExitView { dir: number; node: number; type: RoomType; silver: boolean; copper: boolean; reward?: Reward; elite: boolean }

export function buildMapView(flow: RunFlow): MapView {
  const f = flow.currentFloor();
  const v: MapView = {
    runActive: flow.active(),
    floorNumber: flow.getRun().floorNumber,
    boss: f.isBoss,
    cols: f.cols,
    rows: f.rows,
    rooms: [],
    currentRoom: flow.currentNode(),
    kills: flow.getFloorKills(),
    quota: flow.quota(),
    roomNumber: flow.getRun().active ? (f.nodes[flow.currentNode()]?.depth ?? 0) : 0,
    roomsCleared: flow.roomsClearedOnFloor(),
    roomsRequired: flow.roomsRequired(),
    quotaMet: flow.quotaMet(),
    crystalFound: flow.isCrystalFound(),
    crystalRoom: flow.isCrystalFound() && flow.inCrystalRoom() ? flow.currentNode() : -1,
    bossKilled: flow.isBossKilled(),
    canTeleport: flow.canTeleport(),
    inCrystalRoom: flow.isCrystalFound() && flow.inCrystalRoom(),
    fightPending: flow.fightPending(),
    gold: flow.getRun().gold,
    essence: flow.getRun().essence,
    gems: flow.getGems(),
    buffs: flow.getBuffs(),
    exits: [],
  };
  if (flow.active() && flow.canLeaveRoom()) {
    const cur = f.nodes[flow.currentNode()];
    for (let d = 0; d < kDirCount; ++d) {
      const nb = cur.door[d];
      if (nb < 0) continue;
      const c = f.nodes[nb];
      v.exits.push({ dir: d, node: nb, type: c.type, silver: c.silver === true, copper: c.copper === true, reward: c.reward, elite: c.type === RoomType.Elite });
    }
  }
  for (const n of liveNodes(f)) {
    if (!n.known && !n.revealed) continue;
    const doors: [boolean, boolean, boolean, boolean] = [false, false, false, false];
    for (let d = 0; d < kDirCount; ++d) {
      const nb = n.door[d];
      if (nb < 0) continue;
      doors[d] = n.revealed || f.nodes[nb].revealed;
    }
    v.rooms.push({
      id: n.id, gx: n.gx, gy: n.gy, type: n.type, visited: n.revealed, known: true, cleared: flow.isCleared(n.id),
      current: n.id === flow.currentNode(), doors, crystalIcon: flow.isCrystalFound() && n.hasCrystal, silver: n.silver === true, copper: n.copper === true,
    });
  }
  return v;
}
