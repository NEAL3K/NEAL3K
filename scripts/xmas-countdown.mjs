#!/usr/bin/env node
// Christmas countdown card (SVG): today's page of a flip calendar, plus a small page
// counting the days until Christmas. Re-run once a day; the date is taken in Melbourne time.
//
// Env:
//   OUT      output path (default: assets/xmas-countdown.svg)
//   TZ_NAME  time zone for "today" (default: Australia/Melbourne)
//   DATE     override today as YYYY-MM-DD (for previews)

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const OUT = process.env.OUT || "assets/xmas-countdown.svg";
const TZ = process.env.TZ_NAME || "Australia/Melbourne";

function today() {
  if (process.env.DATE) {
    const [y, m, d] = process.env.DATE.split("-").map(Number);
    return { y, m, d };
  }
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric" })
      .formatToParts(new Date())
      .map((p) => [p.type, Number(p.value)])
  );
  return { y: parts.year, m: parts.month, d: parts.day };
}

const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dayNum = (y, m, d) => Date.UTC(y, m - 1, d) / 86400000;
const f = (n) => +n.toFixed(1);

// days until the next Christmas (0 on Christmas Day)
function untilChristmas({ y, m, d }) {
  const now = dayNum(y, m, d);
  const xmas = dayNum(y, 12, 25);
  return now <= xmas ? xmas - now : dayNum(y + 1, 12, 25) - now;
}

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function star(cx, cy, r, attrs = "") {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${f(cx + rr * Math.cos(a))},${f(cy + rr * Math.sin(a))}`);
  }
  return `<polygon points="${pts.join(" ")}" ${attrs}/>`;
}

// one calendar page: header band, rings, and whatever body is passed in
function page(x, y, w, h, headColor, head, headSize, body, attrs = "") {
  const ring = (rx) => `<rect x="${rx - 5}" y="${y - 16}" width="10" height="28" rx="5" fill="none" stroke="#8a8f98" stroke-width="3.5"/><circle cx="${rx}" cy="${y + 9}" r="4" fill="#00000055"/>`;
  const hh = Math.round(h * 0.24);
  return `<g ${attrs}>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fffaf0" filter="url(#shadow)"/>
<path d="M${x} ${y + 12} Q${x} ${y} ${x + 12} ${y} H${x + w - 12} Q${x + w} ${y} ${x + w} ${y + 12} V${y + hh} H${x} Z" fill="${headColor}"/>
<text x="${x + w / 2}" y="${y + hh / 2 + headSize * 0.36 + 4}" text-anchor="middle" fill="#fff" font-size="${headSize}" font-weight="700" letter-spacing="${headSize * 0.25}" class="sans">${head}</text>
${ring(x + w * 0.28)}${ring(x + w * 0.72)}
${body}
</g>`;
}

const W = 1200, H = 360;

function render(t) {
  const left = untilChristmas(t);
  const weekday = WEEKDAYS[new Date(Date.UTC(t.y, t.m - 1, t.d)).getUTCDay()];
  const prev = new Date(Date.UTC(t.y, t.m - 1, t.d - 1));

  // big page: today's date
  const bw = 300, bh = 280, sw = 190, sh = 190, gap = 48;
  const bx = (W - bw - gap - sw) / 2, by = 46;
  const sx = bx + bw + gap, sy = by + bh - sh;

  const dateBody = (day, wd) =>
    `<text x="${bx + bw / 2}" y="${by + 205}" text-anchor="middle" fill="#b3122a" font-size="150" font-weight="700" class="serif">${day}</text>` +
    `<text x="${bx + bw / 2}" y="${by + 250}" text-anchor="middle" fill="#6b5f4c" font-size="20" class="serif" font-style="italic">${wd}</text>`;

  const stack =
    `<rect x="${bx}" y="${by + 8}" width="${bw}" height="${bh}" rx="12" fill="#e7dcc5" transform="rotate(-3 ${bx + bw / 2} ${by + bh})"/>` +
    `<rect x="${bx}" y="${by + 5}" width="${bw}" height="${bh}" rx="12" fill="#f1e8d3" transform="rotate(2 ${bx + bw / 2} ${by + bh})"/>`;
  const big = page(bx, by, bw, bh, "url(#red)", MONTHS[t.m - 1], 24,
    dateBody(t.d, weekday) + `<text x="${bx + bw / 2}" y="${by + 60}" text-anchor="middle" fill="#ffd9a0" font-size="11" letter-spacing="4" class="sans">${t.y}</text>`);
  // yesterday's page flips away once when the image loads
  const flip = page(bx, by, bw, bh, "url(#red)", MONTHS[prev.getUTCMonth()], 24,
    dateBody(prev.getUTCDate(), WEEKDAYS[prev.getUTCDay()]),
    `class="flip" style="transform-origin:${bx + bw / 2}px ${by}px"`);

  // small page: days until Christmas
  const smallBody = left === 0
    ? star(sx + sw / 2, sy + 102, 34, 'fill="#ffd25e" stroke="#b07a10" stroke-width="2" class="tw" style="transform-origin:' + (sx + sw / 2) + 'px ' + (sy + 102) + 'px"') +
      `<text x="${sx + sw / 2}" y="${sy + 168}" text-anchor="middle" fill="#1f5c3d" font-size="16" font-weight="700" letter-spacing="2" class="sans">IT'S TODAY!</text>`
    : `<text x="${sx + sw / 2}" y="${sy + 118}" text-anchor="middle" fill="#1d6b45" font-size="${left > 99 ? 58 : 72}" font-weight="700" class="serif">${left}</text>` +
      `<text x="${sx + sw / 2}" y="${sy + 146}" text-anchor="middle" fill="#6b5f4c" font-size="13" letter-spacing="1.5" class="sans">${left === 1 ? "day" : "days"} until</text>` +
      `<text x="${sx + sw / 2}" y="${sy + 170}" text-anchor="middle" fill="#b3122a" font-size="18" font-style="italic" class="serif">Christmas</text>`;
  const small = page(sx, sy, sw, sh, "url(#green)", "", 15, smallBody,
    `transform="rotate(3 ${sx + sw / 2} ${sy + sh / 2})"`);

  // snow + string of lights
  const r = rand(t.y * 400 + t.m * 32 + t.d);
  const flakes = [];
  for (let i = 0; i < 60; i++) {
    flakes.push(`<circle class="sn ${r() < 0.5 ? "a" : "b"}" cx="${f(r() * W)}" cy="-10" r="${f(0.8 + r() * 2.2)}" opacity="${f(0.35 + r() * 0.6)}" style="animation-duration:${f(7 + r() * 9)}s;animation-delay:${f(-r() * 16)}s"/>`);
  }
  let wire = "M-10 12";
  const bulbs = [];
  const bc = ["#ff4d5e", "#ffd25e", "#5dff9a", "#6fc8ff", "#ff8ae0"];
  for (let i = 0, x = -10; x < W + 60; x += 60, i++) {
    wire += ` Q${x + 30} 38 ${x + 60} 12`;
    const cx = x + 30;
    bulbs.push(`<g class="bl" style="animation-delay:${f(-(i % 5) * 0.37)}s"><circle cx="${cx}" cy="31" r="9" fill="${bc[i % 5]}" opacity=".25"/><ellipse cx="${cx}" cy="31" rx="4" ry="5.5" fill="${bc[i % 5]}"/></g>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${weekday} ${t.d} ${MONTHS[t.m - 1].toLowerCase()} ${t.y}: ${left} days until Christmas">
<title>${t.d} ${MONTHS[t.m - 1][0]}${MONTHS[t.m - 1].slice(1).toLowerCase()} · ${left} days until Christmas</title>
<style>
.serif{font-family:Georgia,"Times New Roman",serif}
.sans{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
.sn{fill:#fff;animation-name:fa;animation-timing-function:linear;animation-iteration-count:infinite}
.sn.b{animation-name:fb}
@keyframes fa{from{transform:translate(0,0)}50%{transform:translate(14px,190px)}to{transform:translate(-6px,390px)}}
@keyframes fb{from{transform:translate(0,0)}50%{transform:translate(-16px,190px)}to{transform:translate(8px,390px)}}
.bl{animation:bl 1.85s ease-in-out infinite}
@keyframes bl{0%,100%{opacity:1}50%{opacity:.35}}
.tw{animation:tw 2.4s ease-in-out infinite}
@keyframes tw{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
.flip{animation:flip 1.1s cubic-bezier(.5,0,.75,0) .8s forwards}
@keyframes flip{0%{transform:none;opacity:1}100%{transform:translate(0,-260px) rotate(-14deg) scale(.9,.2);opacity:0}}
@media (prefers-reduced-motion:reduce){.sn,.bl,.tw{animation:none}.sn,.flip{display:none}}
</style>
<defs>
<clipPath id="frame"><rect width="${W}" height="${H}" rx="22"/></clipPath>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#123f30"/><stop offset=".6" stop-color="#0c2e23"/><stop offset="1" stop-color="#3a0d16"/></linearGradient>
<linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7263d"/><stop offset="1" stop-color="#a3101f"/></linearGradient>
<linearGradient id="green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a8a57"/><stop offset="1" stop-color="#17593a"/></linearGradient>
<radialGradient id="vign" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
<filter id="shadow" x="-15%" y="-10%" width="130%" height="135%"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#000" flood-opacity=".35"/></filter>
</defs>
<g clip-path="url(#frame)">
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#vign)"/>
<path d="${wire}" fill="none" stroke="#0a2018" stroke-width="2"/>
${bulbs.join("")}
${stack}
${big}
${flip}
${small}
<g>${flakes.join("")}</g>
</g>
</svg>
`;
}

const t = today();
const svg = render(t);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, svg);
console.log(`Wrote ${OUT} for ${t.y}-${t.m}-${t.d} (${TZ}): ${untilChristmas(t)} days until Christmas`);
