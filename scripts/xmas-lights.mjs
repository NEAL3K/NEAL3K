#!/usr/bin/env node
// Turns the GitHub contribution calendar into a string of Christmas lights (SVG).
// Each day is one bulb: more contributions → brighter bulb, bigger glow, livelier twinkle.
//
// Env:
//   GITHUB_TOKEN  token for the GraphQL API (the Actions token is enough for public contributions)
//   GH_LOGIN      whose calendar to draw (default: NEAL3K)
//   OUT           output path (default: assets/xmas-lights.svg)
//   DEMO=1        skip the API and draw random data (for local previews)

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const LOGIN = process.env.GH_LOGIN || "NEAL3K";
const OUT = process.env.OUT || "assets/xmas-lights.svg";
const DEMO = process.env.DEMO === "1";

// ---------- data ----------

async function fetchCalendar() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is not set (or run with DEMO=1)");
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
    totalContributions weeks{contributionDays{date contributionCount weekday}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "xmas-lights" },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.user.contributionsCollection.contributionCalendar;
}

function demoCalendar() {
  const weeks = [];
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 364 - start.getDay());
  let total = 0;
  let week = { contributionDays: [] };
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const r = Math.random();
    const count = r < 0.35 ? 0 : r < 0.7 ? 1 + ((Math.random() * 3) | 0) : r < 0.92 ? 4 + ((Math.random() * 6) | 0) : 10 + ((Math.random() * 20) | 0);
    total += count;
    week.contributionDays.push({ date: d.toISOString().slice(0, 10), contributionCount: count, weekday: d.getDay() });
    if (d.getDay() === 6) { weeks.push(week); week = { contributionDays: [] }; }
  }
  if (week.contributionDays.length) weeks.push(week);
  return { totalContributions: total, weeks };
}

// ---------- drawing ----------

const W = 1200, H = 290;
const LEFT = 64, RIGHT = 40, TOP = 52, ROW = 30;
const PALETTE = [
  { name: "red", bulb: "#ff4d5e", glow: "#ff2a44" },
  { name: "gold", bulb: "#ffd25e", glow: "#ffb81f" },
  { name: "green", bulb: "#5dff9a", glow: "#22e06d" },
  { name: "blue", bulb: "#6fc8ff", glow: "#2aa0ff" },
  { name: "pink", bulb: "#ff8ae0", glow: "#ff4fd0" },
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["", "Mon", "", "Wed", "", "Fri", ""];

// small deterministic hash so the twinkle pattern is stable between runs
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}
const f = (n) => +n.toFixed(1);

