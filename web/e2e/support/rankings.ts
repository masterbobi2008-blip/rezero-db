// Rankings as the made-up data can't show them (phase 41): a shared rank, very long names, and the
// first day. The unit tests' made-up stories stand in for the API's answer.
import { noScores, sampleRankings } from "../../src/pages/rankings/fixture.ts";

export { noScores };

const longNames: Record<number, string> = {
  1: "The Night the Bells Rang Over the Harbour and Nobody in the Town Could Say Why It Went On",
  2: "The Lantern Keeper's Long Night on the Farthest Rock",
  4: "The Cartographer Meets Cats, Then More Cats, and Loses the Only Good Map",
};

export const longRankings = {
  ...sampleRankings,
  stories: sampleRankings.stories.map((s) => ({ ...s, title: longNames[s.rank] ?? s.title })),
};
