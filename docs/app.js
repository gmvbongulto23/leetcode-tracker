// Did Chat Grind LeetCode Today? — all the math happens here, in the browser.
const ROASTS = [
  "LeetCode called. It misses you.",
  "Zero solves. The recruiter will not be impressed.",
  "Two Sum is still waiting, champ.",
  "Grinding… their teeth, maybe. Not LeetCode.",
  "Busy optimizing their sleep schedule to O(∞).",
  "Out here with a time complexity of 'later'.",
  "Their streak is a linked list with a null head.",
  "Planning to cram it all the night before the onsite, classic.",
  "Accepted solutions today: undefined.",
  "Still on the 'watch a NeetCode video' phase.",
];

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---- day helpers: all day keys are "YYYY-MM-DD" strings ----
let keyFmt;
const dayKey = (tsSec) => keyFmt.format(new Date(tsSec * 1000));
const utcKey = (tsSec) => new Date(tsSec * 1000).toISOString().slice(0, 10);
const addDays = (key, n) => {
  const d = new Date(key + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekday = (key) => new Date(key + "T00:00:00Z").getUTCDay(); // 0 = Sunday

function hash(str) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

function timeAgo(iso) {
  if (!iso) return "never";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

// Turn a user's raw record into everything the page shows.
function analyze(friend, user, goal, today) {
  const stats = { ...friend, user, todayList: [], todayCount: 0, streak: 0, best: 0, week: 0 };
  if (!user) return stats;

  // Unique problems per day (dedupe by slug within a day).
  const byDay = new Map();
  for (const s of user.solves) {
    const k = dayKey(s.timestamp);
    if (!byDay.has(k)) byDay.set(k, new Map());
    const day = byDay.get(k);
    if (!day.has(s.titleSlug)) day.set(s.titleSlug, s);
  }
  const count = (k) => byDay.get(k)?.size || 0;
  const met = (k) => count(k) >= goal;
  const trackStart = dayKey(user.trackingSince);

  stats.byDay = byDay;
  stats.count = count;
  stats.trackStart = trackStart;
  stats.calendar = new Map(Object.entries(user.calendar || {}).map(([ts, n]) => [utcKey(+ts), n]));
  stats.todayList = [...(byDay.get(today)?.values() || [])].sort((a, b) => a.timestamp - b.timestamp);
  stats.todayCount = stats.todayList.length;

  // Current streak: today counts if met, but an unfinished today doesn't break it.
  let k = met(today) ? today : addDays(today, -1);
  while (k >= trackStart && met(k)) { stats.streak++; k = addDays(k, -1); }

  // Longest streak over everything we've tracked.
  let run = 0;
  for (let d = trackStart; d <= today; d = addDays(d, 1)) {
    run = met(d) ? run + 1 : 0;
    stats.best = Math.max(stats.best, run);
  }

  // This week, Monday through today.
  for (let d = addDays(today, -((weekday(today) + 6) % 7)); d <= today; d = addDays(d, 1)) stats.week += count(d);
  return stats;
}

function renderHeadline(people, goal) {
  const answer = document.getElementById("answer");
  const metCount = people.filter((p) => p.todayCount >= goal).length;
  const zeros = people.filter((p) => p.todayCount === 0).length;
  const yes = people.length > 0 && metCount === people.length;
  answer.textContent = yes ? "YES" : "NO";
  answer.className = yes ? "yes" : "no";
  document.getElementById("subline").textContent = yes
    ? "Everyone hit the goal. Offers incoming. 🔥"
    : `${metCount}/${people.length} hit the goal of ${goal}.` +
      (zeros ? ` ${zeros} ${zeros === 1 ? "person is" : "people are"} still at zero. 💀` : " Close, but not quite.");
}

function renderToday(people, goal, today, tz) {
  const hour = +new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date());
  document.getElementById("today-meta").textContent = `${today} · ${24 - hour}h left (${tz.split("/").pop().replace("_", " ")} time)`;

  document.getElementById("today").innerHTML = people.map((p) => {
    const n = p.todayCount;
    const emoji = !p.user ? "⚠️" : n >= goal ? "✅" : n > 0 ? "🟡" : "❌";
    const cls = n >= goal ? "met" : n === 0 ? "zero" : "";
    const body = !p.user ? "" : n
      ? `<ul>${p.todayList.map((s) => `<li><a href="https://leetcode.com/problems/${esc(s.titleSlug)}/" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join("")}</ul>`
      : `<p class="roast">${esc(ROASTS[hash(p.leetcode + today) % ROASTS.length])}</p>`;
    const warn = !p.user
      ? `<p class="warn">No data yet. Is "${esc(p.leetcode)}" the right username?</p>`
      : p.user.error ? `<p class="warn">Last fetch failed (${esc(p.user.error)}), showing older data.</p>` : "";
    return `<div class="card ${cls}">
      <div class="card-top">
        <span class="emoji">${emoji}</span>
        <div class="who"><div class="name">${esc(p.name)}</div>
          <a class="handle" href="https://leetcode.com/u/${esc(p.leetcode)}/" target="_blank" rel="noopener">@${esc(p.leetcode)}</a></div>
        <div class="count">${n}<span class="goal">/${goal}</span></div>
      </div>
      <div class="bar"><div style="width:${Math.min(100, (n / goal) * 100)}%"></div></div>
      ${body}${warn}
    </div>`;
  }).join("");
}

function renderBoard(people) {
  const rows = [...people].sort((a, b) => b.streak - a.streak || b.week - a.week || b.todayCount - a.todayCount);
  document.querySelector("#board tbody").innerHTML = rows.map((p, i) => {
    const t = p.user?.totals || {};
    const medal = ["🥇", "🥈", "🥉"][i] || i + 1;
    return `<tr><td>${medal}</td><td>${esc(p.name)}</td>
      <td class="streak">${p.streak}${p.streak >= 3 ? " 🔥" : ""}</td><td>${p.best}</td><td>${p.week}</td>
      <td class="e">${t.Easy ?? "–"}</td><td class="m">${t.Medium ?? "–"}</td><td class="h">${t.Hard ?? "–"}</td></tr>`;
  }).join("");
}

function renderHeatmaps(people, goal, today) {
  const start = addDays(today, -(weekday(today) + 7 * 25)); // 26 week-columns, Sunday-first
  const end = addDays(start, 26 * 7 - 1);

  document.getElementById("heatmaps").innerHTML = people.filter((p) => p.user).map((p) => {
    const cells = [];
    const months = [];
    for (let d = start, i = 0; d <= end; d = addDays(d, 1), i++) {
      if (i % 7 === 0) {
        const m = new Date(d + "T00:00:00Z").toLocaleString("en-US", { month: "short", timeZone: "UTC" });
        // Label a column when its month starts, unless the previous label is too close.
        const lastLabel = months.findLastIndex((x) => x.label);
        const show = months.at(-1)?.m !== m && (lastLabel < 0 || months.length - lastLabel >= 3);
        months.push({ m, label: show ? m : "" });
      }
      if (d > today) { cells.push(`<i class="cell future"></i>`); continue; }
      let cls, tip;
      if (d >= p.trackStart) {
        const n = p.count(d);
        cls = n === 0 ? "" : n < goal ? "t1" : n < goal + 2 ? "t2" : n < goal + 4 ? "t3" : "t4";
        tip = `${d}: ${n} unique AC${n === 1 ? "" : "s"}`;
      } else {
        const n = p.calendar.get(d) || 0;
        cls = n === 0 ? "" : n < 3 ? "c1" : n < 6 ? "c2" : "c3";
        tip = `${d}: ${n} submission${n === 1 ? "" : "s"} (all submissions)`;
      }
      cells.push(`<i class="cell ${cls}${d === today ? " today" : ""}" title="${tip}"></i>`);
    }
    return `<div class="heat">
      <div class="heat-head"><strong>${esc(p.name)}</strong>
        <span class="muted small">${p.user.totalActiveDays} active days this year · tracked since ${p.trackStart}</span></div>
      <div class="heat-scroll">
        <div class="months">${months.map((x) => `<span>${x.label}</span>`).join("")}</div>
        <div class="grid">${cells.join("")}</div>
      </div>
    </div>`;
  }).join("");
  // On narrow screens, start scrolled to the most recent weeks.
  document.querySelectorAll(".heat-scroll").forEach((el) => (el.scrollLeft = el.scrollWidth));
}

let data;
function render() {
  const tz = data.timezone || "America/Los_Angeles";
  const goal = data.dailyGoal || 2;
  keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const today = dayKey(Date.now() / 1000);

  const people = data.friends
    .map((f) => analyze(f, data.users[f.leetcode.toLowerCase()], goal, today))
    .sort((a, b) => b.todayCount - a.todayCount);

  renderHeadline(people, goal);
  renderToday(people, goal, today, tz);
  renderBoard(people);
  renderHeatmaps(people, goal, today);
  document.getElementById("synced").textContent = `Last synced ${timeAgo(data.syncedAt)}`;
}

async function load() {
  try {
    const res = await fetch(`data.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
    render();
  } catch (err) {
    document.querySelector("main").insertAdjacentHTML("afterbegin",
      `<div class="error-box">Couldn't load data.json (${esc(err.message)}). Has the sync Action run yet?</div>`);
  }
}

load();
setInterval(load, 5 * 60 * 1000); // pick up new syncs without a refresh
