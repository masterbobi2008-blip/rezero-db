import {
  Broad,
  Canvas,
  Cloud,
  Fall,
  Linear,
  Radial,
  ridge,
  rng,
  motion,
  Slender,
  Spruce,
} from "./kit";

const redLeaf = ["#8f2d22", "#b8402f", "#dd6a45"] as const;
const orangeLeaf = ["#b4561f", "#d9772e", "#f0a45a"] as const;
const goldLeaf = ["#c98a1c", "#e5b02f", "#f8dc6a"] as const;

type Kind = "birch" | "maple" | "beech" | "pine";
const order: readonly Kind[] = [
  "pine",
  "beech",
  "maple",
  "birch",
  "pine",
  "maple",
  "beech",
  "birch",
];

function Tree({
  kind,
  x,
  y,
  h,
  seed,
}: {
  kind: Kind;
  x: number;
  y: number;
  h: number;
  seed: number;
}) {
  switch (kind) {
    case "birch":
      return <Slender x={x} y={y} h={h} seed={seed} leaf={goldLeaf} marks />;
    case "maple":
      return <Broad x={x} y={y} h={h} seed={seed} leaf={redLeaf} trunk="#5a3b22" frill />;
    case "beech":
      return <Broad x={x} y={y} h={h} seed={seed} leaf={orangeLeaf} trunk="#6b5040" wide={125} />;
    case "pine":
      return <Spruce x={x} y={y} h={h + 20} fill="#2a4a36" lit="#3d6648" />;
  }
}

/**
 * Autumn day: a mountain lake in full colour. Layers of hazy hills, two rows of
 * trees on the far shore, each kind with its own shape (gold birches, red
 * maples, orange beeches, dark pines), mirrored in a still lake, and a big
 * red maple in front. Motion: ripples breaking the reflection, leaves
 * floating on the water, clouds drifting.
 */
export default function AutumnDay() {
  const r = rng(35);
  return (
    <Canvas>
      <defs>
        <Linear
          id="autd-sky"
          list={[
            [0, "#4d94cf"],
            [0.6, "#9cc9e8"],
            [1, "#d6e9f4"],
          ]}
        />
        <Linear
          id="autd-lake"
          list={[
            [0, "#4a7e98"],
            [1, "#1f4660"],
          ]}
        />
        <Radial
          id="autd-sun"
          list={[
            [0, "#ffffff", 0.7],
            [1, "#ffffff", 0],
          ]}
        />
        <g id="autd-shore">
          {Array.from({ length: 16 }, (_, i) => (
            <Tree
              key={`b${String(i)}`}
              kind={order[(i + 3) % order.length] ?? "pine"}
              x={10 + i * 104 + r(30)}
              y={580}
              h={96 + r(40)}
              seed={i + 1}
            />
          ))}
          <rect x="-100" y="578" width="1800" height="14" fill="#6e6a3a" />
          {Array.from({ length: 13 }, (_, i) => (
            <Tree
              key={`f${String(i)}`}
              kind={order[i % order.length] ?? "pine"}
              x={60 + i * 128 + r(40)}
              y={606}
              h={140 + r(60)}
              seed={i + 40}
            />
          ))}
          <rect x="-100" y="604" width="1800" height="16" fill="#8a6a30" />
        </g>
      </defs>

      <rect width="1600" height="600" fill="url(#autd-sky)" />
      <circle cx="1200" cy="200" r="300" fill="url(#autd-sun)" />
      <g className="sc-drift" style={motion({ dur: 150, dx: 140 })}>
        <Cloud x={330} y={200} s={110} o={0.9} />
        <Cloud x={980} y={150} s={80} o={0.8} />
      </g>

      {/* Hazy hills, farther and bluer. */}
      <path d={ridge(21, 420, 36)} fill="#a6bccb" />
      <path d={ridge(22, 470, 30)} fill="#8fa8b0" />
      <path d={ridge(23, 520, 24)} fill="#b29a68" />
      <ellipse cx="800" cy="530" rx="900" ry="50" fill="#ffffff" opacity="0.22" />

      <use href="#autd-shore" />

      {/* The still lake, with the shore mirrored in it. */}
      <rect y="620" width="1600" height="400" fill="url(#autd-lake)" />
      <use href="#autd-shore" transform="translate(0 1240) scale(1 -1)" opacity="0.5" />
      <rect y="620" width="1600" height="400" fill="#2e5f7a" opacity="0.28" />
      <g fill="none" stroke="#cfe6f2" strokeWidth="3" strokeLinecap="round">
        {[
          [300, 690, 170],
          [720, 730, 230],
          [1080, 700, 160],
          [520, 790, 220],
          [980, 830, 260],
        ].map(([x, y, w], i) => (
          <ellipse
            key={`${String(x)}-${String(y)}`}
            cx={x}
            cy={y}
            rx={w}
            ry="7"
            className="sc-ripple"
            style={motion({ dur: 9 + i, del: -i * 2.3, o: 0.6 })}
          />
        ))}
      </g>
      <g className="sc-drift" style={motion({ dur: 40, dx: 60, dy: 10 })}>
        <ellipse cx="560" cy="760" rx="8" ry="4" fill="#d9772e" />
        <ellipse cx="860" cy="710" rx="7" ry="3.5" fill="#e5b02f" />
        <ellipse cx="1050" cy="800" rx="8" ry="4" fill="#b8402f" />
      </g>

      {/* The near shore, and the big red maple. */}
      <path
        d="M900 1100C960 940 1120 906 1300 900C1440 896 1560 904 1700 890L1700 1100Z"
        fill="#6e5a30"
      />
      <path d="M-100 1100L-100 960C100 930 300 940 420 1000L520 1100Z" fill="#6e5a30" />
      <Broad x={1390} y={960} h={470} seed={9} leaf={redLeaf} trunk="#4e3320" frill />
      <Broad x={80} y={990} h={210} seed={10} leaf={orangeLeaf} trunk="#4e3320" wide={120} />
      <Fall
        seed={7}
        count={16}
        x0={900}
        x1={1600}
        y0={180}
        y1={500}
        dx={-120}
        dy={760}
        dur={16}
        rot={480}
        o={0.95}
      >
        {(i) => <ellipse rx={9} ry={5} fill={i % 2 === 0 ? "#b8402f" : "#e09a3e"} />}
      </Fall>
    </Canvas>
  );
}
