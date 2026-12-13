import { Canvas, Fall, Linear, ridge, rng, motion, Soft } from "./kit";

/** A trunk with a flared foot, tapering as it goes up. */
function Trunk({
  x,
  w,
  base,
  fill,
  o = 1,
}: {
  x: number;
  w: number;
  base: number;
  fill: string;
  o?: number;
}) {
  return (
    <g opacity={o}>
      <path
        d={`M${String(x - w / 2)} -10L${String(x - w / 2 + 2)} ${String(base - 40)}Q${String(x - w / 2)} ${String(base - 10)} ${String(x - w)} ${String(base + 8)}L${String(x + w)} ${String(base + 8)}Q${String(x + w / 2)} ${String(base - 10)} ${String(x + w / 2 - 2)} ${String(base - 40)}L${String(x + w / 2)} -10Z`}
        fill={fill}
      />
      <path
        d={`M${String(x - w / 2 + 3)} -10L${String(x - w / 2 + 4)} ${String(base - 30)}`}
        stroke="#ffffff"
        strokeWidth={Math.max(2, w / 6)}
        opacity="0.18"
      />
    </g>
  );
}

const leaves = ["#c46a2b", "#e09a3e", "#b5502a", "#d9772e"] as const;

/**
 * Autumn morning: a foggy beech forest. Inside the wood, fog sits between grey
 * trunks, low sun comes through the golden canopy in beams, and a carpet of
 * copper leaves covers the ground. Motion: the beams shifting slowly, fog
 * banks drifting, single leaves falling.
 */
export default function AutumnMorning() {
  const r = rng(63);
  return (
    <Canvas>
      <defs>
        <Linear
          id="autm-fog"
          list={[
            [0, "#efe8d8"],
            [0.6, "#e0d6c2"],
            [1, "#cdbfa8"],
          ]}
        />
        <Linear
          id="autm-ground"
          list={[
            [0, "#dc9250"],
            [1, "#8a4220"],
          ]}
        />
        <Linear
          id="autm-beam"
          list={[
            [0, "#fff6dc", 0.85],
            [1, "#fff6dc", 0],
          ]}
        />
        <Soft id="autm-gold" color="#e08a30" o={0.55} />
        <Soft id="autm-fogbank" color="#f4efe4" o={0.9} />
      </defs>

      <rect width="1600" height="1000" fill="url(#autm-fog)" />
      {/* The golden canopy, glowing above the fog. */}
      <g>
        {[700, 880, 1060, 1240, 1420, 1580].map((x, i) => (
          <ellipse
            key={x}
            cx={x}
            cy={-10 + (i % 2) * 40}
            rx={170}
            ry={120}
            fill="url(#autm-gold)"
          />
        ))}
      </g>

      {/* Far trunks, pale in the fog. */}
      {[50, 170, 280, 410, 520, 620].map((x, i) => (
        <Trunk key={x} x={x} w={9 + (i % 3) * 3} base={650 + (i % 2) * 14} fill="#d7d0c4" o={0.8} />
      ))}
      <g className="sc-drift" style={motion({ dur: 70, dx: 120 })}>
        <ellipse cx="700" cy="600" rx="1000" ry="120" fill="url(#autm-fogbank)" />
      </g>
      {[110, 340, 470, 590, 700].map((x, i) => (
        <Trunk
          key={x}
          x={x}
          w={16 + (i % 2) * 5}
          base={690 + (i % 3) * 10}
          fill="#b8b2a8"
          o={0.85}
        />
      ))}

      {/* Sunbeams from the upper right, shifting and softly pulsing. */}
      <g className="sc-drift" style={motion({ dur: 60, dx: 50 })}>
        <g className="sc-pulse" style={motion({ dur: 9 })}>
          <polygon points="1180,-10 1330,-10 820,780 600,780" fill="url(#autm-beam)" />
        </g>
        <g className="sc-pulse" style={motion({ dur: 12, del: -5 })}>
          <polygon
            points="1040,-10 1100,-10 650,780 540,780"
            fill="url(#autm-beam)"
            opacity="0.8"
          />
        </g>
        <g className="sc-pulse" style={motion({ dur: 14, del: -9 })}>
          <polygon
            points="1500,-10 1590,-10 1280,780 1160,780"
            fill="url(#autm-beam)"
            opacity="0.7"
          />
        </g>
      </g>

      <g className="sc-drift" style={motion({ dur: 90, dx: -140, del: -30 })}>
        <ellipse cx="900" cy="700" rx="1000" ry="110" fill="url(#autm-fogbank)" opacity="0.85" />
      </g>
      {[820, 960].map((x, i) => (
        <Trunk key={x} x={x} w={32 + i * 6} base={740} fill="#8e8a84" />
      ))}
      {[1150, 1380, 1560].map((x, i) => (
        <Trunk key={x} x={x} w={56 + i * 8} base={820 + i * 10} fill="#6e6a66" />
      ))}

      {/* The copper carpet. */}
      <path d={ridge(5, 735, 12, 1100)} fill="url(#autm-ground)" />
      <path
        d="M-100 1100L-100 860C400 832 1000 850 1700 826L1700 1100Z"
        fill="#a4542a"
        opacity="0.75"
      />
      <g>
        {Array.from({ length: 150 }, (_, i) => {
          const y = 750 + r(260);
          const near = (y - 750) / 260;
          return (
            <ellipse
              key={i}
              cx={r(1600)}
              cy={y}
              rx={6 + near * 12 + r(6)}
              ry={3 + near * 5}
              fill={leaves[i % leaves.length]}
              opacity={0.55 + near * 0.4}
              transform={`rotate(${String(r(60) - 30)} 0 0)`}
            />
          );
        })}
      </g>
      <g className="sc-drift" style={motion({ dur: 60, dx: 80, del: -20 })}>
        <ellipse cx="800" cy="840" rx="1000" ry="70" fill="url(#autm-fogbank)" opacity="0.55" />
      </g>

      {/* Single leaves, falling slowly through the beams. */}
      <Fall
        seed={4}
        count={16}
        x0={500}
        x1={1500}
        y0={-60}
        y1={300}
        dx={-90}
        dy={950}
        dur={20}
        rot={620}
        o={0.95}
      >
        {(i) => <ellipse rx={9 + (i % 3)} ry={5} fill={leaves[i % leaves.length]} />}
      </Fall>
    </Canvas>
  );
}
