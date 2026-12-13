import {
  Broad,
  Canvas,
  Fall,
  Linear,
  Radial,
  ridge,
  ridgeLine,
  rng,
  motion,
  Soft,
  Stars,
} from "./kit";

/**
 * Autumn evening: a harvest moon over the vineyards. A large orange moon
 * climbs a plum sky over rolling hills striped with vine rows, mist lies in the
 * hollows, and a lone walnut tree drops leaves that glow like embers as they
 * fall. Motion: the moon rising a little, the embers, mist sliding.
 */
export default function AutumnEvening() {
  const r = rng(81);
  const rows = [
    { seed: 31, base: 700, amp: 26, color: "#b0543e", dy: [0, 26, 52, 78, 104] },
    { seed: 37, base: 820, amp: 24, color: "#c0604a", dy: [0, 34, 68, 102, 136] },
  ];
  return (
    <Canvas>
      <defs>
        <Linear
          id="aute-sky"
          list={[
            [0, "#1d1430"],
            [0.5, "#4a2a4a"],
            [1, "#9a5a56"],
          ]}
        />
        <Radial
          id="aute-moonglow"
          list={[
            [0, "#f2b35e", 0.5],
            [0.45, "#e08a4a", 0.2],
            [1, "#e08a4a", 0],
          ]}
        />
        <Radial
          id="aute-ember"
          list={[
            [0, "#ffd08a", 1],
            [0.35, "#f2a24e", 0.6],
            [1, "#f2a24e", 0],
          ]}
        />
        <Soft id="aute-mist" color="#f0d8d8" o={0.5} />
      </defs>

      <rect width="1600" height="700" fill="url(#aute-sky)" />
      <Stars seed={6} count={60} y1={300} />
      <g className="sc-drift" style={motion({ dur: 110, dy: -26, del: -40 })}>
        <circle cx="1040" cy="490" r="320" fill="url(#aute-moonglow)" />
        <circle cx="1040" cy="490" r="130" fill="#f2b35e" />
        <circle cx="1000" cy="462" r="20" fill="#e39e4c" opacity="0.55" />
        <circle cx="1086" cy="520" r="15" fill="#e39e4c" opacity="0.55" />
        <circle cx="1062" cy="440" r="11" fill="#e39e4c" opacity="0.45" />
        <circle cx="992" cy="530" r="13" fill="#e39e4c" opacity="0.4" />
      </g>

      {/* Hills, rust and purple, with the vines laid in rows along them. */}
      <path d={ridge(14, 520, 36)} fill="#3d2440" />
      <path d={ridge(15, 600, 40)} fill="#4f2a3a" />
      <g className="sc-drift" style={motion({ dur: 80, dx: 120 })}>
        <ellipse cx="560" cy="640" rx="560" ry="48" fill="url(#aute-mist)" />
      </g>
      <path d={ridge(31, 700, 26)} fill="#6a3236" />
      <path d={ridge(37, 820, 24)} fill="#7a3a3a" />
      {rows.map((row) => (
        <g
          key={row.seed}
          fill="none"
          stroke={row.color}
          strokeWidth="4"
          strokeDasharray="2 9"
          strokeLinecap="round"
          opacity="0.8"
        >
          {row.dy.map((dy) => (
            <path
              key={dy}
              d={ridgeLine(row.seed, row.base + 20, row.amp)}
              transform={`translate(0 ${String(dy)})`}
            />
          ))}
        </g>
      ))}
      <g className="sc-drift" style={motion({ dur: 100, dx: -140, del: -30 })}>
        <ellipse cx="1100" cy="780" rx="620" ry="52" fill="url(#aute-mist)" opacity="0.8" />
      </g>
      <path
        d="M-100 1100L-100 930C300 900 800 920 1200 904C1450 894 1600 900 1700 896L1700 1100Z"
        fill="#5a2c30"
      />
      <g
        fill="none"
        stroke="#a0503c"
        strokeWidth="4"
        strokeDasharray="2 10"
        strokeLinecap="round"
        opacity="0.7"
      >
        {[0, 34, 68].map((dy) => (
          <path key={dy} d={ridgeLine(52, 960, 18)} transform={`translate(0 ${String(dy)})`} />
        ))}
      </g>

      {/* The lone walnut, and its glowing leaves. */}
      <Broad
        x={360}
        y={690}
        h={330}
        seed={5}
        leaf={["#140c1a", "#1d1224", "#28182e"]}
        trunk="#10080f"
        wide={115}
      />
      <g>
        {Array.from({ length: 6 }, (_, i) => (
          <circle
            key={i}
            cx={270 + r(190)}
            cy={380 + r(70)}
            r="3"
            fill="#f2a24e"
            className="sc-twinkle"
            style={motion({ dur: 3 + (i % 3), del: -i })}
          />
        ))}
      </g>
      <Fall
        seed={9}
        count={14}
        x0={250}
        x1={480}
        y0={380}
        y1={70}
        dx={-60}
        dy={420}
        dur={12}
        rot={260}
        o={1}
      >
        {(i) => (
          <g>
            <circle r={20 + (i % 3) * 3} fill="url(#aute-ember)" />
            <ellipse rx="5" ry="3" fill="#ffd9a0" />
          </g>
        )}
      </Fall>
    </Canvas>
  );
}
