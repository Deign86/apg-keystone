// The picture under the sign-in (docs/adr/0086): the Tektite Towers in Ortigas Center, with the rest of the skyline far
// behind and trees along the road. Drawn from photographs, in two-point perspective: pale concrete with a grid of square
// windows, a strip of tall ones down one side, and glass corners that narrow down in steps, the shape of a keystone.
// Worked out rather than drawn by hand, so a window is a line of code to move. The colours are `.skyline`'s, in styles.css.

export interface SkylineLayer {
  /** What it is, which is its class in styles.css. */
  kind: string;
  /** The outline of every piece of that kind, as one SVG path. */
  d: string;
}

type Point = readonly [x: number, y: number];

export const SKYLINE = { width: 3200, height: 360 } as const;

const { width: W, height: H } = SKYLINE;

/** Where the ground is, and how high the far buildings and the trees stand from it. */
const GROUND = 338;
const FAR = 120;
const TREE = 20;

/** The camera: how far the turn, how near, how strong, and at what height the eye is. */
const TURN = (38 * Math.PI) / 180;
const DISTANCE = 9;
const ZOOM = 430;
const EYE = 0.35;
const HORIZON = 318;

/** A tower is 2 wide and 5.1 high, 14 windows across and 32 floors up. */
const BAYS = 14;
const FLOORS = 32;
const FLOOR = 5.1 / FLOORS;
const BAY = 2 / BAYS;

/** From the top down: the floors a stage spans, and how many windows its glass corner takes from each side. */
const STAGES = [
  { top: FLOORS, bottom: 25, cut: 4 },
  { top: 25, bottom: 21, cut: 3 },
  { top: 21, bottom: 16.5, cut: 2 },
  { top: 16.5, bottom: 0, cut: 0 },
] as const;

/** How many windows in a hundred start a lit row. */
const LIT = 0.055;

/** The same picture every time: a fixed run of numbers in place of chance. */
function numbers(seed: number) {
  let n = seed;

  return () => {
    n = (n * 16807) % 2147483647;

    return n / 2147483647;
  };
}

/** Gathers outlines by kind, in the order the kinds were first drawn, until `flush` puts them on the picture. */
function pen() {
  const layers: SkylineLayer[] = [];
  let open = new Map<string, string>();

  return {
    layers,
    draw(kind: string, ...points: Point[]) {
      open.set(kind, `${open.get(kind) ?? ''}M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`);
    },
    flush() {
      for (const [kind, d] of open) layers.push({ kind, d });
      open = new Map();
    },
  };
}

type Pen = ReturnType<typeof pen>;

