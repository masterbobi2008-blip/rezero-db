# TypeScript and React: a short introduction

TypeScript and React are the web app's languages: everything you see (D5, D11). They joined in phase 11. Like `go-intro.md`, this is a quick start for someone who knows C#, HTML and CSS. It isn't a course: it covers what you'll see in `web/` and the commands you'll type.

**TypeScript** is JavaScript with types. It was made at Microsoft (by Anders Hejlsberg, who also designed C#), so a lot will look familiar. Browsers only run JavaScript: the types are checked before the app is built, then removed. **React** is a library from Meta for building pages out of **components**: functions that take values and return what should be on screen. When a value changes, React redraws only what changed. It plays the part Blazor played in gen 1, but it runs entirely in the browser.

## TypeScript next to C#

| C# | TypeScript |
| --- | --- |
| `int`, `decimal`, `double` | One number type, `number` (a float: **never used for scores**, see below) |
| `string`, `bool` | `string`, `boolean` |
| `class Person { string Name; }` | `interface Person { name: string }`: a shape any object with those fields matches |
| `List<T>`, `Dictionary<K,V>` | `T[]` (an array), `Record<K, V>` or `Map<K, V>` |
| `string?` (nullable) | `string \| undefined`, or `name?: string` for a field that may be missing |
| An `enum` | A union of texts: `"morning" \| "afternoon" \| "evening" \| "late"` |
| `var x = 5;` | `const x = 5;` (never reassigned) or `let x = 5;` |
| `x => x * 2` | `(x) => x * 2` |
| `async Task<T>` / `await` | `async` returning `Promise<T>` / `await` |
| `namespace`, `using` | Each file is a module: `export` what others may use, `import { a } from "./b"` |
| NuGet | npm: packages listed in `package.json`, exact versions locked in `package-lock.json` |
| xUnit | **Vitest**: files ending `.test.ts`, with `describe`, `it` and `expect` |

**Strict mode** (D11) makes TypeScript as careful as C# with nullable references switched on: a value that may be `undefined` has to be checked before use. We add one more check: an array's item may be missing (`list[0]` could be `undefined`).

## React in five ideas
1. **A component is a function** whose name starts with a capital letter. It returns **JSX**, HTML-like markup inside TypeScript. `className` replaces `class`, and `{…}` puts a value in.
2. **Props** are the component's inputs: `<CrashPanel crash={state} />`.
3. **State** is a value the component remembers between draws (`useState`). Changing it redraws the component.
4. **Hooks** are functions starting with `use` that give a component powers: `useState` (remember), `useEffect` (do something after drawing, such as send a report), `useQuery` (fetch from the API). They're called at the top of a component, never inside an `if`. ESLint checks this.
5. **Data flows down, events flow up:** a parent passes values to its children, and a child tells the parent something happened by calling a function it was given.

One file from the repository, short enough to read whole: `web/src/routes/dev.crash.tsx`.

```tsx
export const Route = createFileRoute("/dev/crash")({ component: DevCrash });

function DevCrash(): never {
  throw new TestCrash("A crash on purpose (/dev/crash).");
}
```

What to notice: the address (`/dev/crash`) is checked by TypeScript, so a link to a page that doesn't exist fails the build. The component's return type `never` says it never returns: it always throws, which shows the crash panel.

## The tools in `web/`
- **Vite** builds the app: it turns the TypeScript, JSX and CSS into a few small files in `web/dist/` (each page in its own file, loaded only when opened). On the laptop, `npm run dev` serves the app and redraws it the moment a file is saved.
- **TanStack Router** (D11 F2): each file in `src/routes/` is a page. Addresses and their parameters are typed, so a mistyped filter in an address fails the build (NAV-4).
- **TanStack Query** (D11 F3) fetches from the API, remembers the answer while you use the page, and fetches again when you come back to the tab (A5).
- **The client** is generated from `contract/openapi.yaml` (openapi-typescript and openapi-fetch). It's the same file Go's server is generated from, so if the contract changes underneath, the web app's type check fails. There's no guessing what the API sends.
- **Tailwind CSS** (D11 F4) styles with small classes in the markup (`mt-4` is a top margin, `text-lg` larger text). The colours are CSS variables, so themes can swap them later (D10).
- **ESLint** finds likely mistakes; **Prettier** formats every file the same way (like `gofmt`). Our own ESLint rule refuses rounding in React: Go does all the maths (D7 R2).

## Why the web app never rounds
JavaScript's `number` is a float: like Go's `float64`, it can't hold 5.075 exactly, so it would round it to **5.07**. The API sends every score as text with the value to show already worked out (`{"exact": "5.075", "shown": "5.08"}`). The formatting module (`src/format/format.ts`) only turns values into text: "5.08", "2,032 pages", "28 Nov 2026".

## Crashes (phase 11)
If a page breaks, the **crash panel** replaces it: "Something went wrong on this page. Your data is safe.", an error ID and Reload. The browser makes the ID (same alphabet as Go's) and sends a report that holds only codes: the ID, what kind of crash, the built-in error type, which page (as a pattern like `/stories/$id`) and which build. Never the error's message, the address or anything on the page. The API writes it to `ops.log` under the same ID (look it up as in the runbook). `/dev/crash` breaks on purpose so you can try it.

## Saving without a connection (phase 26)
- **IndexedDB** is a small database every browser has, kept on the device. The app uses it by hand (no module) for two things: the **outbox** (sessions you saved that haven't reached the server) and the **last copy** of Home and the Log page.
- Pressing Save writes the session there first, with an operation ID, then sends it. If the connection is gone it stays; the app, or Chrome's background sync, sends it later. The server counts a repeated ID once, so a session can't arrive twice.
- The day is fixed on the device in Sofia's time (`Intl`), so a session saved at 23:50 and sent at 00:10 keeps the earlier day.
- The code is in `web/src/outbox/` (the page's side) and `web/src/sw/` (shared with the service worker).

## Commands (PowerShell, from `C:\dev\rezero-db\web`)

| What | Command |
| --- | --- |
| Install the packages, exactly as locked | `npm ci` |
| Run every test | `npm test` |
| Check the types | `npm run check` |
| Find likely mistakes | `npm run lint` |
| Check / fix the formatting | `npm run format:check` / `npm run format` |
| Build as Vercel does | `npm run build` |
| Regenerate the client after a contract change | `npm run gen:api` |
| Run the app on the laptop | `npm run dev`, with `go run ./server/cmd/serve` in a second window (from `C:\dev\rezero-db`, `.env` loaded), then open http://127.0.0.1:5173 |

CI runs all of these on every push (the **Web** job).

## Learn more (free)
- **The TypeScript Handbook**: https://www.typescriptlang.org/docs/handbook/intro.html (the "TypeScript for Java/C# programmers" page is the best start).
- **React's own tutorial**: https://react.dev/learn: "Thinking in React" in about an hour.
- **TanStack Router** and **Query** docs: https://tanstack.com.
