# Daily Digest — Art & Finance Homepage

A clean, distraction-free browser homepage dashboard pre-populated with free, non-paywalled **Art** and **Financial** news RSS feeds. Designed to work smoothly on both **desktop Firefox** and **mobile Chrome**.

## Included Sources (Free / Non-Paywalled)

**Finance**
- BBC Business
- The Guardian Business
- CNBC
- NPR Business

**Art**
- Hyperallergic
- Colossal
- Artnet News
- The Art Newspaper
- Smithsonian Arts

*(Edit the `FEEDS` list in `scripts/fetch_feeds.py` anytime to add or remove sources.)*

## 1. Preview / Use Locally Right Now

Simply open `index.html` in Firefox (or double-click it). Because the feed fetcher generates both `data/feeds.json` and `data/feeds.js`, it works directly from disk with no server required.

To manually refresh the articles:
```powershell
python scripts/fetch_feeds.py
```

## 2. Host for Free on GitHub Pages (Auto-Updates Twice Daily)

This lets both your **desktop Firefox** and **phone Chrome** share the exact same always-fresh homepage URL:

1. Create a new public GitHub repository (e.g., `daily-digest`).
2. Push this folder's contents to the `main` branch.
3. In the repository on GitHub, go to **Settings → Pages**:
   - Source: **Deploy from a branch**
   - Branch: `main` / `/ (root)`
   - Click **Save**.
4. Go to **Settings → Actions → General** and ensure Workflow permissions allow **Read and write permissions** (so the scheduled Action can update `data/feeds.json` and `data/feeds.js`).
5. Your GitHub Action (`.github/workflows/update-feeds.yml`) will automatically refresh the news twice a day (06:00 & 18:00 UTC). You can also trigger it manually under the **Actions** tab.

Your homepage URL will be:
```
https://<your-username>.github.io/daily-digest/
```

## 3. Set as Your Browser Homepage

- **Firefox (Desktop):** Settings → **Home** → *Homepage and new windows* → choose **Custom URLs…** and paste your GitHub Pages URL (or local `file:///.../index.html` path).
- **Chrome (Android):** Settings → **Homepage** → toggle On → enter your GitHub Pages URL.
- **Chrome (iOS):** iOS restricts custom homepages, so open your GitHub Pages URL and add it as a **Bookmark** or **Add to Home Screen** from the Share menu.
