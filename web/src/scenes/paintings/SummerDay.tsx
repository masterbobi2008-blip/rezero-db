import {
  Broad,
  Bush,
  Canvas,
  Cloud,
  Fall,
  Flowers,
  Grass,
  Linear,
  ridge,
  rng,
  motion,
} from "./kit";

const rich = ["#2e6b2e", "#3d8b3a", "#7cc060"] as const;
const richLit = ["#357a35", "#4c9c45", "#8ed068"] as const;

/**
 * Summer day: the full valley, the most vivid scene. Tall clouds over a
 * forested mountain, a bright river through a lush meadow of flowers, broadleaf
 * trees framing the front. Motion: the shadows of clouds sliding over the
 * meadow, sparkles on the river, the clouds themselves drifting.
 */
export default function SummerDay() {
  const r = rng(90);
  return (
    <Canvas>
      <defs>
        <Linear
          id="sumd-sky"
          list={[
            [0, "#3f8fd2"],
            [0.6, "#86c3ec"],
            [1, "#c6e6f6"],
          ]}
        />
        <Linear
          id="sumd-meadow"
          list={[
            [0, "#82c04a"],
            [1, "#4f8f2c"],
          ]}
        />
        <Linear
          id="sumd-river"
          x2={1}
          y2={0.3}
          list={[
            [0, "#2f86c6"],
            [1, "#69b9e6"],
          ]}
        />
        <Linear
          id="sumd-mount"
          list={[
            [0, "#78a9b8"],
            [1, "#9ec4cc"],
          ]}
        />
      </defs>

      <rect width="1600" height="720" fill="url(#sumd-sky)" />
      {/* Tall clouds: stacked, with shaded undersides. */}
      <g className="sc-drift" style={motion({ dur: 160, dx: 140 })}>
        <Cloud x={1170} y={220} s={190} />
        <Cloud x={1250} y={130} s={150} />
        <Cloud x={1380} y={250} s={120} o={0.95} />
      </g>
      <g className="sc-drift" style={motion({ dur: 200, dx: -120, del: -80 })}>
        <Cloud x={420} y={330} s={110} o={0.9} />
        <Cloud x={720} y={210} s={80} o={0.85} />
      </g>

      {/* The mountain and the forest that covers it. */}
      <path
        d="M420 700C560 520 660 420 800 380C920 346 1020 390 1120 430C1240 480 1400 520 1700 540L1700 760L420 760Z"
        fill="url(#sumd-mount)"
      />
      <path
        d="M700 480C800 410 880 392 960 410C860 450 800 520 760 600Z"
        fill="#a9ccd2"
        opacity="0.7"
      />
      <path
        d="M300 740C440 590 580 520 720 500C860 484 980 524 1120 520C1260 516 1420 560 1700 580L1700 780L300 780Z"
        fill="#3f7a4e"
      />
      <g fill="#2f6340">
        {Array.from({ length: 52 }, (_, i) => (
          <circle
            key={i}
            cx={330 + i * 26 + r(18)}
            cy={560 + ((i * 41) % 90) + (i % 7) * 6}
            r={13 + r(8)}
          />
        ))}
      </g>
      <path d={ridge(14, 700, 18)} fill="#79b83a" />

      {/* The meadow, the river through it, and the shadows of clouds. */}
      <path
        d="M-100 1100L-100 760C260 726 560 744 840 722C1100 702 1380 712 1700 700L1700 1100Z"
        fill="url(#sumd-meadow)"
      />
      <path
        d="M200 1010C300 940 440 890 600 860C760 830 840 800 940 768C1010 746 1070 730 1130 722L1150 730C1090 742 1040 758 980 780C880 812 800 850 640 886C500 916 400 960 340 1010Z"
        fill="url(#sumd-river)"
      />
      <g className="sc-drift" style={motion({ dur: 90, dx: 520 })}>
        <ellipse cx="200" cy="800" rx="260" ry="34" fill="#173d1c" opacity="0.16" />
        <ellipse cx="260" cy="900" rx="320" ry="40" fill="#173d1c" opacity="0.14" />
      </g>
      <g stroke="#e6f4fc" strokeWidth="3" strokeLinecap="round">
        {[
          [470, 920],
          [560, 886],
          [650, 868],
          [740, 840],
          [830, 812],
          [920, 786],
          [1010, 764],
        ].map(([x, y], i) => (
          <path
            key={`${String(x)}-${String(y)}`}
            d={`M${String(x)} ${String(y)}l${String(24)} -5`}
            className="sc-twinkle"
            style={motion({ dur: 2.2 + (i % 3), del: -i * 0.7 })}
          />
        ))}
      </g>

      <Flowers
        seed={4}
        count={170}
        x0={0}
        x1={1600}
        y0={760}
        y1={1000}
        colors={["#ffffff", "#f7d74a", "#d9479a", "#ffffff"]}
        size={5}
      />
      <Grass seed={6} count={90} x0={-20} x1={1620} y0={870} y1={1010} len={80} color="#3d8030" />
      <Fall
        seed={12}
        count={12}
        x0={0}
        x1={1600}
        y0={640}
        y1={300}
        dx={-80}
        dy={-60}
        dur={9}
        o={0.6}
      >
        {() => <circle r="2.4" fill="#fff7c0" />}
      </Fall>

      {/* Broadleaf trees frame the view; one stands by the river. */}
      <Bush x={560} y={800} w={110} leaf={["#2e6b2e", "#3d8b3a", "#6cb35a"]} />
      <Broad x={1090} y={760} h={190} seed={40} leaf={richLit} trunk="#4a3826" />
      <Broad x={130} y={920} h={440} seed={41} leaf={rich} trunk="#4a3826" wide={108} />
      <Broad x={1480} y={920} h={620} seed={42} leaf={rich} trunk="#4a3826" wide={108} />
      <Broad x={360} y={850} h={250} seed={43} leaf={richLit} trunk="#4a3826" />
      <Bush x={1280} y={930} w={190} leaf={["#2e6b2e", "#3d8b3a", "#6cb35a"]} />
    </Canvas>
  );
}
