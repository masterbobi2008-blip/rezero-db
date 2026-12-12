import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SignInResult } from "../api/client";
import { SignIn } from "./SignIn";

afterEach(cleanup);

function open(result: SignInResult = { ok: true }, ended = false) {
  const submit = vi.fn<(name: string, passphrase: string) => Promise<SignInResult>>(() =>
    Promise.resolve(result),
  );
  const done = vi.fn();
  render(<SignIn ended={ended} submit={submit} done={done} />);
  return { submit, done };
}

function fill(name: string, passphrase: string) {
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("Passphrase"), { target: { value: passphrase } });
}

describe("the sign-in form", () => {
  it("is a real form a password manager can fill", () => {
    open();
    const name = screen.getByLabelText("Name");
    expect(name.getAttribute("autocomplete")).toBe("username");
    expect(name.getAttribute("autocapitalize")).toBe("none");
    expect(name.getAttribute("spellcheck")).toBe("false");
    const pass = screen.getByLabelText("Passphrase");
    expect(pass.getAttribute("type")).toBe("password");
    expect(pass.getAttribute("autocomplete")).toBe("current-password");
    expect(pass.closest("form")).not.toBeNull();
    // Paste is never blocked.
    expect(pass.getAttribute("onpaste")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign in" }).getAttribute("type")).toBe("submit");
  });

  it("shows and hides the passphrase", () => {
    open();
    const pass = screen.getByLabelText("Passphrase");
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(pass.getAttribute("type")).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(pass.getAttribute("type")).toBe("password");
  });

  it("sends the name and passphrase, then says it's done", async () => {
    const { submit, done } = open();
    fill("  made-up ", "a made-up passphrase here");
    fireEvent.submit(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => {
      expect(done).toHaveBeenCalledTimes(1);
    });
    expect(submit).toHaveBeenCalledWith("made-up", "a made-up passphrase here");
  });

  it("announces a wrong passphrase", async () => {
    const { done } = open({ ok: false, why: "wrong" });
    fill("made-up", "not it");
    fireEvent.submit(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "That name and passphrase don’t match.",
    );
    expect(done).not.toHaveBeenCalled();
  });

  it("announces the wait in Go's words", async () => {
    open({ ok: false, why: "slow", wait: "Too many tries. Try again in 2 minutes." });
    fill("made-up", "not it");
    fireEvent.submit(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Too many tries. Try again in 2 minutes.",
    );
  });

  it("says when the server can't be reached", async () => {
    open({ ok: false, why: "offline" });
    fill("made-up", "x");
    fireEvent.submit(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t reach the server.");
  });

  it("asks for both fields without sending anything", () => {
    const { submit } = open();
    fill("made-up", "");
    fireEvent.submit(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert").textContent).toBe("Fill in both.");
    expect(submit).not.toHaveBeenCalled();
  });

  it("says so when a session ended", () => {
    open({ ok: true }, true);
    expect(screen.getByText("You were signed out. Sign in to carry on.")).toBeTruthy();
  });
});
