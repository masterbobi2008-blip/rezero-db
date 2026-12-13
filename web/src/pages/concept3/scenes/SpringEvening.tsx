import {
  Broad,
  Canvas,
  Cloud,
  Fall,
  Grass,
  Linear,
  Radial,
  ridge,
  rng,
  motion,
  Soft,
  Stars,
} from "./kit";

const leafy = ["#2d4a28", "#3e5f33", "#5a8044"] as const;
const leafyLit = ["#33542c", "#4c7339", "#6b9650"] as const;

/**
 * Spring evening: rain clearing over the fields. Heavy purple cloud breaks up
 * over a pink and gold sunset, a faint rainbow arcs on the left, rapeseed
 * fields glow yellow, and a track lined with trees runs toward the light, its
 * puddles holding the sky. Motion: drops falling from the leaves and glinting,
 * the sun's glow breathing, puddle glints.
 */
export default function SpringEvening() {
  const r = rng(23);
  // Trees on both sides of the track, in perspective toward (890, 500).
  const left = [
    { x: 860, y: 520, h: 56 },
    { x: 830, y: 548, h: 84 },
    { x: 780, y: 590, h: 126 },
    { x: 710, y: 655, h: 170 },
    { x: 590, y: 760, h: 240 },
    { x: 380, y: 930, h: 340 },
  ];
  const right = left.map((t, i) => ({ x: 1780 - t.x, y: t.y + (i % 2) * 6, h: t.h - 10 }));
  return (
    <Canvas>
      <defs>
        <Linear
          id="spre-sky"
          list={[
            [0, "#2a3068"],
            [0.6, "#5a4686"],
            [0.82, "#e9a08a"],
            [1, "#f8d680"],
          ]}
        />
        <Linear
          id="spre-field"
          list={[
            [0, "#e8c733"],
            [1, "#c9a21c"],
          ]}
        />
        <Linear
          id="spre-track"
          list={[
            [0, "#a07a58"],
            [1, "#6b5038"],
          ]}
        />
        <Radial
          id="spre-sun"
          list={[
            [0, "#fff0b0", 1],
            [0.35, "#ffd27a", 0.6],
            [1, "#ffb878", 0],
          ]}
        />
        <Soft id="spre-cloud" color="#4b4374" o={0.95} />
        <Soft id="spre-haze" color="#ffd9a0" o={0.6} />
      </defs>

      <rect width="1600" height="700" fill="url(#spre-sky)" />
      <g fill="none" strokeWidth="10" opacity="0.2">
        <path d="M60 520A420 420 0 0 1 900 520" stroke="#e46a6a" />
        <path d="M74 520A406 406 0 0 1 886 520" stroke="#f3d65a" />
        <path d="M88 520A392 392 0 0 1 872 520" stroke="#6aa9e4" />
      </g>
      <g className="sc-pulse" style={motion({ dur: 9 })}>
        <circle cx="1010" cy="505" r="430" fill="url(#spre-sun)" />
      </g>
      <circle cx="1010" cy="505" r="46" fill="#ffe6a8" />

      {/* The clearing storm: dark, soft-edged cloud banks, sliding slowly. */}
      <g className="sc-drift" style={motion({ dur: 160, dx: 120 })}>
        <ellipse cx="330" cy="90" rx="480" ry="110" fill="url(#spre-cloud)" />
        <ellipse cx="1180" cy="60" rx="560" ry="120" fill="url(#spre-cloud)" />
      </g>
      <g className="sc-drift" style={motion({ dur: 200, dx: -100, del: -70 })}>
        <ellipse cx="760" cy="190" rx="420" ry="80" fill="url(#spre-cloud)" opacity="0.8" />
        <ellipse cx="1420" cy="250" rx="300" ry="60" fill="url(#spre-cloud)" opacity="0.7" />
      </g>
      <Cloud x={1250} y={420} s={80} fill="#f3b8a0" shade="#d98a90" o={0.8} />
      <Cloud x={760} y={520} s={90} fill="#c79bb8" shade="#8d78a8" o={0.7} />
      <Stars seed={3} count={14} y1={120} />

      <path d={ridge(6, 520, 12)} fill="#5a6a4a" />
      <ellipse cx="900" cy="530" rx="900" ry="40" fill="url(#spre-haze)" />

      {/* Rapeseed fields in perspective, with furrows running to the horizon. */}
      <path d="M-100 1100L-100 530L1700 526L1700 1100Z" fill="url(#spre-field)" />
      <path d="M-100 530L1700 526L1700 566L-100 576Z" fill="#7aa045" />
      <g stroke="#f6dc5c" strokeWidth="2" opacity="0.75">
        {[-700, -420, -200, 40, 280, 520, 1240, 1480, 1740, 2000, 2300, 2700].map((x) => (
          <path key={x} d={`M${String(x)} 1100L890 526`} />
        ))}
      </g>
      <g className="sc-pulse" style={motion({ dur: 8 })}>
        <ellipse cx="1000" cy="620" rx="700" ry="70" fill="#fff0a0" opacity="0.22" />
      </g>

      {/* The track, and the sky in its puddles. */}
      <path d="M520 1100L884 524L898 524L1160 1100Z" fill="url(#spre-track)" />
      {[
        { x: 880, y: 560, w: 12, c: "#f6d27a" },
        { x: 870, y: 610, w: 30, c: "#f2a98b" },
        { x: 960, y: 700, w: 80, c: "#f6d27a" },
        { x: 790, y: 790, w: 110, c: "#f2a98b" },
        { x: 960, y: 900, w: 150, c: "#b9a0c8" },
        { x: 740, y: 1000, w: 190, c: "#f6d27a" },
      ].map((p) => (
        <g key={p.y}>
          <ellipse cx={p.x} cy={p.y} rx={p.w} ry={Math.max(2, p.w / 6)} fill="#7a5a68" />
          <ellipse cx={p.x} cy={p.y} rx={p.w * 0.88} ry={Math.max(1.5, p.w / 8)} fill={p.c} />
        </g>
      ))}
      <Fall seed={2} count={9} x0={700} x1={1080} y0={600} y1={380} dx={0} dy={0} dur={4} o={0.9}>
        {(i) => (
          <circle
            r={2 + (i % 2)}
            fill="#fff4cc"
            className="sc-twinkle"
            style={motion({ dur: 2.4 + (i % 3), del: -i })}
          />
        )}
      </Fall>

      {/* Trees line both sides, small at the light and large at the front. */}
      {[...left, ...right]
        .sort((a, b) => a.y - b.y)
        .map((t, i) => (
          <Broad
            key={`${String(t.x)}-${String(t.y)}`}
            x={t.x}
            y={t.y}
            h={t.h}
            seed={10 + i}
            leaf={i % 2 === 0 ? leafy : leafyLit}
            trunk="#33261c"
          />
        ))}

      <Grass seed={5} count={120} x0={-20} x1={1620} y0={880} y1={1010} len={110} color="#a89a2c" />

      {/* Drops falling from the leaves, glinting as they go. */}
      <g fill="#fff1c9">
        <Fall
          seed={14}
          count={36}
          x0={100}
          x1={1500}
          y0={420}
          y1={380}
          dx={0}
          dy={190}
          dur={3.2}
          o={0.95}
        >
          {(i) => <ellipse rx="1.7" ry={3 + (i % 3)} />}
        </Fall>
      </g>
      {Array.from({ length: 6 }, (_, i) => (
        <circle
          key={i}
          cx={300 + r(1000)}
          cy={540 + r(40)}
          r="1.6"
          fill="#ffffff"
          className="sc-twinkle"
          style={motion({ dur: 2 + (i % 3), del: -i })}
        />
      ))}
    </Canvas>
  );
}
