---
title: "SPECTRALx"
subtitle: "Browser sky viewer and live NASA IRSA TAP backend for NASA Space Apps Challenge 2026"
summary: "Built with team PROJECT SPECTRALx for the Planet X & SPHEREx challenge: an epoch time-slider and Blink Comparator in vanilla JS backed by a Python REST service querying NASA/IPAC IRSA TAP."
rank: 3
category: "Scientific & Web"
ownership: "team"
ownershipLabel: "NASA Space Apps 2026 · Team"
repoUrl: "https://github.com/Razor573/spectralx"
status: "Complete submission · CI passing"
timeframe: "Nov 2026"
stack: ["JavaScript", "Python", "HTML5", "CSS3", "NASA/IPAC IRSA TAP", "ADQL", "Docker", "Playwright", "GitHub Actions"]
highlights:
  - "Built the browser sky viewer (1,074-line app.js) with an interactive epoch time-slider, high-speed Blink Comparator, 6 infrared band chips, and RA/Dec coordinate slewing."
  - "Wired the Python REST backend querying NASA/IPAC IRSA TAP (spherex.obscore ADQL) with seeded disk caches, offline mode, Docker packaging, and cold-start polling."
  - "Added Playwright UI runners plus Python Pillow/NumPy pixel-level checks verifying paired epochs aren't duplicate images."
diagramId: "spectralx"
featured: true
---

## The idea behind it

NASA's SPHEREx mission surveys the entire sky across 102 near-infrared bands (0.75 to 5.0 micrometres) over multiple observation epochs. If you blink between two dates of the same patch of sky, distant stars stay nailed in place while anything moving in the outer Solar System (Kuiper belt objects, cold brown dwarfs, or a Planet X candidate) jumps back and forth.

The catch is that actual SPHEREx data lives in gigabyte FITS archives behind Astronomical Data Query Language (ADQL) queries on NASA/IPAC's Infrared Science Archive (IRSA). Nobody casually opens a multi-extension FITS cube in a browser. For the NASA International Space Apps Challenge 2026 ("Planet X and SPHEREx"), our team wanted a zero-install web viewer where anyone could scrub across epochs, toggle a Blink Comparator, switch infrared bands, and slew to coordinates backed by live IRSA metadata.

## Team context and what's in my repo

SPECTRALx was built by team PROJECT SPECTRALx (three roles in `submission.md`: backend/Astropy lead, UI/UX design systems lead, and my listed role as Frontend Engineer and Astrometry). All 21 commits on `Razor573/spectralx` are my integration and engineering commits bringing the unified frontend, live IRSA TAP backend, Docker deployment, and CI checks together:

1. **The sky viewer (`app.js`, 1,074 lines; `index.html`; `styles.css`).** Renders curated multi-epoch SPHEREx fields and a 15-card astronomical image gallery with an epoch time-slider, Blink Comparator (`startBlink` / `stopBlink`), RA/Dec coordinate slewing matched via angular separation (`calculateAngularSeparationDeg`), and six near-infrared band selectors. Where a field only has observations in bands 1 and 2, the UI tells you so honestly (`unavailable_notice`) instead of faking data for bands 3 to 6.
2. **Instant first paint plus live background merge (`62cc63a`, `9bc9718`, `ea6bdb9`).** Hosting the static frontend on GitHub Pages while running the Python backend on a container host (SnapDeploy) exposed a classic hackathon trap: if the container goes to sleep, blocking initial render on `/api/sky-view` leaves judges staring at a spinner. I changed `loadTarget()` to render the verified local dataset and 18 bundled astronomical images immediately, while polling the backend quietly in the background until it wakes and flips the HUD badge to `LIVE`.
3. **Python IRSA TAP microservice (`backend/server.py`, 611 lines; `Dockerfile`).** A lightweight `ThreadingHTTPServer` exposing `GET /api/sky-view?ra=&dec=`, `GET /api/targets`, and `GET /api/health` with CORS headers. It runs an ADQL cone query (`1=CONTAINS(POINT('ICRS',s_ra,s_dec),CIRCLE('ICRS',ra,dec,5.0))`) against `https://irsa.ipac.caltech.edu/TAP/sync` on `spherex.obscore`, parses VOTABLE JSON responses, caches successful hits under `assets/cache/irsa/`, and honours `SPECTRALX_OFFLINE_MODE=1` for deterministic CI runs.
4. **Automated quality and pixel checks (`scripts/verify_behavior.py`, `scripts/test_v2_rebuild.js`, `scripts/test_step08_desktop.js`, `.github/workflows/self-check.yml`).** Runs Node AST syntax checks, API contract assertions, image resolution and `alt`-text verification, Playwright desktop tests, and a NumPy/Pillow script confirming that paired epochs are genuinely different pixel arrays rather than duplicated files.

## How the client and backend talk

The architecture diagram above shows the split between the static viewer and the live archive layer. `app.js` checks `window.location.hostname`: on `github.io` it points `API_BASE_URL` at the SnapDeploy container; on localhost or SnapDeploy itself it uses same-origin requests.

Inside `backend/server.py`, `handle_sky_view()` validates RA (`[0, 360]`) and Dec (`[-90, 90]`), checks the disk JSON cache first, falls through to a 30-second live IRSA TAP query on a miss, and matches coordinates against the curated SPHEREx target catalogue with angular separation tolerances.

## What tripped us up during the build

Two bugs bit hard once we hooked the live API up to the browser stage.

First, rapid target clicking created classic async race conditions. If you clicked Target A (triggering a slow live IRSA lookup) and switched to Target B a second later, Target A's response could arrive late and overwrite Target B right on the viewport. Adding a stale-response token guard (`baae134`) made `loadTarget()` drop any response that no longer matched the active selection.

Second, on the backend I had to be careful about what got written to the disk cache. When IRSA TAP returns HTTP 200 with zero observation rows, caching `[]` makes sense. When IRSA times out or drops the connection, caching an empty result would falsely turn a live target into an "empty sky" permanently. `query_irsa_spherex_tap()` explicitly refuses to write cache files on network errors or timeouts so the next call retries upstream cleanly.

## Trade-offs

Writing the frontend in plain HTML, CSS, and vanilla JavaScript with zero bundler meant zero build breakages during a compressed Space Apps weekend, and Python's standard `SimpleHTTPRequestHandler` could serve it straight from the repo root. The downside is a single 1,074-line `app.js` that's overdue for being split into ES modules.

Pre-seeding 12 real IRSA TAP JSON responses in `assets/cache/irsa/` (`4495b7c`) was a pragmatic demo hedge: all 8 curated targets return real IRSA VOTABLE records instantly even if NASA's TAP service is slow during judging, while arbitrary new RA/Dec queries still hit IRSA live.

## Current status and next steps

The submission is complete and all eight checks in `SELF-CHECK-REPORT.md` pass in GitHub Actions. Live metadata depends on the external SnapDeploy container staying up; if it's asleep or offline, the viewer still works on its local dataset.

If I revisit this, the biggest real upgrade would be server-side FITS cutout rendering with `astropy` and `reproject` so arbitrary user-entered RA/Dec coordinates display true WCS-aligned infrared stamps instead of falling back to the closest curated target preview, plus a difference-image mode (`Epoch 2 - Epoch 1`) alongside the Blink Comparator.

## Repo

Full client, Python IRSA TAP service, Dockerfile, and test scripts are at [github.com/Razor573/spectralx](https://github.com/Razor573/spectralx).