/** One tower, `side` of the middle and `back` from the nearer one; `tone` is `near` or `away`, its concrete's shade. */
function tower({ draw, flush }: Pen, next: () => number, side: number, back: number, tone: string) {
  const at = (x: number, h: number, z: number): Point => {
    const depth = DISTANCE + back - Math.sin(TURN) * x - Math.cos(TURN) * z;

    return [W / 2 + (ZOOM * (side + Math.cos(TURN) * x - Math.sin(TURN) * z)) / depth, HORIZON - (ZOOM * (h - EYE)) / depth];
  };

  // The two walls that are seen. `u` runs along a wall from -1 to 1; `out` is how far it stands from the middle.
  const walls = {
    left: (u: number, h: number, out = 1) => at(u, h, out),
    right: (u: number, h: number, out = 1) => at(out, h, -u),
  };

  const wall = (from: number, to: number, bottom: number, top: number, out?: number) => {
    for (const s of ['left', 'right'] as const) {
      const p = walls[s];
      draw(`wall-${s}-${tone}`, p(from, top, out), p(to, top, out), p(to, bottom, out), p(from, bottom, out));
    }
  };

  /** A corner cut off in glass, between two points of the plan. One seen edge-on or from behind is left out. */
  const glass = (from: Point, to: Point, stage: number) => {
    const { top, bottom, cut } = STAGES[stage]!;
    const p = (m: number, h: number) => at(from[0] + (to[0] - from[0]) * m, h, from[1] + (to[1] - from[1]) * m);
    const [low, high] = [bottom * FLOOR, (stage ? top : top - 0.7) * FLOOR];

    if (p(1, low)[0] - p(0, low)[0] < 3) return;
    draw('glass', p(0, high), p(1, high), p(1, low), p(0, low));
    const panes = cut * 2;

    for (let floor = bottom; floor < top - (stage ? 0 : 1); floor += 1) {
      for (let m = 0; m < panes; m += 1) {
        const [x0, x1, y0, y1] = [(m + 0.09) / panes, (m + 0.91) / panes, (floor + 0.1) * FLOOR, (floor + 0.9) * FLOOR];
        const plain = next() < 0.2 ? 'pane-bright' : 'pane';
        draw(next() < LIT / 2 ? 'lit' : plain, p(x0, y1), p(x1, y1), p(x1, y0), p(x0, y0));
      }
    }
  };

  /** The lamps on the ledge below a stage, washing up its glass. */
  const lamps = (edge: number, ledge: number, h: number, out: number) => {
    const [middle, half] = [(edge + ledge) / 2, (ledge - edge) / 2];

    for (const [kind, floors, wide] of [['glow', 3.6, 0.95], ['glow-near', 1.7, 0.7], ['lamp', 0.45, 0.5]] as const) {
      for (const [p, way] of [[walls.left, 1], [walls.right, -1]] as const) {
        const q = (across: number, up: number) => p((middle + half * across) * way, h + up * FLOOR, out);
        draw(kind, q(-wide, 0), q(-wide * 0.55, floors), q(wide * 0.55, floors), q(wide, 0));
      }
    }
  };

  const windows = (side_: 'left' | 'right', stage: number) => {
    const { top, bottom, cut } = STAGES[stage]!;
    const p = walls[side_];
    const base = stage === STAGES.length - 1;

    for (let floor = base ? 3 : Math.ceil(bottom); floor < Math.floor(top - (stage ? 0 : 1)); floor += 1) {
      let run = 0;

      const hole = (kind: string, u: number, wide: number, inset: number, y0: number, y1: number) => {
        const [a, b, lo, hi] = [u + inset, u + wide - inset, (floor + y0) * FLOOR, (floor + y1) * FLOOR];
        draw(kind, p(a, hi), p(b, hi), p(b, lo), p(a, lo));
      };

      for (let m: number = cut; m < BAYS - cut; m += 1) {
        const u = -1 + m * BAY;

        // The strip of tall windows down the left wall, two bays wide.
        if (side_ === 'left' && (m === 6 || m === 7)) {
          if (m === 6 && floor % 3 !== 2) hole('window', u, BAY * 2, BAY * 0.12, 0, 1.02);
          continue;
        }

        if (!run && next() < LIT) run = 1 + Math.floor(next() * 3.4);
        const kind = next() < 0.35 ? 'lit-bright' : 'lit';
        const small = base && (m < 2 || m > BAYS - 3);

        hole(run ? kind : 'window', u, BAY, BAY * (small ? 0.27 : 0.19), small ? 0.3 : 0.2, small ? 0.74 : 0.8);
        run = Math.max(0, run - 1);
      }
    }
  };

  STAGES.forEach(({ top, bottom, cut }, stage) => {
    const [low, high] = [bottom * FLOOR, (stage ? top : top + 0.5) * FLOOR];
    const edge = 1 - cut * BAY;
    const inner = 0.965;

    if (cut) {
      glass([inner, -edge], [edge, -inner], stage);
      glass([-inner, edge], [-edge, inner], stage);
      glass([edge, inner], [inner, edge], stage);
      flush();
      // How thick the concrete is beside the glass.
      draw(`edge-${tone}`, at(edge, high, 1), at(edge, high, inner), at(edge, low, inner), at(edge, low, 1));
      draw(`edge-${tone}`, at(1, high, edge), at(inner, high, edge), at(inner, low, edge), at(1, low, edge));
      lamps(edge, Math.min(1 - STAGES[stage + 1]!.cut * BAY, edge + BAY * 2), low, inner);
      flush();
    }

    wall(-edge, edge, low, high);
    windows('left', stage);
    windows('right', stage);
    flush();
  });

  // The foot of the tower, three steps wider.
  for (const [floors, out] of [[3, 1.04], [2, 1.09], [1.1, 1.14]] as const) {
    wall(-out, out, 0, floors * FLOOR, out);
    const [lo, hi, end] = [(floors - 0.75) * FLOOR, (floors - 0.35) * FLOOR, out - 0.04];

    for (const p of [walls.left, walls.right]) draw('window', p(-end, hi, out), p(end, hi, out), p(end, lo, out), p(-end, lo, out));
    flush();
  }
}

/** A row of far-off buildings from one side to the other: flat roofs, stepped ones and pitched ones. */
function buildings({ draw, flush }: Pen, next: () => number, kind: string, [low, high]: Point, [narrow, wide]: Point) {
  for (let x = -20; x < W + 20;) {
    const w = narrow + next() * (wide - narrow);
    const top = GROUND - low - next() * (high - low);
    const roof = next();
    const pitched: Point[] = [[x, top], [x + w / 2, top - w * 0.42], [x + w, top]];
    const stepped: Point[] = [[x, top], [x + w * 0.2, top], [x + w * 0.2, top - 14], [x + w * 0.8, top - 14], [x + w * 0.8, top], [x + w, top]];
    const flat: Point[] = [[x, top], [x + w, top]];
    const other = roof < 0.5 ? stepped : flat;

    draw(kind, [x, H], ...(roof < 0.08 ? pitched : other), [x + w, H]);
    x += w + 4 + next() * 16;
  }

  flush();
}

/** Drawn the way round the ground under the trees is, so where the two overlap stays filled. */
const circle = (x: number, y: number, r: number) =>
  `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 1 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 1 ${(-2 * r).toFixed(1)} 0Z`;

/** The trees along the road: round crowns, with everything under them filled. */
function trees(next: () => number, kind: string, y: number, size: number, apart: number): SkylineLayer {
  let d = `M0 ${(y - size * 0.6).toFixed(1)}H${W}V${H}H0Z`;

  for (let x = -size; x < W + size;) {
    const r = size * (0.7 + next() * 0.55);

    for (const [dx, dy, k] of [[0, 0, 1], [-0.8, 0.32, 0.72], [0.82, 0.28, 0.76], [0.3, -0.42, 0.66]] as const) d += circle(x + dx * r, y + dy * r, r * k);
    x += r * apart;
  }

  return { kind, d };
}

/** The whole picture, from the back to the front. */
export function skyline(): SkylineLayer[] {
  const next = numbers(9);
  const p = pen();

  buildings(p, next, 'far', [FAR * 0.5, FAR * 1.25], [46, 92]);
  buildings(p, next, 'nearer', [FAR * 0.2, FAR * 0.62], [54, 110]);
  tower(p, next, 1.75, 1.7, 'away');
  tower(p, next, -1.35, 0, 'near');

  return [...p.layers, trees(next, 'trees', GROUND, TREE, 1.6), trees(next, 'trees-near', GROUND + TREE * 0.95, TREE * 0.85, 1.5)];
}
