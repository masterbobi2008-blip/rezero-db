import { Canvas, Fall, Linear, Radial, ridge, rng, motion, Soft, Spruce, Stars } from "./kit";

// Deer tracks: pairs of prints across the clearing, from the near left up to the trees.
const prints: readonly (readonly [number, number])[] = [
  [330, 900],
  [400, 872],
  [470, 846],
  [545, 820],
  [615, 794],
  [690, 770],
  [760, 748],
  [830, 728],
  [895, 710],
  [955, 694],
  [1010, 680],
  [1060, 668],
];

/**
 * Winter morning: first snow on the pines. A quiet spruce forest after a night
 * of snow, a pink and blue dawn behind it, deer tracks crossing the clearing
 * and pines on both sides. Motion: light snow drifting down, sparkles on the
 * fresh snow.
 */
export default function WinterMorning() {
  const r = rng(27);
  return (
    <Canvas>
      <defs>
        <Linear
          id="winm-sky"
          list={[
            [0, "#aebfe2"],
            [0.5, "#d9d4ea"],
            [0.85, "#f5dde2"],
            [1, "#fbe6dc"],
          ]}
        />
        <Linear
          id="winm-snow"
          list={[
            [0, "#f6f9fc"],
            [1, "#d3deeb"],
          ]}
        />
        <Radial
          id="winm-sun"
          list={[
            [0, "#fff0e4", 0.95],
            [0.4, "#fbd9d0", 0.5],
            [1, "#fbd9d0", 0],
          ]}
        />
        <Soft id="winm-haze" color="#fbeaf0" o={0.8} />
      </defs>

      <rect width="1600" height="720" fill="url(#winm-sky)" />
      <Stars seed={4} count={16} y1={160} fill="#ffffff" big={2} />
      <circle cx="820" cy="500" r="420" fill="url(#winm-sun)" />
      <path d={ridge(3, 540, 20)} fill="#cdd7ea" />

      {/* Far pines, pale blue in the haze. */}
      <g>
        {Array.from({ length: 24 }, (_, i) => (
          <Spruce
            key={i}
            x={30 + i * 68 + r(30)}
            y={590 + r(16)}
            h={90 + r(60)}
            fill="#b6c4d8"
            lit="#cfd9e8"
            snow="#f4f7fb"
            tiers={5}
          />
        ))}
      </g>
      <ellipse cx="800" cy="600" rx="900" ry="44" fill="url(#winm-haze)" />

      {/* The snow, and the clearing. */}
      <path d={ridge(9, 640, 12)} fill="url(#winm-snow)" />
      <path
        d="M-100 1100L-100 790C300 750 700 722 1100 706C1380 695 1560 700 1700 696L1700 1100Z"
        fill="#f7fafd"
      />
      <g fill="#a9bcd6" opacity="0.55">
        <ellipse cx="460" cy="800" rx="260" ry="20" />
        <ellipse cx="1150" cy="780" rx="300" ry="18" />
        <ellipse cx="700" cy="920" rx="380" ry="26" />
        <ellipse cx="1300" cy="940" rx="320" ry="24" />
      </g>

      {/* Mid pines on both sides of the clearing, heavy with snow. */}
      {[
        [240, 700, 260],
        [380, 690, 220],
        [520, 676, 190],
        [660, 668, 150],
        [1010, 664, 140],
        [1130, 676, 190],
        [1260, 690, 230],
        [1400, 704, 270],
      ].map(([x, y, h], i) => (
        <Spruce
          key={`${String(x)}-${String(y)}`}
          x={x ?? 0}
          y={y ?? 0}
          h={h ?? 100}
          fill={i % 2 === 0 ? "#7e93a8" : "#8aa0b6"}
          lit="#a3b6c9"
          snow="#f4f8fb"
        />
      ))}

      {/* Deer tracks across the clearing, each a pair of prints. */}
      <g fill="#9aaec6">
        {prints.map(([x, y], i) => (
          <g
            key={x}
            transform={`translate(${String(x)} ${String(y)}) scale(${String(1 - i * 0.045)})`}
          >
            <ellipse cx="0" cy="0" rx="8" ry="4.5" />
            <ellipse cx="22" cy="-8" rx="8" ry="4.5" />
          </g>
        ))}
      </g>

      {/* Near pines at the edges, with the dawn on their snow. */}
      <Spruce x={40} y={980} h={400} fill="#4b6070" lit="#6a8196" snow="#f2f6fa" />
      <Spruce x={1520} y={1000} h={680} fill="#3f5262" lit="#5d7587" snow="#f2f6fa" />
      <Spruce x={1380} y={940} h={440} fill="#4b6070" lit="#6a8196" snow="#f2f6fa" />

      <g fill="#ffffff">
        {Array.from({ length: 26 }, (_, i) => (
          <circle
            key={i}
            cx={r(1600)}
            cy={760 + r(240)}
            r={1.6 + (i % 3) * 0.6}
            className="sc-twinkle"
            style={motion({ dur: 2.2 + (i % 5), del: -r(6) })}
          />
        ))}
      </g>
      <g fill="#ffffff">
        <Fall
          seed={5}
          count={64}
          x0={0}
          x1={1700}
          y0={-60}
          y1={300}
          dx={-110}
          dy={1100}
          dur={15}
          o={0.9}
        >
          {(i) => <circle r={1.4 + (i % 4) * 0.5} />}
        </Fall>
      </g>
    </Canvas>
  );
}
