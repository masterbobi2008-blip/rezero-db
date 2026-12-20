import { Canvas, Cloud, Fall, Linear, Radial, ridge, rng, motion } from "./kit";

/**
 * Winter day: light snow over a frozen river. No trees: a clear pale-blue sky,
 * a soft winter sun, snowy hills, and a frozen river with dark patches of open
 * water. Motion: the snowfall in three depths (near flakes larger and faster),
 * sparkles on the snow.
 */
const peaks: readonly (readonly [number, number, number])[] = [
  [160, 470, 360],
  [520, 430, 400],
  [900, 410, 420],
  [1280, 440, 400],
  [1600, 470, 330],
];

export default function WinterDay() {
  const r = rng(66);
  return (
    <Canvas>
      <defs>
        <Linear
          id="wind-sky"
          list={[
            [0, "#86aed8"],
            [0.6, "#c4dbee"],
            [1, "#eaf2f8"],
          ]}
        />
        <Linear
          id="wind-ice"
          x2={1}
          y2={0.2}
          list={[
            [0, "#dbe9f3"],
            [1, "#bcd2e4"],
          ]}
        />
        <Radial
          id="wind-sun"
          list={[
            [0, "#ffffff", 0.9],
            [0.3, "#ffffff", 0.35],
            [1, "#ffffff", 0],
          ]}
        />
      </defs>

      <rect width="1600" height="760" fill="url(#wind-sky)" />
      <circle cx="1230" cy="200" r="340" fill="url(#wind-sun)" />
      <circle cx="1230" cy="200" r="40" fill="#fdfcf6" />
      <g className="sc-drift" style={motion({ dur: 200, dx: 120 })}>
        <Cloud x={420} y={250} s={120} o={0.55} fill="#f4f8fc" shade="#cfdcea" />
        <Cloud x={900} y={140} s={90} o={0.45} fill="#f4f8fc" shade="#cfdcea" />
      </g>

      {/* Snowy mountains: each peak has a lit face and a shaded one. */}
      <path
        d="M-100 640L-100 520Q200 470 420 470T900 440T1400 470T1700 450L1700 640Z"
        fill="#c4d4e6"
      />
      {peaks.map(([x, y, w]) => (
        <g key={x}>
          <path
            d={`M${String(x - w)} 640L${String(x)} ${String(y)}L${String(x + w)} 640Z`}
            fill="#b3c7de"
          />
          <path
            d={`M${String(x)} ${String(y)}L${String(x - w)} 640L${String(x - 8)} 640L${String(x + 10)} ${String(y + 90)}L${String(x - 16)} ${String(y + 130)}Z`}
            fill="#e9f1f8"
          />
          <path
            d={`M${String(x)} ${String(y)}L${String(x + w)} 640L${String(x + w / 2)} 640L${String(x + 22)} ${String(y + 120)}Z`}
            fill="#9bb3cf"
            opacity="0.7"
          />
        </g>
      ))}
      <path d={ridge(12, 600, 22)} fill="#d6e3ef" />
      <path d={ridge(18, 650, 18)} fill="#e8f0f6" />

      {/* The snowfield and the frozen river winding across it, wide and pale. */}
      <g transform="translate(0 -70)">
        <path
          d="M-100 1100L-100 690C300 660 700 664 1100 648C1350 638 1550 642 1700 638L1700 1100Z"
          fill="#f5f8fb"
        />
        <path
          d="M-100 780C250 720 600 710 900 690C1200 672 1500 676 1700 670L1700 720C1500 722 1200 726 900 742C600 764 300 800 -100 880Z"
          fill="#e8f0f7"
        />
        <path
          d="M-100 900C100 830 330 780 560 744C760 714 930 700 1100 690C1260 682 1420 678 1700 676L1700 734C1450 734 1280 742 1120 756C940 772 760 800 560 850C340 906 150 980 -100 1080Z"
          fill="url(#wind-ice)"
        />
        <g fill="#4a6276">
          <path d="M120 940C230 892 340 856 470 826L462 846C340 876 240 912 140 962Z" />
          <path d="M640 800C760 770 880 744 1010 728L1004 742C880 758 760 786 650 820Z" />
          <path d="M1180 724C1260 714 1340 708 1430 704L1426 714C1340 718 1264 726 1186 738Z" />
        </g>
        <path
          d="M-100 900C100 830 330 780 560 744C760 714 930 700 1100 690C1260 682 1420 678 1700 676"
          fill="none"
          stroke="#ffffff"
          strokeWidth="7"
          opacity="0.85"
        />
        <path
          d="M-100 1080C150 980 340 906 560 850C760 800 940 772 1120 756C1280 742 1450 734 1700 734"
          fill="none"
          stroke="#ffffff"
          strokeWidth="7"
          opacity="0.7"
        />
        <g stroke="#ffffff" strokeWidth="2" opacity="0.55" fill="none">
          <path d="M200 900C340 850 480 810 640 780" />
          <path d="M700 770C840 744 980 726 1160 716" />
          <path d="M300 960C440 910 560 870 720 836" />
        </g>
        <g fill="#a9bcd6" opacity="0.45">
          <ellipse cx="280" cy="770" rx="380" ry="12" />
          <ellipse cx="1260" cy="790" rx="380" ry="12" />
          <ellipse cx="760" cy="720" rx="260" ry="8" />
        </g>
      </g>
      <g fill="#ffffff">
        {Array.from({ length: 30 }, (_, i) => (
          <circle
            key={i}
            cx={r(1600)}
            cy={660 + r(340)}
            r={1.8 + (i % 3) * 0.5}
            className="sc-twinkle"
            style={motion({ dur: 2.5 + (i % 5), del: -r(6) })}
          />
        ))}
      </g>

      {/* Snow, falling in three depths. */}
      <g fill="#ffffff">
        <Fall
          seed={3}
          count={70}
          x0={0}
          x1={1700}
          y0={-60}
          y1={200}
          dx={-60}
          dy={1100}
          dur={27}
          o={0.7}
        >
          {() => <circle r="1.5" />}
        </Fall>
        <Fall
          seed={8}
          count={44}
          x0={0}
          x1={1700}
          y0={-60}
          y1={200}
          dx={-100}
          dy={1100}
          dur={16}
          o={0.85}
        >
          {(i) => <circle r={2.4 + (i % 3) * 0.4} />}
        </Fall>
        <Fall
          seed={13}
          count={18}
          x0={0}
          x1={1700}
          y0={-60}
          y1={200}
          dx={-180}
          dy={1100}
          dur={8}
          o={0.95}
        >
          {(i) => <circle r={4.2 + (i % 3) * 0.7} />}
        </Fall>
      </g>
    </Canvas>
  );
}
