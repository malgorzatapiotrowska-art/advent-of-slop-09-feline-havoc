// Feline havoc: a fat ginger cat versus a Christmas tree hung with his favourite foods.
// Everything is drawn on one canvas in a 1200 x 800 world that is scaled to fit the window.

import './style.css';

const W = 1200;
const H = 800;
const FLOOR = 700;
const TREE_X = 720;
const GRAVITY = 2000;

type Kind = 'lasagne' | 'spaghetti' | 'meatball' | 'pizza' | 'burger' | 'donut' | 'icecream' | 'taco';

const FOOD_NAMES: Record<Kind, string> = {
  lasagne: 'lasagne',
  spaghetti: 'spaghetti & meatballs',
  meatball: 'giant meatball',
  pizza: 'pizza slice',
  burger: 'cheeseburger',
  donut: 'sprinkle donut',
  icecream: 'ice cream cone',
  taco: 'taco',
};

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

app.innerHTML = `
  <canvas id="scene" aria-label="A fat ginger cat jumping at food-shaped Christmas ornaments"></canvas>
  <div class="hud">
    <h1>Feline havoc</h1>
    <p class="hint">Click an ornament and the cat goes for it. Click the cat for an opinion.</p>
    <div class="stats">
      <span>🍝 Eaten <b id="eaten">0</b></span>
      <span>💥 Smashed <b id="smashed">0</b></span>
      <span>🎄 Tree hits <b id="hits">0</b></span>
    </div>
    <div class="meter" title="Havoc"><div id="havoc"></div></div>
    <div class="buttons">
      <button id="redecorate" type="button">Redecorate the tree</button>
      <button id="mute" type="button" aria-pressed="false">Sound: on</button>
    </div>
  </div>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const ctx = canvas.getContext('2d')!;
const elEaten = document.querySelector<HTMLElement>('#eaten')!;
const elSmashed = document.querySelector<HTMLElement>('#smashed')!;
const elHits = document.querySelector<HTMLElement>('#hits')!;
const elHavoc = document.querySelector<HTMLElement>('#havoc')!;
const btnRedecorate = document.querySelector<HTMLButtonElement>('#redecorate')!;
const btnMute = document.querySelector<HTMLButtonElement>('#mute')!;

// ---------- view ----------
let scale = 1;
let offX = 0;
let offY = 0;
let dpr = 1;
function resize(): void {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = window.innerWidth;
  const ch = window.innerHeight;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  canvas.style.width = `${cw}px`;
  canvas.style.height = `${ch}px`;
  // On narrow screens, crop the empty sides of the room rather than shrinking the cat.
  scale = Math.min(ch / H, cw / 900);
  offX = cw >= W * scale ? (cw - W * scale) / 2 : cw / 2 - 620 * scale;
  offY = (ch - H * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

// ---------- sound ----------
let audio: AudioContext | null = null;
let muted = false;
function ac(): AudioContext | null {
  if (muted) return null;
  if (audio === null) audio = new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
  return audio;
}
function tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number): void {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), a.currentTime + dur);
  g.gain.setValueAtTime(vol, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start();
  o.stop(a.currentTime + dur + 0.02);
}
function noise(dur: number, vol: number, freq: number, q = 1): void {
  const a = ac();
  if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = a.createBufferSource();
  s.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination);
  s.start();
}
const sfx = {
  boing: () => tone(160, 520, 0.28, 'sine', 0.25),
  thud: () => {
    tone(120, 40, 0.3, 'sine', 0.5);
    noise(0.15, 0.4, 200);
  },
  shatter: () => {
    noise(0.35, 0.35, 5000, 2);
    setTimeout(() => tone(2400, 1800, 0.12, 'triangle', 0.08), 40);
    setTimeout(() => tone(3100, 2600, 0.1, 'triangle', 0.06), 110);
  },
  chomp: () => noise(0.08, 0.5, 900, 3),
  meow: () => {
    const a = ac();
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    const f = a.createBiquadFilter();
    o.type = 'sawtooth';
    f.type = 'lowpass';
    f.frequency.value = 1600;
    const t = a.currentTime;
    o.frequency.setValueAtTime(420, t);
    o.frequency.linearRampToValueAtTime(720, t + 0.18);
    o.frequency.linearRampToValueAtTime(380, t + 0.55);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(f).connect(g).connect(a.destination);
    o.start();
    o.stop(t + 0.65);
  },
  purr: () => {
    const a = ac();
    if (!a) return;
    const o = a.createOscillator();
    const lfo = a.createOscillator();
    const lg = a.createGain();
    const g = a.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 55;
    lfo.frequency.value = 24;
    lg.gain.value = 0.06;
    g.gain.value = 0.0;
    lfo.connect(lg).connect(g.gain);
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 300;
    o.connect(f).connect(g).connect(a.destination);
    o.start();
    lfo.start();
    o.stop(a.currentTime + 1.2);
    lfo.stop(a.currentTime + 1.2);
  },
  crash: () => {
    noise(0.9, 0.6, 300, 0.7);
    noise(0.7, 0.3, 4000, 1.5);
  },
};

// ---------- tree & ornaments ----------
interface Ornament {
  kind: Kind;
  lx: number; // anchor in tree space (base at 0,0, up is negative)
  ly: number;
  len: number;
  swing: number;
  swingV: number;
  state: 'hanging' | 'held' | 'falling' | 'gone';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  r: number;
  topper: boolean;
}

const tree = { angle: 0, angV: 0, hits: 0, toppled: false, toppleT: 0 };
const TIERS = [
  { top: -575, bot: -420, w: 115 },
  { top: -490, bot: -300, w: 180 },
  { top: -390, bot: -175, w: 240 },
  { top: -275, bot: -55, w: 300 },
];
const ANCHORS: [number, number][] = [
  [-80, -432],
  [78, -440],
  [-140, -318],
  [138, -312],
  [-20, -365],
  [-205, -192],
  [196, -200],
  [40, -232],
  [-250, -72],
  [238, -66],
  [-80, -112],
  [120, -128],
  [-120, -232],
];
let ornaments: Ornament[] = [];
let eaten = 0;
let smashed = 0;

function decorate(): void {
  const kinds: Kind[] = ['lasagne', 'spaghetti', 'meatball', 'pizza', 'burger', 'donut', 'icecream', 'taco'];
  // Lasagne and spaghetti are his favourites, so there are more of them.
  const bag: Kind[] = ['lasagne', 'lasagne', 'spaghetti', 'spaghetti', 'meatball', ...kinds];
  ornaments = ANCHORS.map(([lx, ly]) => ({
    kind: bag.splice(Math.floor(Math.random() * bag.length), 1)[0] ?? pick(kinds),
    lx,
    ly,
    len: rand(18, 34),
    swing: rand(-0.2, 0.2),
    swingV: 0,
    state: 'hanging' as const,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rot: 0,
    vr: 0,
    r: 30,
    topper: false,
  }));
  ornaments.push({
    kind: 'lasagne',
    lx: 0,
    ly: -600,
    len: 0,
    swing: 0,
    swingV: 0,
    state: 'hanging',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rot: 0,
    vr: 0,
    r: 42,
    topper: true,
  });
  tree.angle = 0;
  tree.angV = 0;
  tree.hits = 0;
  tree.toppled = false;
  tree.toppleT = 0;
  eaten = 0;
  smashed = 0;
  for (const o of ornaments) placeHanging(o);
}

function treeToWorld(lx: number, ly: number): [number, number] {
  const c = Math.cos(tree.angle);
  const s = Math.sin(tree.angle);
  return [TREE_X + lx * c - ly * s, FLOOR + lx * s + ly * c];
}
function placeHanging(o: Ornament): void {
  const [ax, ay] = treeToWorld(o.lx, o.ly);
  if (o.topper) {
    o.x = ax;
    o.y = ay;
    o.rot = tree.angle;
    return;
  }
  o.x = ax + Math.sin(o.swing) * o.len;
  o.y = ay + Math.cos(o.swing) * o.len + o.r;
  o.rot = o.swing * 0.6;
}
function drop(o: Ornament, vx = rand(-120, 120), vy = rand(-200, 0)): void {
  o.state = 'falling';
  o.vx = vx;
  o.vy = vy;
  o.vr = rand(-6, 6);
}

function bumpTree(force: number): void {
  if (tree.toppled) return;
  tree.angV += force;
  for (const o of ornaments) if (o.state === 'hanging' && !o.topper) o.swingV += rand(-3, 3) * Math.abs(force) * 4;
}

// ---------- particles ----------
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'shard' | 'crumb' | 'star' | 'text' | 'snow';
  text?: string;
  rot: number;
  vr: number;
}
const particles: Particle[] = [];
function burst(x: number, y: number, kind: 'shard' | 'crumb', colors: string[], n: number): void {
  for (let i = 0; i < n; i++) {
    particles.push({
      x,
      y,
      vx: rand(-260, 260),
      vy: rand(-420, -80),
      life: rand(1.2, 2.6),
      max: 2.6,
      size: kind === 'shard' ? rand(4, 10) : rand(3, 6),
      color: pick(colors),
      kind,
      rot: rand(0, 6),
      vr: rand(-10, 10),
    });
  }
}
function floatText(x: number, y: number, text: string, color = '#fff6d8'): void {
  particles.push({ x, y, vx: rand(-20, 20), vy: -70, life: 1.4, max: 1.4, size: 30, color, kind: 'text', text, rot: 0, vr: 0 });
}
const FOOD_COLORS: Record<Kind, string[]> = {
  lasagne: ['#c8361d', '#f3c94f', '#f6e7b0', '#9a2b16'],
  spaghetti: ['#f2d27a', '#7a3b1e', '#c8361d'],
  meatball: ['#7a3b1e', '#5a2a13', '#c8361d'],
  pizza: ['#f3c94f', '#c8361d', '#e8a54b'],
  burger: ['#c98a3c', '#5a2a13', '#f3c94f', '#4c9a2a'],
  donut: ['#f28ab2', '#c98a3c', '#7fd3f0', '#ffe066'],
  icecream: ['#f6e7b0', '#f28ab2', '#d9a35b'],
  taco: ['#f3c94f', '#4c9a2a', '#c8361d'],
};
const GLASS = ['#d8f3ff', '#ffffff', '#ffd76a', '#e04b4b', '#bde7c9'];

// ---------- cat ----------
type CatState = 'idle' | 'walk' | 'crouch' | 'jump' | 'hang' | 'fall' | 'land' | 'eat' | 'dizzy' | 'slide';
const cat = {
  x: 260,
  y: FLOOR,
  vx: 0,
  vy: 0,
  dir: 1,
  state: 'idle' as CatState,
  t: 0,
  target: null as Ornament | null,
  held: null as Ornament | null,
  willHit: true,
  jx0: 0,
  jy0: 0,
  jx1: 0,
  jy1: 0,
  jT: 1,
  launchX: 0,
  blink: 0,
  tailT: 0,
  idleFor: 0,
  bubble: '',
  bubbleT: 0,
  lookX: 0,
};
const BODY_H = 70; // from feet to body centre

const LINES = {
  idle: [
    'Diet starts in January.',
    'Who hangs lasagne on a tree and expects me not to notice?',
    'I am not fat. I am festively upholstered.',
    'Gravity and I have an arrangement.',
    'That meatball has been looking at me.',
    'Nap first. Then crimes.',
  ],
  jump: ['MINE!', 'Lasagne, I am coming!', 'Cannonball!', 'Witness me.', 'For carbs!'],
  hit: ['Got it.', 'Nom.', 'Worth it.', 'Mmm, festive.', 'Tastes like victory.'],
  miss: ['The tree moved.', 'I meant to do that.', 'Physics is rigged.', 'Ow. My dignity.', 'Who put a tree there?'],
  pet: ['Purr. Now bring lasagne.', 'You may continue.', 'Do I look like I share?', 'Mrrrp.', 'Feed me and nobody gets hurt.'],
  topple: ['Timber.', 'I regret nothing.', 'Merry Christmas. You are welcome.'],
};
function say(text: string, t = 2.4): void {
  cat.bubble = text;
  cat.bubbleT = t;
}

function hangingOrnaments(): Ornament[] {
  return ornaments.filter((o) => o.state === 'hanging');
}

function goFor(o: Ornament): void {
  if (o.state !== 'hanging' || tree.toppled) return;
  if (!['idle', 'walk', 'dizzy'].includes(cat.state)) {
    cat.target = o; // queued for when he is back on his feet
    return;
  }
  cat.target = o;
  // Launch from the side the ornament is on, far enough to take a run at it.
  const side = o.x < TREE_X + 40 ? -1 : 1;
  const dist = 170 + Math.max(0, (FLOOR - o.y) * 0.25);
  cat.launchX = clamp(o.x + side * dist, 90, 1130);
  if (side > 0 && cat.launchX - o.x < 120) cat.launchX = clamp(o.x - dist, 90, 1130);
  cat.state = 'walk';
  cat.t = 0;
}

function startJump(): void {
  const o = cat.target;
  if (!o || o.state !== 'hanging') {
    cat.target = null;
    cat.state = 'idle';
    return;
  }
  const height = FLOOR - o.y;
  const pHit = clamp(0.92 - height / 900, 0.25, 0.9) - (o.topper ? 0.15 : 0);
  cat.willHit = Math.random() < pHit;
  cat.jx0 = cat.x;
  cat.jy0 = cat.y;
  cat.jx1 = o.x - cat.dir * 20;
  cat.jy1 = o.y + BODY_H - 10 + (cat.willHit ? 0 : rand(70, 130));
  cat.jT = 0.55 + height / 1400;
  cat.state = 'jump';
  cat.t = 0;
  sfx.boing();
  if (Math.random() < 0.6) say(pick(LINES.jump), 1.2);
}

function updateCat(dt: number): void {
  cat.t += dt;
  cat.tailT += dt;
  cat.blink -= dt;
  if (cat.blink < -0.15) cat.blink = rand(2, 5);
  if (cat.bubbleT > 0) cat.bubbleT -= dt;

  switch (cat.state) {
    case 'idle': {
      cat.idleFor += dt;
      if (cat.target && cat.target.state === 'hanging') goFor(cat.target);
      else if (cat.idleFor > 7 && !tree.toppled) {
        cat.idleFor = 0;
        const options = hangingOrnaments();
        const fav = options.filter((o) => o.kind === 'lasagne' || o.kind === 'spaghetti');
        const choice = fav.length && Math.random() < 0.7 ? pick(fav) : options.length ? pick(options) : null;
        if (choice) goFor(choice);
        else say(pick(LINES.idle));
      } else if (cat.idleFor > 3.5 && cat.bubbleT <= 0 && Math.random() < dt * 0.3) say(pick(LINES.idle));
      break;
    }
    case 'walk': {
      const dx = cat.launchX - cat.x;
      cat.dir = dx > 0 ? 1 : -1;
      const step = 230 * dt;
      if (Math.abs(dx) <= step) {
        cat.x = cat.launchX;
        const o = cat.target;
        cat.dir = o && o.x > cat.x ? 1 : -1;
        cat.state = 'crouch';
        cat.t = 0;
      } else cat.x += Math.sign(dx) * step;
      break;
    }
    case 'crouch': {
      const o = cat.target;
      if (o) cat.dir = o.x > cat.x ? 1 : -1;
      if (cat.t > 0.75) startJump();
      break;
    }
    case 'jump': {
      const o = cat.target;
      if (o && o.state === 'hanging') {
        // home in on the swinging ornament
        cat.jx1 = o.x - cat.dir * 20;
        if (cat.willHit) cat.jy1 = o.y + BODY_H - 10;
      }
      const p = Math.min(cat.t / cat.jT, 1);
      const apex = Math.max(60, (cat.jy0 - cat.jy1) * 0.35 + 70);
      cat.x = cat.jx0 + (cat.jx1 - cat.jx0) * p;
      cat.y = cat.jy0 + (cat.jy1 - cat.jy0) * p - Math.sin(p * Math.PI) * apex;
      if (p >= 1) {
        if (cat.willHit && o && o.state === 'hanging') {
          o.state = 'held';
          cat.held = o;
          cat.state = 'hang';
          cat.t = 0;
          bumpTree(cat.dir * 0.25);
          noise(0.06, 0.3, 3000);
        } else {
          // splat into the tree
          tree.hits++;
          bumpTree(cat.dir * 0.9);
          sfx.thud();
          floatText(cat.x, cat.y - 120, 'THWUMP', '#ffd76a');
          for (let i = 0; i < 6; i++) particles.push(starParticle(cat.x, cat.y - BODY_H));
          const loose = hangingOrnaments().filter((h) => !h.topper);
          const n = Math.min(loose.length, 1 + Math.floor(Math.random() * 2) + (tree.hits > 2 ? 1 : 0));
          for (let i = 0; i < n; i++) {
            const victim = loose.splice(Math.floor(Math.random() * loose.length), 1)[0];
            if (victim) drop(victim);
          }
          cat.state = 'slide';
          cat.t = 0;
          cat.vx = -cat.dir * 60;
          cat.vy = 0;
          say(pick(LINES.miss));
          if (tree.hits >= 4 || (tree.hits >= 3 && Math.random() < 0.5)) topple();
        }
      }
      break;
    }
    case 'hang': {
      const o = cat.held;
      if (o) {
        o.x = cat.x + cat.dir * 30;
        o.y = cat.y - BODY_H - 30;
      }
      cat.y += Math.sin(cat.t * 30) * 0.6;
      if (cat.t > 0.45) {
        cat.state = 'fall';
        cat.t = 0;
        cat.vx = -cat.dir * 40;
        cat.vy = -60;
      }
      break;
    }
    case 'slide': {
      // claws in bark, scraping down
      cat.vy = Math.min(cat.vy + 900 * dt, 500);
      cat.y += cat.vy * dt;
      cat.x += cat.vx * dt;
      if (cat.t > 0.25) {
        cat.state = 'fall';
        cat.t = 0;
      }
      break;
    }
    case 'fall': {
      cat.vy += GRAVITY * dt;
      cat.x = clamp(cat.x + cat.vx * dt, 80, 1120);
      cat.y += cat.vy * dt;
      if (cat.held) {
        cat.held.x = cat.x + cat.dir * 30;
        cat.held.y = cat.y - BODY_H - 25;
      }
      if (cat.y >= FLOOR) {
        cat.y = FLOOR;
        cat.state = 'land';
        cat.t = 0;
        sfx.thud();
        bumpTree((cat.x < TREE_X ? 1 : -1) * 0.05);
      }
      break;
    }
    case 'land': {
      if (cat.t > 0.28) {
        cat.t = 0;
        if (cat.held) {
          cat.state = 'eat';
          say(pick(LINES.hit), 2);
        } else cat.state = 'dizzy';
      }
      break;
    }
    case 'eat': {
      const o = cat.held;
      if (o) {
        o.x = cat.x + cat.dir * 62;
        o.y = cat.y - 22;
        if (Math.floor(cat.t * 5) !== Math.floor((cat.t - dt) * 5)) {
          sfx.chomp();
          burst(o.x, o.y, 'crumb', FOOD_COLORS[o.kind], 4);
        }
      }
      if (cat.t > 1.8) {
        if (o) {
          o.state = 'gone';
          eaten++;
          floatText(cat.x, cat.y - 190, `+1 ${FOOD_NAMES[o.kind]}`);
        }
        cat.held = null;
        cat.target = null;
        cat.state = 'idle';
        cat.idleFor = 0;
        cat.t = 0;
        if (Math.random() < 0.4) setTimeout(() => sfx.meow(), 300);
      }
      break;
    }
    case 'dizzy': {
      if (cat.t > 1.6) {
        cat.state = 'idle';
        cat.idleFor = 0;
        cat.t = 0;
      }
      break;
    }
  }
}

function starParticle(x: number, y: number): Particle {
  return {
    x,
    y,
    vx: rand(-200, 200),
    vy: rand(-300, -100),
    life: 1,
    max: 1,
    size: rand(8, 14),
    color: '#ffd76a',
    kind: 'star',
    rot: 0,
    vr: rand(-8, 8),
  };
}

function topple(): void {
  if (tree.toppled) return;
  tree.toppled = true;
  tree.toppleT = 0;
  say(pick(LINES.topple), 3);
}

// ---------- world update ----------
let elapsed = 0;
function update(dt: number): void {
  elapsed += dt;
  // tree spring
  if (tree.toppled) {
    tree.toppleT += dt;
    const targetAngle = 1.32;
    tree.angV += (targetAngle - tree.angle) * 6 * dt + 1.4 * dt;
    tree.angle += tree.angV * dt;
    if (tree.angle >= targetAngle) {
      if (tree.angV > 0.3) {
        sfx.crash();
        for (const o of hangingOrnaments()) drop(o, rand(-80, 260), rand(-300, -50));
      }
      tree.angle = targetAngle;
      tree.angV = -tree.angV * 0.15;
    }
  } else {
    tree.angV += -tree.angle * 60 * dt;
    tree.angV *= Math.exp(-2.2 * dt);
    tree.angle += tree.angV * dt;
  }

  for (const o of ornaments) {
    if (o.state === 'hanging') {
      o.swingV += (-o.swing * 14 - tree.angV * 2) * dt;
      o.swingV *= Math.exp(-0.8 * dt);
      o.swing += o.swingV * dt;
      placeHanging(o);
    } else if (o.state === 'falling') {
      o.vy += GRAVITY * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.rot += o.vr * dt;
      if (o.y >= FLOOR - 8) {
        o.state = 'gone';
        smashed++;
        sfx.shatter();
        burst(o.x, FLOOR - 10, 'shard', GLASS, 14);
        burst(o.x, FLOOR - 10, 'crumb', FOOD_COLORS[o.kind], 10);
        floatText(o.x, FLOOR - 70, 'CRASH', '#ff8f7a');
        if (cat.target === o) cat.target = null;
      }
    }
  }
  if (cat.target && cat.target.state !== 'hanging' && cat.target !== cat.held) cat.target = null;

  updateCat(dt);

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]!;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    if (p.kind === 'text') {
      p.y += p.vy * dt;
      continue;
    }
    p.vy += (p.kind === 'star' ? 600 : GRAVITY * 0.6) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.y > FLOOR + 6 && p.kind !== 'star') {
      p.y = FLOOR + 6;
      p.vy *= -0.25;
      p.vx *= 0.6;
      p.vr *= 0.5;
    }
  }

  for (const s of snow) {
    s.y += s.v * dt;
    s.x += Math.sin(elapsed + s.p) * 8 * dt;
    if (s.y > 400) {
      s.y = 130;
      s.x = rand(70, 330);
    }
  }

  elEaten.textContent = String(eaten);
  elSmashed.textContent = String(smashed);
  elHits.textContent = String(tree.hits);
  const total = ornaments.length;
  const havoc = tree.toppled ? 100 : Math.min(100, Math.round(((eaten + smashed) / total) * 80 + tree.hits * 8));
  elHavoc.style.width = `${havoc}%`;
  btnRedecorate.classList.toggle('urgent', tree.toppled || hangingOrnaments().length === 0);
}

// ---------- drawing ----------
const snow = Array.from({ length: 40 }, () => ({ x: rand(70, 330), y: rand(130, 400), v: rand(20, 50), p: rand(0, 6) }));

function drawRoom(): void {
  // wall
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR);
  wall.addColorStop(0, '#5b2a3a');
  wall.addColorStop(1, '#7a3a44');
  ctx.fillStyle = wall;
  ctx.fillRect(-400, -200, W + 800, FLOOR + 200);
  // wallpaper stripes
  ctx.fillStyle = 'rgba(255,220,180,0.05)';
  for (let x = -400; x < W + 400; x += 60) ctx.fillRect(x, -200, 26, FLOOR + 200);
  // wainscot
  ctx.fillStyle = '#3e1d27';
  ctx.fillRect(-400, FLOOR - 120, W + 800, 120);
  ctx.fillStyle = '#4c2430';
  for (let x = -380; x < W + 400; x += 110) ctx.fillRect(x, FLOOR - 105, 90, 90);

  // window with snow
  ctx.save();
  ctx.fillStyle = '#2a1a14';
  ctx.fillRect(56, 116, 288, 298);
  const sky = ctx.createLinearGradient(0, 130, 0, 400);
  sky.addColorStop(0, '#0d1b3d');
  sky.addColorStop(1, '#2f4a7a');
  ctx.fillStyle = sky;
  ctx.fillRect(70, 130, 260, 270);
  ctx.beginPath();
  ctx.rect(70, 130, 260, 270);
  ctx.clip();
  ctx.fillStyle = '#f4f1ea';
  ctx.beginPath();
  ctx.ellipse(130, 410, 140, 40, 0, 0, Math.PI * 2);
  ctx.ellipse(300, 415, 120, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fffbe0';
  ctx.beginPath();
  ctx.arc(270, 175, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  for (const s of snow) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#2a1a14';
  ctx.fillRect(195, 130, 10, 270);
  ctx.fillRect(70, 260, 260, 10);
  ctx.fillStyle = '#c9b48f';
  ctx.fillRect(46, 410, 308, 14);

  // picture frame: a portrait of the cat's true love
  ctx.fillStyle = '#b8862f';
  ctx.fillRect(1000, 150, 150, 120);
  ctx.fillStyle = '#f3e7c9';
  ctx.fillRect(1012, 162, 126, 96);
  ctx.save();
  ctx.translate(1075, 214);
  drawFood('lasagne', 34);
  ctx.restore();
  ctx.fillStyle = '#f3e7c9';
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MY ONE TRUE LOVE', 1075, 290);

  // floor
  const floor = ctx.createLinearGradient(0, FLOOR, 0, H + 200);
  floor.addColorStop(0, '#8a5a32');
  floor.addColorStop(1, '#5e3a1e');
  ctx.fillStyle = floor;
  ctx.fillRect(-400, FLOOR, W + 800, H);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  for (let y = FLOOR + 22; y < H + 200; y += 26) {
    ctx.beginPath();
    ctx.moveTo(-400, y);
    ctx.lineTo(W + 400, y);
    ctx.stroke();
  }
  // rug
  ctx.fillStyle = '#9e2b2b';
  ctx.beginPath();
  ctx.ellipse(300, FLOOR + 40, 230, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e2ab2f';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.ellipse(300, FLOOR + 40, 205, 24, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // food bowl, empty, naturally
  ctx.fillStyle = '#3a7bd5';
  ctx.beginPath();
  ctx.moveTo(90, FLOOR + 50);
  ctx.lineTo(150, FLOOR + 50);
  ctx.lineTo(140, FLOOR + 30);
  ctx.lineTo(100, FLOOR + 30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 11px system-ui';
  ctx.fillText('EMPTY', 120, FLOOR + 45);
}

function drawTree(): void {
  ctx.save();
  ctx.translate(TREE_X, FLOOR);
  ctx.rotate(tree.angle);
  // pot
  ctx.fillStyle = '#b8232f';
  ctx.beginPath();
  ctx.moveTo(-60, 0);
  ctx.lineTo(60, 0);
  ctx.lineTo(70, -45);
  ctx.lineTo(-70, -45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2ab2f';
  ctx.fillRect(-72, -52, 144, 10);
  ctx.fillStyle = '#5a3418';
  ctx.fillRect(-16, -80, 32, 32);
  // tiers, back to front
  for (let i = TIERS.length - 1; i >= 0; i--) {
    const t = TIERS[i]!;
    const g = ctx.createLinearGradient(-t.w, 0, t.w, 0);
    g.addColorStop(0, '#0f4a2c');
    g.addColorStop(0.5, '#1f7a45');
    g.addColorStop(1, '#0d3f25');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, t.top);
    const steps = 7;
    // scalloped bottom edge
    ctx.lineTo(t.w, t.bot);
    for (let k = steps; k >= 0; k--) {
      const x = -t.w + (2 * t.w * k) / steps;
      ctx.quadraticCurveTo(x + t.w / steps, t.bot + 16, x, t.bot);
    }
    ctx.closePath();
    ctx.fill();
  }
  // garland
  ctx.strokeStyle = '#e2ab2f';
  ctx.lineWidth = 4;
  for (const t of TIERS) {
    ctx.beginPath();
    ctx.moveTo(-t.w * 0.8, t.bot - 20);
    ctx.quadraticCurveTo(0, t.bot + 10, t.w * 0.8, t.bot - 40);
    ctx.stroke();
  }
  // twinkly lights
  const lights = ['#ff5a5a', '#ffd76a', '#7fd3f0', '#a6f07f', '#f28ab2'];
  let k = 0;
  for (const t of TIERS) {
    for (let i = 0; i < 6; i++) {
      const fx = (i + 0.5) / 6;
      const x = -t.w * 0.75 + fx * t.w * 1.5;
      const y = t.bot - 30 - Math.sin(fx * Math.PI) * 10 - (t.bot - t.top) * 0.25 * (i % 2);
      const on = Math.sin(elapsed * 3 + k * 1.7) > -0.3;
      ctx.fillStyle = on ? lights[k % lights.length]! : '#333';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = on ? 12 : 0;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      k++;
    }
  }
  ctx.shadowBlur = 0;
  ctx.restore();

  // presents under the tree (they do not tip over with it)
  const gifts: [number, number, number, string, string][] = [
    [TREE_X - 190, 70, 60, '#3a7bd5', '#ffd76a'],
    [TREE_X + 150, 90, 50, '#e2ab2f', '#b8232f'],
    [TREE_X + 230, 55, 75, '#4c9a2a', '#fff'],
  ];
  for (const [x, w, h, c, r] of gifts) {
    ctx.fillStyle = c;
    ctx.fillRect(x - w / 2, FLOOR - h, w, h);
    ctx.fillStyle = r;
    ctx.fillRect(x - 5, FLOOR - h, 10, h);
    ctx.fillRect(x - w / 2, FLOOR - h / 2 - 5, w, 10);
    ctx.beginPath();
    ctx.ellipse(x - 10, FLOOR - h - 6, 12, 7, -0.4, 0, Math.PI * 2);
    ctx.ellipse(x + 10, FLOOR - h - 6, 12, 7, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOrnament(o: Ornament): void {
  if (o.state === 'gone') return;
  if (o.state === 'hanging' && !o.topper) {
    const [ax, ay] = treeToWorld(o.lx, o.ly);
    ctx.strokeStyle = 'rgba(255,240,200,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(o.x, o.y - o.r);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.rot);
  const hovered = hover === o && o.state === 'hanging';
  if (o.topper) {
    // a halo of golden rays behind the topper lasagne
    ctx.save();
    ctx.rotate(elapsed * 0.4);
    ctx.fillStyle = 'rgba(255,215,106,0.35)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-8, -o.r * 1.8);
      ctx.lineTo(8, -o.r * 1.8);
      ctx.fill();
    }
    ctx.restore();
  }
  if (hovered) {
    ctx.shadowColor = '#fff6b0';
    ctx.shadowBlur = 24;
  }
  // glass bauble cap
  if (!o.topper) {
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(-7, -o.r - 6, 14, 9);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -o.r - 8, 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawFood(o.kind, o.r * (hovered ? 1.1 : 1));
  ctx.shadowBlur = 0;
  // glass shine
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(-o.r * 0.35, -o.r * 0.4, o.r * 0.18, o.r * 0.09, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function blob(x: number, y: number, r: number, c: string): void {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawFood(kind: Kind, r: number): void {
  const s = r / 30;
  ctx.save();
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  switch (kind) {
    case 'lasagne': {
      const layers = ['#f6e7b0', '#c8361d', '#f6e7b0', '#7a3b1e', '#f6e7b0', '#c8361d'];
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-30, -24, 60, 48, 6);
      ctx.clip();
      layers.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(-30, -24 + i * 8, 60, 8);
        if (c === '#f6e7b0') {
          // wavy pasta edge
          ctx.fillStyle = '#e8cf82';
          for (let x = -30; x < 30; x += 8) {
            ctx.beginPath();
            ctx.arc(x + 4, -24 + i * 8 + 8, 3, 0, Math.PI);
            ctx.fill();
          }
        }
      });
      // melted cheese top
      ctx.fillStyle = '#f3c94f';
      ctx.beginPath();
      ctx.moveTo(-30, -24);
      ctx.lineTo(30, -24);
      ctx.lineTo(30, -16);
      for (let x = 30; x > -30; x -= 10) ctx.quadraticCurveTo(x - 5, -6, x - 10, -16);
      ctx.fill();
      blob(-14, -19, 2.5, '#c76f1f');
      blob(8, -20, 2, '#c76f1f');
      blob(18, -17, 2.5, '#4c9a2a');
      ctx.restore();
      ctx.strokeStyle = 'rgba(80,20,10,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-30, -24, 60, 48, 6);
      ctx.stroke();
      break;
    }
    case 'spaghetti': {
      // bowl
      ctx.fillStyle = '#f4f1ea';
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.quadraticCurveTo(0, 40, 30, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a7bd5';
      ctx.fillRect(-26, 8, 52, 4);
      // noodle mound
      ctx.strokeStyle = '#f2d27a';
      ctx.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.moveTo(-26 + i * 2, 0);
        ctx.bezierCurveTo(-20 + i * 5, -26, 10 + i * 2, -18 - i, 26 - i * 3, 0);
        ctx.stroke();
      }
      // sauce
      ctx.fillStyle = '#c8361d';
      ctx.beginPath();
      ctx.ellipse(0, -14, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      blob(-8, -20, 7, '#7a3b1e');
      blob(8, -18, 7, '#6a3218');
      blob(0, -26, 6.5, '#7a3b1e');
      blob(-10, -22, 2, '#a8613c');
      blob(6, -21, 2, '#a8613c');
      // basil
      ctx.fillStyle = '#4c9a2a';
      ctx.beginPath();
      ctx.ellipse(4, -32, 5, 2.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // fork
      ctx.strokeStyle = '#cfd6dd';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(14, -10);
      ctx.lineTo(30, -34);
      ctx.stroke();
      break;
    }
    case 'meatball': {
      const g = ctx.createRadialGradient(-8, -8, 4, 0, 0, 28);
      g.addColorStop(0, '#a35a32');
      g.addColorStop(1, '#4f2410');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 14; i++) blob(Math.sin(i * 2.4) * 17, Math.cos(i * 3.7) * 15, 1.6, i % 3 ? '#3b1a0b' : '#4c9a2a');
      ctx.fillStyle = '#c8361d';
      ctx.beginPath();
      ctx.moveTo(-24, -6);
      ctx.quadraticCurveTo(0, -34, 24, -6);
      ctx.quadraticCurveTo(14, 2, 10, -4);
      ctx.quadraticCurveTo(2, 6, -4, -4);
      ctx.quadraticCurveTo(-14, 4, -24, -6);
      ctx.fill();
      blob(-2, -24, 3, '#f6e7b0');
      blob(8, -20, 2.5, '#f6e7b0');
      break;
    }
    case 'pizza': {
      ctx.fillStyle = '#d99a4e';
      ctx.beginPath();
      ctx.moveTo(-28, -22);
      ctx.quadraticCurveTo(0, -34, 28, -22);
      ctx.lineTo(0, 30);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f3c94f';
      ctx.beginPath();
      ctx.moveTo(-23, -16);
      ctx.quadraticCurveTo(0, -26, 23, -16);
      ctx.lineTo(0, 26);
      ctx.closePath();
      ctx.fill();
      blob(-8, -10, 5, '#c8361d');
      blob(9, -8, 5, '#c8361d');
      blob(0, 6, 4.5, '#c8361d');
      blob(4, -16, 1.8, '#4c9a2a');
      blob(-4, 0, 1.8, '#2b2b2b');
      // cheese drip
      ctx.fillStyle = '#f3c94f';
      ctx.beginPath();
      ctx.ellipse(-12, 4, 3, 7, 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'burger': {
      ctx.fillStyle = '#c98a3c';
      ctx.beginPath();
      ctx.ellipse(0, -10, 28, 18, 0, Math.PI, 0);
      ctx.fill();
      for (let i = 0; i < 6; i++) blob(-15 + i * 6, -18 - (i % 2) * 4, 1.4, '#fff3c4');
      ctx.fillStyle = '#4c9a2a';
      ctx.beginPath();
      ctx.moveTo(-30, -8);
      for (let x = -30; x <= 30; x += 6) ctx.lineTo(x, x % 12 ? -3 : -9);
      ctx.lineTo(30, -6);
      ctx.fill();
      ctx.fillStyle = '#f3c94f';
      ctx.beginPath();
      ctx.moveTo(-28, -4);
      ctx.lineTo(28, -4);
      ctx.lineTo(18, 6);
      ctx.lineTo(10, 1);
      ctx.lineTo(-20, 5);
      ctx.fill();
      ctx.fillStyle = '#5a2a13';
      ctx.beginPath();
      ctx.roundRect(-27, 0, 54, 11, 5);
      ctx.fill();
      ctx.fillStyle = '#c98a3c';
      ctx.beginPath();
      ctx.roundRect(-26, 11, 52, 12, 6);
      ctx.fill();
      break;
    }
    case 'donut': {
      ctx.fillStyle = '#c98a3c';
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.arc(0, 0, 9, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.fillStyle = '#f28ab2';
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 8) {
        const rr = 24 + Math.sin(a * 5) * 3;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.arc(0, 0, 11, Math.PI * 2, 0, true);
      ctx.fill('evenodd');
      const sprinkles = ['#7fd3f0', '#ffe066', '#fff', '#a6f07f'];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const rr = i % 2 ? 16 : 20;
        ctx.save();
        ctx.translate(Math.cos(a) * rr, Math.sin(a) * rr);
        ctx.rotate(a * 3);
        ctx.fillStyle = sprinkles[i % sprinkles.length]!;
        ctx.fillRect(-3, -1, 6, 2);
        ctx.restore();
      }
      break;
    }
    case 'icecream': {
      ctx.fillStyle = '#d9a35b';
      ctx.beginPath();
      ctx.moveTo(-16, -2);
      ctx.lineTo(16, -2);
      ctx.lineTo(0, 32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#b07a35';
      ctx.lineWidth = 1.5;
      for (let i = -12; i < 16; i += 7) {
        ctx.beginPath();
        ctx.moveTo(i, -2);
        ctx.lineTo(i + 10, 14);
        ctx.stroke();
      }
      blob(-8, -10, 11, '#f6e7b0');
      blob(8, -10, 11, '#f28ab2');
      blob(0, -22, 11, '#7a3b1e');
      blob(0, -34, 4, '#c8361d');
      break;
    }
    case 'taco': {
      ctx.fillStyle = '#4c9a2a';
      ctx.beginPath();
      ctx.ellipse(0, -4, 26, 12, 0, Math.PI, 0);
      ctx.fill();
      blob(-12, -10, 4, '#c8361d');
      blob(6, -12, 4, '#c8361d');
      blob(14, -8, 3, '#f3c94f');
      blob(-2, -8, 3, '#7a3b1e');
      ctx.fillStyle = '#f3c94f';
      ctx.beginPath();
      ctx.moveTo(-30, -4);
      ctx.quadraticCurveTo(0, 46, 30, -4);
      ctx.quadraticCurveTo(0, 22, -30, -4);
      ctx.fill();
      ctx.strokeStyle = '#d9a35b';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function drawCat(): void {
  const st = cat.state;
  ctx.save();
  ctx.translate(cat.x, cat.y);
  ctx.scale(cat.dir, 1);

  // floor shadow
  if (st !== 'jump' && st !== 'fall' && st !== 'hang' && st !== 'slide') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 80, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  let sx = 1;
  let sy = 1;
  let tilt = 0;
  let bob = 0;
  if (st === 'crouch') {
    sy = 0.82 + Math.sin(cat.t * 30) * 0.03;
    sx = 1.12;
  } else if (st === 'land') {
    const k = Math.sin((cat.t / 0.28) * Math.PI);
    sy = 1 - 0.3 * k;
    sx = 1 + 0.25 * k;
  } else if (st === 'jump') {
    const p = Math.min(cat.t / cat.jT, 1);
    tilt = -0.5 + p * 0.5;
    sx = 1.15;
    sy = 0.9;
  } else if (st === 'walk') {
    bob = Math.abs(Math.sin(cat.t * 12)) * 5;
  } else if (st === 'eat') {
    bob = Math.abs(Math.sin(cat.t * 14)) * 3;
  } else if (st === 'fall') {
    tilt = 0.25;
  } else if (st === 'slide') {
    tilt = 0.15;
  }
  ctx.translate(0, -bob);
  ctx.rotate(tilt);
  ctx.scale(sx, sy);

  const airborne = st === 'jump' || st === 'fall' || st === 'hang' || st === 'slide';
  const orange = '#f08a24';
  const dark = '#b95712';
  const light = '#ffd29a';

  // tail
  const swish = Math.sin(cat.tailT * (st === 'crouch' ? 14 : 2.5)) * (st === 'crouch' ? 0.6 : 0.35);
  ctx.strokeStyle = orange;
  ctx.lineCap = 'round';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(-55, -35);
  if (airborne) ctx.bezierCurveTo(-110, -40, -140, -70 + swish * 40, -160, -90);
  else ctx.bezierCurveTo(-110, -20, -120, -90 + swish * 60, -90 + swish * 40, -120);
  ctx.stroke();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 6;
  ctx.setLineDash([6, 12]);
  ctx.stroke();
  ctx.setLineDash([]);

  // back legs
  ctx.fillStyle = orange;
  if (airborne) {
    ctx.beginPath();
    ctx.ellipse(-60, -10, 30, 14, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(-40, -18, 30, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // body: the important part
  const bodyG = ctx.createRadialGradient(10, -80, 10, 0, -60, 90);
  bodyG.addColorStop(0, '#ffa24a');
  bodyG.addColorStop(1, '#e0741a');
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  if (airborne) ctx.ellipse(0, -BODY_H, 78, 50, 0, 0, Math.PI * 2);
  else ctx.ellipse(0, -62, 68, 64, 0, 0, Math.PI * 2);
  ctx.fill();
  // belly
  ctx.fillStyle = light;
  ctx.beginPath();
  if (airborne) ctx.ellipse(10, -52, 50, 24, 0, 0, Math.PI * 2);
  else ctx.ellipse(18, -50, 40, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  // stripes
  ctx.strokeStyle = dark;
  ctx.lineWidth = 7;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    const bx = -40 + i * 22;
    ctx.moveTo(bx, airborne ? -112 : -118 + i * 4);
    ctx.quadraticCurveTo(bx - 10, airborne ? -95 : -100, bx - 4, airborne ? -82 : -84);
    ctx.stroke();
  }

  // front paws
  ctx.fillStyle = orange;
  if (st === 'hang' || st === 'jump') {
    const reach = st === 'hang' ? -150 : -120;
    for (const dx of [40, 62]) {
      ctx.beginPath();
      ctx.ellipse(dx, (reach - 60) / 2 + 10, 12, 40, 0.3, 0, Math.PI * 2);
      ctx.fill();
      blob(dx + 12, reach + 30, 13, light);
    }
  } else if (st === 'fall' && cat.held) {
    blob(40, -112, 13, light);
    blob(62, -108, 13, light);
  } else {
    blob(20, -6, 15, light);
    blob(52, -6, 15, light);
    ctx.strokeStyle = 'rgba(120,60,10,0.5)';
    ctx.lineWidth = 1.5;
    for (const px of [20, 52]) {
      for (const k of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(px + k, -2);
        ctx.lineTo(px + k, 6);
        ctx.stroke();
      }
    }
  }

  // head
  const hx = airborne ? 62 : 34;
  const hy = airborne ? -100 : -128;
  ctx.save();
  ctx.translate(hx, hy);
  if (st === 'eat') ctx.rotate(Math.sin(cat.t * 14) * 0.08 + 0.15);
  // ears
  ctx.fillStyle = orange;
  for (const ex of [-30, 22]) {
    ctx.beginPath();
    ctx.moveTo(ex - 14, -26);
    ctx.lineTo(ex + 2, -58);
    ctx.lineTo(ex + 18, -24);
    ctx.fill();
    ctx.fillStyle = '#f7a8b0';
    ctx.beginPath();
    ctx.moveTo(ex - 6, -28);
    ctx.lineTo(ex + 2, -48);
    ctx.lineTo(ex + 10, -27);
    ctx.fill();
    ctx.fillStyle = orange;
  }
  // big round face with fluffy cheeks
  ctx.fillStyle = orange;
  ctx.beginPath();
  ctx.ellipse(0, 0, 54, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-50, 10);
  ctx.lineTo(-66, 18);
  ctx.lineTo(-48, 22);
  ctx.lineTo(-62, 30);
  ctx.lineTo(-36, 32);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(50, 10);
  ctx.lineTo(66, 18);
  ctx.lineTo(48, 22);
  ctx.lineTo(62, 30);
  ctx.lineTo(36, 32);
  ctx.fill();
  // forehead stripes
  ctx.strokeStyle = dark;
  ctx.lineWidth = 5;
  for (const dx of [-12, 0, 12]) {
    ctx.beginPath();
    ctx.moveTo(dx, -40);
    ctx.lineTo(dx * 0.8, -26);
    ctx.stroke();
  }
  // muzzle
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(-10, 16, 18, 14, 0, 0, Math.PI * 2);
  ctx.ellipse(10, 16, 18, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  // eyes
  const dizzy = st === 'dizzy';
  const wide = st === 'jump' || st === 'crouch' || st === 'hang' || st === 'fall';
  const lid = cat.blink <= 0 ? 1 : wide ? 0 : st === 'eat' ? 0.75 : 0.5;
  for (const ex of [-18, 18]) {
    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.ellipse(ex, -10, 13, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    if (dizzy) {
      ctx.strokeStyle = '#2b2b2b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 4; a += 0.3) {
        const rr = a * 1.6;
        const ang = a + cat.t * 8;
        ctx.lineTo(ex + Math.cos(ang) * rr * 0.5, -10 + Math.sin(ang) * rr * 0.5);
      }
      ctx.stroke();
    } else {
      // pupils point at the target, or at the mouse
      let lx = 3;
      let ly = 0;
      const tgt = cat.target ?? null;
      if (tgt && tgt.state === 'hanging') {
        const dx = (tgt.x - cat.x) * cat.dir;
        const dy = tgt.y - (cat.y + hy);
        const d = Math.hypot(dx, dy) || 1;
        lx = (dx / d) * 5;
        ly = (dy / d) * 6;
      }
      blob(ex + lx, -8 + ly, wide ? 8 : 6, '#2b2b2b');
      blob(ex + lx + 2, -11 + ly, 2, '#fff');
    }
    // heavy lazy eyelids
    if (lid > 0 && !dizzy) {
      const edge = -25 + 30 * lid;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, -10, 14, 16, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = orange;
      ctx.fillRect(ex - 16, -28, 32, edge + 28);
      ctx.restore();
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ex - 13, edge);
      ctx.quadraticCurveTo(ex, edge + 3, ex + 13, edge);
      ctx.stroke();
    }
  }
  // nose and mouth
  ctx.fillStyle = '#e8657a';
  ctx.beginPath();
  ctx.moveTo(-6, 6);
  ctx.lineTo(6, 6);
  ctx.lineTo(0, 12);
  ctx.fill();
  ctx.strokeStyle = '#5a2a13';
  ctx.lineWidth = 2;
  if (st === 'eat' || st === 'jump') {
    const open = st === 'eat' ? 6 + Math.abs(Math.sin(cat.t * 14)) * 8 : 10;
    ctx.fillStyle = '#7a1f2b';
    ctx.beginPath();
    ctx.ellipse(0, 22, 10, open, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-7, 22 - open, 3, 4);
    ctx.fillRect(4, 22 - open, 3, 4);
  } else {
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.quadraticCurveTo(-6, 20, -12, 16);
    ctx.moveTo(0, 12);
    ctx.quadraticCurveTo(6, 20, 12, 16);
    ctx.stroke();
  }
  // whiskers
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  for (const side of [-1, 1]) {
    for (const k of [-4, 2, 8]) {
      ctx.beginPath();
      ctx.moveTo(side * 22, 14 + k * 0.5);
      ctx.lineTo(side * 62, 8 + k * 1.5);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.restore();

  if (st === 'dizzy') {
    for (let i = 0; i < 3; i++) {
      const a = cat.t * 5 + (i * Math.PI * 2) / 3;
      drawStar(cat.x + cat.dir * 34 + Math.cos(a) * 46, cat.y - 190 + Math.sin(a) * 10, 9, '#ffd76a', a);
    }
  }
}

function drawStar(x: number, y: number, r: number, c: string, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = c;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.fill();
  ctx.restore();
}

function drawParticles(): void {
  for (const p of particles) {
    const a = Math.min(1, p.life / (p.max * 0.4));
    ctx.globalAlpha = a;
    if (p.kind === 'text') {
      ctx.font = `900 ${p.size}px "Arial Black", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#2a1018';
      ctx.strokeText(p.text ?? '', p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text ?? '', p.x, p.y);
    } else if (p.kind === 'star') {
      drawStar(p.x, p.y, p.size, p.color, p.rot);
    } else if (p.kind === 'shard') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.6, p.size * 0.5);
      ctx.lineTo(-p.size * 0.5, p.size * 0.3);
      ctx.fill();
      ctx.restore();
    } else {
      blob(p.x, p.y, p.size, p.color);
    }
  }
  ctx.globalAlpha = 1;
}

