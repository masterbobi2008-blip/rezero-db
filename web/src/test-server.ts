// A stand-in for the API in tests: answers by "METHOD /path", and records
// what was sent. Never a real request.
import { vi } from "vitest";

export interface Sent {
  method: string;
  path: string;
  body: unknown;
}

type Reply = { status: number; body?: unknown } | "offline" | "never";

export function fakeServer(replies: Record<string, Reply>): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", async (request: Request) => {
    const path = new URL(request.url).pathname;
    const text = await request.text();
    sent.push({ method: request.method, path, body: text === "" ? undefined : JSON.parse(text) });
    const reply = replies[`${request.method} ${path}`] ?? { status: 404 };
    if (reply === "offline") throw new TypeError("Failed to fetch");
    if (reply === "never") return new Promise<Response>(() => undefined);
    const json = reply.status >= 400 && reply.status !== 503;
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "Content-Type": json ? "application/problem+json" : "application/json" },
    });
  });
  return sent;
}
