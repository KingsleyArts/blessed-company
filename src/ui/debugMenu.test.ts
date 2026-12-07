import { describe, expect, it } from 'vitest';
import { defaultFloorSize, kRoomsPerFloor } from '../core/floorGenerator';
import { floorSizeForRooms, roomsPerFloorOf } from './debugMenu';

describe('debug menu: Rooms tab', () => {
  it('ships eight rooms on every floor', () => {
    expect(kRoomsPerFloor).toBe(8);
    expect(defaultFloorSize()).toEqual({ min: 8, max: 8, tutorialMin: 8, tutorialMax: 8 });
    expect(roomsPerFloorOf(defaultFloorSize())).toBe(8);
  });

  it('one number sets every floor, clamped to a sensible range', () => {
    expect(floorSizeForRooms(5)).toEqual({ min: 5, max: 5, tutorialMin: 5, tutorialMax: 5 });
    expect(floorSizeForRooms(0).min).toBe(1);
    expect(floorSizeForRooms(500).max).toBe(10);
    expect(floorSizeForRooms(6.9).min).toBe(6);
  });
});
