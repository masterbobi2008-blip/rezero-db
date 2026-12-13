import {
  Broad,
  Canvas,
  Grass,
  Linear,
  Radial,
  ridge,
  rng,
  motion,
  Soft,
  Spruce,
  Stars,
} from "./kit";

/**
 * Summer evening: fireflies at the riverbank. The last light sits behind a
 * mountain, the sky runs from violet to deep blue with the first stars, trees
 * stand as dark shapes against it, the river holds the sky's colours and the
 * far bank, and fireflies wander over the grass. Motion: the fireflies (one
 * loop each, never in step), a slow shimmer on the water, a few stars
 * twinkling.
 */
export default function SummerEvening() {
  const r = rng(41);
  const flies = Array.from({ length: 22 }, (_, i) => ({
    x: 70 + r(1460),
    y: 540 + r(330),
    big: i % 4 !== 3,
    dur: 8 + r(8),
    del: -r(14),
    dx: r(80) - 40,
    dy: -(24 + r(56)),
  }));
  return (
    <Canvas>
      <defs>
        <Linear
          id="sume-sky"
          list={[
            [0, "#1a1d44"],
            [0.34, "#38336a"],
            [0.7, "#8a5a7c"],
            [1, "#e0916a"],
          ]}
        />
        <Linear
          id="sume-water"
          list={[
            [0, "#a86f78"],
            [0.42, "#54466f"],
            [1, "#232757"],
          ]}
        />
        <Linear
          id="sume-ground"
          list={[
            [0, "#294d3c"],
            [1, "#13241f"],
          ]}
        />
        <Linear
          id="sume-peak"
          x2={1}
          y2={0.4}
          list={[
            [0, "#2c2c58"],
            [0.55, "#4a4272"],
            [1, "#9a6a86"],
          ]}
        />
        <Radial
          id="sume-glow"
          list={[
            [0, "#ffbd80", 0.8],
            [0.4, "#e98b66", 0.35],
            [1, "#e98b66", 0],
          ]}
        />
        <Radial
          id="sume-fly"
          list={[
            [0, "#fff3c4", 1],
            [0.28, "#f6d070", 0.62],
            [1, "#f0c86a", 0],
          ]}
        />
        <Soft id="sume-mist" color="#d9a2a0" o={0.55} />
        <g id="sume-bank">
          {[80, 150, 220, 290, 360].map((x, i) => (
            <Spruce
              key={x}
              x={x}
              y={606 + (i % 2) * 6}
              h={150 + ((i * 47) % 60)}
              fill="#13201a"
              lit="#1b2c24"
            />
          ))}
          {[1210, 1290, 1370, 1450, 1540].map((x, i) => (
            <Broad
              key={x}
              x={x}
              y={608}
              h={175 + ((i * 41) % 60)}
              seed={30 + i}
              leaf={["#101b16", "#15251d", "#1c3025"]}
              trunk="#0d1511"
            />
          ))}
          <rect x="-100" y="592" width="1800" height="26" fill="#121f19" />
        </g>
      </defs>

      <rect width="1600" height="660" fill="url(#sume-sky)" />
      <ellipse cx="880" cy="470" rx="820" ry="270" fill="url(#sume-glow)" />
      <Stars seed={5} count={120} y1={340} />

      {/* The far range with the last light behind it, and its sunlit slopes. */}
      <path
        d="M-100 640L-100 540Q80 520 240 480L420 420Q470 402 520 430L650 396Q720 372 790 350L860 322L912 330L990 378Q1050 404 1110 436L1240 476Q1420 504 1700 514L1700 660Z"
        fill="url(#sume-peak)"
      />
      <path
        d="M860 322L912 330L990 378Q1050 404 1110 436L1240 476Q1070 470 930 440Q880 400 860 322Z"
        fill="#c98c8c"
        opacity="0.32"
      />
      <path
        d="M-100 540Q80 520 240 480L420 420Q470 402 520 430L650 396Q720 372 790 350L860 322L912 330L990 378Q1050 404 1110 436L1240 476Q1420 504 1700 514"
        fill="none"
        stroke="#ffb27a"
        strokeWidth="2.5"
        opacity="0.6"
      />
      <path d={ridge(7, 530, 20)} fill="#2a3452" />
      <path d={ridge(19, 562, 12)} fill="#1b2a38" />
      <ellipse
        cx="760"
        cy="580"
        rx="780"
        ry="46"
        fill="url(#sume-mist)"
        className="sc-drift"
        style={motion({ dur: 46, dx: 70 })}
      />

      <use href="#sume-bank" />

      {/* The river holds the sky, and a soft mirror of the far bank. */}
      <path
        d="M-100 612C300 598 700 620 1100 600C1400 586 1600 598 1700 596L1700 808C1300 828 900 796 500 820C200 834 0 820 -100 826Z"
        fill="url(#sume-water)"
      />
      <use href="#sume-bank" transform="translate(0 1226) scale(1 -1)" opacity="0.22" />
      <path
        d="M-100 612C300 598 700 620 1100 600C1400 586 1600 598 1700 596L1700 640L-100 650Z"
        fill="#e0916a"
        opacity="0.18"
      />
      <g fill="#f0a070">
        {[
          { x: 560, y: 650, w: 540, o: 0.55, dx: 26 },
          { x: 630, y: 682, w: 400, o: 0.46, dx: -22 },
          { x: 690, y: 714, w: 280, o: 0.36, dx: 18 },
          { x: 735, y: 744, w: 190, o: 0.28, dx: -14 },
          { x: 770, y: 770, w: 110, o: 0.2, dx: 10 },
        ].map((s, i) => (
          <g
            key={s.y}
            className="sc-drift"
            style={motion({ dur: 11 + i * 3, del: -i * 4, dx: s.dx })}
          >
            <rect x={s.x} y={s.y} width={s.w} height="4" rx="2" opacity={s.o} />
          </g>
        ))}
      </g>
      <Stars seed={9} count={34} x0={120} x1={1500} y0={630} y1={800} fill="#ffe9c9" big={2} />

      {/* The near bank, and the grass the fireflies drift over. */}
      <path
        d="M-100 1100L-100 806C200 786 540 818 840 798C1120 780 1400 812 1700 790L1700 1100Z"
        fill="url(#sume-ground)"
      />
      <Grass seed={3} count={170} x0={-20} x1={1620} y0={816} y1={960} len={84} color="#32603f" />
      <Grass seed={8} count={80} x0={-20} x1={1620} y0={900} y1={1010} len={140} color="#1d3a2b" />
      <Grass seed={14} count={60} x0={-20} x1={1620} y0={784} y1={806} len={64} color="#3f7050" />

      {flies.map((f, i) => (
        <g
          key={i}
          className="sc-wander"
          style={motion({ dur: f.dur, del: f.del, dx: f.dx, dy: f.dy })}
        >
          <circle cx={f.x} cy={f.y} r={f.big ? 26 : 16} fill="url(#sume-fly)" />
          <circle cx={f.x} cy={f.y} r={f.big ? 3.6 : 2.6} fill="#fff8dc" />
        </g>
      ))}
    </Canvas>
  );
}
