import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { clearGlobalCrash, installCrashListeners, useGlobalCrash } from "./global";

afterEach(clearGlobalCrash);

describe("crashes outside React", () => {
  it("catches an uncaught error and an unhandled promise, until cleared", () => {
    const stop = installCrashListeners();
    const { result } = renderHook(() => useGlobalCrash());
    const boom = new Error("made up");
    act(() => {
      window.dispatchEvent(new ErrorEvent("error", { error: boom, filename: "" }));
    });
    expect(result.current).toEqual({ error: boom, kind: "script" });
    act(clearGlobalCrash);
    expect(result.current).toBeNull();
    const event = new Event("unhandledrejection") as PromiseRejectionEvent;
    Object.defineProperty(event, "reason", { value: "a reason" });
    act(() => {
      window.dispatchEvent(event);
    });
    expect(result.current?.kind).toBe("promise");
    stop();
  });

  it("ignores other sites' scripts and the browser's own notices", () => {
    const stop = installCrashListeners();
    const { result } = renderHook(() => useGlobalCrash());
    act(() => {
      window.dispatchEvent(
        new ErrorEvent("error", { error: new Error("x"), filename: "chrome-extension://abc/x.js" }),
      );
      window.dispatchEvent(new ErrorEvent("error", { message: "ResizeObserver loop" }));
    });
    expect(result.current).toBeNull();
    stop();
  });
});
