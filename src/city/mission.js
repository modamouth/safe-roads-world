// ---------------------------------------------------------------------------
// Windhoek City · School Run: drive from work to school in the CBD, pick up your
// little sisters, and bring them home, with five encounters in order. Pure (no Phaser):
// the drive uses the Journey simulation (journey/sim.js) on CITY_LEG, and the judge
// below scores it.
//
//   const run = createCityRun();          one play-through, kept across retries
//   run.attach(sim, i)                    after placing the car before encounter i
//   const out = run.step(input, events)   each frame: [{ type: 'done' | 'fail', ... }]
//   run.results()                         first-attempt scores (out of 20 each)
//
// Each encounter is scored out of 20 for anticipation and a safe response; there is
// no time bonus. A failed encounter scores 0 on the first attempt; retries are practice.
// ---------------------------------------------------------------------------
import { autopilot, ROAD } from '../journey/sim.js';

export const CITY_STAMP = { id: 'city-safe-driver', label: 'City Safe Driver', icon: 'city', how: 'Complete all five School Run encounters safely on the first attempt in one run.' };

const STOP_LINE = 1380, ZEBRA = 600, DART = 720, SCHOOL = [480, 900];
const PICKUP = { from: 850, to: 880, kids: [{ name: 'Thandi' }, { name: 'Nangula' }] };
export const KIDS = PICKUP.kids.map(k => k.name);
export const CITY_LEG = {
  id: 'windhoek-city', from: 'Windhoek CBD', to: 'School Run', realKm: 1.6, length: 1580,
  time: 'day', weather: 'clear', fatigueRate: 0, land: 'city',
  brief: 'Pick up your little sisters, Thandi and Nangula, from school and bring them home safely.',
  // Start parked in a kerbside bay outside work.
  startBay: { from: -14, to: 14 },
  zones: [{ at: 0, limit: 60, sign: 'town:Windhoek' }, { at: SCHOOL[0], limit: 30, sign: 'school', inTown: true }, { at: SCHOOL[1], limit: 60, inTown: true }],
  curves: [[560, 700, 0.0012], [1000, 1100, -0.001]],
  leads: [
    // 1: a bakkie coming up behind while you are parked; it turns off into a side street.
    { at: -40, kmh: 50, until: 330, key: 'veh_bakkie', fromBehind: true },
    // 2: a taxi pulls out from the kerb without indicating.
    { at: 270, kmh: 40, until: 385, key: 'veh_taxi', parked: { pullOutM: 45, x: -(ROAD.EDGE + 1.2) } },
    // 5: another taxi stops in the travel lane to pick up a passenger.
    { at: 1130, kmh: 42, activate: 1050, until: 1225, key: 'veh_taxi', stopAt: 1190, waitS: 2, passenger: 'shopper' }
  ],
  // Kerbside parking: [from, to, side] stretches (-1 our side, 1 across), kept clear of the
  // bay you start in, side streets, the zebra crossing, the pick-up bay and the junction.
  parking: [[22, 300], [345, 380], [410, 575], [618, 838], [892, 1180], [1235, 1365], [1400, 1580]].map(([a, b]) => [a, b, -1])
    .concat([[0, 585, 1], [615, 1365, 1], [1400, 1580, 1]]),
  animals: [], potholes: [], rest: null,
  // 2 and 5: Mum texts on the way to school; an unknown number calls on the way home.
  phone: [{ s: 110, from: 'Mum', text: 'Are you at the school yet? The girls finish at one.' }, { s: 1010, from: 'Unknown number', text: 'Incoming call', action: 'Answer' }],
  // City traffic: busy oncoming lane at town speeds, mostly taxis, cars and bakkies.
  oncoming: 75, oncomingKmh: [38, 58],
  oncomingMix: ['veh_taxi', 'veh_taxi', 'veh_taxi', 'veh_sedan_white', 'veh_sedan_white', 'veh_bakkie', 'veh_bakkie', 'veh_police', 'veh_bus', 'veh_truck'],
  crossings: [
    // 3: schoolchildren at the zebra crossing outside the school, one from each side...
    { at: ZEBRA, who: 'schoolgirl', from: 1, approach: 14, trigger: 75 },
    { at: ZEBRA, who: 'schoolgirl', from: -1, approach: 10, trigger: 70 },
    // ...and a child who runs out between the parked cars to a friend across the road.
    { at: DART, who: 'schoolgirl', from: -1, zebra: false, trigger: 30, speed: 2.4 }
  ],
  // 4: the pick-up bay at the school gate.
  pickup: PICKUP,
  // 5: one taxi enters from the right after the signal changes.
  lights: [{ at: STOP_LINE, waitS: 3, crossEvery: [2.2, 1.3], lateTaxi: true }]
};

