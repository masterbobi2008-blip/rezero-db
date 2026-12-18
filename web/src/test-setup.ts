// Runs before every test file's tests (phase 26): the device's store and what the app holds about
// it in memory start empty, so a copy or a waiting session from one test never shows in the next.
import { beforeEach } from "vitest";
import { resetKeptForTests } from "./api/kept";
import { resetConnectionForTests } from "./outbox/connection";
import { resetOutboxForTests } from "./outbox/queue";
import { memoryStore, useStoreForTests } from "./sw/store";

beforeEach(() => {
  useStoreForTests(memoryStore());
  resetKeptForTests();
  resetOutboxForTests();
  resetConnectionForTests();
});
