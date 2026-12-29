import type { RubricView } from "../../api/calls";

// A made-up stand-in for the server’s answer, for tests only (the app never imports it): what Go
// answers for the made-up journey, with a Draft and a story kept at 10.00.

export const sampleRubric: RubricView = {
  code: "v3",
  formula: {
    form: "fraction",
    line: "Score = Yield + Craft",
    said: "Score equals 5 times Top plus 2 times Mid plus Low, divided by 4, plus Craft. The fraction is called Yield.",
  },
  latest: "story-11",
  like: {
    formula: {
      form: "fraction",
      line: "Score = Yield + Craft",
      said: "Score equals 5 times Top plus 2 times Mid plus Low, divided by 4, plus Craft. The fraction is called Yield.",
    },
    parts: [
      {
        from: "0",
        name: "Character",
        to: "5",
      },
      {
        from: "0",
        name: "World",
        to: "5",
      },
      {
        from: "0",
        name: "Reach",
        to: "5",
      },
      {
        from: "−3",
        name: "Craft",
        to: "1",
      },
    ],
  },
  line: "v3, Current since 28 Nov 2026",
  parts: [
    {
      code: "character",
      edit: {
        from: "0",
        items: [
          {
            name: "Focus",
            worth: "0.50",
          },
          {
            name: "Interiority",
            worth: "0.75",
          },
          {
            name: "New (canon)",
            worth: "1.00",
          },
          {
            name: "Pressure",
            worth: "1.25",
          },
          {
            name: "Origin",
            worth: "1.50",
          },
        ],
        name: "Character",
        nameFixed: true,
        note: "Substance adds −0.25 to +0.25, by page share.",
        stamp: "3b89c445985f2e19",
        text: "",
        to: "5",
      },
      gave: "You gave 0.00 to 5.00, 2.50 on average.",
      id: "v3-character",
      items: [
        {
          below: false,
          name: "Focus",
          share: "10",
          worth: "0.50",
        },
        {
          below: false,
          name: "Interiority",
          share: "15",
          worth: "0.75",
        },
        {
          below: false,
          name: "New (canon)",
          share: "20",
          worth: "1.00",
        },
        {
          below: false,
          name: "Pressure",
          share: "25",
          worth: "1.25",
        },
        {
          below: false,
          name: "Origin",
          share: "30",
          worth: "1.50",
        },
      ],
      name: "Character",
      note: "Substance adds −0.25 to +0.25, by page share.",
      range: "0 to 5",
      spread: [
        {
          average: "68.75",
          bars: [
            {
              below: false,
              length: "62.5",
              start: "37.5",
            },
          ],
          highest: {
            label: "5.00 highest, open The Lantern Keeper's Errand",
            story: "story-1",
            value: "5.00",
          },
          lowest: {
            label: "0.00 lowest, open A Quiet Morning at Saltmere",
            story: "story-0",
            value: "0.00",
          },
          mean: "2.50",
        },
      ],
      text: [],
      track: {
        length: "62.5",
        start: "37.5",
      },
    },
    {
      code: "world",
      edit: {
        from: "0",
        items: [
          {
            name: "Detail",
            worth: "0.50",
          },
          {
            name: "Explained",
            worth: "0.75",
          },
          {
            name: "New (canon)",
            worth: "1.00",
          },
          {
            name: "History",
            worth: "1.25",
          },
          {
            name: "Rules",
            worth: "1.50",
          },
        ],
        name: "World",
        nameFixed: true,
        note: "Substance adds −0.25 to +0.25, by page share.",
        stamp: "15bf1cdf14c23be4",
        text: "",
        to: "5",
      },
      gave: "You gave 0.00 to 4.90, 2.64 on average.",
      id: "v3-world",
      items: [
        {
          below: false,
          name: "Detail",
          share: "10",
          worth: "0.50",
        },
        {
          below: false,
          name: "Explained",
          share: "15",
          worth: "0.75",
        },
        {
          below: false,
          name: "New (canon)",
          share: "20",
          worth: "1.00",
        },
        {
          below: false,
          name: "History",
          share: "25",
          worth: "1.25",
        },
        {
          below: false,
          name: "Rules",
          share: "30",
          worth: "1.50",
        },
      ],
      name: "World",
      note: "Substance adds −0.25 to +0.25, by page share.",
      range: "0 to 5",
      spread: [
        {
          average: "70.5",
          bars: [
            {
              below: false,
              length: "61.25",
              start: "37.5",
            },
          ],
          highest: {
            label: "4.90 highest, open A Map with No Roads",
            story: "story-9",
            value: "4.90",
          },
          lowest: {
            label: "0.00 lowest, open A Quiet Morning at Saltmere",
            story: "story-0",
            value: "0.00",
          },
          mean: "2.64",
        },
      ],
      text: [],
      track: {
        length: "62.5",
        start: "37.5",
      },
    },
    {
      code: "reach",
      edit: {
        from: "0",
        items: [
          {
            name: "Anchored",
            worth: "0.50",
          },
          {
            name: "Linked",
            worth: "0.75",
          },
          {
            name: "Bridges",
            worth: "1.00",
          },
          {
            name: "Reframes",
            worth: "1.25",
          },
          {
            name: "Required",
            worth: "1.50",
          },
        ],
        name: "Reach",
        nameFixed: true,
        note: "All but Anchored need canon. Substance adds −0.25 to +0.25, by page share.",
        stamp: "f63265c6bec6009d",
        text: "",
        to: "5",
      },
      gave: "You gave 0.00 to 5.00, 2.26 on average.",
      id: "v3-reach",
      items: [
        {
          below: false,
          name: "Anchored",
          share: "10",
          worth: "0.50",
        },
        {
          below: false,
          name: "Linked",
          share: "15",
          worth: "0.75",
        },
        {
          below: false,
          name: "Bridges",
          share: "20",
          worth: "1.00",
        },
        {
          below: false,
          name: "Reframes",
          share: "25",
          worth: "1.25",
        },
        {
          below: false,
          name: "Required",
          share: "30",
          worth: "1.50",
        },
      ],
      name: "Reach",
      note: "All but Anchored need canon. Substance adds −0.25 to +0.25, by page share.",
      range: "0 to 5",
      spread: [
        {
          average: "65.75",
          bars: [
            {
              below: false,
              length: "62.5",
              start: "37.5",
            },
          ],
          highest: {
            label: "5.00 highest, open The Lantern Keeper's Errand",
            story: "story-1",
            value: "5.00",
          },
          lowest: {
            label: "0.00 lowest, open A Quiet Morning at Saltmere",
            story: "story-0",
            value: "0.00",
          },
          mean: "2.26",
        },
      ],
      text: [],
      track: {
        length: "62.5",
        start: "37.5",
      },
    },
    {
      code: "craft",
      edit: {
        from: "−3",
        items: [
          {
            name: "Fanservice premise",
            worth: "−1.00",
          },
          {
            name: "Out of character",
            worth: "−1.00",
          },
          {
            name: "Tropes, up to",
            worth: "−1.00",
          },
          {
            name: "Amplified",
            worth: "0.50",
          },
          {
            name: "Elevated",
            worth: "0.50",
          },
        ],
        name: "Craft",
        nameFixed: true,
        note: "Elevated needs Amplified. Translation quality never counts.",
        stamp: "a58a8de7028c708c",
        text: "",
        to: "1",
      },
      gave: "You gave −2.50 to 1.00, −0.22 on average.",
      id: "v3-craft",
      items: [
        {
          below: true,
          name: "Fanservice premise",
          share: "25",
          worth: "−1.0",
        },
        {
          below: true,
          name: "Out of character",
          share: "25",
          worth: "−1.0",
        },
        {
          below: true,
          name: "Tropes, up to",
          share: "25",
          worth: "−1.0",
        },
        {
          below: false,
          name: "Amplified",
          share: "12.5",
          worth: "+0.5",
        },
        {
          below: false,
          name: "Elevated",
          share: "12.5",
          worth: "+0.5",
        },
      ],
      name: "Craft",
      note: "Elevated needs Amplified. Translation quality never counts.",
      range: "−3 to +1",
      spread: [
        {
          average: "34.75",
          bars: [
            {
              below: true,
              length: "31.25",
              start: "6.25",
            },
            {
              below: false,
              length: "12.5",
              start: "37.5",
            },
          ],
          highest: {
            label: "1.00 highest, open Paper Boats",
            story: "story-11",
            value: "1.00",
          },
          lowest: {
            label: "−2.50 lowest, open The Borrowed Umbrella",
            story: "story-3",
            value: "−2.50",
          },
          mean: "−0.22",
        },
      ],
      text: [],
      track: {
        length: "50",
        start: "0",
      },
    },
  ],
  rules: [
    "Top, Mid and Low are Character, World and Reach, sorted from high to low. The score is kept between 0 and 10.",
    "Worth it is No only when Craft is −2 or lower and Yield is under 3. Otherwise it is Yes.",
  ],
  scoring: {
    average: "5.71",
    groups: [
      {
        band: 7,
        count: 1,
        key: "9-10",
        label: "9–10: 1 story. Open on Stats",
        range: "9–10",
        share: "25",
      },
      {
        band: 6,
        count: 1,
        key: "8-8.99",
        label: "8–8.99: 1 story. Open on Stats",
        range: "8–8.99",
        share: "25",
      },
      {
        band: 5,
        count: 4,
        key: "6-7.99",
        label: "6–7.99: 4 stories. Open on Stats",
        range: "6–7.99",
        share: "100",
      },
      {
        band: 4,
        count: 2,
        key: "5-5.99",
        label: "5–5.99: 2 stories. Open on Stats",
        range: "5–5.99",
        share: "50",
      },
      {
        band: 3,
        count: 0,
        key: "4-4.99",
        label: "4–4.99: 0 stories. Open on Stats",
        range: "4–4.99",
        share: "0",
      },
      {
        band: 2,
        count: 0,
        key: "2-3.99",
        label: "2–3.99: 0 stories. Open on Stats",
        range: "2–3.99",
        share: "0",
      },
      {
        band: 1,
        count: 2,
        key: "0-1.99",
        label: "0–1.99: 2 stories. Open on Stats",
        range: "0–1.99",
        share: "50",
      },
    ],
    rated: "10",
    ratedLabel: "rated with v3",
    ten: "1",
    unscored: {
      heading: "6 stories without a score",
      reasons: [
        {
          kind: "noted",
          reason: "Waiting for the full text.",
          stories: [
            {
              id: "story-14",
              title: "The Kite Tournament",
            },
            {
              id: "story-12",
              title: "The Silver Thimble",
            },
          ],
          words: "2 stories",
        },
        {
          kind: "noted",
          reason: "Skipped, so there is nothing to score.",
          stories: [
            {
              id: "story-5",
              title: "A Recipe for Glasswater Pie",
            },
          ],
          words: "1 story",
        },
        {
          kind: "none",
          reason: "No reason noted",
          stories: [
            {
              id: "story-13",
              title: "An Evening of Riddles",
              version: 1,
            },
            {
              id: "story-15",
              title: "Footsteps in the Archive",
              version: 1,
            },
            {
              id: "story-10",
              title: "The Last Tea of Summer",
              version: 1,
            },
          ],
          words: "3 stories",
        },
      ],
    },
    worth: {
      label: "worth it, 1 not",
      not: [
        {
          id: "story-3",
          title: "The Borrowed Umbrella",
        },
      ],
      value: "9",
    },
  },
  stories: [
    {
      fraction: {
        craft: "0.80",
        low: "4.80",
        mid: "5.00",
        minus: false,
        top: "5.00",
        yield: "9.95",
      },
      how: "kept at",
      id: "story-1",
      line: "",
      parts: [
        {
          line: "5.00, its Top",
          place: "Top",
          value: "5.00",
        },
        {
          line: "4.80, its Low",
          place: "Low",
          value: "4.80",
        },
        {
          line: "5.00, its Mid",
          place: "Mid",
          value: "5.00",
        },
        {
          line: "0.80",
          place: "",
          value: "0.80",
        },
      ],
      said: "Score equals 5 times 5.00 plus 2 times 5.00 plus 4.80, divided by 4, plus 0.80. Yield is 9.95. Kept at 10.00.",
      score: {
        band: {
          label: "Score band 9–10",
          name: "sapphire",
          number: 7,
          range: "9–10",
        },
        exact: "10",
        shown: "10.00",
      },
      sum: "10.75",
      title: "The Lantern Keeper's Errand",
      worthIt: "Worth it: Yes",
    },
    {
      fraction: {
        craft: "0.30",
        low: "1.30",
        mid: "2.70",
        minus: false,
        top: "4.90",
        yield: "7.80",
      },
      how: "",
      id: "story-9",
      line: "",
      parts: [
        {
          line: "1.30, its Low",
          place: "Low",
          value: "1.30",
        },
        {
          line: "4.90, its Top",
          place: "Top",
          value: "4.90",
        },
        {
          line: "2.70, its Mid",
          place: "Mid",
          value: "2.70",
        },
        {
          line: "0.30",
          place: "",
          value: "0.30",
        },
      ],
      said: "Score equals 5 times 4.90 plus 2 times 2.70 plus 1.30, divided by 4, plus 0.30. Yield is 7.80. Shown as 8.10.",
      score: {
        band: {
          label: "Score band 8–8.99",
          name: "ocean",
          number: 6,
          range: "8–8.99",
        },
        exact: "8.1",
        shown: "8.10",
      },
      sum: "",
      title: "A Map with No Roads",
      worthIt: "Worth it: Yes",
    },
    {
      fraction: {
        craft: "0.50",
        low: "1.20",
        mid: "2.80",
        minus: false,
        top: "4.40",
        yield: "7.20",
      },
      how: "",
      id: "story-4",
      line: "",
      parts: [
        {
          line: "2.80, its Mid",
          place: "Mid",
          value: "2.80",
        },
        {
          line: "4.40, its Top",
          place: "Top",
          value: "4.40",
        },
        {
          line: "1.20, its Low",
          place: "Low",
          value: "1.20",
        },
        {
          line: "0.50",
          place: "",
          value: "0.50",
        },
      ],
      said: "Score equals 5 times 4.40 plus 2 times 2.80 plus 1.20, divided by 4, plus 0.50. Yield is 7.20. Shown as 7.70.",
      score: {
        band: {
          label: "Score band 6–7.99",
          name: "teal",
          number: 5,
          range: "6–7.99",
        },
        exact: "7.7",
        shown: "7.70",
      },
      sum: "",
      title: "Letters from Oakhurst Ferry",
      worthIt: "Worth it: Yes",
    },
    {
      fraction: {
        craft: "0.50",
        low: "2.10",
        mid: "2.70",
        minus: true,
        top: "4.90",
        yield: "8.00",
      },
      how: "",
      id: "story-7",
      line: "",
      parts: [
        {
          line: "4.90, its Top",
          place: "Top",
          value: "4.90",
        },
        {
          line: "2.70, its Mid",
          place: "Mid",
          value: "2.70",
        },
        {
          line: "2.10, its Low",
          place: "Low",
          value: "2.10",
        },
        {
          line: "−0.50",
          place: "",
          value: "−0.50",
        },
      ],
      said: "Score equals 5 times 4.90 plus 2 times 2.70 plus 2.10, divided by 4, minus 0.50. Yield is 8.00. Shown as 7.50.",
      score: {
        band: {
          label: "Score band 6–7.99",
          name: "teal",
          number: 5,
          range: "6–7.99",
        },
        exact: "7.5",
        shown: "7.50",
      },
      sum: "",
      title: "Snow on the Weir",
      worthIt: "Worth it: Yes",
    },
    {
      fraction: {
        craft: "1.00",
        low: "2.10",
        mid: "2.70",
        minus: false,
        top: "3.30",
        yield: "6.00",
      },
      how: "",
      id: "story-11",
      line: "",
      parts: [
        {
          line: "2.70, its Mid",
          place: "Mid",
          value: "2.70",
        },
        {
          line: "2.10, its Low",
          place: "Low",
          value: "2.10",
        },
        {
          line: "3.30, its Top",
          place: "Top",
          value: "3.30",
        },
        {
          line: "1.00",
          place: "",
          value: "1.00",
        },
      ],
      said: "Score equals 5 times 3.30 plus 2 times 2.70 plus 2.10, divided by 4, plus 1.00. Yield is 6.00. Shown as 7.00.",
      score: {
        band: {
          label: "Score band 6–7.99",
          name: "teal",
          number: 5,
          range: "6–7.99",
        },
        exact: "7",
        shown: "7.00",
      },
      sum: "",
      title: "Paper Boats",
      worthIt: "Worth it: Yes",
    },
    {
      fraction: {
        craft: "0.00",
        low: "0.60",
        mid: "2.40",
        minus: false,
        top: "3.80",
        yield: "6.10",
      },
      how: "",
      id: "story-8",
      line: "",
      parts: [
        {
          line: "0.60, its Low",
          place: "Low",
          value: "0.60",
        },
        {
          line: "3.80, its Top",
          place: "Top",
          value: "3.80",
        },
        {
          line: "2.40, its Mid",
          place: "Mid",
          value: "2.40",
        },
        {
          line: "0.00",
          place: "",
          value: "0.00",
        },
      ],
      said: "Score equals 5 times 3.80 plus 2 times 2.40 plus 0.60, divided by 4, plus 0.00. Yield is 6.10. Shown as 6.10.",
      score: {
        band: {
          label: "Score band 6–7.99",
          name: "teal",
          number: 5,
          range: "6–7.99",
        },
        exact: "6.1",
        shown: "6.10",
      },
      sum: "",
      title: "The Ferryman's Wager",
      worthIt: "Worth it: Yes",
    },
    {
      fraction: {
        craft: "1.00",
        low: "1.60",
        mid: "1.80",
        minus: true,
        top: "4.20",
        yield: "6.55",
      },
      how: "",
      id: "story-6",
      line: "",
      parts: [
        {
          line: "4.20, its Top",
          place: "Top",
          value: "4.20",
        },
        {
          line: "1.60, its Low",
          place: "Low",
          value: "1.60",
        },
        {
          line: "1.80, its Mid",
          place: "Mid",
          value: "1.80",
        },
        {
          line: "−1.00",
          place: "",
          value: "−1.00",
        },
      ],
      said: "Score equals 5 times 4.20 plus 2 times 1.80 plus 1.60, divided by 4, minus 1.00. Yield is 6.55. Shown as 5.55.",
      score: {
        band: {
          label: "Score band 5–5.99",
          name: "green",
          number: 4,
          range: "5–5.99",
        },
        exact: "5.55",
        shown: "5.55",
      },
      sum: "",
      title: "The Clockmaker's Holiday",
      worthIt: "Worth it: Yes",
    },
    {
      fraction: {
        craft: "0.20",
        low: "1.20",
        mid: "2.40",
        minus: false,
        top: "2.70",
        yield: "4.875",
      },
      how: "shown as",
      id: "story-2",
      line: "",
      parts: [
        {
          line: "2.40, its Mid",
          place: "Mid",
          value: "2.40",
        },
        {
          line: "1.20, its Low",
          place: "Low",
          value: "1.20",
        },
        {
          line: "2.70, its Top",
          place: "Top",
          value: "2.70",
        },
        {
          line: "0.20",
          place: "",
          value: "0.20",
        },
      ],
      said: "Score equals 5 times 2.70 plus 2 times 2.40 plus 1.20, divided by 4, plus 0.20. Yield is 4.875. Shown as 5.08.",
      score: {
        band: {
          label: "Score band 5–5.99",
          name: "green",
          number: 4,
          range: "5–5.99",
        },
        exact: "5.075",
        shown: "5.08",
      },
      sum: "5.075",
      title: "Rain over Brindle Hollow",
      worthIt: "Worth it: Yes",
    },
    {
      fraction: {
        craft: "2.50",
        low: "0.90",
        mid: "1.10",
        minus: true,
        top: "1.40",
        yield: "2.525",
      },
      how: "shown as",
      id: "story-3",
      line: "",
      parts: [
        {
          line: "1.10, its Mid",
          place: "Mid",
          value: "1.10",
        },
        {
          line: "0.90, its Low",
          place: "Low",
          value: "0.90",
        },
        {
          line: "1.40, its Top",
          place: "Top",
          value: "1.40",
        },
        {
          line: "−2.50",
          place: "",
          value: "−2.50",
        },
      ],
      said: "Score equals 5 times 1.40 plus 2 times 1.10 plus 0.90, divided by 4, minus 2.50. Yield is 2.525. Shown as 0.03.",
      score: {
        band: {
          label: "Score band 0–1.99",
          name: "red",
          number: 1,
          range: "0–1.99",
        },
        exact: "0.025",
        shown: "0.03",
      },
      sum: "0.025",
      title: "The Borrowed Umbrella",
      worthIt: "Worth it: No",
    },
    {
      fraction: {
        craft: "1.00",
        low: "0.00",
        mid: "0.00",
        minus: true,
        top: "0.00",
        yield: "0.00",
      },
      how: "kept at",
      id: "story-0",
      line: "",
      parts: [
        {
          line: "0.00, its Top",
          place: "Top",
          value: "0.00",
        },
        {
          line: "0.00, its Mid",
          place: "Mid",
          value: "0.00",
        },
        {
          line: "0.00, its Low",
          place: "Low",
          value: "0.00",
        },
        {
          line: "−1.00",
          place: "",
          value: "−1.00",
        },
      ],
      said: "Score equals 5 times 0.00 plus 2 times 0.00 plus 0.00, divided by 4, minus 1.00. Yield is 0.00. Kept at 0.00.",
      score: {
        band: {
          label: "Score band 0–1.99",
          name: "red",
          number: 1,
          range: "0–1.99",
        },
        exact: "0",
        shown: "0.00",
      },
      sum: "−1.00",
      title: "A Quiet Morning at Saltmere",
      worthIt: "Worth it: Yes",
    },
  ],
  tabs: {
    current: "v3 Current",
    parts: "4 parts",
    rated: "10 rated",
  },
  title: "Sidecontent Rating Index",
  versions: [
    {
      code: "v3",
      compare: [],
      deleteTitle: "",
      formula: "Score = Yield + Craft",
      line: "10 ratings, since 28 Nov 2026",
      name: "Sidecontent Rating Index v3",
      stamp: "e4f488f8dffd0212",
      status: "current",
    },
    {
      code: "v4",
      compare: [
        {
          after: "3",
          label: "Stories with a score",
          now: "10",
        },
        {
          after: "13",
          label: "Stories without a score",
          now: "6",
        },
        {
          after: "7.85",
          label: "Average score",
          now: "5.71",
        },
        {
          after: "0",
          label: "At 10.00",
          now: "1",
        },
      ],
      deleteTitle: "Delete v4 and its 3 ratings?",
      formula: "Score = Yield + Craft",
      line: "3 ratings",
      name: "Sidecontent Rating Index v4",
      stamp: "0045125e286d62a8",
      status: "draft",
    },
    {
      code: "v2",
      compare: [
        {
          after: "8",
          label: "Stories with a score",
          now: "10",
        },
        {
          after: "8",
          label: "Stories without a score",
          now: "6",
        },
        {
          after: "5.0",
          label: "Average score",
          now: "5.71",
        },
        {
          after: "0",
          label: "At 10.00",
          now: "1",
        },
      ],
      deleteTitle: "",
      formula: "Score = Psychology + Lore + Delivery",
      line: "8 ratings",
      name: "The Observer's Refined Index v2",
      stamp: "37e4487613529b81",
      status: "archived",
    },
  ],
};