// Where each encounter starts (for retries), what it is called, and its Learning Lab link.
export const ENCOUNTERS = [
  { id: 'pullout', title: 'Pull out into traffic', short: 'Pull out', checkpoint: { s: 0, kmh: 0 }, lab: { slug: 'road-rules', topic: 'moving' },
    tip: 'Before you move off: indicate, check your mirror, and wait for a gap that does not make anyone brake.' },
  { id: 'phone', title: 'Phone message', short: 'Phone', checkpoint: { s: 40, kmh: 35 }, lab: { slug: 'road-rules', topic: 'aware' },
    tip: 'Put the phone away. Watch for taxis pulling out and leave space to brake.' },
  { id: 'school', title: 'School zone', short: 'School', checkpoint: { s: 400, kmh: 40 }, lab: { slug: 'pedestrian', topic: 'driving' },
    tip: 'In a school zone keep to 30 km/h and watch the gaps between parked cars: children can run out.' },
  { id: 'pickup', title: 'Pick-up', short: 'Pick-up', checkpoint: { s: 790, kmh: 25 }, lab: { slug: 'child-seats', topic: 'belt' },
    tip: 'Before you move off, check every passenger is buckled in, then indicate and pull out.' },
  { id: 'home', title: 'Home safely', short: 'Home', checkpoint: { s: 940, kmh: 40 }, lab: { slug: 'road-rules', topic: 'moving' },
    tip: 'Keep a 3-second gap for sudden stops. Check both ways before moving on green.' }
];
export const MAX_PER = 20;

/** Put the car just before encounter `i`: everything behind that point is cleared away. */
export function placeAt(sim, i) {
  const cp = ENCOUNTERS[i].checkpoint, { st, ents } = sim;
  if (i === 0) return sim;
  Object.assign(st, { s: cp.s, v: cp.kmh / 3.6, x: ROAD.LANE, parked: false });
  ents.leads.forEach(l => { if (l.at < cp.s) l.gone = true; });
  ents.crossings.forEach(p => { if (p.at < cp.s) Object.assign(p, { s: p.at, passed: true, state: 'across', x: -p.from * (ROAD.EDGE + 1) }); });
  // Past the school the girls are already in, buckled up.
  if (cp.s > PICKUP.to) { Object.assign(st.pickup, { state: 'ready', belted: true }); ents.kids.forEach(k => { k.state = 'in'; }); }
  return sim;
}