function render(cal) {
  const weeks = cal.weeks;
  const nW = weeks.length;
  const step = (W - LEFT - RIGHT) / (nW - 1);
  const max = Math.max(1, ...weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount)));
  const xOf = (i) => LEFT + i * step;
  const yOf = (row) => TOP + row * ROW;

  const parts = [];

  // wires: one sagging strand per weekday row
  const wires = [];
  for (let row = 0; row < 7; row++) {
    const y = yOf(row);
    let d = `M${f(xOf(0) - 14)} ${y - 3} Q${f(xOf(0) - 7)} ${y + 2} ${f(xOf(0))} ${y}`;
    for (let i = 1; i < nW; i++) d += ` Q${f((xOf(i - 1) + xOf(i)) / 2)} ${y + 7} ${f(xOf(i))} ${y}`;
    d += ` Q${f(xOf(nW - 1) + 7)} ${y + 2} ${f(xOf(nW - 1) + 14)} ${y - 3}`;
    wires.push(`<path d="${d}"/>`);
  }
  parts.push(`<g fill="none" stroke="#0a1a12" stroke-width="2.2" stroke-linecap="round">${wires.join("")}</g>`);
  parts.push(`<g fill="none" stroke="#2f6b48" stroke-width="1" opacity="0.8">${wires.join("")}</g>`);

  // month labels
  let lastMonth = -1;
  const labels = [];
  weeks.forEach((w, i) => {
    const first = w.contributionDays[0];
    const m = new Date(first.date + "T00:00:00Z").getUTCMonth();
    if (m !== lastMonth) {
      if (i <= nW - 2 && (lastMonth !== -1 || first.weekday === 0)) labels.push(`<text x="${f(xOf(i) - 4)}" y="${TOP - 18}">${MONTHS[m]}</text>`);
      lastMonth = m;
    }
  });
  DAYS.forEach((d, row) => d && labels.push(`<text x="${LEFT - 22}" y="${yOf(row) + 13}" text-anchor="end">${d}</text>`));
  parts.push(`<g fill="#b9c3e6" font-size="11" opacity="0.75">${labels.join("")}</g>`);

  // bulbs
  const bulbs = [];
  weeks.forEach((w, i) => {
    for (const day of w.contributionDays) {
      const row = day.weekday;
      const x = f(xOf(i)), y = yOf(row);
      const c = PALETTE[(i * 2 + row * 3) % PALETTE.length];
      const tilt = ((i + row) % 2 ? 1 : -1) * (6 + hash(day.date + "t") * 10);
      const n = day.contributionCount;
      const title = `<title>${day.date}: ${n} contribution${n === 1 ? "" : "s"}</title>`;
      const cap = `<rect x="-2.4" y="0" width="4.8" height="4" rx="1" fill="#3d4a3f"/>`;
      if (n === 0) {
        bulbs.push(`<g transform="translate(${x} ${y}) rotate(${f(tilt)})">${title}${cap}<use href="#bulb" fill="#2a3050" stroke="#454d75" stroke-width="0.6"/></g>`);
        continue;
      }
      const b = 0.3 + 0.7 * Math.sqrt(n / max); // 0.3 .. 1
      const level = b < 0.5 ? 1 : b < 0.7 ? 2 : b < 0.88 ? 3 : 4;
      const dur = f(1.4 + hash(day.date + "d") * 2.2 - level * 0.15);
      const delay = f(-hash(day.date) * 4);
      const glowR = f(7 + 11 * b);
      bulbs.push(
        `<g transform="translate(${x} ${y}) rotate(${f(tilt)})">${title}` +
          `<g class="tw l${level}" style="animation-duration:${dur}s;animation-delay:${delay}s">` +
          `<circle cy="10" r="${glowR}" fill="url(#g-${c.name})" opacity="${f(0.35 + 0.65 * b)}"/>` +
          `<use href="#bulb" fill="${c.bulb}" opacity="${f(0.55 + 0.45 * b)}"/>` +
          `<ellipse cx="-1.4" cy="8" rx="1.1" ry="2" fill="#fff" opacity="${f(0.3 + 0.5 * b)}"/>` +
          `</g>${cap}</g>`
      );
    }
  });
  parts.push(`<g>${bulbs.join("")}</g>`);

  // legend
  const lx = W - RIGHT - 150, ly = H - 34;
  const legend = [0, 0.3, 0.55, 0.78, 1].map((b, k) => {
    const x = lx + 30 + k * 20;
    if (b === 0) return `<g transform="translate(${x} ${ly})"><use href="#bulb" fill="#2a3050" stroke="#454d75" stroke-width="0.6"/></g>`;
    return `<g transform="translate(${x} ${ly})"><g class="tw l${k}"><circle cy="10" r="${f(7 + 11 * b)}" fill="url(#g-gold)" opacity="${f(0.35 + 0.65 * b)}"/><use href="#bulb" fill="#ffd25e" opacity="${f(0.55 + 0.45 * b)}"/></g></g>`;
  });
  parts.push(
    `<g fill="#b9c3e6" font-size="11" opacity="0.85"><text x="${lx + 18}" y="${ly + 14}" text-anchor="end">Less</text><text x="${lx + 132}" y="${ly + 14}">More</text></g>${legend.join("")}`
  );

  const gradients = PALETTE.map(
    (c) => `<radialGradient id="g-${c.name}"><stop offset="0" stop-color="${c.glow}" stop-opacity="0.9"/><stop offset="0.35" stop-color="${c.glow}" stop-opacity="0.35"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>`
  ).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${LOGIN}'s GitHub contributions drawn as Christmas lights">
<title>${LOGIN}'s contributions as Christmas lights</title>
<style>
text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
.tw{animation-name:tw1;animation-iteration-count:infinite;animation-timing-function:ease-in-out}
.l1{animation-name:tw1}.l2{animation-name:tw2}.l3{animation-name:tw3}.l4{animation-name:tw4}
@keyframes tw1{0%,100%{opacity:.75}50%{opacity:1}}
@keyframes tw2{0%,100%{opacity:.6}50%{opacity:1}}
@keyframes tw3{0%,100%{opacity:.45}45%{opacity:1}55%{opacity:.85}}
@keyframes tw4{0%,100%{opacity:.3}20%{opacity:1}30%{opacity:.55}45%{opacity:1}}
@media (prefers-reduced-motion:reduce){.tw{animation:none}}
</style>
<defs>
<clipPath id="frame"><rect width="${W}" height="${H}" rx="22"/></clipPath>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1838"/><stop offset="1" stop-color="#1d1f4a"/></linearGradient>
<path id="bulb" d="M0 3.5 C3.6 3.5 5 8 4.6 11 C4.2 14.5 1.8 16.5 0 16.5 C-1.8 16.5 -4.2 14.5 -4.6 11 C-5 8 -3.6 3.5 0 3.5 Z"/>
${gradients}
</defs>
<g clip-path="url(#frame)">
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${parts.join("\n")}
</g>
</svg>
`;
}

const cal = DEMO ? demoCalendar() : await fetchCalendar();
const svg = render(cal);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, svg);
console.log(`Wrote ${OUT} (${(svg.length / 1024).toFixed(1)} KB, ${cal.totalContributions} contributions)`);
