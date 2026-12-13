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
} from "./kit";

const blossom = ["#eab6c5", "#f8dde5", "#ffffff"] as const;
const blossomLight = ["#f0d3da", "#fbeef1", "#ffffff"] as const;
const green = ["#5c9438", "#6fa544", "#9ccc62"] as const;

/**
 * Spring morning: an orchard in blossom. A low sun warms a pale sky, hills
 * fade into haze, rows of white and pink fruit trees climb a hillside past a
 * stone path, and petals drift down on the wind. Motion: the petals (two
 * depths), a few clouds sliding very slowly, grass swaying.
 */
export default function SpringMorning() {
  const r = rng(12);
  const rows = [
    { y: 590, h: 120, xs: [220, 350, 480, 610, 730, 1130, 1260, 1390, 1520] },
    { y: 690, h: 190, xs: [420, 640, 1250, 1450] },
    { y: 820, h: 300, xs: [190, 1400] },
  ];
  return (
    <Canvas>
      <defs>
        <Linear
          id="sprm-sky"
          list={[
            [0, "#8fb9dc"],
            [0.5, "#cfe0ea"],
            [1, "#f8e1cc"],
          ]}
        />
        <Linear
          id="sprm-hill"
          list={[
            [0, "#a8d46f"],
            [1, "#7fb349"],
          ]}
        />
        <Radial
          id="sprm-sun"
          list={[
            [0, "#fff6d8", 1],
            [0.3, "#ffe6b0", 0.55],
            [1, "#ffe6b0", 0],
          ]}
        />
        <Soft id="sprm-haze" color="#ffffff" o={0.7} />
      </defs>

      <rect width="1600" height="700" fill="url(#sprm-sky)" />
      <circle cx="1000" cy="480" r="380" fill="url(#sprm-sun)" />
      <circle cx="1000" cy="480" r="52" fill="#fffbe8" />

      <g className="sc-drift" style={motion({ dur: 120, dx: 110 })}>
        <Cloud x={300} y={190} s={120} o={0.85} shade="#e3d6d8" />
        <Cloud x={1200} y={130} s={90} o={0.8} shade="#e3d6d8" />
      </g>
      <g className="sc-drift" style={motion({ dur: 150, dx: -90, del: -40 })}>
        <Cloud x={760} y={290} s={70} o={0.6} shade="#e8dcd6" />
      </g>

      {/* Hills, each hazier the farther away. */}
      <path d={ridge(3, 470, 26)} fill="#b7cde0" />
      <path d={ridge(11, 510, 24)} fill="#a9c7b8" />
      <ellipse cx="800" cy="520" rx="900" ry="50" fill="url(#sprm-haze)" />
      <path d={ridge(5, 550, 26)} fill="#bcd8a0" />
      {/* Tiny far trees in bloom along the ridge. */}
      <g>
        {Array.from({ length: 22 }, (_, i) => (
          <Broad
            key={i}
            x={30 + i * 74 + r(30)}
            y={560 + r(14)}
            h={56 + r(26)}
            seed={100 + i}
            leaf={i % 3 === 0 ? blossomLight : ["#cfe3a6", "#dcecb8", "#eef5d4"]}
            trunk="#7a5e4a"
          />
        ))}
      </g>

      {/* The hillside the orchard climbs. */}
      <path
        d="M-100 1100L-100 690C240 640 640 616 1000 596C1300 580 1520 590 1700 584L1700 1100Z"
        fill="url(#sprm-hill)"
      />
      <path
        d="M-100 1100L-100 800C260 760 620 740 960 730C1260 722 1500 730 1700 724L1700 1100Z"
        fill="#6fa544"
        opacity="0.5"
      />

      {/* The stone path winds up the hill toward the sun. */}
      <path
        d="M450 1010C540 930 760 900 830 820C890 752 890 700 940 656C976 630 1000 604 1014 586L1028 586C1018 612 998 640 968 668C932 704 930 756 886 818C830 896 740 950 700 1010Z"
        fill="#eadfc6"
      />
      <g fill="#c9c2b5">
        {[
          [580, 960, 50],
          [660, 920, 44],
          [750, 880, 38],
          [830, 826, 34],
          [886, 770, 28],
          [930, 716, 24],
          [968, 670, 18],
        ].map(([x, y, w]) => (
          <rect
            key={`${String(x)}-${String(y)}`}
            x={x}
            y={y}
            width={w}
            height={(w ?? 0) / 3}
            rx="6"
          />
        ))}
      </g>

      {/* Rows of trees in blossom, bigger toward the front. */}
      {rows.map((row, ri) => (
        <g key={ri}>
          {row.xs.map((x, i) => (
            <Broad
              key={x}
              x={x}
              y={row.y + ((i * 17) % 24)}
              h={row.h + ((i * 29) % 30)}
              seed={ri * 20 + i}
              leaf={i % 2 === 0 ? blossom : blossomLight}
              trunk="#6b5040"
            />
          ))}
        </g>
      ))}
      <Bush x={470} y={900} w={150} leaf={green} />
      <Bush x={1080} y={880} w={130} leaf={green} />
      <Bush x={1250} y={780} w={100} leaf={["#5c9438", "#6fa544", "#85bc4f"]} />
      <Bush x={860} y={705} w={80} leaf={["#6fa544", "#85bc4f", "#a6d36a"]} />

      <Grass seed={4} count={150} x0={-20} x1={1620} y0={880} y1={1010} len={90} color="#5c9438" />
      <Flowers
        seed={6}
        count={90}
        x0={0}
        x1={1600}
        y0={780}
        y1={1000}
        colors={["#ffffff", "#f9e07a", "#f6d5de"]}
      />

      {/* Petals on the wind: a far, slow set and a near, larger one. */}
      <g fill="#f8dde5">
        <Fall
          seed={21}
          count={46}
          x0={100}
          x1={1600}
          y0={-40}
          y1={420}
          dx={-330}
          dy={640}
          dur={17}
          rot={380}
          o={0.9}
        >
          {(i) => <ellipse rx={3.5 + (i % 3)} ry={2.2 + (i % 2)} />}
        </Fall>
      </g>
      <g fill="#ffffff">
        <Fall
          seed={33}
          count={16}
          x0={200}
          x1={1600}
          y0={-60}
          y1={300}
          dx={-520}
          dy={900}
          dur={11}
          rot={520}
          o={0.95}
        >
          {(i) => <ellipse rx={7 + (i % 3)} ry={4.4 + (i % 2)} />}
        </Fall>
      </g>
    </Canvas>
  );
}