const FEEDBACK = {
  pullout: m => [m.signal ? 'You indicated before moving off.' : 'You moved off without indicating.',
    m.clear ? 'You waited for the bakkie to pass before you pulled out.' : 'You pulled out before the road behind was clear.'],
  phone: m => ['You left the phone alone: Mum can wait.',
    m.gap !== 'danger' ? 'You slowed in time when the taxi pulled out.' : 'You got close to the taxi that pulled out. Watch parked vehicles and keep a gap.'],
  school: m => [m.speed === 'good' ? 'You kept to 30 km/h in the school zone.' : 'You went over 30 km/h in the school zone.',
    m.eased ? 'You eased off for the children at the crossing.' : 'Slow down earlier for children at a crossing.',
    m.react === 'fast' ? 'You braked at once when the child ran out.' : 'You stopped for the child, but only just: be ready near parked cars.'],
  pickup: m => [m.slow ? 'You slowed early and stopped in the pick-up bay.' : 'You came into the pick-up bay fast: slow down early.',
    'You checked both girls were buckled in before moving off.',
    m.signal ? 'You indicated before pulling out.' : 'You pulled out without indicating.'],
  home: m => ['You ignored the phone call with the girls in the car.',
    m.early ? 'You saw the red light early and slowed smoothly.' : 'You came up to the red light fast: start slowing earlier.',
    m.line === 'good' ? 'You stopped just behind the stop line.' : m.line === 'far' ? 'You stopped well back from the line: pull up closer.' : 'You stopped late.',
    'You made it through the junction safely. Check both ways on green.']
};
const FAIL = {
  pullout: { forcedBrake: 'You pulled out in front of the bakkie and it had to brake hard. Wait until it has passed.', crash: 'You pulled out into the bakkie. Check your mirror and wait for a clear gap.' },
  phone: { phone: 'You read a message while driving. For those seconds nobody was watching the road. Leave the phone until you have parked.',
    crash: 'You hit the taxi pulling out of the parking bay. Watch parked vehicles for movement and slow down so you can stop.' },
  school: { noYield: 'You drove over the crossing while children were on it. Stop and wait until they are across.', crash: 'You hit a child at the crossing. In a school zone slow right down and stop for anyone crossing.',
    dart: 'A child ran out between the parked cars and you drove on past her. Slow to 30 km/h and be ready to stop.', dartHit: 'You hit the child who ran out between the parked cars. At 30 km/h you can stop in time: keep to the limit.',
    vehicle: 'You hit another car. Keep a safe gap in busy streets.' },
  pickup: { missed: 'You drove past the pick-up bay. Slow down early and stop in the yellow bay at the school gate.',
    belts: 'You drove off before checking the girls were buckled in: Nangula was not. Always check every passenger before you move.', crash: 'You hit another car pulling out. Indicate and wait for a clear gap.' },
  home: { phone: 'You answered the phone while driving, with the girls in the car. Let it ring: call back when you have parked.', ranRed: 'You crossed the stop line on red. Stop behind the line until the light is green.',
    crash: 'You collided in the junction. On green, wait until the junction is clear.',
    lateTaxi: 'You collided with a taxi that ran its red light. Check both ways before moving on green and wait for cross traffic to clear.',
    vehicle: 'You ran into the taxi ahead when it stopped in the lane. Keep a 3-second gap so you have time to brake.' }
};

