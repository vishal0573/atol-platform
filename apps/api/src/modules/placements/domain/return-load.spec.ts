import { suggestReturnVehicles, type ReturnLoadCandidate } from './return-load';

const target = {
  originLocationId: 'blr',
  loadingAt: new Date('2026-12-20T10:00:00Z'),
  vehicleTypeId: 't1',
};
const cand = (o: Partial<ReturnLoadCandidate>): ReturnLoadCandidate => ({
  vehicleId: 'v1',
  vehicleTypeId: 't1',
  destinationLocationId: 'blr',
  loadingAt: new Date('2026-12-17T10:00:00Z'),
  transitDays: 2,
  ...o,
});

describe('suggestReturnVehicles', () => {
  it('matches a vehicle arriving on the loading day', () => {
    const r = suggestReturnVehicles(target, [cand({ transitDays: 3 })], 1);
    expect(r).toHaveLength(1);
    expect(r[0]?.gapHours).toBe(0);
    expect(r[0]?.sameVehicleType).toBe(true);
  });
  it('includes a day before and after, excludes beyond the window', () => {
    const r = suggestReturnVehicles(
      target,
      [
        cand({ vehicleId: 'a', transitDays: 2 }),
        cand({ vehicleId: 'b', transitDays: 4 }),
        cand({ vehicleId: 'c', transitDays: 1 }),
        cand({ vehicleId: 'd', transitDays: 5 }),
      ],
      1,
    );
    expect(r.map((x) => x.vehicleId).sort()).toEqual(['a', 'b']);
  });
  it('window 0 needs the exact time', () => {
    expect(suggestReturnVehicles(target, [cand({ transitDays: 2 })], 0)).toHaveLength(0);
    expect(suggestReturnVehicles(target, [cand({ transitDays: 3 })], 0)).toHaveLength(1);
  });
  it('skips unknown transit and other destinations', () => {
    const r = suggestReturnVehicles(
      target,
      [cand({ transitDays: null }), cand({ destinationLocationId: 'del', transitDays: 3 })],
      7,
    );
    expect(r).toHaveLength(0);
  });
  it('sorts by closeness, then same vehicle type, and keeps one row per vehicle', () => {
    const r = suggestReturnVehicles(
      target,
      [
        cand({ vehicleId: 'far', transitDays: 4 }),
        cand({ vehicleId: 'other', vehicleTypeId: 't2', transitDays: 3 }),
        cand({ vehicleId: 'same', transitDays: 3 }),
        cand({ vehicleId: 'same', transitDays: 4 }),
      ],
      1,
    );
    expect(r.map((x) => x.vehicleId)).toEqual(['same', 'other', 'far']);
    expect(r[1]?.sameVehicleType).toBe(false);
  });
});
