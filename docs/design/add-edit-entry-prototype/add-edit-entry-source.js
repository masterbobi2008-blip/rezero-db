// The preview of Add / edit entry (phase 35). Preact with htm, no build step.
// Everything the server would do (the live line, its band, the problem sentences, similar
// names, the library) is imitated in "THE SERVER" below; the real page does no maths.
const { html, render, useState, useEffect, useLayoutEffect, useRef, createContext, useContext } = window.htmPreact;
const T = window.TOKENS, IC = window.ICONS, IMG = window.SCENES;
const Ic = (n, c = "") => html`<svg class=${"ic " + c} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: IC[n] }} />`;
const Dev = createContext({});

/* ---------- MADE-UP DATA ---------- */
const TODAY = "2026-12-17";
const MET = ["Alder", "Brannoch", "Cassia", "Dunmore", "Elowen", "Fenwick", "Gideon", "Hollis", "Isolde", "Jorah", "Linnet", "Maren"];
const PLACES = ["Harbour Town", "The Old Lighthouse", "Tidewater Mill"];
const BOOKS = ["Harbour Lights Vol. 1", "Harbour Lights Vol. 3", "Harbour Lights Vol. 4", "Lanternbook 1", "Tide Tables Vol. 3", "Autumn Fair bonus 2018"];
const LISTS = {
  arc: Array.from({ length: 10 }, (_, i) => "Arc " + (i + 1)),
  status: ["Upcoming", "Reading", "Completed", "Bypassed", "Dropped"],
  placement: ["None", ...[1, 2, 3, 4, 5, 6].map((n) => "after Volume " + n)],
  period: ["Not set", "Prequel", "Arc 1", "Between Arc 1 and 2", "Arc 2", "Arc 2.5", "Arc 3", "IF route"],
  source: ["Not set", "Collection", "Bonus story", "Shop special", "Event special", "Special volume", "Web novel"],
  camp: ["No camp", "Camp Lantern", "Camp Harbour"],
};
const LIB = [
  { title: "The Net-Mender's Bargain", arc: "Arc 2", placement: "after Volume 3", source: "Shop special", book: "Tide Tables Vol. 3", pages: "12" },
  { title: "A Bell for the Harbour", arc: "Arc 2", placement: "after Volume 4", source: "Collection", book: "Harbour Lights Vol. 3", pages: "24" },
  { title: "Snow on the Ferry Rope", arc: "Arc 3", placement: "after Volume 5", source: "Web novel", book: "", pages: "31" },
  { title: "The Glassblower's Second Try", arc: "Arc 3", placement: "after Volume 6", source: "Collection", book: "Harbour Lights Vol. 4", pages: "18" },
];
const blank = { title: "", arc: "", status: "Upcoming", placement: "None", period: "Not set", pages: "", source: "Not set", book: "", camp: "No camp", people: [], places: [], focus: "", rating: [null, null, null, null], rated: "", why: "", rnote: "", draft: null, notes: "", toConfirm: false, lib: {}, est: false };
const P = (main, sup) => [...main.map((n) => ({ n, main: true })), ...sup.map((n) => ({ n, main: false }))];
const lamp = { ...blank, title: "The Lamplighter's Errand", arc: "Arc 1", status: "Completed", placement: "after Volume 1", period: "Arc 1", pages: "10", source: "Collection", book: "Harbour Lights Vol. 1", camp: "Camp Lantern", people: P(["Alder"], ["Cassia", "Brannoch"]), places: ["Harbour Town"], focus: "Alder, Cassia, Brannoch | Harbour Town", rating: [240, 120, 270, 20], rated: "2026-12-03", draft: [260, 140, 280, 25], toConfirm: true };
const lampBefore = { ...lamp, people: P(["Alder"], []), places: [], camp: "No camp" };
const night = { ...blank, title: "The Lantern Keeper's Long Night", arc: "Arc 3", status: "Reading", placement: "after Volume 6", period: "Prequel", pages: "197", source: "Special volume", book: "Lanternbook 1", camp: "Camp Harbour", people: P(["Alder", "Gideon", "Fenwick"], ["Cassia", "Elowen", "Dunmore"]), places: PLACES, focus: "Alder, Gideon | a night in the lighthouse", rating: [500, 480, 420, 73], notes: "The storm chapter is the best part so far. Gideon hardly speaks, and it still says everything.\n\nCome back to the lamp scene once the whole book is done." };
const house = { ...blank, title: "Notes From the Lighthouse", arc: "Arc 2", source: "Event special", book: "Autumn Fair bonus 2018", pages: "3", rating: [180, 60, 100, -211], toConfirm: true };
const alt = { ...blank, title: "An Alternate Ending", arc: "Arc 1", status: "Bypassed", source: "Web novel", people: P(["Alder", "Cassia"], []), why: "Waiting for the full text", toConfirm: true };
const carto = { ...blank, title: "The Cartographer's Apprentice", arc: "Arc 2" };
const picked = (l) => ({ title: l.title, arc: l.arc, placement: l.placement, source: l.source, book: l.book, pages: l.pages, est: true, lib: { title: 1, arc: 1, placement: 1, source: 1, pages: 1, ...(l.book ? { book: 1 } : {}) } });

/* ---------- STATES ---------- */
const ST = [
  ["Add entry", [
    ["add-empty", "Add, empty", { mode: "add", cur: blank }],
    ["add-typed", "Add, partly typed (rating half filled)", { mode: "add", cur: { ...carto, rating: [310, 200, null, null] } }],
    ["add-library-typing", "Add, typing a name that is in the library", { mode: "add", cur: { ...blank, title: "bell" } }],
    ["add-library", "Add, filled from the library", { mode: "add", cur: { ...blank, ...picked(LIB[1]) }, more: 1 }],
    ["add-similar", "A similar name exists", { mode: "add", cur: { ...blank, title: "The Lamplighters Errand" } }],
    ["add-same", "Exactly the same name", { mode: "add", cur: { ...blank, title: "The Lamplighter's Errand", arc: "Arc 1" }, tried: 1 }],
  ]],
  ["Edit story", [
    ["edit", "Edit, to confirm", { cur: lamp }],
    ["edit-changed", "Edit, two changes made", { cur: { ...lamp, pages: "12", rating: [240, 140, 270, 20], rated: TODAY }, init: lamp }],
    ["edit-full", "Edit, everything filled (10.00, uncapped)", { cur: night, more: 1 }],
    ["edit-no", "Rating with Worth it: No", { cur: house }],
    ["edit-unscored", "No score yet", { cur: alt }],
    ["edit-long", "A very long name", { cur: { ...lamp, title: "The Lamplighter's Errand, or How the Harbour Kept Its Light Through the Longest Winter Anyone in the Old Town Could Remember, as Told by the Woman Who Sold the Oil" } }],
    ["edit-more", "More details open", { cur: lamp, more: 1 }],
    ["edit-scrolled", "Scrolled down a long form", { cur: { ...night, draft: [480, 460, 430, 50] }, more: 1, scroll: 1 }],
  ]],
  ["People and focus note", [
    ["people-typing", "A new person being typed", { cur: { ...night, people: night.people.filter((p) => p.n !== "Fenwick") }, typing: "Fe", at: "#person" }],
    ["people-12", "12 people", { cur: { ...night, people: P(MET.slice(0, 4), MET.slice(4)) }, at: "#person" }],
    ["focus-before", "Focus note, before adding", { cur: lampBefore }],
    ["focus-after", "Focus note, right after adding all", { cur: { ...lampBefore, people: lamp.people, places: lamp.places }, init: lampBefore, added: 1 }],
  ]],
  ["Rating", [
    ["rating-range", "A value out of range", { cur: { ...lamp, rating: [240, 600, 270, 20] }, init: lamp, at: ".rate" }],
    ["rating-waiting", "The live line waiting", { cur: { ...lamp, rating: [240, 140, 270, 20] }, init: lamp, hold: 1, at: ".rate" }],
    ["rating-draft", "Draft version open", { cur: lamp, draftOpen: 1, at: ".rate .part" }],
    ["rating-keyboard", "Phone, number keyboard open on Craft", { cur: house, keyboard: 1, device: "pho" }],
  ]],
  ["Saving", [
    ["saving", "Saving", { cur: { ...lamp, pages: "12" }, init: lamp, phase: "saving" }],
    ["saved", "Saved: back in the list", { cur: { ...lamp, toConfirm: false }, view: "list", snack: "Saved and confirmed" }],
    ["saved-add", "Added: back in the list", { mode: "add", cur: { ...carto, rating: [310, 200, 240, 50] }, view: "list", snack: "Entry added" }],
    ["save-failed", "Couldn't save", { cur: { ...lamp, pages: "12" }, init: lamp, phase: "failed" }],
    ["problems", "Several problems at once", { mode: "add", cur: { ...carto, arc: "", rating: [310, 600, 240, null] }, tried: 1, open: 1 }],
    ["problems-fixing", "Problems, one fixed", { mode: "add", cur: { ...carto, rating: [310, 600, 240, null] }, tried: 1 }],
    ["changed-elsewhere", "Changed on your other device", { cur: { ...lamp, pages: "12" }, init: lamp, dialog: "conflict" }],
    ["leaving", "Leaving with unsaved changes", { cur: { ...lamp, pages: "12", rating: [240, 140, 270, 20] }, init: lamp, dialog: "leave" }],
  ]],
  ["Connection and loading", [
    ["offline", "Offline with the form open", { cur: { ...lamp, pages: "12", rating: [240, 140, 270, 20] }, init: lamp, offline: 1 }],
    ["loading", "Loading", { view: "loading", cur: lamp }],
    ["not-found", "Story not found", { view: "missing", cur: lamp }],
    ["could-not-load", "Couldn't load", { view: "failed", cur: lamp }],
  ]],
  ["Before phase 37 is built", [
    ["phase-36-edit", "Edit, without the rating", { cur: { ...lamp, notes: "Read it on the ferry." }, p36: 1 }],
    ["phase-36-add", "Add, without the rating or the library", { mode: "add", cur: carto, p36: 1 }],
  ]],
];
const FLAT = Object.fromEntries(ST.flatMap(([, l]) => l.map(([k, , v]) => [k, v])));