/** Before the first rating. */
export const unrated: RubricView = {
  ...sampleRubric,
  tabs: { ...sampleRubric.tabs, rated: "0 rated" },
  parts: sampleRubric.parts.map((part) => ({
    ...part,
    spread: [],
    gave: "You haven’t rated anything with it yet.",
  })),
  stories: [],
  latest: undefined,
};

/** Another formula as the Current one: its parts on one line, without items. */
export const summed: RubricView = {
  ...sampleRubric,
  code: "v2",
  title: "The Observer’s Refined Index",
  line: "v2, Current",
  formula: {
    form: "line",
    line: "Score = Psychology + Lore + Delivery",
    said: "Score equals Psychology plus Lore plus Delivery.",
  },
  rules: ["The parts are added up. The score is kept between 0 and 10."],
  parts: sampleRubric.parts.slice(0, 3).map((part, i) => ({
    ...part,
    name: ["Psychology", "Lore", "Delivery"][i] ?? "",
    items: [],
    note: undefined,
    text: ["Made-up words about this part."],
    edit: { ...part.edit, items: [], note: "", text: "Made-up words about this part." },
  })),
  stories: sampleRubric.stories.map((story) => ({
    ...story,
    fraction: undefined,
    said: "Score equals 2.7 plus 1.4 plus 0.5. Shown as 4.60.",
    line: "Score = 2.7 + 1.4 + 0.5",
    worthIt: "",
    parts: story.parts.slice(0, 3).map(({ value }) => ({ value, place: "", line: value })),
  })),
  scoring: { ...sampleRubric.scoring, worth: { value: "", label: "", not: [] } },
};

/** Every story has a score: the part about the others isn’t there. */
export const allRated: RubricView = {
  ...sampleRubric,
  scoring: { ...sampleRubric.scoring, unscored: { heading: "", reasons: [] } },
};