export function createCityRun() {
  const results = ENCOUNTERS.map(e => ({ id: e.id, title: e.title, first: null, practice: null, failedFirst: false, lines: [] }));
  let sim = null, i = 0, m = null;
  const fresh = () => ({ moved: false, signal: false, clear: false, reads: sim ? sim.log.phoneReads : 0, gap: 'safe', maxKmh: 0, eased: null, dartT: null, react: null, slow: null, early: null, line: null });

  function finish(score, lines) {
    const r = results[i], firstTry = r.first == null && !r.failedFirst;
    if (firstTry) r.first = score; else r.practice = score;
    r.lines = lines;
    const out = { type: 'done', index: i, id: ENCOUNTERS[i].id, score, first: firstTry, lines };
    i++; m = fresh();
    return out;
  }
  function fail(reason) {
    const r = results[i];
    if (r.first == null && !r.failedFirst) { r.failedFirst = true; r.first = 0; }
    const e = ENCOUNTERS[i];
    return { type: 'fail', index: i, id: e.id, reason, text: (FAIL[e.id][reason] || FAIL[e.id].crash) };
  }

  const api = {
    attach(s, index) { sim = s; i = index; m = fresh(); },
    index: () => i,
    done: () => i >= ENCOUNTERS.length,
    results: () => results.map(r => ({ ...r })),
    total: () => results.reduce((a, r) => a + (r.first || 0), 0),
    /** All five completed safely, first time, in this run. */
    safeRun: () => results.every(r => r.first != null && !r.failedFirst),
    weakest: () => results.reduce((w, r, k) => ((r.first || 0) < (results[w].first || 0) ? k : w), 0),
    step(input, events) {
      if (!sim || i >= ENCOUNTERS.length) return [];
      const { st, ents, log } = sim, id = ENCOUNTERS[i].id, kmh = st.v * 3.6;
      const crashed = events.some(e => e.type === 'crash') || st.over;
      const hit = events.find(e => e.type === 'crash'), car = hit && ['rear', 'taxi', 'cutin'].includes(hit.kind) ? 'vehicle' : 'crash';
      const read = log.phoneReads > m.reads;
      // How close we are to the vehicle ahead, worst first.
      const gapNow = () => { if (st.v > 3 && st.gap.state === 'danger') m.gap = 'danger'; else if (st.v > 3 && st.gap.state === 'close' && m.gap === 'safe') m.gap = 'close'; };
      if (id === 'pullout') {
        const bakkie = ents.leads.find(l => l.fromBehind);
        if (events.some(e => e.type === 'forcedBrake')) return [fail('forcedBrake')];
        if (crashed) return [fail('crash')];
        if (!m.moved && st.v > 0.5) {
          m.moved = true; m.signal = st.indicator === 'right';
          const gap = bakkie && !bakkie.gone && bakkie.s + bakkie.len < st.s ? ((st.s - 4.5) - (bakkie.s + bakkie.len)) / Math.max(1, bakkie.v) : Infinity;
          m.clear = gap > 6;
        }
        if (m.moved && !st.parked && st.s > 30) return [finish((m.signal ? 8 : 0) + (m.clear ? 12 : 4), FEEDBACK.pullout(m))];
      } else if (id === 'phone') {
        if (read) return [fail('phone')];
        if (crashed) return [fail('crash')];
        gapNow();
        // The taxi briefly closes the gap; only a dangerous gap costs points.
        if (st.s > 400) return [finish(10 + (m.gap === 'danger' ? 3 : 10), FEEDBACK.phone(m))];
      } else if (id === 'school') {
        const zebra = ents.crossings.filter(p => p.zebra !== false), dart = ents.crossings.find(p => p.zebra === false);
        const noYield = events.find(e => e.type === 'noYield');
        if (noYield) return [fail(noYield.id === dart.id ? 'dart' : 'noYield')];
        if (crashed) return [fail(dart.state === 'hit' ? 'dartHit' : hit && hit.kind === 'pedestrian' ? 'crash' : 'vehicle')];
        if (st.s >= SCHOOL[0]) m.maxKmh = Math.max(m.maxKmh, kmh);
        if (m.eased == null && ZEBRA - st.s <= 50) m.eased = kmh <= 25;
        if (events.some(e => e.type === 'pedestrian' && e.dart)) m.dartT = st.t;
        if (m.dartT != null && m.react == null && (input.brake > 0 || st.v < 0.3)) m.react = st.t - m.dartT <= 1.2 ? 'fast' : 'slow';
        if (st.s > DART + 20 && zebra.every(p => p.passed) && dart.passed) {
          const speed = m.maxKmh <= 33 ? 'good' : m.maxKmh <= 40 ? 'some' : 'fast', react = m.react || 'fast';
          return [finish((speed === 'good' ? 8 : speed === 'some' ? 4 : 0) + (m.eased ? 6 : 3) + (react === 'fast' ? 6 : 3), FEEDBACK.school({ speed, eased: m.eased, react }))];
        }
      } else if (id === 'pickup') {
        const pk = st.pickup;
        if (crashed) return [fail('crash')];
        if (pk.state === 'ahead' && st.s > PICKUP.to + 3) return [fail('missed')];
        if (m.slow == null && (PICKUP.from + PICKUP.to) / 2 - st.s <= 40) m.slow = kmh <= 22;
        if (pk.state === 'ready' && !m.moved && st.v > 0.5) {
          if (!pk.belted) return [fail('belts')];
          m.moved = true; m.signal = st.indicator === 'right';
        }
        if (m.moved && !st.parked) return [finish((m.slow ? 6 : 3) + 8 + (m.signal ? 6 : 0), FEEDBACK.pickup(m))];
      } else {
        const L = ents.lights[0], d = L.s - st.s;
        if (read) return [fail('phone')];
        if (events.some(e => e.type === 'ranRed')) return [fail('ranRed')];
        if (crashed) return [fail(hit?.redRunner ? 'lateTaxi' : car)];
        if (m.early == null && d <= 40) m.early = kmh <= 35 ? 'yes' : kmh <= 45 ? 'some' : 'no';
        if (m.line == null && st.v < 0.3 && d > -0.5 && d < 40) m.line = d <= 8 ? 'good' : d <= 15 ? 'ok' : 'far';
        if (st.s > L.s + 15) {
          const score = 6 + (m.early === 'yes' ? 6 : m.early === 'some' ? 3 : 0) + (m.line === 'good' ? 8 : m.line === 'ok' ? 5 : 2);
          return [finish(score, FEEDBACK.home({ early: m.early === 'yes', line: m.line === 'good' ? 'good' : m.line === 'far' ? 'far' : 'late' }))];
        }
      }
      return [];
    }
  };
  return api;
}

