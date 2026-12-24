import { Component, createRef, type ReactNode } from "react";
import type { MotionLevel } from "../../shell/prefs";

// Filtering, sorting and a view change (phase 31, the picks' Motion table). At Full, a row that
// leaves fades out, the others slide to their new places (FLIP: measured before and after, then
// only `transform` animates) and new ones fade in. At Reduced the list fades. At Off, nothing.
// The rows are the elements marked `data-flip`; a class, because only it can measure the page
// just before React changes it.

interface Props {
  /** Changes when the list's contents or order change; anything else is left alone. */
  signature: string;
  motion: MotionLevel;
  className?: string;
  children: ReactNode;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  node: HTMLElement;
}

type Snapshot = Map<string, Box> | null;

const glide = "cubic-bezier(0.2, 0.8, 0.2, 1)";

export class Flip extends Component<Props> {
  private readonly root = createRef<HTMLDivElement>();
  private readonly ghosts = createRef<HTMLDivElement>();

  private rows(): HTMLElement[] {
    return [...(this.root.current?.querySelectorAll<HTMLElement>("[data-flip]") ?? [])];
  }

  private measure(): Map<string, Box> {
    const origin = this.root.current?.getBoundingClientRect();
    const out = new Map<string, Box>();
    if (origin === undefined) return out;
    for (const node of this.rows()) {
      const r = node.getBoundingClientRect();
      out.set(node.dataset.flip ?? "", {
        left: r.left - origin.left,
        top: r.top - origin.top,
        width: r.width,
        height: r.height,
        node,
      });
    }
    return out;
  }

  override getSnapshotBeforeUpdate(previous: Props): Snapshot {
    if (previous.signature === this.props.signature || this.props.motion !== "full") return null;
    return this.measure();
  }

  override componentDidUpdate(previous: Props, _state: unknown, before: Snapshot): void {
    if (previous.signature === this.props.signature) return;
    const root = this.root.current;
    // jsdom has no Web Animations.
    if (root === null || typeof root.animate !== "function") return;
    if (this.props.motion === "reduced") {
      root.animate({ opacity: [0, 1] }, { duration: 300, easing: "ease" });
      return;
    }
    if (before === null) return;
    const after = this.measure();
    for (const [key, box] of after) {
      const was = before.get(key);
      if (was === undefined) {
        box.node.animate(
          { opacity: [0, 1] },
          { duration: 300, delay: 120, easing: "ease", fill: "backwards" },
        );
        continue;
      }
      const dx = was.left - box.left;
      const dy = was.top - box.top;
      if (dx !== 0 || dy !== 0) {
        box.node.animate(
          { transform: [`translate(${dx}px, ${dy}px)`, "translate(0, 0)"] },
          { duration: 420, easing: glide },
        );
      }
    }
    // A copy of each row that left, where it was, fading out (hidden from readers and clicks).
    const layer = this.ghosts.current;
    if (layer === null) return;
    for (const [key, box] of before) {
      if (after.has(key)) continue;
      const ghost = box.node.cloneNode(true) as HTMLElement;
      ghost.removeAttribute("data-flip");
      ghost.removeAttribute("id");
      ghost.style.position = "absolute";
      ghost.style.left = `${box.left}px`;
      ghost.style.top = `${box.top}px`;
      ghost.style.width = `${box.width}px`;
      ghost.style.height = `${box.height}px`;
      ghost.style.margin = "0";
      layer.append(ghost);
      const fade = ghost.animate(
        { opacity: [1, 0], transform: ["scale(1)", "scale(0.98)"] },
        { duration: 200, easing: "ease", fill: "forwards" },
      );
      fade.onfinish = () => {
        ghost.remove();
      };
    }
  }

  override render() {
    return (
      <div ref={this.root} className={this.props.className}>
        {this.props.children}
        <div ref={this.ghosts} className="sl-ghosts" aria-hidden="true" inert />
      </div>
    );
  }
}
