# Nandankanana

Official website for **Nandankanana** — a cultural event and magazine community in Fulia, Nadia, West Bengal, India (since 2016).

Built as a lightweight static site with vanilla HTML, CSS, and JavaScript, backed by Google Apps Script + Google Drive for the media gallery and uploads.

## Features

- **Unified Design Language** — Crisp white canvas, subtle rotating monochrome mandalas, `Kalam` / `Atma` / `Mina` typography (with full Bengali quote support), and dark-ink accents across every page.
- **Instant Client-Side Navigation (`js/nav.js`)** — Prefetches pages, stylesheets, and scripts on idle and hover/touch, swaps only `#page-root` so the sticky header and rotating mandalas never flicker or reload, and works with both standard `.html` URLs and **Cloudflare Pages pretty URLs**.
- **Shared Sticky Header (`css/header.css`)** — Persistent frosted-glass navbar with **Home**, **About**, **Gallery**, and **Magazine** links, animated bottom-underline active indicator, and zero blue tap/click highlights.
- **Smooth Homepage Carousels (`js/index.js`)** — Two shuffled, auto-scrolling photo rows covering all 33 homepage photos with touch/wheel drag support, cached layout measurement (no forced per-frame reflows), `IntersectionObserver` pausing when off-screen, and `prefers-reduced-motion` support.
- **Google Drive Gallery (`nk-media.html`)** — Multi-folder photo and video browser with lazy thumbnails, infinite pagination, and a full-screen pinch-zoom/swipe lightbox viewer.
- **Media Contribution & Upload (`gallery.html`)** — Resumable chunked uploads (up to 300 MiB per file, 2 parallel uploads) via Google Apps Script to Google Drive.
- **Magazine Placeholder (`UD-page.html`)** — Coming Soon page featuring a floating astronaut inside a night-sky porthole framed within the site's light theme.

## Pages

| Page | Purpose |
| --- | --- |
| `index.html` | Homepage with title, Bengali quote, dual photo carousels, section links, About section (`#about`), and footer |
| `nk-media.html` | Main **Gallery** (photos & videos across 5 Google Drive folders via `nk-media-api.gs`) |
| `UD-page.html` | **Magazine** — Coming Soon page |
| `gallery.html` | Standalone Media Collection & upload page (via `gallery-api.gs`) |

## Project Structure

```text
.
├── index.html                  # Homepage
├── nk-media.html               # Main Gallery viewer
├── UD-page.html                # Magazine (Coming Soon)
├── gallery.html                # Media Collection & upload UI
├── css/
│   ├── header.css              # Shared fonts, variables, sticky navbar, mandala background
│   ├── index_css.css           # Homepage layout, loader, carousels, footer
│   └── gallery.css             # Media Collection & upload styles
├── js/
│   ├── nav.js                  # Instant client-side routing & prefetching
│   ├── index.js                # Loader handling & optimized dual carousel
│   └── gallery.js              # Resumable upload queue & gallery viewer logic
├── img/
│   ├── homepage/               # 33 carousel photos (Image001.jpg – Image033.jpg)
│   ├── icon/                   # Brand logo (nk-logo.png) and social icons
│   ├── mandala.png             # Pre-grayscaled rotating background mandala
│   ├── tie-break.png           # "Feel The Event" divider graphic
│   ├── nk-link.jpeg            # Gallery link card image
│   └── mg-link.jpeg            # Magazine link card image
├── nk-media-api.gs             # Apps Script backend for nk-media.html
└── gallery-api.gs              # Apps Script backend for gallery.html uploads/gallery
```

## Running Locally

To test instant JavaScript tab switching properly, serve the folder over HTTP (browsers restrict `fetch()` on `file://`):

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Deployment

This site requires no build step and deploys directly from the repository root:

- **Cloudflare Pages:** Connect the repo with no build command and output directory set to `/`. `js/nav.js` handles pretty URLs (`/`, `/#about`, `/nk-media`, `/UD-page`) automatically.
- **GitHub Pages:** Enable Pages from the `main` branch root folder.

## Google Apps Script Backend Integration

`gallery.html` (`js/gallery.js`) uses `gallery-api.gs` to proxy chunked uploads and fetch gallery metadata/thumbnails from Google Drive.

### How It Works

- Select multiple photos or videos and upload up to **2 files in parallel**.
- Maximum file size is **300 MiB per file** (`MAX_BYTES` must match in both `js/gallery.js` and `gallery-api.gs`).
- Files are sent in **8 MiB** chunks through Apps Script to a Google Drive resumable upload session. Progress and speed reflect bytes acknowledged by Drive.
- Failed chunks query the upload session before retrying. Failed files can be retried with **Upload** while the page stays open (sessions live in browser memory, so refreshing clears the local queue).
- Gallery metadata loads **32 files per page**, newest first. Thumbnails are requested near the viewport and cached in Apps Script, with a Drive preview loaded only when opened. A placeholder appears if Drive has not generated a thumbnail yet.

### Setup & Deployment

1. Save copies of your current `gallery-api.gs` (`Code.gs`) and `js/gallery.js`.
2. Replace `Code.gs` in your Media Upload API Apps Script project with `gallery-api.gs` (keep `MediaTest.html` if you use the legacy test page).
3. In Apps Script, add **Drive API** under **Services** if not already enabled, and enable the Google Drive API in the associated Google Cloud project.
4. Save, run `getGallery` in the Apps Script editor, and complete Google authorization prompts. Verify execution completes cleanly.
5. Deploy via **Deploy > Manage deployments > Edit > New version > Deploy** (editing the existing deployment preserves the `/exec` URL; changes affect the live endpoint immediately).
6. Verify `API_URL` in `js/gallery.js` matches the deployed `/exec` URL (and in `nk-media.html` for `nk-media-api.gs`, keeping `FOLDER_COUNT` in sync with `FOLDER_IDS`).
7. Test on the deployed site: upload a small photo and short video, verify both appear in Drive and the gallery, test a 10 MiB+ file below 300 MiB, verify files over 300 MiB are rejected, and test retrying an interrupted upload without refreshing.

### Limits & Caveats

- The legacy 8 MiB upload path is retained in `gallery-api.gs` for compatibility with the Apps Script test page.
- The 300 MiB limit is enforced in both client and backend, though large uploads depend on Google Apps Script execution quotas and network stability.
- Proxying uploads through Apps Script adds base64 overhead and is slower than direct browser-to-Drive uploads. Cold thumbnail requests can also be slow.
- Drive video processing can delay playback and thumbnails. Newly uploaded files inherit destination folder sharing settings.
- Public uploads consume Drive storage and Apps Script quotas; there are currently no abuse controls or storage budgets.

### References

- [Manage Drive Uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads)
- [Apps Script Quotas](https://developers.google.com/apps-script/guides/services/quotas)
- [Drive File `getThumbnail()`](https://developers.google.com/apps-script/reference/drive/file#getThumbnail())

## Maintainers / Credits

Co-developed by:

- **Arko Sarkar** — [github.com/Infinity-coder07](https://github.com/Infinity-coder07/)
- **Adrish Biswas** — [github.com/alpha-exe-cpu](https://github.com/alpha-exe-cpu)
