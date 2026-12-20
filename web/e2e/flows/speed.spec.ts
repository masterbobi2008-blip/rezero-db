// How long Home takes in a real browser on Lighthouse's mobile network (PERF-5, phase 29 left it for
// phase 30): 1.6 Mbit/s, 150 ms a trip, a processor four times slower. The time goes into the job
// summary and the report; it does NOT fail the run (a shared runner's clock is too noisy to gate on).
// The gate is `npm run budget` and the API timing in CI's Contract job.
import { homeIsDrawn } from "../support/flows.ts";
import { expect, isPhoneLayout, test } from "../support/test.ts";

test("Home on mobile data and a slow processor: how long until it is usable", async ({
  page,
  context,
}) => {
  test.skip(!isPhoneLayout(page), "measured at phone size");
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const started = Date.now();
  await page.goto("/");
  await homeIsDrawn(page);
  const seconds = (Date.now() - started) / 1000;
  test.info().annotations.push({
    type: "home-speed",
    description: `Home usable after ${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(seconds)} s (phone size, 1.6 Mbit/s, 150 ms a trip, processor 4x slower)`,
  });
  // Only a sanity limit, so a hang is a failure: the budget's own limit is 2 s without the processor.
  expect(seconds).toBeLessThan(30);
});
