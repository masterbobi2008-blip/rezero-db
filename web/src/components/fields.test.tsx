import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "./Checkbox";
import { SearchField } from "./SearchField";
import { Select } from "./Select";
import { Switch } from "./Switch";
import { TextField } from "./TextField";

afterEach(cleanup);

function Controlled(props: Partial<React.ComponentProps<typeof TextField>>) {
  const [value, setValue] = useState("");
  return <TextField label="Name" value={value} onChange={setValue} {...props} />;
}

describe("TextField", () => {
  it("has a visible label, a hint that describes it, and takes typing", async () => {
    const user = userEvent.setup();
    render(<Controlled hint="As on your account" />);
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input.getAttribute("aria-describedby")).toBeTruthy();
    expect(document.getElementById(input.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      "As on your account",
    );
    await user.type(input, "Sofia");
    expect((input as HTMLInputElement).value).toBe("Sofia");
  });

  it("is 44 px tall with a 12 px corner and the 3:1 outline", () => {
    render(<Controlled />);
    const cls = screen.getByRole("textbox", { name: "Name" }).className;
    expect(cls).toContain("min-h-11");
    expect(cls).toContain("rounded-xl");
    expect(cls).toContain("border-edge");
  });

  it("an error marks it invalid, shows words with an icon, and is read with the field", () => {
    render(<Controlled error="Fill in your name." />);
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Fill in your name.")).toBeTruthy();
    const described = document.getElementById(input.getAttribute("aria-describedby") ?? "");
    expect(described?.textContent).toContain("Fill in your name.");
  });

  it("is not invalid without an error", () => {
    render(<Controlled />);
    expect(screen.getByRole("textbox", { name: "Name" }).getAttribute("aria-invalid")).not.toBe(
      "true",
    );
  });

  it("passes the password manager's hints to the input, and never blocks a paste", async () => {
    const user = userEvent.setup();
    render(
      <Controlled
        label="Passphrase"
        name="password"
        type="password"
        autoComplete="current-password"
        autoCapitalize="none"
        spellCheck={false}
      />,
    );
    const input = screen.getByLabelText("Passphrase");
    expect(input.getAttribute("type")).toBe("password");
    expect(input.getAttribute("autocomplete")).toBe("current-password");
    expect(input.getAttribute("name")).toBe("password");
    expect(input.getAttribute("spellcheck")).toBe("false");
    await user.click(input);
    await user.paste("a long pasted phrase");
    expect((input as HTMLInputElement).value).toBe("a long pasted phrase");
  });

  it("can be a number pad field without any maths", () => {
    render(<Controlled label="Pages" inputMode="numeric" />);
    expect(screen.getByRole("textbox", { name: "Pages" }).getAttribute("inputmode")).toBe(
      "numeric",
    );
  });

  it("can be a text area", async () => {
    const user = userEvent.setup();
    render(<Controlled label="Notes" multiline rows={3} />);
    const area = screen.getByRole("textbox", { name: "Notes" });
    expect(area.tagName).toBe("TEXTAREA");
    expect(area.getAttribute("rows")).toBe("3");
    await user.type(area, "one{Enter}two");
    expect((area as HTMLTextAreaElement).value).toBe("one\ntwo");
  });

  it("shows what sits beside it", () => {
    render(<Controlled trailing={<button type="button">Show</button>} />);
    expect(screen.getByRole("button", { name: "Show" })).toBeTruthy();
  });
});

describe("SearchField", () => {
  function Search({ onSubmit }: { onSubmit?: (v: string) => void }) {
    const [value, setValue] = useState("");
    return <SearchField label="Search" value={value} onChange={setValue} onSubmit={onSubmit} />;
  }

  it("clears with its button and with Escape, and submits with Enter", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Search onSubmit={onSubmit} />);
    const box = screen.getByRole("searchbox", { name: "Search" });
    await user.type(box, "almanac");
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenCalledWith("almanac");
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect((box as HTMLInputElement).value).toBe("");
    await user.type(box, "again");
    await user.keyboard("{Escape}");
    expect((box as HTMLInputElement).value).toBe("");
  });
});

describe("Select", () => {
  const options = [
    { id: "dark", label: "Dark" },
    { id: "light", label: "Light" },
    { id: "mono", label: "Black and white" },
  ];
  function Pick({ onChange }: { onChange?: (id: string) => void }) {
    const [value, setValue] = useState<string | null>("dark");
    return (
      <Select
        label="Theme"
        options={options}
        value={value}
        onChange={(id) => {
          setValue(id);
          onChange?.(id);
        }}
      />
    );
  }

  it("opens with the keyboard, moves with the arrows, chooses with Enter and closes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Pick onChange={onChange} />);
    const trigger = screen.getByRole("button", { name: /Theme/ });
    expect(trigger.textContent).toContain("Dark");
    await user.tab();
    await user.keyboard("{Enter}");
    const list = await screen.findByRole("listbox");
    expect(list).toBeTruthy();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("light");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: /Theme/ }).textContent).toContain("Light");
  });

  it("closes with Escape and keeps its value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Pick onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: /Theme/ }));
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("every option is a 44 px target", async () => {
    const user = userEvent.setup();
    render(<Pick />);
    await user.click(screen.getByRole("button", { name: /Theme/ }));
    for (const option of await screen.findAllByRole("option")) {
      expect(option.className).toContain("min-h-11");
    }
  });
});

describe("Checkbox and Switch", () => {
  it("a checkbox toggles with Space and with a click on its label", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    function Box() {
      const [on, setOn] = useState(false);
      return (
        <Checkbox
          isSelected={on}
          onChange={(v) => {
            setOn(v);
            onChange(v);
          }}
          hint="Hidden from lists"
        >
          Set aside
        </Checkbox>
      );
    }
    render(<Box />);
    const box = screen.getByRole("checkbox", { name: /Set aside/ });
    await user.tab();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect((box as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByText("Set aside"));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("a switch is a switch for screen readers and toggles with Space", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    function Toggle() {
      const [on, setOn] = useState(false);
      return (
        <Switch
          isSelected={on}
          onChange={(v) => {
            setOn(v);
            onChange(v);
          }}
        >
          Compact rows
        </Switch>
      );
    }
    render(<Toggle />);
    const toggle = screen.getByRole("switch", { name: "Compact rows" });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    await user.tab();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect((toggle as HTMLInputElement).checked).toBe(true);
  });
});