/**
 * A careful city driver (tests and the ?autopilot=1 dev switch): the highway
 * autopilot plus indicating and waiting to pull out, 30 km/h past the school,
 * stopping in the pick-up bay, and stopping at the red light until it is green
 * and the junction clear. (The caller checks the girls' seatbelts: sim.board(true).)
 */
export function cityDriver(sim) {
  const { st, ents } = sim, kmh = st.v * 3.6, base = autopilot(sim);
  let target = 55;
  if (st.parked) {
    const bakkie = ents.leads.find(l => l.fromBehind && !l.gone);
    const passed = !bakkie || bakkie.s > st.s + 2;
    return { throttle: passed ? 1 : 0, brake: passed ? 0 : 1, steer: 0, signal: 'right' };
  }
  const p = ents.crossings.find(c => !c.passed);
  if (p && p.at - st.s < 140 && p.at - st.s > 0) target = Math.min(target, 30);
  target = Math.min(target, st.limit - 3);
  const bay = (PICKUP.from + PICKUP.to) / 2 - st.s;
  if (st.pickup && st.pickup.state === 'ahead' && bay < 120) target = Math.min(target, bay > 50 ? 20 : bay > 15 ? 12 : bay > 2 ? 6 : 0);
  ents.leads.forEach(l => { const d = l.s - st.s; if (l.signal && d > 0 && d < 120) target = Math.min(target, Math.max(0, l.v * 3.6 - 8)); });
  ents.lights.forEach(L => {
    const d = L.s - st.s;
    const busy = ents.cross.some(c => c.light === L.id && (c.redRunner ? c.x > -ROAD.EDGE - 3 : Math.abs(c.x) < ROAD.EDGE + 3));
    if (d > 0 && d < 160 && (L.state !== 'green' || busy)) target = Math.min(target, d > 50 ? 30 : d > 14 ? 15 : d > 4 ? 6 : 0);
  });
  const throttle = base.throttle && kmh < target - 1 ? 1 : 0;
  const brake = Math.max(base.brake, kmh > target + 2 ? Math.min(1, Math.max(0.3, (kmh - target) / 15)) : 0);
  return { throttle: brake ? 0 : throttle, brake, steer: base.steer, signal: null };
}
