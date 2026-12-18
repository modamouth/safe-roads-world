import { describe, it, expect } from 'vitest';
import { CITY_LEG, CITY_STAMP, ENCOUNTERS, KIDS, createCityRun, cityDriver, placeAt } from '../src/city/mission.js';
import { createCityProgress, CITY_KEY } from '../src/city/progress.js';
import { createLegSim, limitAt, ROAD } from '../src/journey/sim.js';

const DT = 1 / 30, CHECKS = { tyres: true, lights: true, belts: true, phone: false };
const freshSim = i => placeAt(createLegSim(CITY_LEG, { checks: CHECKS }, { seed: 7 }), i);

/**
 * Drive from just before encounter `from` with `driver(sim)` until a fail, the end, or `maxS`.
 * At the pick-up the girls' seatbelts are checked unless `belts` is false.
 */
function play(run, from, driver, { maxS = 320, belts = true } = {}) {
  const sim = freshSim(from), out = [];
  run.attach(sim, from);
  for (let n = 0; n < maxS / DT && !sim.st.finished; n++) {
    if (sim.st.pickup.state === 'aboard') sim.board(belts);
    const input = driver(sim), events = sim.step(DT, input);
    const o = run.step(input, events);
    out.push(...o);
    if (o.some(x => x.type === 'fail')) break;
  }
  return { sim, out, fails: out.filter(o => o.type === 'fail'), dones: out.filter(o => o.type === 'done') };
}
// The careful driver, except for `bad` while inside encounter `at`.
const except = (at, bad) => sim => (encounterIndex(sim) === at ? bad(sim) : cityDriver(sim));
const encounterIndex = sim => (sim.st.s < 30 && sim.st.pickup.state === 'ahead' ? 0 : sim.st.s < 400 ? 1 : sim.st.s < 760 ? 2 : sim.st.pickup.state !== 'ready' || sim.st.parked ? 3 : 4);
const floorIt = kmh => sim => ({ throttle: sim.st.v * 3.6 < kmh ? 1 : 0, brake: 0, steer: 0, signal: 'right' });
// The careful driver, but picks up the phone whenever it goes.
const onPhone = sim => { if (sim.st.phone) sim.readPhone(); return cityDriver(sim); };

