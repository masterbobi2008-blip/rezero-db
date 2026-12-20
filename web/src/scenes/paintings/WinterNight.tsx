import { Canvas, Linear, Radial, rng, motion, Soft, Spruce, Stars } from "./kit";

// The Big Dipper: bowl, then handle; and the North Star, up to the right.
const dipper: readonly (readonly [number, number])[] = [
  [1110, 250],
  [1092, 328],
  [1004, 340],
  [996, 268],
  [918, 246],
  [840, 222],
  [768, 180],
];

/**
 * Winter night: under the northern stars. Deep night over a snowfield, a faint
 * Milky Way, a great many stars with the Big Dipper and a bright North Star,
 * spruces dark at the edges, and one cabin with a warm window. Motion: stars
 * twinkling, sparkles on the snow, the window flickering.
 */
export default function WinterNight() {
  const r = rng(99);
  return (
    <Canvas>
      <defs>
        <Linear
          id="winn-sky"
          list={[
            [0, "#030814"],
            [0.55, "#0b1530"],
            [1, "#1d3054"],
          ]}
        />
        <Linear
          id="winn-snow"
          list={[
            [0, "#5f7aa8"],
            [1, "#34507e"],
          ]}
        />
        <Soft id="winn-band" color="#a9bfe8" o={0.34} />
        <Radial
          id="winn-glow"
          list={[
            [0, "#ffd890", 0.8],
            [1, "#ffd890", 0],
          ]}
        />
        <Radial
          id="winn-star"
          list={[
            [0, "#ffffff", 0.9],
            [0.25, "#dbe6ff", 0.4],
            [1, "#dbe6ff", 0],
          ]}
        />
      </defs>

      <rect width="1600" height="760" fill="url(#winn-sky)" />
      <ellipse
        cx="860"
        cy="260"
        rx="900"
        ry="120"
        fill="url(#winn-band)"
        transform="rotate(-20 860 260)"
      />
      <ellipse
        cx="900"
        cy="250"
        rx="640"
        ry="50"
        fill="url(#winn-band)"
        transform="rotate(-20 900 250)"
        opacity="0.8"
      />
      <Stars seed={2} count={300} y1={560} fill="#e6edfb" big={2} />
      <Stars seed={7} count={44} y1={500} fill="#ffffff" big={4} />

      {/* The Big Dipper, and the North Star. */}
      <path
        d={`M${dipper.map(([x, y]) => `${String(x)} ${String(y)}`).join("L")}M1110 250L1004 340`}
        fill="none"
        stroke="#cfdcf8"
        strokeWidth="1.5"
        opacity="0.22"
      />
      {dipper.map(([x, y], i) => (
        <g key={x} className="sc-twinkle" style={motion({ dur: 5 + (i % 3), del: -i })}>
          <circle cx={x} cy={y} r="22" fill="url(#winn-star)" />
          <circle cx={x} cy={y} r="3.6" fill="#ffffff" />
        </g>
      ))}
      <g className="sc-twinkle" style={motion({ dur: 7 })}>
        <circle cx="1260" cy="96" r="44" fill="url(#winn-star)" />
        <circle cx="1260" cy="96" r="5" fill="#ffffff" />
        <path d="M1260 62V130M1226 96H1294" stroke="#ffffff" strokeWidth="1.5" opacity="0.55" />
      </g>

      {/* Spruces, dark against the sky. */}
      <g>
        {[
          [30, 720, 270],
          [100, 730, 360],
          [190, 722, 250],
          [270, 735, 330],
          [350, 725, 200],
          [1250, 735, 220],
          [1330, 725, 330],
          [1420, 735, 250],
          [1500, 728, 390],
          [1580, 735, 300],
        ].map(([x, y, h]) => (
          <Spruce
            key={x}
            x={x ?? 0}
            y={y ?? 0}
            h={h ?? 100}
            fill="#0e1a30"
            lit="#16253f"
            tiers={6}
          />
        ))}
      </g>

      {/* The snowfield, the cabin and its light. */}
      <path
        d="M-100 1100L-100 724C300 706 800 728 1200 712C1450 702 1600 710 1700 706L1700 1100Z"
        fill="url(#winn-snow)"
      />
      <path
        d="M-100 1100L-100 840C400 800 900 830 1700 790L1700 1100Z"
        fill="#2c4678"
        opacity="0.7"
      />
      <ellipse cx="880" cy="748" rx="280" ry="40" fill="url(#winn-glow)" opacity="0.5" />
      <g>
        <rect x="830" y="660" width="116" height="66" fill="#1e1e2c" />
        <polygon points="814,666 888,614 962,666" fill="#9fb4d4" />
        <polygon
          points="826,666 888,624 950,666 940,666 888,634 836,666"
          fill="#c8d6ec"
          opacity="0.6"
        />
        <rect x="920" y="626" width="14" height="28" fill="#1e1e2c" />
        <rect x="918" y="620" width="18" height="8" fill="#dbe6f8" />
        <circle cx="858" cy="696" r="34" fill="url(#winn-glow)" />
        <rect className="sc-flicker" x="846" y="684" width="26" height="22" fill="#f6cc78" />
        <path d="M859 684V706M846 695H872" stroke="#1e1e2c" strokeWidth="2" />
        <rect x="896" y="690" width="22" height="36" fill="#16161f" />
      </g>
      <g fill="#e8f1ff">
        {Array.from({ length: 34 }, (_, i) => (
          <circle
            key={i}
            cx={r(1600)}
            cy={750 + r(250)}
            r={1.4 + (i % 3) * 0.5}
            className="sc-twinkle"
            style={motion({ dur: 2.4 + (i % 5), del: -r(6) })}
          />
        ))}
      </g>
    </Canvas>
  );
}
