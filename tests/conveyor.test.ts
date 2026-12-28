import { describe, it, expect } from 'vitest';
import { buildStationMap, stepConveyors, type Direction, type Station } from '@pet-bistro/shared';

function mk(x: number, y: number, type: Station['type'], dir: Direction = 'E'): Station {
  return {
    id: `c_${x}_${y}`,
    x,
    y,
    side: 0,
    type,
    dir,
    item: null,
    progress: 0,
    burnProgress: 0,
    onFire: false,
    fireTimer: 0,
    spreadTimer: 0,
    waterRefillTimer: 0,
    conveyorTimer: 0,
    dirtyStack: 0,
    cleanStack: 0,
  };
}

describe('Conveyor Belt Safety & Closed-Loop Protection', () => {
  it('moves items along a straight belt and L-turn into a counter', () => {
    const stations = [
      mk(0, 0, 'conveyor', 'E'),
      mk(1, 0, 'conveyor', 'S'),
      mk(1, 1, 'counter', 'S'),
    ];
    stations[0].item = { id: 'it1', itemId: 'tomato', state: 'raw' };
    const map = buildStationMap(stations);

    stepConveyors(stations, map, 1.3, 1.2);
    expect(stations[0].item).toBeNull();
    expect(stations[1].item?.id).toBe('it1');

    stepConveyors(stations, map, 1.3, 1.2);
    expect(stations[1].item).toBeNull();
    expect(stations[2].item?.id).toBe('it1');
  });

  it('auto-feeds choppable items onto cutting board and cookable items onto stove', () => {
    const stations = [
      mk(0, 0, 'conveyor', 'E'),
      mk(1, 0, 'cutting_board', 'S'),
      mk(0, 2, 'conveyor', 'E'),
      { ...mk(1, 2, 'stove_pan', 'S'), appliance: 'pan' as const },
    ];
    stations[0].item = { id: 't1', itemId: 'tomato', state: 'raw' };
    stations[2].item = { id: 'm1', itemId: 'meat_patty', state: 'chopped' };
    const map = buildStationMap(stations);

    stepConveyors(stations, map, 1.25, 1.2);
    expect(stations[1].item?.itemId).toBe('tomato');
    expect(stations[3].item?.itemId).toBe('meat_patty');
  });

  it('handles a full 4-tile closed cycle A->B->C->D->A with zero duplication or infinite loops', () => {
    const stations = [
      mk(0, 0, 'conveyor', 'E'),
      mk(1, 0, 'conveyor', 'S'),
      mk(1, 1, 'conveyor', 'W'),
      mk(0, 1, 'conveyor', 'N'),
    ];
    stations[0].item = { id: 'a', itemId: 'bread', state: 'raw' };
    stations[1].item = { id: 'b', itemId: 'tomato', state: 'raw' };
    stations[2].item = { id: 'c', itemId: 'cheese', state: 'raw' };
    stations[3].item = { id: 'd', itemId: 'meat_raw', state: 'raw' };
    const map = buildStationMap(stations);

    for (let cycle = 0; cycle < 8; cycle++) {
      stepConveyors(stations, map, 1.25, 1.2);
    }

    const ids = stations.map((s) => s.item?.id).sort();
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
  });
});