/* ---------- THE SERVER (imitated) ---------- */
const N = ["Character", "World", "Reach", "Craft"], RG = ["0 to 5", "0 to 5", "0 to 5", "−3 to +1"], LO = [0, 0, 0, -300], HI = [500, 500, 500, 100];
const half = (n, d) => { const v = Math.floor(Math.abs(n) / d + 0.5); return (n < 0 ? "−" : "") + Math.floor(v / 100) + "." + String(v % 100).padStart(2, "0"); };
const fx = (h) => half(h, 1);
const RANGES = ["0–1.99", "2–3.99", "4–4.99", "5–5.99", "6–7.99", "8–8.99", "9–10"];
function score(v) {
  if (v.some((x, i) => x == null || x < LO[i] || x > HI[i])) return null;
  const [t, m, l] = v.slice(0, 3).sort((a, b) => b - a), y = 5 * t + 2 * m + l, u = y + 4 * v[3], h = Math.floor(Math.max(0, Math.min(4000, u)) / 4 + 0.5);
  return { sum: `${half(y, 4)} ${v[3] < 0 ? "−" : "+"} ${fx(Math.abs(v[3]))}`, shown: fx(h), band: [200, 400, 500, 600, 800, 900].filter((z) => h >= z).length, worth: v[3] <= -200 && y < 1200 ? "No" : "Yes", uncapped: u > 4000 ? half(u, 4) + " uncapped" : "" };
}
const and = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l.at(-1) : l[0]);
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
const TITLES = [lamp.title, alt.title, house.title, night.title];
const same = (s, init) => TITLES.find((t) => t !== init.title && t.trim().toLowerCase() === s.title.trim().toLowerCase());
const similar = (s, init) => (norm(s.title).length > 7 && !same(s, init) ? TITLES.find((t) => t !== init.title && norm(t) === norm(s.title)) : null);
function rateProblems(v, pre, ids) {
  const out = [], miss = N.filter((_, i) => v[i] == null);
  v.forEach((x, i) => { if (x != null && (x < LO[i] || x > HI[i])) out.push({ id: ids + i, now: 1, msg: `${pre}${N[i]} goes from ${RG[i]}.` }); });
  if (miss.length && miss.length < 4) out.push({ id: ids + N.indexOf(miss[0]), all: N.map((_, i) => i).filter((i) => v[i] == null).map((i) => ids + i), msg: `${pre}Fill in ${and(miss)}, or clear the rating.` });
  return out;
}
function problems(s, init, p36) {
  const out = [];
  if (!s.title.trim()) out.push({ id: "title", msg: "Enter a name." });
  else if (same(s, init)) out.push({ id: "title", now: 1, msg: "You already have a story with this name. Change the name to save." });
  if (!s.arc) out.push({ id: "arc", msg: "Pick an arc." });
  if (s.pages && !/^[1-9]\d{0,4}$/.test(s.pages)) out.push({ id: "pages", now: 1, msg: "Enter a whole number of pages." });
  if (!p36) { out.push(...rateProblems(s.rating, "", "r")); if (s.draft) out.push(...rateProblems(s.draft, "v4: ", "d")); }
  return out;
}

