import {
  Broad,
  Bush,
  Canvas,
  Cloud,
  Fall,
  Flowers,
  Grass,
  Linear,
  Radial,
  ridge,
  rng,
  motion,
  Soft,
  Stars,
} from "./kit";

const lime = ["#6fa93a", "#8cc24a", "#c4e57a"] as const;
const limeLight = ["#86bd44", "#a8d65e", "#d9f08e"] as const;

/**
 * Spring day: a meltwater waterfall. Fresh lime-green beeches frame a grey
 * cliff, a full waterfall drops into a pool under a faint rainbow, and violet
 * and yellow flowers fill the meadow. Motion: streaks of water falling in
 * three depths, mist breathing at the foot, spray glittering.
 */
export default function SpringDay() {
  const r = rng(77);
  return (
    <Canvas>
      <defs>
        <Linear
          id="sprd-sky"
          list={[
            [0, "#5aa5de"],
            [0.6, "#a7d3ee"],
            [1, "#e2f2f8"],
          ]}
        />
        <Linear
          id="sprd-cliff"
          x2={1}
          y2={0.2}
          list={[
            [0, "#9aa096"],
            [0.5, "#8a8f86"],
            [1, "#6f746c"],
          ]}
        />
        <Linear
          id="sprd-fall"
          list={[
            [0, "#f4fbfe"],
            [0.7, "#d6edf6"],
            [1, "#bfe2f0"],
          ]}
        />
        <Linear
          id="sprd-streak"
          list={[
            [0, "#ffffff", 0],
            [0.3, "#ffffff", 0.9],
            [1, "#ffffff", 0],
          ]}
        />
        <Linear
          id="sprd-meadow"
          list={[
            [0, "#8fcb55"],
            [1, "#4f8a30"],
          ]}
        />
        <Soft id="sprd-mist" color="#ffffff" o={0.95} />
        <Radial
          id="sprd-sun"
          list={[
            [0, "#ffffff", 0.75],
            [1, "#ffffff", 0],
          ]}
        />
        <clipPath id="sprd-clip">
          <path d="M770 262L950 262L986 648L736 648Z" />
        </clipPath>
      </defs>

      <rect width="1600" height="760" fill="url(#sprd-sky)" />
      <circle cx="1230" cy="170" r="260" fill="url(#sprd-sun)" />
      <g className="sc-drift" style={motion({ dur: 140, dx: 130 })}>
        <Cloud x={380} y={170} s={130} o={0.95} />
        <Cloud x={1250} y={250} s={90} o={0.9} />
      </g>
      <g className="sc-drift" style={motion({ dur: 170, dx: -110, del: -60 })}>
        <Cloud x={820} y={110} s={80} o={0.8} />
      </g>

      {/* Distant green hills and the cliff the water leaves. */}
      <path d={ridge(4, 470, 30)} fill="#9bc7a8" />
      <path d={ridge(9, 520, 24)} fill="#7fb866" />
      <path
        d="M560 650L580 410Q590 300 660 262L780 236L900 244L1010 280Q1090 330 1110 440L1130 650Z"
        fill="url(#sprd-cliff)"
      />
      <path d="M580 650L598 420Q610 320 670 276L700 270L690 650Z" fill="#6b7068" opacity="0.55" />
      <path
        d="M960 270Q1060 310 1086 440L1100 650L1000 650L990 400Q986 320 960 270Z"
        fill="#aab0a6"
        opacity="0.5"
      />
      {/* Fresh trees along the cliff top. */}
      <g>
        {[620, 690, 770, 880, 960, 1040, 1100].map((x, i) => (
          <Broad
            key={x}
            x={x}
            y={286 + ((i * 23) % 40) + (i === 0 || i === 6 ? 60 : 0)}
            h={86 + ((i * 17) % 30)}
            seed={50 + i}
            leaf={i % 2 === 0 ? lime : limeLight}
            trunk="#b5a283"
          />
        ))}
      </g>

      {/* The waterfall: a pale sheet with streaks falling through it. */}
      <path d="M770 262L950 262L986 648L736 648Z" fill="url(#sprd-fall)" />
      <g clipPath="url(#sprd-clip)">
        <Fall
          seed={5}
          count={30}
          x0={760}
          x1={940}
          y0={250}
          y1={20}
          dx={0}
          dy={420}
          dur={2.2}
          o={0.95}
        >
          {(i) => (
            <rect
              width={3 + (i % 4)}
              height={46 + ((i * 9) % 50)}
              rx="2"
              fill="url(#sprd-streak)"
            />
          )}
        </Fall>
        <Fall
          seed={8}
          count={20}
          x0={770}
          x1={930}
          y0={260}
          y1={20}
          dx={0}
          dy={420}
          dur={3.4}
          o={0.7}
        >
          {(i) => (
            <rect
              width={8 + (i % 3) * 2}
              height={70 + ((i * 11) % 60)}
              rx="4"
              fill="url(#sprd-streak)"
            />
          )}
        </Fall>
      </g>
      <path d="M770 262L736 648L764 648L792 262Z" fill="#ffffff" opacity="0.25" />

      {/* The rainbow, faint, over the spray. */}
      <g fill="none" strokeWidth="14" opacity="0.28">
        <path d="M520 660A320 320 0 0 1 1160 660" stroke="#e46a6a" />
        <path d="M534 660A306 306 0 0 1 1146 660" stroke="#f3a85a" />
        <path d="M548 660A292 292 0 0 1 1132 660" stroke="#f3e05a" />
        <path d="M562 660A278 278 0 0 1 1118 660" stroke="#7cc46a" />
        <path d="M576 660A264 264 0 0 1 1104 660" stroke="#6aa9e4" />
      </g>

      {/* The pool, mist and spray. */}
      <ellipse cx="860" cy="690" rx="330" ry="60" fill="#4c9fc6" />
      <ellipse cx="860" cy="680" rx="250" ry="32" fill="#8cc9e0" />
      <ellipse cx="850" cy="672" rx="170" ry="16" fill="#f2fafd" opacity="0.8" />
      {[
        { x: 740, y: 700, w: 90, d: 6 },
        { x: 880, y: 712, w: 140, d: 8 },
        { x: 1000, y: 690, w: 80, d: 5 },
      ].map((s) => (
        <ellipse
          key={s.x}
          cx={s.x}
          cy={s.y}
          rx={s.w}
          ry="5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          className="sc-ripple"
          style={motion({ dur: s.d, del: -s.d / 2 })}
        />
      ))}
      <g className="sc-pulse" style={motion({ dur: 7 })}>
        <ellipse cx="850" cy="650" rx="260" ry="80" fill="url(#sprd-mist)" />
      </g>
      <g className="sc-drift" style={motion({ dur: 22, dx: 40, dy: -14 })}>
        <ellipse cx="920" cy="630" rx="200" ry="60" fill="url(#sprd-mist)" opacity="0.7" />
      </g>
      <Stars seed={4} count={28} x0={720} x1={1010} y0={560} y1={680} fill="#ffffff" big={3} />

      {/* The meadow and its flowers. */}
      <path
        d="M-100 1100L-100 690C200 664 480 690 620 700C760 740 1000 740 1100 700C1280 668 1500 676 1700 660L1700 1100Z"
        fill="url(#sprd-meadow)"
      />
      <Grass seed={2} count={150} x0={-20} x1={1620} y0={760} y1={1000} len={70} color="#4f8a30" />
      <Flowers
        seed={7}
        count={110}
        x0={0}
        x1={1600}
        y0={740}
        y1={1000}
        colors={["#8c6bc8", "#f3d65a", "#8c6bc8", "#ffffff"]}
        size={6}
      />
      <Bush x={470} y={730} w={110} leaf={["#4f8a30", "#6fa93a", "#9acb52"]} />
      <Bush x={1230} y={720} w={120} leaf={["#4f8a30", "#6fa93a", "#9acb52"]} />
      <Bush x={190} y={820} w={160} leaf={["#4f8a30", "#6fa93a", "#9acb52"]} />

      {/* Beeches, bright with new leaves, frame the picture. */}
      <Broad x={230} y={900} h={470} seed={61} leaf={lime} trunk="#8c8c84" wide={110} />
      <Broad x={1430} y={910} h={500} seed={62} leaf={limeLight} trunk="#8c8c84" wide={110} />
      <Broad x={1090} y={760} h={190} seed={63} leaf={lime} trunk="#8c8c84" />
      <Bush x={1330} y={930} w={190} leaf={["#4f8a30", "#6fa93a", "#9acb52"]} />
      <Flowers
        seed={19}
        count={36}
        x0={0}
        x1={1600}
        y0={900}
        y1={1000}
        colors={["#8c6bc8", "#f3d65a"]}
        size={9}
      />
      {Array.from({ length: 4 }, (_, i) => (
        <circle
          key={i}
          cx={560 + r(500)}
          cy={880 + r(80)}
          r="1.6"
          fill="#ffffff"
          opacity="0.8"
          className="sc-twinkle"
          style={motion({ dur: 3 + i, del: -i })}
        />
      ))}
    </Canvas>
  );
}
