# Research prompt R3: one-of-a-kind character and location pages

Paste everything below the line into a new chat with the Research feature turned on. Keep the finished report in the repo under `docs/research/`.

---

I'm designing a personal reading-companion web app (React + TypeScript, dark theme first, a light theme later) for a long fantasy light-novel series. It will have a page for each **character** and each **location** I've met in the story so far: their appearances, the side stories they're in, my ratings of those stories, notes. I don't want one shared template filled with different text. I want **each character and each place to feel one-of-a-kind**, while the app still feels like one coherent product. Please research how to do this and write a report.

**Important rules for this research:**
- **Don't research the series itself, its characters, places or plot, and don't name any of them.** I'm reading it slowly and anything about it could spoil it for me. The research is about design patterns, systems and techniques only. Examples from other games, apps and sites are welcome.
- **Original visual identity only:** no reproducing official artwork, logos or character designs from any franchise. Look at how others do it; don't recommend copying their assets.
- **Free tools and libraries only;** flag anything paid or needing a payment card.

## Questions

1. **How others make each character or place feel unique.** Look at game codex and character screens (Hades' codex, Persona 5's menus, Genshin Impact and Honkai: Star Rail character screens, others you find), editorial "art-directed" feature pages (New York Times and Bloomberg features), and official anime and visual-novel character sites. Which levers do they use (palette, typography accents, layout, motion, signature motifs, sound, texture), and which of those survive on a phone screen?
2. **A "theme kit" system.** I expect something like a kit per entity (palette, crest or monogram, a type accent, a signature quote or line, a layout variant, motion character) feeding a few base layouts. What should a kit contain? How do I keep dozens (eventually 150+) of entities distinct but coherent? How do I author a kit quickly? Can parts be **generated** from a few seed values (procedural crests, patterns, colour palettes from a seed, generative SVG), and which free libraries or techniques do this well?
3. **Staged reveal without hints.** Pages must only show what I've already read. A design can spoil too (a colour, symbol or motif tied to an ability or allegiance revealed later). How do spoiler-aware wikis, Kindle X-Ray, game codices and companion apps reveal information progressively? How should a theme kit unlock in stages (by reading position), and how do I avoid designs that hint at what's not unlocked yet, including "locked" placeholders that themselves give things away?
4. **Scale and effort.** Every entity fully unique, or the main cast and major places unique and minor ones on a simpler shared design? What do comparable products do, and where is the sensible line for one person maintaining it?
5. **Accessibility:** text contrast with per-entity palettes (WCAG 2.2 AA) on dark and light themes; reduced-motion handling; not relying on colour alone.
6. **Implementing it in React:** per-page CSS custom properties (design tokens per entity), the View Transitions API between list and detail pages, SVG and canvas techniques, performance on a mid-to-high-end Android phone. Concrete patterns and free libraries, with their current (2026) status.

## What I want back
- A short catalogue of techniques with examples (links and screenshots described in words).
- A proposed theme-kit schema (fields and what each controls) and a staged-reveal model for it.
- A recommendation on "all unique" vs "main cast unique", with an effort estimate per entity.
- Accessibility and performance checklists.
- Sources with dates; say where sources disagree or are uncertain.
