import { Broad, Bush, Canvas, Cloud, Grass, Linear, Radial, ridge, rng, motion, Soft } from "./kit";

const deep = ["#223326", "#2f4a36", "#4a7050"] as const;
const mid = ["#2a4430", "#3a5e42", "#5c8a60"] as const;

/**
 * Summer morning: mist on the river. The sun rises in the notch of a hazy
 * mountain, a meadow and a pale river run toward it under banks of mist, and
 * broadleaf trees stand dark in front. Motion: three banks of mist sliding at
 * different speeds, dew glinting on the grass, the sun's glow breathing.
 */
export default function SummerMorning() {
  const r = rng(58);
  return (
    <Canvas>
      <defs>
        <Linear
          id="summ-sky"
          list={[
            [0, "#7c97be"],
            [0.5, "#c3b4b4"],
            [0.85, "#f4c9a0"],
            [1, "#fbe0b8"],
          ]}
        />
        <Linear
          id="summ-haze"
          list={[
            [0, "#dfe8e4", 0],
            [1, "#e8efe8", 0.9],
          ]}
        />
        <Linear
          id="summ-meadow"
          list={[
            [0, "#9cc57a"],
            [1, "#5f8f43"],
          ]}
        />
        <Linear
          id="summ-river"
          list={[
            [0, "#eef2ee"],
            [1, "#b9ccd2"],
          ]}
        />
        <Radial
          id="summ-sun"
          list={[
            [0, "#fff1cc", 1],
            [0.3, "#ffe0aa", 0.6],
            [1, "#ffd9a0", 0],
          ]}
        />
        <Soft id="summ-mist" color="#ffffff" o={0.85} />
      </defs>

      <rect width="1600" height="700" fill="url(#summ-sky)" />
      <g className="sc-pulse" style={motion({ dur: 10 })}>
        <circle cx="840" cy="430" r="420" fill="url(#summ-sun)" />
      </g>
      <circle cx="840" cy="410" r="52" fill="#fff4d6" />
      <g className="sc-drift" style={motion({ dur: 150, dx: 120 })}>
        <Cloud x={330} y={250} s={100} o={0.5} fill="#f6e4dc" shade="#d9bfc0" />
        <Cloud x={1280} y={200} s={110} o={0.45} fill="#f6e4dc" shade="#d9bfc0" />
      </g>

      {/* The hazy mountain, with the sun in its notch. */}
      <path
        d="M240 700C380 560 470 450 590 392C650 364 720 400 770 450L800 470C880 400 940 330 1030 300C1110 276 1190 340 1270 410C1390 510 1500 590 1700 620L1700 760L240 760Z"
        fill="#93a89c"
      />
      <path
        d="M1030 300C1110 276 1190 340 1270 410C1390 510 1500 590 1700 620L1700 760L1100 760C1100 560 1080 400 1030 300Z"
        fill="#a7bab0"
        opacity="0.8"
      />
      <g fill="#7f998d">
        {Array.from({ length: 30 }, (_, i) => (
          <circle
            key={i}
            cx={500 + i * 36 + r(20)}
            cy={430 + ((i * 53) % 60) + (i > 14 ? 40 : 0)}
            r={14 + r(8)}
            opacity="0.5"
          />
        ))}
      </g>
      <rect y="480" width="1600" height="280" fill="url(#summ-haze)" />

      {/* Meadow, river and the mist over them. */}
      <path d={ridge(8, 650, 18)} fill="#8dba6a" />
      <path
        d="M-100 1100L-100 760C300 730 700 700 1100 690C1400 682 1560 690 1700 686L1700 1100Z"
        fill="url(#summ-meadow)"
      />
      <path
        d="M280 1010C420 900 560 860 700 810C820 768 880 736 960 706L1010 704C940 740 880 774 800 806C680 856 560 900 480 1010Z"
        fill="url(#summ-river)"
      />
      <path
        d="M700 812C820 770 880 738 960 708L1004 706L930 744C850 780 760 820 700 812Z"
        fill="#ffffff"
        opacity="0.5"
      />
      <g className="sc-drift" style={motion({ dur: 60, dx: 130 })}>
        <ellipse cx="700" cy="700" rx="700" ry="62" fill="url(#summ-mist)" />
      </g>
      <g className="sc-drift" style={motion({ dur: 80, dx: -150, del: -30 })}>
        <ellipse cx="1000" cy="780" rx="760" ry="70" fill="url(#summ-mist)" opacity="0.8" />
      </g>
      <g className="sc-drift" style={motion({ dur: 50, dx: 90, del: -14 })}>
        <ellipse cx="500" cy="860" rx="640" ry="60" fill="url(#summ-mist)" opacity="0.65" />
      </g>

      {/* Far trees across the meadow. */}
      {[600, 720, 880, 1060, 1180, 1330].map((x, i) => (
        <Broad
          key={x}
          x={x}
          y={705 + ((i * 11) % 20)}
          h={88 + ((i * 23) % 40)}
          seed={i + 3}
          leaf={["#4a7556", "#5f8a66", "#7da57e"]}
          trunk="#4a5a46"
        />
      ))}

      {/* Broadleaf trees in front, dark in the morning light. */}
      <Broad x={110} y={930} h={380} seed={71} leaf={deep} trunk="#2a2a22" wide={105} />
      <Broad x={420} y={910} h={290} seed={72} leaf={mid} trunk="#2a2a22" />
      <Broad x={1470} y={940} h={720} seed={73} leaf={deep} trunk="#2a2a22" wide={105} />
      <Broad x={1190} y={870} h={400} seed={74} leaf={mid} trunk="#2a2a22" />
      <Bush x={640} y={930} w={220} leaf={["#365a3a", "#4a7a4c", "#6fa066"]} />
      <Bush x={950} y={950} w={180} leaf={["#365a3a", "#4a7a4c", "#6fa066"]} />
      <path
        d="M-100 1100L-100 930C300 910 800 934 1200 918C1450 908 1600 914 1700 910L1700 1100Z"
        fill="#6e9c50"
      />
      <Grass seed={9} count={160} x0={-20} x1={1620} y0={900} y1={1010} len={100} color="#4e7d3a" />

      {/* Dew on the grass. */}
      <g fill="#ffffff">
        {Array.from({ length: 34 }, (_, i) => (
          <circle
            key={i}
            cx={30 + r(1540)}
            cy={800 + r(190)}
            r={1.6 + (i % 3) * 0.5}
            className="sc-twinkle"
            style={motion({ dur: 2.5 + (i % 5), del: -r(6) })}
          />
        ))}
      </g>
    </Canvas>
  );
}
