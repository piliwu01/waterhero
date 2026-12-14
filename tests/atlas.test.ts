import { describe, expect, it } from 'vitest';
import { atlasLayout } from '../src/render/atlas';
import { VOLUMES } from '../src/data/volumes';

describe.each([[true,true],[true,false],[false,false]])('江山圖直式版面 %s，平板直向 %s', (tall,tabletPortrait) => {
  const { towns, roads, width, height } = atlasLayout(tall,tabletPortrait);
  it('每卷各有一站，最後抵達蓼兒洼', () => {
    expect(towns).toHaveLength(VOLUMES.length + 1);
    expect(roads).toHaveLength(VOLUMES.length);
    expect(new Set(towns.map(p => p.join(','))).size).toBe(towns.length);
    for (const v of VOLUMES) {
      const path = roads[v.id - 1];
      expect(path[0]).toEqual(towns[v.id - 1]);
      expect(path.at(-1)).toEqual(towns[v.id]);
    }
  });
  it('所有行軍路徑連續且在地圖內', () => {
    for (const path of roads) {
      expect(path).toHaveLength(101);
      expect(path.every(([x,y], i) => x >= 0 && x < width && y >= 0 && y < height &&
        (i === 0 || Math.hypot(x - path[i-1][0], y - path[i-1][1]) <= 3))).toBe(true);
    }
  });
});