function drawBubble(): void {
  if (cat.bubbleT <= 0 || !cat.bubble) return;
  const a = Math.min(1, cat.bubbleT * 3);
  ctx.globalAlpha = a;
  ctx.font = '700 22px "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif';
  const maxW = 300;
  const words = cat.bubble.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  lines.push(line);
  const lw = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const bw = lw + 36;
  const bh = lines.length * 28 + 22;
  const headY = cat.state === 'idle' || cat.state === 'eat' || cat.state === 'dizzy' || cat.state === 'walk' ? cat.y - 200 : cat.y - 180;
  const viewL = Math.max(0, -offX / scale);
  const viewR = Math.min(W, (window.innerWidth - offX) / scale);
  const bx = clamp(cat.x - bw / 2 + cat.dir * 40, viewL + 10, viewR - bw - 10);
  let by = headY - bh - 30;
  if (by < 10) by = 10;
  ctx.fillStyle = '#fffdf2';
  ctx.strokeStyle = '#2a1018';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 16);
  ctx.fill();
  ctx.stroke();
  const tx = clamp(cat.x + cat.dir * 30, bx + 20, bx + bw - 20);
  ctx.beginPath();
  ctx.moveTo(tx - 12, by + bh - 2);
  ctx.lineTo(tx, by + bh + 22);
  ctx.lineTo(tx + 12, by + bh - 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(tx - 12, by + bh);
  ctx.lineTo(tx, by + bh + 22);
  ctx.lineTo(tx + 12, by + bh);
  ctx.stroke();
  ctx.fillStyle = '#2a1018';
  ctx.textAlign = 'center';
  lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, by + 34 + i * 28));
  ctx.globalAlpha = 1;
}