describe('School Run', () => {
  it('is a city street: 60 km/h, 30 km/h past the school, five encounters in order, about three minutes', () => {
    expect(ENCOUNTERS.map(e => e.id)).toEqual(['pullout', 'phone', 'school', 'pickup', 'home']);
    expect(limitAt(CITY_LEG, 0)).toBe(60);
    expect(limitAt(CITY_LEG, 700)).toBe(30);
    expect(limitAt(CITY_LEG, CITY_LEG.length - 1)).toBe(60);
    const { sim } = play(createCityRun(), 0, cityDriver);
    expect(sim.st.finished).toBe(true);
    expect(sim.st.t).toBeGreaterThan(150);
    expect(sim.st.t).toBeLessThan(260);
    expect(sim.ents.kids.every(k => k.state === 'in')).toBe(true);
  });
  it('a careful driver scores 100 and completes every encounter safely first time', () => {
    const run = createCityRun(), { fails, dones } = play(run, 0, cityDriver);
    expect(fails).toEqual([]);
    expect(dones.map(d => d.id)).toEqual(['pullout', 'phone', 'school', 'pickup', 'home']);
    expect(dones.every(d => d.score === 20 && d.first && d.lines.length >= 2)).toBe(true);
    expect(run.total()).toBe(100);
    expect(run.safeRun()).toBe(true);
  });

  it('1: pulling out straight away forces the bakkie to brake: a fail', () => {
    const { fails } = play(createCityRun(), 0, except(0, floorIt(40)));
    expect(fails[0]).toMatchObject({ id: 'pullout', reason: 'forcedBrake' });
  });
  it('1: waiting for the bakkie but not indicating loses the signal points', () => {
    const { dones } = play(createCityRun(), 0, except(0, sim => ({ ...cityDriver(sim), signal: null })));
    expect(dones[0]).toMatchObject({ id: 'pullout', score: 12 });
    expect(dones[0].lines[0]).toMatch(/without indicating/);
  });
  it('2: Mum texts on the way: reading it while driving is a fail', () => {
    const { fails } = play(createCityRun(), 1, except(1, onPhone));
    expect(fails[0]).toMatchObject({ id: 'phone', reason: 'phone' });
  });
  it('2: a taxi pulls out from the kerb without indicating: hitting it is a fail', () => {
    const { fails } = play(createCityRun(), 0, except(1, floorIt(45)));
    expect(fails[0]).toMatchObject({ id: 'phone', reason: 'crash' });
    expect(fails[0].text).toMatch(/pulling out of the parking bay/);
  });
  it('3: rushing past the children at the zebra crossing is a fail', () => {
    const { fails } = play(createCityRun(), 2, except(2, floorIt(45)));
    expect(fails[0].id).toBe('school');
    expect(['noYield', 'crash']).toContain(fails[0].reason);
  });
  it('3: past the crossing, speeding up to 45 km/h means the child who runs out between parked cars is hit or passed: a fail', () => {
    const { fails, sim } = play(createCityRun(), 2, except(2, sim => (sim.st.s > 615 ? floorIt(45)(sim) : cityDriver(sim))));
    expect(fails[0].id).toBe('school');
    expect(['dart', 'dartHit']).toContain(fails[0].reason);
    expect(fails[0].text).toMatch(/between the parked cars/);
    expect(sim.ents.crossings.find(p => p.zebra === false).state).not.toBe('waiting');
  });
  it('3: at 30 km/h there is time to stop for her', () => {
    const { fails, dones } = play(createCityRun(), 2, except(2, sim => (sim.st.s > 615 && !sim.ents.crossings[2].passed && sim.ents.crossings[2].state !== 'crossing' ? floorIt(30)(sim) : cityDriver(sim))));
    expect(fails).toEqual([]);
    expect(dones[0]).toMatchObject({ id: 'school', score: 20 });
  });
  it('4: driving past the pick-up bay is a fail', () => {
    const { fails } = play(createCityRun(), 3, except(3, floorIt(25)));
    expect(fails[0]).toMatchObject({ id: 'pickup', reason: 'missed' });
  });
  it('4: the girls walk to the car and get in; driving off without checking their seatbelts is a fail', () => {
    const { fails, sim } = play(createCityRun(), 3, cityDriver, { belts: false });
    expect(sim.ents.kids.every(k => k.state === 'in')).toBe(true);
    expect(fails[0]).toMatchObject({ id: 'pickup', reason: 'belts' });
    expect(fails[0].text).toMatch(KIDS[1]);
  });
  it('4: the car pulls in to the kerb at the pick-up and back out into the lane', () => {
    const sim = freshSim(3);
    let deepest = 0;
    for (let n = 0; n < 120 / DT && sim.st.pickup.state !== 'ready'; n++) {
      if (sim.st.pickup.state === 'aboard') sim.board(true);
      sim.step(DT, cityDriver(sim)); deepest = Math.min(deepest, sim.st.x);
    }
    expect(deepest).toBeLessThan(-ROAD.EDGE);
    expect(sim.st.s).toBeGreaterThanOrEqual(CITY_LEG.pickup.from);
    for (let n = 0; n < 20 / DT && sim.st.parked; n++) sim.step(DT, cityDriver(sim));
    expect(sim.st.x).toBeCloseTo(ROAD.LANE, 1);
  });
  it('5: answering the call on the way home is a fail', () => {
    const { fails } = play(createCityRun(), 4, except(4, onPhone));
    expect(fails[0]).toMatchObject({ id: 'home', reason: 'phone' });
  });
  it('5: a taxi stops in the travel lane: tailgating it is a fail', () => {
    const { fails } = play(createCityRun(), 4, except(4, floorIt(50)));
    expect(fails[0]).toMatchObject({ id: 'home', reason: 'vehicle' });
    expect(fails[0].text).toMatch(/taxi ahead/);
  });
  it('5: running the red light is a fail', () => {
    // Brakes only for the car ahead, never for the light.
    const ignoreRed = sim => (sim.st.gap.m != null && sim.st.gap.m < 25 ? { throttle: 0, brake: 1, steer: 0, signal: null } : floorIt(50)(sim));
    const { fails } = play(createCityRun(), 4, except(4, ignoreRed));
    expect(fails[0]).toMatchObject({ id: 'home', reason: 'ranRed' });
  });
  it('5: a late, harder stop still scores, but less', () => {
    const late = sim => { const d = sim.ents.lights[0].s - sim.st.s, kmh = sim.st.v * 3.6; return sim.st.gap.m != null && sim.st.gap.m < 25 ? { throttle: 0, brake: 1, steer: 0, signal: null } : d > 32 ? floorIt(55)(sim) : { throttle: 0, brake: kmh > 0.5 && d < 30 ? 1 : 0, steer: 0, signal: null }; };
    const run = createCityRun(), r = play(run, 4, sim => (sim.ents.lights[0].state === 'green' ? cityDriver(sim) : late(sim)));
    expect(r.fails).toEqual([]);
    const d = r.dones.find(x => x.id === 'home');
    expect(d.score).toBeLessThan(20);
    expect(d.lines[1]).toMatch(/fast/);
  });

  it('5: once your light is green, cross traffic not yet in the junction waits at its own line', () => {
    const sim = freshSim(4), L = sim.ents.lights[0];
    L.state = 'green';
    sim.ents.cross.push({ s: L.s + 7, x: 9, v: -10, key: 'taxi', light: L.id }, { s: L.s + 7, x: 1, v: -10, key: 'sedan', light: L.id });
    for (let n = 0; n < 60; n++) sim.step(DT, { throttle: 0, brake: 1, steer: 0 });
    const [waiting, clearing] = sim.ents.cross;
    expect(Math.abs(waiting.x)).toBeGreaterThan(ROAD.EDGE + 3);
    expect(clearing.x).toBeLessThan(-15);
  });
  it('5: one taxi runs its red and clears while the careful driver waits behind the line', () => {
    const sim = freshSim(4), L = sim.ents.lights[0];
    const run = createCityRun();
    run.attach(sim, 4);
    let started = 0, cleared = 0;
    for (let n = 0; n < 90 / DT && !run.done(); n++) {
      const input = cityDriver(sim), events = sim.step(DT, input);
      started += events.filter(e => e.type === 'lateTaxi').length;
      cleared += events.filter(e => e.type === 'lateTaxiClear').length;
      if (started && !cleared) {
        expect(L.state).toBe('green');
        expect(sim.st.s).toBeLessThan(L.s);
      }
      run.step(input, events);
    }
    expect([started, cleared]).toEqual([1, 1]);
    expect(run.results()[4].first).toBe(20);
  });
  it('5: accelerating on green before checking the junction can hit the red-light runner', () => {
    const driver = sim => sim.ents.lights[0].state === 'green' ? floorIt(50)(sim) : cityDriver(sim);
    const { fails } = play(createCityRun(), 4, driver);
    expect(fails[0]).toMatchObject({ id: 'home', reason: 'lateTaxi' });
  });
  it('a retry starts just before the failed encounter, with fresh traffic, and keeps the first-attempt score', () => {
    const run = createCityRun();
    expect(play(run, 0, except(2, floorIt(45))).fails[0].id).toBe('school');
    // Retry: everything behind the checkpoint is gone, the children are back on the pavement.
    const sim = freshSim(2);
    expect(sim.st).toMatchObject({ s: ENCOUNTERS[2].checkpoint.s, parked: false, x: ROAD.LANE });
    expect(sim.ents.leads.filter(l => l.at < 400).every(l => l.gone)).toBe(true);
    expect(sim.ents.crossings.map(p => p.state)).toEqual(['approaching', 'approaching', 'waiting']);
    const again = play(run, 2, cityDriver);
    expect(again.fails).toEqual([]);
    const res = run.results();
    expect(res.slice(0, 2).map(r => r.first)).toEqual([20, 20]);
    expect(res[2]).toMatchObject({ first: 0, failedFirst: true, practice: 20 });
    expect(run.total()).toBe(80);
    expect(run.safeRun()).toBe(false);
    expect(ENCOUNTERS[run.weakest()].id).toBe('school');
  });
  it('on the way home (a retry of 5) the girls are already in, buckled up', () => {
    const sim = freshSim(4);
    expect(sim.st.pickup).toMatchObject({ state: 'ready', belted: true });
    expect(sim.ents.kids.every(k => k.state === 'in')).toBe(true);
  });
});

describe('School Run progress', () => {
  const memory = () => { const m = new Map(); return { get: k => m.get(k) || null, set: (k, v) => m.set(k, v), m }; };
  it('awards City Safe Driver once, only for a safe first-time run, and keeps the best score across reloads', () => {
    const store = memory();
    let p = createCityProgress(store);
    expect(p.finishRun(80, [20, 20, 0, 20, 20], false)).toEqual([]);
    expect(p.has(CITY_STAMP.id)).toBe(false);
    expect(p.finishRun(97, [20, 17, 20, 20, 20], true)).toEqual([CITY_STAMP.id]);
    expect(p.finishRun(100, [20, 20, 20, 20, 20], true)).toEqual([]);
    p = createCityProgress(store);   // a refresh
    expect(p.has(CITY_STAMP.id)).toBe(true);
    expect(p.best()).toBe(100);
    expect(p.runs()).toBe(3);
    expect(JSON.parse(store.m.get(CITY_KEY)).last.scores).toEqual([20, 20, 20, 20, 20]);
  });
});
