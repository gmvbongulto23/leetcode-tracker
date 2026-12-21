// Pulls each friend's LeetCode activity and merges it into docs/data.json.
// Node 20+, no dependencies. Run: node scripts/fetch.mjs
import { readFile, writeFile, rename } from "node:fs/promises";
import { existsSync } from "node:fs";

const FRIENDS_FILE = new URL("../friends.json", import.meta.url);
const DATA_FILE = new URL("../docs/data.json", import.meta.url);
const DELAY_MS = 1500; // be polite between users
const HEARTBEAT_HOURS = 6; // rewrite data.json at least this often even if nothing changed

const QUERY = `
query friend($username: String!) {
  recentAcSubmissionList(username: $username, limit: 20) { id title titleSlug timestamp }
  matchedUser(username: $username) {
    userCalendar { submissionCalendar streak totalActiveDays }
    submitStats { acSubmissionNum { difficulty count } }
  }
}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchUser(username) {
  const res = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Referer: "https://leetcode.com",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    },
    body: JSON.stringify({ query: QUERY, variables: { username } }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const user = json.data?.matchedUser;
  if (!user) throw new Error(json.errors?.[0]?.message || "user not found");

  const totals = {};
  for (const { difficulty, count } of user.submitStats.acSubmissionNum) totals[difficulty] = count;

  return {
    recent: (json.data.recentAcSubmissionList || []).map((s) => ({
      id: String(s.id),
      title: s.title,
      titleSlug: s.titleSlug,
      timestamp: Number(s.timestamp),
    })),
    // submissionCalendar is a JSON string: { "<UTC midnight unix secs>": count }
    calendar: JSON.parse(user.userCalendar?.submissionCalendar || "{}"),
    lcStreak: user.userCalendar?.streak ?? 0,
    totalActiveDays: user.userCalendar?.totalActiveDays ?? 0,
    totals,
  };
}

// Merge freshly fetched data into the user's previous record. History only grows.
function merge(prev = {}, fresh) {
  const byId = new Map((prev.solves || []).map((s) => [s.id, s]));
  for (const s of fresh.recent) byId.set(s.id, s);
  const solves = [...byId.values()].sort((a, b) => b.timestamp - a.timestamp);

  // trackingSince = the earliest moment we have AC history for. Set once, never moved later.
  const oldestFresh = fresh.recent.length ? Math.min(...fresh.recent.map((s) => s.timestamp)) : null;
  const trackingSince = prev.trackingSince ?? oldestFresh ?? Math.floor(Date.now() / 1000);

  return {
    solves,
    trackingSince,
    calendar: fresh.calendar,
    lcStreak: fresh.lcStreak,
    totalActiveDays: fresh.totalActiveDays,
    totals: fresh.totals,
    error: null,
  };
}

async function main() {
  const config = JSON.parse(await readFile(FRIENDS_FILE, "utf8"));

  // If data.json exists but is broken, stop: never overwrite real history with nothing.
  let old = { users: {} };
  if (existsSync(DATA_FILE)) old = JSON.parse(await readFile(DATA_FILE, "utf8"));
  const users = { ...(old.users || {}) }; // removed friends keep their data too

  let failures = 0;
  for (const [i, f] of config.friends.entries()) {
    const key = f.leetcode.toLowerCase();
    if (i > 0) await sleep(DELAY_MS);
    try {
      const fresh = await fetchUser(f.leetcode);
      const before = users[key]?.solves?.length || 0;
      users[key] = merge(users[key], fresh);
      console.log(`✓ ${f.leetcode}: ${users[key].solves.length} tracked solves (+${users[key].solves.length - before})`);
    } catch (err) {
      failures++;
      console.error(`✗ ${f.leetcode}: ${err.message} (keeping previous data)`);
      if (users[key]) users[key] = { ...users[key], error: err.message };
    }
  }

  if (failures === config.friends.length && config.friends.length > 0) {
    console.error("Every user failed; leaving data.json untouched.");
    process.exit(1);
  }

  const next = {
    syncedAt: old.syncedAt,
    dailyGoal: config.dailyGoal ?? 2,
    timezone: config.timezone ?? "America/Los_Angeles",
    friends: config.friends.map(({ name, leetcode }) => ({ name, leetcode })),
    users,
  };

  // Skip timestamp-only rewrites so the Action doesn't commit every 30 minutes for nothing,
  // but refresh at least every few hours so the page can show the sync is alive.
  const strip = ({ syncedAt, ...rest }) => JSON.stringify(rest);
  const ageH = (Date.now() - Date.parse(old.syncedAt || 0)) / 36e5;
  if (strip(next) === strip(old) && ageH < HEARTBEAT_HOURS) {
    console.log("No changes; data.json left as is.");
    return;
  }

  next.syncedAt = new Date().toISOString();
  const tmp = new URL("../docs/data.json.tmp", import.meta.url);
  await writeFile(tmp, JSON.stringify(next, null, 1) + "\n");
  await rename(tmp, DATA_FILE); // atomic-ish: no half-written file on crash
  console.log("Wrote docs/data.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
