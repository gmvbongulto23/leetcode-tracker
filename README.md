# Did Matcha Buddies Grind LeetCode Today? 🧠

A LeetCode accountability tracker for the group chat. Costs $0: GitHub Pages hosts the site, and a scheduled GitHub Action pulls everyone's activity from LeetCode's public API every 30 minutes. There's no backend, no database and no login.

## How it works

```
friends.json ──► scripts/fetch.mjs (GitHub Action, every 30 min) ──► docs/data.json ──► docs/ (GitHub Pages)
```

- `friends.json` lists who to track, the daily goal and the timezone that decides when "today" starts and ends.
- `scripts/fetch.mjs` asks LeetCode for each person's last 20 accepted solves plus their profile stats, and **merges** them into `docs/data.json`. LeetCode only ever returns the last 20, so the history in `data.json` grows over time and is never thrown away.
- `docs/` is a plain HTML/CSS/JS page that reads `data.json` and works out everything else: today's board, streaks and heatmaps.

## Setup

1. **Create the repo.** Make a new **public** GitHub repo (Pages is free for public repos) and push this folder to `main`:
   ```bash
   git init && git add . && git commit -m "init"
   git branch -M main
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```
2. **Enable Pages.** Go to repo **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, then branch `main`, folder **`/docs`**, and Save. The site will be at `https://<you>.github.io/<repo>/`.
3. **Check that Actions can write.** In **Settings → Actions → General → Workflow permissions**, select **Read and write permissions** and save. (The workflow also asks for `contents: write`, but some accounts or orgs default to read-only and that setting wins.)
4. **Add your friends.** Edit `friends.json`:
   ```json
   {
     "dailyGoal": 2,
     "timezone": "America/Los_Angeles",
     "friends": [
       { "name": "Guia", "leetcode": "your-leetcode-username" },
       { "name": "Sam", "leetcode": "sams-username" }
     ]
   }
   ```
   `leetcode` is the username in their profile URL (`leetcode.com/u/<username>`).
5. **Run it once now.** Go to the **Actions** tab, open **Sync LeetCode data**, click **Run workflow**. After that it runs by itself every ~30 minutes. (GitHub sometimes delays scheduled runs, and it pauses schedules on repos with no activity for 60 days.)

   The bot commits `data.json` through GitHub's API rather than `git push`, so GitHub signs those commits and they show as **Verified**.

## Run locally

```bash
node scripts/fetch.mjs                          # Node 20+, no npm install needed
python -m http.server 8080 --directory docs     # then open http://localhost:8080
```

## Things to know

- **Only accepted solves count**, deduplicated by problem within a day. Solving Two Sum three times is still 1.
- **Streaks** start from the day we began tracking someone, because older accepted solves aren't available. The heatmap fills earlier days from LeetCode's submission calendar, shown in blue and labelled "all submissions" (it counts every submission, wrong answers included, and uses UTC days).
- **If someone solves more than 20 problems between two syncs**, the extras are missed. With a 30-minute sync that won't happen.
- **Failures are safe.** A wrong username or a LeetCode hiccup is logged, that person keeps their old data, and everyone else still updates. If every user fails, `data.json` isn't touched.
- **Commits stay quiet.** The script only rewrites `data.json` when something actually changed, or every 6 hours as a heartbeat, so the repo doesn't get 48 commits a day. That means "last synced" can read up to ~6 hours old on a quiet day.
- People removed from `friends.json` disappear from the page, but their history stays in `data.json` in case they come back.