function render(): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#2a1018';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
  drawRoom();
  drawTree();
  for (const o of ornaments) if (o.state === 'hanging') drawOrnament(o);
  drawCat();
  for (const o of ornaments) if (o.state === 'held' || o.state === 'falling') drawOrnament(o);
  drawParticles();
  drawBubble();
}

// ---------- input ----------
let hover: Ornament | null = null;
function toWorld(e: PointerEvent): [number, number] {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left - offX) / scale, (e.clientY - r.top - offY) / scale];
}
function ornamentAt(x: number, y: number): Ornament | null {
  let best: Ornament | null = null;
  let bd = Infinity;
  for (const o of ornaments) {
    if (o.state !== 'hanging') continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < o.r + 18 && d < bd) {
      best = o;
      bd = d;
    }
  }
  return best;
}
function onCat(x: number, y: number): boolean {
  return Math.abs(x - cat.x) < 90 && y > cat.y - 190 && y < cat.y + 10;
}
canvas.addEventListener('pointermove', (e) => {
  const [x, y] = toWorld(e);
  hover = ornamentAt(x, y);
  canvas.style.cursor = hover || onCat(x, y) ? 'pointer' : 'default';
});
canvas.addEventListener('pointerdown', (e) => {
  const [x, y] = toWorld(e);
  const o = ornamentAt(x, y);
  if (o) {
    goFor(o);
    if (cat.state === 'walk' && Math.random() < 0.5) say(`${FOOD_NAMES[o.kind]}? Say no more.`, 1.6);
    return;
  }
  if (onCat(x, y) && (cat.state === 'idle' || cat.state === 'dizzy')) {
    say(pick(LINES.pet));
    sfx.purr();
    floatText(cat.x, cat.y - 220, '♥', '#ff8fb1');
    cat.idleFor = 0;
  }
});
btnRedecorate.addEventListener('click', () => {
  decorate();
  cat.state = 'idle';
  cat.held = null;
  cat.target = null;
  cat.x = 260;
  cat.y = FLOOR;
  cat.idleFor = 0;
  say('Oh good. Refills.');
});
btnMute.addEventListener('click', () => {
  muted = !muted;
  btnMute.textContent = muted ? 'Sound: off' : 'Sound: on';
  btnMute.setAttribute('aria-pressed', String(muted));
});

// ---------- loop ----------
decorate();
say('Is that... lasagne? On a tree?', 3.5);
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 1 / 20);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// for tests: ?shot=1 freezes a lively moment for the preview picture
(window as unknown as { feline: unknown }).feline = { cat, ornaments, tree, goFor, update, render };