/* ---------- SMALL HELPERS ---------- */
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const names = (l) => l.map((p) => p.n);
function changes(s, i) {
  const f = [["title", "Name"], ["arc", "Arc"], ["status", "Status"], ["placement", "Placement"], ["pages", "Pages"], ["period", "When it happens"], ["source", "Source"], ["book", "Book"], ["camp", "Camp"], ["people", "People"], ["places", "Places"], ["focus", "Focus note"]].filter(([k]) => !eq(s[k], i[k])).map(([, l]) => l);
  N.forEach((n, k) => s.rating[k] !== i.rating[k] && f.push(n));
  if (s.rated !== i.rated && eq(s.rating, i.rating)) f.push("Rated on");
  for (const [k, l] of [["draft", "Draft v4"], ["why", "Note without a score"], ["rnote", "Note about the rating"], ["notes", "Notes"]]) if (!eq(s[k], i[k])) f.push(l);
  return f;
}
const short = (l) => (l.length > 3 ? `${l[0]}, ${l[1]} and ${l.length - 2} more` : l.join(", "));
const day = (d) => (d ? `${+d.slice(8)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const Chip = ({ s, cls = "" }) => html`<span class=${"sc " + cls} role="img" aria-label=${`Score ${s.shown}, score band ${RANGES[s.band]}`} style=${{ background: T.bands[s.band].fill, color: T.bands[s.band].ink }}>${s.shown}</span>`;
const Err = ({ id, p }) => (p ? html`<p class="msg er" id=${id + "-e"}>${Ic("circle-alert")}<span>${p.msg}</span></p>` : null);
function Area({ v, set, cls = "box", id, max, ...o }) {
  const r = useRef(), fit = () => { const e = r.current; e.style.height = "auto"; e.style.height = e.scrollHeight + 2 + "px"; };
  useLayoutEffect(fit); useEffect(() => { document.fonts?.ready.then(() => r.current && fit()); requestAnimationFrame(() => r.current && fit()); }, []);
  return html`<textarea ref=${r} rows="1" id=${id} class=${cls} maxlength=${max} value=${v} onInput=${(e) => set(e.target.value)} ...${o} />`;
}

/* ---------- FIELDS ---------- */
const StatusIc = { Upcoming: "circle", Reading: "half", Completed: "circle-check", Bypassed: "circle-minus", Dropped: "circle-x" };
const Label = ({ id, lib, children, tag = "label" }) => html`<${tag} class="lb" for=${tag === "label" ? id : undefined} id=${id + "-l"}>${children}${lib ? html`${Ic("library")}<span class="li">library</span>` : ""}</${tag}>`;
const Was = ({ s, init, k, set }) => (init.title && s[k] !== init[k] ? html`<div class="was"><span>was ${init[k] || "empty"}</span><button class="lnk" onClick=${() => set({ [k]: init[k] })} aria-label=${`Undo the change to ${k}`}>Undo</button></div>` : null);

function Pick({ id, label, k, s, set, ctx, ph, icons }) {
  const [open, setOpen] = useState(false), d = useContext(Dev), btn = useRef(), list = useRef(), v = s[k], p = ctx.err(id);
  const close = (b) => { setOpen(false); if (b) btn.current?.focus(); };
  useEffect(() => { if (open) (list.current.querySelector("[aria-selected=true]") || list.current.querySelector("button")).focus({ preventScroll: d.dev !== "pho" }); }, [open]);
  const keys = (e) => { const o = [...list.current.querySelectorAll("[role=option]")], i = o.indexOf(e.target); if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); o[(i + (e.key === "ArrowDown" ? 1 : -1) + o.length) % o.length].focus(); } if (e.key === "Escape") { e.stopPropagation(); close(1); } };
  const L = html`<div role="listbox" aria-label=${label} ref=${list} onKeyDown=${keys}>${LISTS[k].map((o) => html`<button class="op" role="option" aria-selected=${o === v} onClick=${() => { set({ [k]: o }); close(1); }}>${icons ? Ic(StatusIc[o]) : ""}<span>${o}</span>${o === v ? Ic("check") : ""}</button>`)}</div>`;
  return html`<div class="f"><${Label} id=${id} tag="span" lib=${s.lib[k]}>${label}</${Label}>
    <button ref=${btn} id=${id} class=${"box" + (p ? " bad" : "")} aria-haspopup="listbox" aria-expanded=${open} aria-labelledby=${`${id}-l ${id}`} aria-invalid=${!!p} aria-describedby=${p ? id + "-e" : undefined} onClick=${() => setOpen(true)}><span class=${v && !/^(None|Not set|No camp)$/.test(v) ? "" : "mu"}>${v || ph}</span>${Ic("chevron-down")}</button>
    <${Err} id=${id} p=${p} /><${Was} s=${s} init=${ctx.init} k=${k} set=${set} />
    ${open && !d.phone ? html`<button class="veil" style=${{ position: "fixed" }} tabindex="-1" aria-label="Close the list" onClick=${() => close(1)} /><div class="pop">${L}</div>` : ""}
    ${open && d.phone ? html`<${Dialog} title=${label} close=${() => close(1)}>${L}</${Dialog}>` : ""}</div>`;
}

/** Type a name: Enter or + adds it; the names already met are offered under the box. */
function Suggest({ id, label, all, has, add, start = "", hint, newWord = "as a new name", err }) {
  const [t, setT] = useState(start), [hi, setHi] = useState(0), box = useRef(), q = t.trim().toLowerCase();
  const m = q ? all.filter((n) => n.toLowerCase().includes(q) && !has.includes(n)).sort((a, b) => b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q)).slice(0, 5) : [];
  const here = has.find((n) => n.toLowerCase() === q), exact = m.some((n) => n.toLowerCase() === q);
  const ops = [...m.map((n) => ({ n })), ...(q && !exact && !here ? [{ n: t.trim(), nw: 1 }] : [])];
  const go = (o) => { if (!o) return; add(o.n); setT(""); setHi(0); box.current.focus(); };
  const key = (e) => { if (e.key === "Enter") { e.preventDefault(); go(ops[hi]); } if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setHi((hi + (e.key === "ArrowDown" ? 1 : -1) + ops.length) % (ops.length || 1)); } if (e.key === "Escape" && t) { e.stopPropagation(); setT(""); } };
  return html`<div class="f"><${Label} id=${id}>${label}</${Label}>
    <div class="box">${Ic("search")}<input ref=${box} id=${id} value=${t} autocomplete="off" role="combobox" aria-expanded=${!!ops.length} aria-controls=${id + "-s"} aria-activedescendant=${ops.length ? `${id}-o${hi}` : undefined} enterkeyhint="done" onInput=${(e) => { setT(e.target.value); setHi(0); }} onKeyDown=${key} />${q ? html`<button class="icb" style=${{ marginRight: "-12px" }} aria-label=${`Add ${t.trim()}`} onClick=${() => go(ops[hi])}>${Ic("plus")}</button>` : ""}</div>
    ${here ? html`<p class="msg t2">${Ic("info")}${here} is already here.</p>` : ""}
    ${ops.length ? html`<div class="sug" id=${id + "-s"} role="listbox" aria-label=${label + " suggestions"}>${ops.map((o, i) => html`<div id=${`${id}-o${i}`} role="option" aria-selected=${i === hi} class=${"op" + (i === hi ? " hi" : "")} onMouseDown=${(e) => e.preventDefault()} onClick=${() => go(o)}>${o.nw ? html`${Ic("plus")}<span>Add “${o.n}” ${newWord}</span>` : o.n}</div>`)}</div>` : ""}</div>`;
}

/* ---------- PEOPLE AND PLACES ---------- */
function People({ s, set, ctx }) {
  const flip = (n) => { const p = s.people.find((x) => x.n === n); set({ people: [...s.people.filter((x) => x !== p), { n, main: !p.main }] }); ctx.say(`${n} is now ${p.main ? "Supporting" : "Main"}`); };
  const drop = (n) => { set({ people: s.people.filter((x) => x.n !== n) }); ctx.say(`${n} removed`); };
  const row = (main) => html`<div class="f"><h3>${main ? "Main" : "Supporting"}</h3><div class="w">${s.people.filter((p) => p.main === main).map((p) => html`<span class="chip" key=${p.n}>${p.n}<button class="icb" style=${{ marginLeft: "4px" }} aria-label=${`Make ${p.n} ${main ? "Supporting" : "Main"}`} title=${main ? "Make Supporting" : "Make Main"} onClick=${() => flip(p.n)}>${Ic(main ? "arrow-down" : "arrow-up")}</button><button class="icb" aria-label=${`Remove ${p.n}`} onClick=${() => drop(p.n)}>${Ic("x")}</button></span>`)}${s.people.some((p) => p.main === main) ? "" : html`<span class="mu">None yet</span>`}</div></div>`;
  const confirmNote = s.toConfirm && !ctx.p36 && s.focus;
  return html`<section class="part rise" style=${{ "--n": 1 }}><h2>People and places</h2>
    ${confirmNote ? html`<${Focus} s=${s} set=${set} ctx=${ctx} />` : ""}
    <div class="g2"><div class="part"><${Suggest} id="person" label="Add a person" all=${MET} has=${names(s.people)} start=${ctx.st.typing} add=${(n) => { set({ people: [...s.people, { n, main: false }] }); ctx.say(`${n} added as Supporting`); }} />${row(true)}${row(false)}</div>
    <div class="part"><${Suggest} id="place" label="Add a place" all=${PLACES} has=${s.places} add=${(n) => { set({ places: [...s.places, n] }); ctx.say(`${n} added`); }} /><div class="f"><h3>Places</h3><div class="w">${s.places.map((n) => html`<span class="chip" key=${n} style=${{ paddingLeft: "12px", gap: "8px" }}>${Ic("map-pin")}${n}<button class="icb" style=${{ marginLeft: "-8px" }} aria-label=${`Remove ${n}`} onClick=${() => { set({ places: s.places.filter((x) => x !== n) }); ctx.say(`${n} removed`); }}>${Ic("x")}</button></span>`)}${s.places.length ? "" : html`<span class="mu">None yet</span>`}</div></div></div></div>
    ${confirmNote ? "" : html`<div class="f"><${Label} id="focus">Focus note</${Label}><${Area} id="focus" v=${s.focus} set=${(v) => set({ focus: v })} /></div>`}</section>`;
}
/** Only on a story to confirm (6C): the names in the note are buttons. */
function Focus({ s, set, ctx }) {
  const [ed, setEd] = useState(false), before = ctx.init, [a, b = ""] = s.focus.split("|");
  const bits = (t) => t.split(",").map((x) => x.trim()).filter(Boolean), ppl = bits(a).map((n) => ({ n, who: MET.includes(n) })), plc = bits(b).map((n) => ({ n, place: PLACES.includes(n) }));
  const has = (w) => (w.who ? names(s.people).includes(w.n) : s.places.includes(w.n)), was = (w) => (w.who ? names(before.people).includes(w.n) : before.places.includes(w.n));
  const known = [...ppl, ...plc].filter((w) => w.who || w.place), left = known.filter((w) => !has(w));
  const add = (l) => { set({ people: [...s.people, ...l.filter((w) => w.who).map((w) => ({ n: w.n, main: false }))], places: [...s.places, ...l.filter((w) => w.place).map((w) => w.n)] }); ctx.say(`${and(l.map((w) => w.n))} added`); };
  const word = (w) => !(w.who || w.place) ? html`<span class="wd in t2">${w.n}</span>` : was(w) ? html`<span class="wd in b5">${Ic("check")}${w.n}<span class="sr">, already added</span></span>`
    : html`<button class="wd" aria-pressed=${has(w)} onClick=${() => has(w) ? (w.who ? set({ people: s.people.filter((p) => p.n !== w.n) }) : set({ places: s.places.filter((p) => p !== w.n) }), ctx.say(`${w.n} removed`)) : add([w])}>${Ic(has(w) ? "check" : "plus")}${w.n}</button>`;
  if (ed) return html`<div class="f"><${Label} id="focus">Focus note</${Label}><${Area} id="focus" v=${s.focus} set=${(v) => set({ focus: v })} /><div><button class="btn" onClick=${() => setEd(false)}>Done</button></div></div>`;
  return html`<div class="f"><div class="lb" id="focus-l">${left.length ? "Focus note · tap a name to add it" : "Focus note"}</div>
    <div class="box fn" role="group" aria-labelledby="focus-l"><span class="w gr">${ppl.map(word)}${plc.length ? html`<span class="mu">|</span>` : ""}${plc.map(word)}</span><button class="icb" aria-label="Change the focus note" title="Change the focus note" onClick=${() => setEd(true)}>${Ic("pencil")}</button></div>
    <div class="a" style=${{ minHeight: "46px" }}>${left.length ? html`<button class="btn" onClick=${() => add(left)}>Add all ${left.length}</button>` : known.length ? html`<span class="t2">Everything in the note is added</span>` : ""}</div></div>`;
}

/* ---------- RATING ---------- */
const read = (t) => { t = t.trim().replace(",", ".").replace("−", "-"); return /^-?\d*\.?\d{0,2}$/.test(t) && /\d/.test(t) ? Math.round(parseFloat(t) * 100) : null; };
function Row({ i, v, set, id, ctx, small }) {
  const d = useContext(Dev), [txt, setTxt] = useState(null), [drag, setDrag] = useState(false), p = ctx.err(id), un = v == null, x = un ? 0 : Math.max(LO[i], Math.min(HI[i], v)), craft = i === 3;
  return html`<div class=${"rr" + (small ? " dr" : "") + (drag ? " drag" : "")} style=${{ "--n": i }}><div><label for=${id}>${N[i]}</label><div class="mu" style=${{ fontSize: "14px" }} id=${id + "-r"}>${RG[i]}</div></div>
    <div class="tr"><b style=${craft ? { left: 0, width: "50%" } : { left: "37.5%", right: 0 }} />
      <u class="po" style=${{ transform: `scaleX(${Math.max(0, x) / 500})` }} />${craft ? html`<u class="ne" style=${{ transform: `scaleX(${Math.max(0, -x) / 300})` }} />` : ""}<s />
      <input type="range" min=${LO[i]} max=${HI[i]} step="5" value=${x} aria-label=${N[i] + ", drag"} aria-valuetext=${un ? "not set" : fx(v)} style=${{ left: `calc(${craft ? 0 : 37.5}% - 14px)`, width: `calc(${craft ? 50 : 62.5}% + 28px)` }} onInput=${(e) => { setDrag(true); set(+e.target.value); }} onPointerUp=${(e) => { setDrag(false); if (un) set(+e.target.value); }} onKeyUp=${() => setDrag(false)} />
      <em class=${un ? "un" : ""} style=${{ transform: `translateX(${x / 8}cqw)` }} />
      ${craft && d.dev !== "lap" ? html`<button class="neg" aria-label="Change plus to minus" onClick=${() => { if (v) set(-v); }}>±</button>` : ""}</div>
    <input id=${id} class=${"num" + (p ? " bad" : "")} inputmode="decimal" autocomplete="off" value=${txt ?? (un ? "" : fx(v))} aria-describedby=${`${id}-r${p ? " rate-m" : ""}`} aria-invalid=${!!p} onFocus=${(e) => e.target.select()} onInput=${(e) => { setTxt(e.target.value); set(read(e.target.value)); }} onBlur=${() => setTxt(null)} /></div>`;
}
/** The answer comes a moment later; until then the old line stays, so nothing jumps. */
function useLine(v, ctx, pre) {
  const [l, setL] = useState(() => score(ctx.st.hold ? ctx.init.rating : v)), [wait, setWait] = useState(!!ctx.st.hold), k = JSON.stringify(v), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (ctx.offline) return; const w = setTimeout(() => setWait(true), 600), t = setTimeout(() => { setL(score(v)); setWait(false); clearTimeout(w); }, 420); return () => { clearTimeout(t); clearTimeout(w); }; }, [k]);
  return [v.some((x) => x == null) || (ctx.offline && !eq(v, pre === "r" ? ctx.init.rating : ctx.init.draft)) ? null : l, wait];
}
function Line({ v, ctx, pre }) {
  const [l, wait] = useLine(v, ctx, pre), probs = rateProblems(v, "", pre), bad = probs.filter((p) => p.now || ctx.tried), miss = N.filter((_, i) => v[i] == null);
  useEffect(() => { if (l) ctx.say(`Score ${l.shown}, Worth it: ${l.worth}`); if (pre === "r") ctx.line(l); }, [l?.shown, l?.worth]);
  return html`<div class="pan"><div class="gr"><div class="b5">${l ? l.sum : "– + –"}</div><div class="t2">${l ? html`Worth it: ${l.worth}${l.uncapped ? html`<span class="mu" style=${{ whiteSpace: "nowrap" }}> · ${l.uncapped}</span>` : ""}` : "Worth it: –"}</div></div>${wait ? html`<span class="mu" title="Working it out">${Ic("loader-circle", "spin")}<span class="sr">Working it out</span></span>` : ""}${l ? html`<${Chip} key=${l.shown} s=${l} cls="ch" />` : html`<span class="none">–</span>`}</div>
    <div id=${pre === "r" ? "rate-m" : undefined} style=${{ minHeight: "20px" }}>${ctx.offline && !l ? html`<p class="msg t2">${Ic("wifi-off")}<span>The score is worked out when you're back online.</span></p>` : bad.length ? bad.map((p) => html`<p class="msg er">${Ic("circle-alert")}<span>${p.msg}</span></p>`) : miss.length && miss.length < 4 ? html`<p class="msg t2">${Ic("info")}<span>Fill in ${and(miss)} to get a score. A half-filled rating can't be saved.</span></p>` : ""}</div>`;
}
function Rating({ s, set, ctx }) {
  const [undo, setUndo] = useState(null), [pickDay, setPickDay] = useState(false), [dr, setDr] = useState(!!ctx.st.draftOpen), any = s.rating.some((x) => x != null), full = s.rating.every((x) => x != null), ds = s.draft && score(s.draft);
  useEffect(() => { if (ctx.tried && s.draft && rateProblems(s.draft, "", "d").length) setDr(true); }, [ctx.tried]);
  const put = (i, v) => { setUndo(null); const rating = s.rating.map((x, k) => (k === i ? v : x)); set({ rating, rated: s.ratedPicked ? s.rated : eq(rating, ctx.init.rating) ? ctx.init.rated : TODAY }); };
  const note = (k, label, where, on) => html`<div class=${"f nt" + (on ? "" : " no")}><div class="a" style=${{ gap: "8px" }}><${Label} id=${k}>${label}</${Label}><span class=${"sm " + (on ? "t2" : "mu")} style=${{ marginLeft: "auto" }}>${on ? "Shown now" : "Not shown now"}</span></div><${Area} id=${k} v=${s[k]} set=${(v) => set({ [k]: v })} aria-describedby=${k + "-h"} /><p class="sm mu" id=${k + "-h"}>${where}</p></div>`;
  return html`<section class="part rate rise" style=${{ "--n": 2 }}><div class="a"><h2 class="gr">Rating</h2><span class="sm mu">v3</span></div>
    <div><div>${N.map((_, i) => html`<${Row} i=${i} id=${"r" + i} v=${s.rating[i]} set=${(v) => put(i, v)} ctx=${ctx} />`)}</div><${Line} v=${s.rating} ctx=${ctx} pre="r" />
      <div class="w" style=${{ justifyContent: "space-between", minHeight: "44px" }}>${pickDay ? html`<span class="a" style=${{ gap: "8px" }}><label class="sm t2" for="rated">Rated on</label><input id="rated" type="date" class="box date" style=${{ width: "160px" }} max=${TODAY} value=${s.rated} onChange=${(e) => set({ rated: e.target.value, ratedPicked: !!e.target.value })} /><button class="btn q" onClick=${() => setPickDay(false)}>Done</button></span>`
        : any ? html`<button class="lnk sm" style=${{ textDecoration: "none", color: "var(--text2)" }} onClick=${() => setPickDay(true)}>${s.rated ? `Rated on ${day(s.rated)}` : "No rating date"}${Ic("pencil")}<span class="sr">Change the rating date</span></button>` : html`<span />`}
        ${undo ? html`<button class="lnk sm" onClick=${() => { set(undo); setUndo(null); }}>Undo clearing</button>` : any && !pickDay ? html`<button class="lnk sm" onClick=${() => { setUndo({ rating: s.rating, rated: s.rated }); set({ rating: [null, null, null, null], rated: "" }); ctx.say("Rating cleared"); }}>Clear rating</button>` : ""}</div></div>
    <div class="part">${note("why", "Note while it has no score", "On the story, in place of the score", !full)}${note("rnote", "Note about the rating", "On the story, under the rating", full)}
      ${s.draft ? html`<div><button class="more" aria-expanded=${dr} onClick=${() => setDr(!dr)}><span class="gr"><span class="b5">v4 · Draft</span> <span class="mu">· try-out, doesn't count</span></span>${ds && !dr ? html`<${Chip} s=${ds} />` : ""}${Ic(dr ? "chevron-up" : "chevron-down")}</button>${dr ? html`<div class="dv" style=${{ marginTop: "10px" }}>${N.map((_, i) => html`<${Row} small i=${i} id=${"d" + i} v=${s.draft[i]} set=${(v) => set({ draft: s.draft.map((x, k) => (k === i ? v : x)) })} ctx=${ctx} />`)}<${Line} v=${s.draft} ctx=${ctx} pre="d" /></div>` : ""}</div>` : ""}</div></section>`;
}

/* ---------- THE STORY ---------- */
function Story({ s, set, ctx }) {
  const [more, setMore] = useState(!!ctx.st.more), sum = [s.source, s.book, s.period !== "Not set" && (/^(Arc|Between)/.test(s.period) ? "happens " + s.period.replace("Between", "between").replace(/^Arc/, "in Arc") : s.period), s.camp].filter((x) => x && !/^(Not set|No camp)$/.test(x)), [book, setBook] = useState(false), pp = ctx.err("pages");
  useEffect(() => { if (s.est) setMore(true); }, [s.est]);
  return html`<section class="part rise" style=${{ "--n": 0 }}><h2>The story</h2><div class="g4">
    <${Pick} id="arc" k="arc" label="Arc" ph="Pick an arc" s=${s} set=${set} ctx=${ctx} /><${Pick} id="status" k="status" label="Status" icons s=${s} set=${set} ctx=${ctx} /><${Pick} id="placement" k="placement" label="Placement" s=${s} set=${set} ctx=${ctx} />
    <div class="f"><${Label} id="pages" lib=${s.lib.pages}>Pages</${Label}><div class=${"box" + (pp ? " bad" : "")}>${s.est ? html`<span class="t2">about</span>` : ""}<input id="pages" inputmode="numeric" autocomplete="off" value=${s.pages} aria-invalid=${!!pp} aria-describedby=${pp ? "pages-e" : s.est ? "pages-h" : undefined} onFocus=${(e) => s.est && e.target.select()} onInput=${(e) => set({ pages: e.target.value.trim(), est: false })} /></div>${s.est ? html`<p class="sm mu" id="pages-h">An estimate</p>` : ""}<${Err} id="pages" p=${pp} /><${Was} s=${s} init=${ctx.init} k="pages" set=${set} /></div></div>
    <div><button class="more" aria-expanded=${more} onClick=${() => setMore(!more)}><span class="gr"><span class="b5">More details</span> <span class="mu">· ${more ? "source, book, camp, when it happens" : sum.join(" · ") || "nothing yet"}</span></span>${Ic(more ? "chevron-up" : "chevron-down")}</button>
    ${more ? html`<div class="g2" style=${{ marginTop: "16px" }}><${Pick} id="source" k="source" label="Source" s=${s} set=${set} ctx=${ctx} />
      ${s.book && !book ? html`<div class="f"><${Label} id="book" tag="span" lib=${s.lib.book}>Book</${Label}><div class="box" style=${{ paddingRight: 0 }}><button id="book" class="gr" style=${{ border: 0, background: "none", textAlign: "left", minHeight: "44px", padding: 0, fontWeight: 500, cursor: "pointer" }} aria-label=${`Book, ${s.book}. Change the book`} onClick=${() => setBook(true)}>${s.book}</button><button class="icb" aria-label="Remove the book" onClick=${() => set({ book: "" })}>${Ic("x")}</button></div><${Was} s=${s} init=${ctx.init} k="book" set=${set} /></div>`
        : html`<${Suggest} id="book" label="Book" all=${BOOKS} has=${[]} newWord="as a new book" add=${(n) => { set({ book: n }); setBook(false); ctx.say(`Book set to ${n}`); }} />`}
      <${Pick} id="period" k="period" label="When it happens" s=${s} set=${set} ctx=${ctx} /><${Pick} id="camp" k="camp" label="Camp" s=${s} set=${set} ctx=${ctx} /></div>` : ""}</div></section>`;
}
function Head({ s, set, ctx }) {
  const add = ctx.add, p = ctx.err("title"), sim = similar(s, ctx.init), [hide, setHide] = useState(false), [hi, setHi] = useState(0), before = useRef(null), q = s.title.trim().toLowerCase().replace(/’/g, "'");
  const lib = add && !ctx.p36 && !hide && !s.lib.title && q.length > 1 ? LIB.filter((l) => l.title.toLowerCase().includes(q) && !TITLES.includes(l.title)) : [];
  const take = (l) => { before.current = s; set(picked(l), 1); setHi(0); ctx.say(`Filled in from your library: ${l.title}`); };
  const key = (e) => { if (e.key === "Enter") { e.preventDefault(); if (lib[hi - 1]) take(lib[hi - 1]); } if (!lib.length) return; if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); setHi((hi + (e.key === "ArrowDown" ? 1 : -1) + lib.length + 1) % (lib.length + 1)); } if (e.key === "Escape") { e.stopPropagation(); setHide(true); } };
  return html`<div class="tt"><h1>${add ? "Add entry" : "Edit story"}</h1><div class="nml"><label class=${add ? "lb" : "sm t2"} for="title" style=${add ? { marginBottom: "6px" } : { display: "block", marginTop: "2px" }}>Name${add && s.lib.title ? html`${Ic("library")}<span class="li">library</span>` : ""}</label>
    <${Area} id="title" cls=${"nm" + (p ? " bad" : "")} max="200" v=${s.title} set=${(v) => { set({ title: v.replace(/\n/g, " ") }); setHide(false); setHi(0); }} onKeyDown=${key} aria-invalid=${!!p} aria-describedby=${p ? "title-e" : sim ? "title-s" : undefined} aria-controls=${lib.length ? "lib" : undefined} />
    ${p ? html`<div style=${{ marginTop: "6px", display: "grid", justifyContent: add ? "start" : "center" }}><${Err} id="title" p=${p} /></div>` : ""}
    ${s.title.length > 180 ? html`<p class="sm t2" style=${{ marginTop: "4px" }}>${plural(200 - s.title.length, "character")} left</p>` : ""}
    ${sim ? html`<p class="msg t2" id="title-s" style=${{ marginTop: "8px" }}>${Ic("info")}<span>You already have a story with a similar name: <a href="#" onClick=${(e) => e.preventDefault()} style=${{ color: "var(--text)" }}>${sim}</a></span></p>` : ""}
    ${lib.length ? html`<div class="sug" id="lib" role="listbox" aria-label="In your library" style=${{ marginTop: "6px", textAlign: "left" }}><p>In your library</p>${lib.map((l, i) => html`<div class=${"op two" + (hi === i + 1 ? " hi" : "")} role="option" aria-selected=${hi === i + 1} onMouseDown=${(e) => e.preventDefault()} onClick=${() => take(l)}><span class="b5">${l.title}</span><br /><span class="sm t2">${l.arc} · ${l.placement} · ${l.source} · about ${l.pages} pages</span></div>`)}</div>` : ""}
    ${s.lib.title || (s.est && add) ? html`<div class="a" role="status" style=${{ marginTop: "10px" }}>${Ic("library")}<span class="gr">Filled in from your library</span><button class="btn" onClick=${() => { set(before.current || { ...blank }, 1); setHide(true); }}>Undo</button></div>` : ""}</div>
    ${s.toConfirm ? html`<div style=${{ marginTop: "12px" }}><span class="tag">to confirm</span></div>` : ""}</div>`;
}

/* ---------- DIALOGS ---------- */
function Dialog({ title, close, children, buttons }) {
  const r = useRef();
  useEffect(() => { const from = document.activeElement, e = r.current.querySelector("[data-first]"); if (e) e.focus({ preventScroll: true }); return () => { if (from?.isConnected) from.focus({ preventScroll: true }); }; }, []);
  const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } if (e.key === "Tab") { const f = [...r.current.querySelectorAll("button,input:checked,a")], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); } } };
  const D = useContext(Dev);
  return D.portal(html`<div class="scrim" onClick=${(e) => e.target === e.currentTarget && close()}><div class="dlg" role="dialog" aria-modal="true" aria-label=${title} ref=${r} onKeyDown=${key}><h2>${title}</h2>${children}${buttons ? html`<div class="bs">${buttons}</div>` : ""}</div></div>`);
}
function Conflict({ s, init, close, done }) {
  const other = { ...init, status: "Reading", pages: "11" }, d = useContext(Dev);
  const rows = [["status", "Status"], ["pages", "Pages"]].filter(([k]) => s[k] !== other[k]);
  const [keep, setKeep] = useState(() => Object.fromEntries(rows.map(([k]) => [k, s[k] !== init[k] ? "me" : "them"])));
  const opt = (k, who, v) => html`<label class="rd"><input type="radio" name=${"c-" + k} checked=${keep[k] === who} onChange=${() => setKeep({ ...keep, [k]: who })} />${keep[k] === who ? Ic("check") : ""}<span>${v}</span></label>`;
  const save = html`<button class="btn pri" data-first onClick=${() => done(Object.fromEntries(rows.map(([k]) => [k, keep[k] === "me" ? s[k] : other[k]])))}>Save these</button>`, back = html`<button class="btn q" onClick=${close}>Go back</button>`;
  return html`<${Dialog} title="This story was changed on your other device" close=${close} buttons=${d.phone ? html`${save}${back}` : html`${back}${save}`}><p class="t2">Pick what to keep. Everything else is the same.</p>
    <div class="df"><span /><span class="lb">Yours</span><span class="lb">Other device</span>${rows.map(([k, l]) => html`<span class="mu" id=${"cl-" + k}>${l}</span>${opt(k, "me", s[k])}${opt(k, "them", other[k])}`)}</div></${Dialog}>`;
}

/* ---------- THE BAR ---------- */
function Bar({ s, ctx, probs, open, setOpen, save, cancel, phase, line }) {
  const d = useContext(Dev), ch = changes(s, ctx.init), add = ctx.add, busy = phase === "saving", list = ctx.tried && probs.length, off = ctx.offline, kbd = ctx.st.keyboard, r = useRef();
  useEffect(() => { if (open && list) r.current?.focus({ preventScroll: true }); }, [open]);
  const chip = ctx.p36 || (off && !line) ? "" : line ? html`<${Chip} s=${line} />` : html`<span class="t2">Unscored</span>`;
  const B = (t, f, pri, o = {}) => html`<button class=${"btn" + (pri ? " pri" : "") + (o.fill && d.phone ? " fill" : "")} aria-disabled=${!!(busy || off || o.no)} aria-describedby=${off ? "bar-t" : undefined} onClick=${() => !(busy || off || o.no) && f()}>${busy && pri ? html`${Ic("loader-circle", "spin")}Saving…` : t}</button>`;
  const main = add ? B("Add entry", () => save(0), 1, { fill: 1 }) : phase === "failed" ? B("Try again", () => save(0), 1, { fill: 1 }) : !s.toConfirm ? B("Save changes", () => save(0), 1, { fill: 1, no: !ch.length }) : ch.length ? html`${busy ? "" : B("Save changes", () => save(0))}${B("Save and confirm", () => save(1), 1, { fill: busy })}` : B("Confirm entry", () => save(1), 1, { fill: 1 });
  const c = html`<button class="btn q" onClick=${cancel}>Cancel</button>`;
  const title = off ? "You can save when you're back online" : phase === "failed" ? "Couldn't save your changes" : add ? "New story" : ch.length ? plural(ch.length, "change") : "No changes yet";
  const sub = off ? "What you typed stays here." : phase === "failed" ? "Check your connection and try again. Nothing is lost." : add ? (s.title && s.arc ? "" : "Needs a name and an arc") : ch.length ? short(ch) : s.toConfirm ? "Not confirmed yet" : "";
  const go = (p) => { if (d.phone) setOpen(false); ctx.jump(p.id); };
  const head = list ? (open ? html`<div class="gr"><div class="a b5 er" style=${{ gap: "8px", outline: 0 }} tabindex="-1" ref=${r} role="alert">${Ic("circle-alert")}${plural(probs.length, "thing")} to fix before saving</div><ul class="fix">${probs.map((p) => html`<li><button class="lnk" onClick=${() => go(p)}>${Ic("arrow-right")}${p.msg.replace(/\.$/, "")}</button></li>`)}</ul></div>`
    : html`<div class="a gr"><span class="b5 er gr">${probs.length} left to fix</span><button class="btn" aria-expanded="false" onClick=${() => setOpen(true)}>${probs.length === 1 ? "Show it" : "Show them"}${Ic("chevron-up")}</button></div>`)
    : html`<div class=${"tx gr " + (phase === "failed" ? "er" : "")} id="bar-t" role=${phase === "failed" ? "alert" : undefined}><div class="b5">${title}</div>${sub ? html`<div class="sm t2">${sub}</div>` : ""}</div>`;
  const cls = "bar" + (phase === "failed" ? " er1" : "") + (kbd ? " kbd" : "");
  if (d.phone) return html`<div class=${cls} style=${kbd ? { bottom: d.dev === "sml" ? "220px" : "270px" } : {}}>${kbd ? "" : html`<div class="a">${head}${list && open ? "" : chip}${d.small && !list ? c : ""}</div>`}<div class="bs">${kbd ? chip : d.small && !list ? "" : c}<span class="a" style=${{ gap: "8px", flex: add || !s.toConfirm || phase === "failed" || !ch.length || busy || d.small ? 1 : "none" }}>${main}</span></div></div>`;
  return html`<div class=${cls}><div class="a" style=${{ alignItems: list && open ? "end" : "center" }}>${head}<div class="bs">${chip}${c}${main}</div></div></div>`;
}

/* ---------- PAGES AROUND THE FORM ---------- */
const Top = () => html`<div class="top"><b>Re:Zero DB</b><span>Home</span><span>Reading</span><span class="cur">Side content</span><span>Explore</span><i>${Ic("settings")}</i></div>`;
const Nav = () => html`<div class="nav" aria-hidden="true"><span>${Ic("house")}Home</span><span>${Ic("book-open")}Reading</span><span class="log">${Ic("plus")}Log</span><span class="cur">${Ic("library")}Side content</span><span>${Ic("compass")}Explore</span></div>`;
const Band = () => { const d = useContext(Dev); return html`<div class="band" aria-hidden="true"><img src=${IMG[d.scene]} alt="" />${[[4, 40], [11, 62], [17, 28], [83, 30], [90, 58], [95, 40], [78, 66]].map(([x, y], i) => html`<span class="mote" style=${{ left: x + "%", top: y + "%", "--d": 7 + (i * 5) % 6 + "s" }} />`)}</div>`; };
function List({ s, add, snack, open }) {
  const d = useContext(Dev), all = [[lamp, "Arc 1"], [alt, "Arc 1"], [house, "Arc 2"]].map(([x]) => (!add && x.title === s.title ? s : x)), me = all.includes(s) ? s : add ? s : lamp; if (add) all.push(s);
  const row = (x) => { const sc = score(x.rating), src = [x.source, x.book].filter((t) => t && t !== "Not set").join(" · "); return html`<div class=${"row" + (x === me ? " glow" : "")}><div>${d.phone && sc ? html`<${Chip} s=${sc} />` : ""}<button class="lnk" style=${{ minHeight: "30px" }} onClick=${() => open(x)}>${x.title}</button> ${x.toConfirm ? html`<span class="tag">to confirm</span>` : ""}<div class="sm mu">${src || "No source"}</div>${d.phone ? html`<div class="sm t2">${[x.status, x.placement !== "None" && x.placement.replace("after", "After"), x.pages && x.pages + " pages"].filter(Boolean).join(" · ")}</div>` : ""}</div>${d.phone ? "" : html`<span>${sc ? html`<${Chip} s=${sc} />` : html`<span class="mu">Unscored</span>`}</span><span>${x.status}</span><span class="x">${x.pages || "–"}</span><span class="x">${x.placement === "None" ? "–" : x.placement.replace("after", "After")}</span>`}</div>`; };
  return html`<div class="scroll">${d.phone ? "" : html`<${Top} />`}<div class="head" style=${{ textAlign: "left", minHeight: d.phone ? "150px" : "210px", paddingTop: d.phone ? "64px" : "110px" }}><${Band} /><div class="lt"><h1 style=${{ font: "500 var(--title)/1.15 var(--serif)" }}>Side content</h1><p class="t2">${add ? "25" : "24"} stories · 2 reading now</p></div></div><div style=${{ padding: "0 var(--pad) 160px", position: "relative" }}>${["Arc 1", "Arc 2"].map((a) => html`<h2 style=${{ marginTop: "22px" }}>${a}</h2>${all.filter((x) => x.arc === a).map(row)}`)}</div></div>${d.phone ? html`<${Nav} />` : ""}${snack ? html`<div class="snack" role="status">${Ic("circle-check")}${snack}</div>` : ""}`;
}
const Sk = ({ w, h, m = 0 }) => html`<div class="sk" style=${{ width: w, height: h + "px", marginTop: m + "px" }} />`;
function Loading() {
  const d = useContext(Dev);
  return html`<div class="scroll" aria-busy="true"><span class="sr" role="status">Loading…</span>${d.phone ? "" : html`<${Top} />`}<div class="head"><${Band} /><button class="back">${Ic("arrow-left")}Side content</button><div class="tt" style=${{ display: "grid", justifyItems: "center" }}><h1>Edit story</h1><${Sk} w="70%" h=${36} m=${22} /><${Sk} w="90px" h=${22} m=${14} /></div></div><div class="cols"><div class="col"><div><${Sk} w="130px" h=${26} /><div class="g4" style=${{ marginTop: "16px" }}>${[1, 2, 3, 4].map(() => html`<${Sk} w="100%" h=${66} />`)}</div><${Sk} w="100%" h=${50} m=${16} /></div><div><${Sk} w="200px" h=${26} /><${Sk} w="100%" h=${62} m=${16} /><${Sk} w="70%" h=${44} m=${14} /></div></div><div><${Sk} w="110px" h=${26} />${[1, 2, 3, 4].map(() => html`<${Sk} w="100%" h=${44} m=${16} />`)}<${Sk} w="100%" h=${82} m=${16} /></div></div></div>`;
}
const Message = ({ t, lines, btn, id, alert, go }) => { const d = useContext(Dev); return html`<div class="scroll">${d.phone ? "" : html`<${Top} />`}<div class="cen" role=${alert ? "alert" : undefined} style=${{ minHeight: "460px", alignContent: "start" }}><${Band} /><div class="tt" style=${{ display: "grid", gap: "12px", justifyItems: "center", position: "relative" }}><h1 style=${{ color: "var(--text)" }}>${t}</h1><p class="t2" style=${{ maxWidth: "46ch" }}>${lines}</p><button class="btn" style=${{ background: "color-mix(in srgb,var(--ground) var(--backing),transparent)" }} onClick=${go}>${btn}</button>${id ? html`<p class="sm t2">${id}</p>` : ""}</div></div></div>`; };

/* ---------- THE FORM ---------- */
function Form({ st, goList }) {
  const add = st.mode === "add", init = useRef(add ? blank : st.init || st.cur).current, d = useContext(Dev);
  const [s, setS] = useState({ ...st.cur, lib: st.cur.lib || {} }), [tried, setTried] = useState(!!st.tried), [open, setOpen] = useState(!!st.open), [phase, setPhase] = useState(st.phase || ""), [dlg, setDlg] = useState(st.dialog || ""), [live, setLive] = useState(""), [line, setLine] = useState(() => score(st.cur.rating)), [slim, setSlim] = useState(false), sc = useRef(), latest = useRef(s);
  latest.current = s;
  const set = (o, raw) => { const n = { ...latest.current, ...o }; if (!raw) n.lib = Object.fromEntries(Object.entries(latest.current.lib).filter(([k]) => !(k in o))); latest.current = n; setS(n); if (phase === "failed") setPhase(""); };
  const probs = problems(s, init, st.p36), ch = add ? !eq({ ...s, lib: 0 }, { ...blank, lib: 0 }) : changes(s, init).length;
  const jump = (id) => { const e = sc.current.querySelector("#" + id); if (e) { e.scrollIntoView({ block: "center" }); e.focus({ preventScroll: true }); } };
  const ctx = { st, add, init, p36: st.p36, tried, offline: st.offline, say: (t) => setLive(t), line: setLine, jump, err: (id) => probs.find((p) => (p.id === id || p.all?.includes(id)) && (p.now || tried)) };
  const save = (confirm) => { if (problems(latest.current, init, st.p36).length) { setTried(true); setOpen(true); return; } setPhase("saving"); setLive("Saving…"); setTimeout(() => goList({ ...latest.current, toConfirm: confirm ? false : latest.current.toConfirm }, add ? "Entry added" : confirm ? "Saved and confirmed" : "Changes saved"), 900); };
  const cancel = () => (ch ? setDlg("leave") : goList(add ? null : s, ""));
  useEffect(() => { const e = sc.current; const f = () => setSlim(e.scrollTop > e.querySelector(".head").offsetHeight - 90); e.addEventListener("scroll", f); if (st.scroll) e.scrollTop = e.scrollHeight * 0.45; if (st.at && (d.dev !== "lap" || st.draftOpen)) { const t = e.querySelector(st.at), k = d.scale || 1; e.scrollTop = (t.getBoundingClientRect().top - e.getBoundingClientRect().top) / k - (d.phone ? 122 : 134); } if (st.keyboard) { const c = e.querySelector("#r3"); e.scrollTop = c.getBoundingClientRect().top - e.getBoundingClientRect().top; const k = d.scale || 1; e.scrollTop = e.scrollTop / k - 330; c.focus({ preventScroll: true }); } return () => e.removeEventListener("scroll", f); }, []);
  useEffect(() => { if (tried && !probs.length) { setOpen(false); setLive("Everything is fixed"); } }, [probs.length]);
  const notes = html`<section class="part rise" style=${{ "--n": 3 }}><h2><label for="notes">Notes</label></h2><${Area} id="notes" v=${s.notes} set=${(v) => set({ notes: v })} style=${{ minHeight: "96px" }} /></section>`;
  return html`<div class="scroll" ref=${sc}>${d.phone ? "" : html`<${Top} />`}<div class=${add ? "add open" : "open"}><div class="head"><${Band} /><button class="back" onClick=${cancel}>${Ic("arrow-left")}Side content</button><${Head} s=${s} set=${set} ctx=${ctx} /></div>
      ${st.offline ? html`<div class="ban" role="status">${Ic("wifi-off")}<span>You're offline. What you typed stays here, and you can save when you're back.</span></div>` : ""}
      <div class="cols"><div class="col"><${Story} s=${s} set=${set} ctx=${ctx} /><${People} s=${s} set=${set} ctx=${ctx} />${st.p36 || d.dev !== "lap" ? "" : notes}</div>${st.p36 ? notes : html`<${Rating} s=${s} set=${set} ctx=${ctx} />`}${!st.p36 && d.dev !== "lap" ? notes : ""}</div>${st.keyboard ? html`<div style=${{ height: "300px" }} />` : ""}</div></div>
    ${slim ? html`<div class="slim"><button class="icb" aria-label="Back to Side content" onClick=${cancel}>${Ic("arrow-left")}</button><span>${s.title || "Add entry"}</span></div>` : ""}
    <div class="under" /><${Bar} s=${s} ctx=${ctx} probs=${probs} open=${open} setOpen=${setOpen} save=${save} cancel=${cancel} phase=${phase} line=${line} />
    ${st.keyboard ? html`<div class="kb" aria-hidden="true">${["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((k) => html`<span>${k}</span>`)}</div>` : ""}
    ${dlg === "leave" ? html`<${Dialog} title="Leave without saving?" close=${() => setDlg("")} buttons=${html`<button class="btn dan" onClick=${() => goList(add ? null : init, "")}>Leave without saving</button><button class="btn" data-first onClick=${() => setDlg("")}>Keep editing</button>`}><p class="t2">${add ? "This story isn't added yet. What you typed will be lost." : `You changed ${and(changes(s, init))}. Those changes will be lost.`}</p></${Dialog}>` : ""}
    ${dlg === "conflict" ? html`<${Conflict} s=${s} init=${init} close=${() => setDlg("")} done=${(o) => { setDlg(""); goList({ ...s, ...o }, "Changes saved"); }} />` : ""}
    <div class="sr" aria-live="polite">${live}</div>`;
}

/* ---------- THE PREVIEW ---------- */
const DEV = { lap: ["Laptop", 1280, 800], tab: ["Tablet", 820, 1080], pho: ["Phone", 412, 915], sml: ["320 px", 320, 660] };
const vars = (theme, scene) => { const t = T.themes[theme], c = T.scenes.find((x) => x.name === scene)[theme], L = theme === "light"; return { "--ground": c.ground, "--raised": c.raised, "--line": c.line, "--text": t.text, "--text2": t.text2, "--muted": t.muted, "--edge": t.edge, "--ink": t.actionInk, "--aedge": t.actionEdge, "--action": t.action, "--onact": t.onAction, "--deep": t.actionDeep, "--ondeep": t.onActionDeep, "--glow": t.actionGlow, "--danger": t.danger, "--dink": t.dangerInk, "--focus": t.focus, "--sp4": t.spirits[3], "--sp5": t.spirits[4], "--lib": L ? t.actionInk : t.spirits[4], "--bo": t.bandOutline || "transparent", "--backing": t.bandBacking, "--shade": t.bandShade, "--pshadow": t.popShadow, "--rule": `color-mix(in srgb,${t.edge} 60%,${c.ground})`, "--focal": T.focal[scene] * 100 + "%", "--mote": { spring: "#f7c9d8", summer: "#fff3a6", autumn: "#d9772b", winter: "#eef6ff" }[scene.split("-")[0]] }; };
function App() {
  const small = window.innerWidth < 720, h0 = location.hash.slice(1);
  const [p, setP] = useState({ state: FLAT[h0] ? h0 : "edit", dev: small ? "pho" : "lap", scene: "summer-evening", theme: "dark", motion: "full", n: 0 }), [view, setView] = useState(null), [ov, setOv] = useState(null), [w, setW] = useState(window.innerWidth), root = useRef();
  const up = (o) => { setView(null); setP((q) => ({ ...q, ...o, n: q.n + 1 })); };
  useEffect(() => { window.__go = up; const f = () => setW(window.innerWidth), g = () => FLAT[location.hash.slice(1)] && up({ state: location.hash.slice(1) }); addEventListener("resize", f); addEventListener("hashchange", g); return () => { removeEventListener("resize", f); removeEventListener("hashchange", g); }; }, []);
  const st0 = FLAT[p.state], dev = st0.device && p.dev !== "sml" ? st0.device : p.dev, [, W, H] = DEV[dev], k = Math.min(1, (w - 32) / W), st = view || st0, phone = dev === "pho" || dev === "sml";
  const goList = (s, snack) => setView({ ...st, view: "list", cur: s || blank, snack, mode: s ? st.mode : "edit" });
  const D = { dev, phone, small: dev === "sml", scene: p.scene, scale: k, portal: (v) => window.htmPreact.html`<${Port} to=${root}>${v}</${Port}>` };
  const seg = (key, l) => html`<div class="seg">${l.map(([v, t]) => html`<button aria-pressed=${(key === "dev" ? dev : p[key]) === v} onClick=${() => up({ [key]: v })}>${t}</button>`)}</div>`;
  const ids = Object.keys(FLAT), step = (n) => up({ state: ids[(ids.indexOf(p.state) + n + ids.length) % ids.length] });
  return html`<div class="kit" role="region" aria-label="Preview switches"><label>State<span class="seg"><button aria-label="Previous state" onClick=${() => step(-1)}>‹</button><select id="state" value=${p.state} onChange=${(e) => up({ state: e.target.value })}>${ST.map(([g, l]) => html`<optgroup label=${g}>${l.map(([v, t]) => html`<option value=${v}>${t}</option>`)}</optgroup>`)}</select><button aria-label="Next state" onClick=${() => step(1)}>›</button></span></label>
      <fieldset><legend>Device</legend>${seg("dev", Object.entries(DEV).map(([v, [t]]) => [v, t]))}</fieldset><label>Scene<select id="scene" value=${p.scene} onChange=${(e) => up({ scene: e.target.value })}>${T.scenes.map((s) => html`<option value=${s.name}>${s.name[0].toUpperCase() + s.name.slice(1).replace("-", " ")}</option>`)}</select></label>
      <fieldset><legend>Theme</legend>${seg("theme", [["dark", "Dark"], ["light", "Light"]])}</fieldset><fieldset><legend>Motion</legend>${seg("motion", [["full", "Full"], ["reduced", "Reduced"], ["off", "Off"]])}</fieldset></div>
    <div class="stage"><p class="note">You can type, drag and press everything. All the data is made up. The switches above are only for this preview.</p><div class="fit" style=${{ width: W * k + "px", height: H * k + "px" }}><div class=${`dev ${dev === "sml" ? "pho sml" : dev}`} ref=${root} data-theme=${p.theme} data-motion=${p.motion} style=${{ ...vars(p.theme, p.scene), width: W + "px", height: H + "px", transform: `scale(${k})` }}>
      <${Dev.Provider} value=${D}><${Page} key=${p.state + dev + p.n + (view ? "v" : "")} st=${st} goList=${goList} up=${up} /></${Dev.Provider}>${dev === "pho" ? html`<div class="cam" />` : ""}</div></div></div>`;
}
/** Draws its children into the device, on top of everything (dialogs and sheets). */
function Port({ to, children }) {
  const el = useRef(document.createElement("div")), ctx = useContext(Dev);
  useEffect(() => { to.current.appendChild(el.current); return () => { render(null, el.current); el.current.remove(); }; }, []);
  useLayoutEffect(() => { render(html`<${Dev.Provider} value=${ctx}>${children}</${Dev.Provider}>`, el.current); });
  return null;
}
function Page({ st, goList, up }) {
  if (st.view === "list") return html`<${List} s=${st.cur} add=${st.mode === "add"} snack=${st.snack} open=${(x) => up({ state: { [alt.title]: "edit-unscored", [house.title]: "edit-no" }[x.title] || "edit" })} />`;
  if (st.view === "loading") return html`<${Loading} />`;
  if (st.view === "missing") return html`<${Message} t="Story not found" lines="It may have been deleted, or the address is wrong. Deleted stories stay in the Trash for 30 days." btn="Go to Side content" go=${() => goList(lamp, "")} />`;
  if (st.view === "failed") return html`<${Message} alert t="Couldn't load this story" lines="Check your connection and try again." btn="Try again" id="Error ID: E-4F9RTA" go=${() => up({ state: "edit" })} />`;
  return html`<${Form} st=${st} goList=${goList} />`;
}
render(html`<${App} />`, document.getElementById("app"));
