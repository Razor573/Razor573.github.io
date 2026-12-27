---
title: "SPECTRALx"
subtitle: "Time-domain near-infrared sky explorer for NASA SPHEREx built for NASA International Space Apps Challenge 2026"
summary: "Browser sky viewer with interactive epoch time-slider and Blink Comparator backed by a Python REST service querying NASA/IPAC IRSA TAP (spherex.obscore), disk cache seeding, Docker deployment, and behavioural pixel verification."
rank: 3
category: "Scientific & Web"
ownership: "team"
ownershipLabel: "NASA Space Apps 2026 · Team Project"
repoUrl: "https://github.com/Razor573/spectralx"
status: "Complete hackathon submission · CI verified"
timeframe: "Nov 2026"
stack: ["JavaScript", "Python", "HTML5", "CSS3", "NASA/IPAC IRSA TAP", "ADQL", "Docker", "Playwright", "GitHub Actions"]
highlights:
  - "Built a zero-install browser sky explorer with an epoch time-slider, Blink Comparator, 6 near-infrared band selectors, and RA/Dec coordinate slewing."
  - "Engineered the Python REST microservice querying NASA/IPAC IRSA TAP (spherex.obscore) with seeded on-disk JSON caches, offline fallback, and cold-start background polling."
  - "Added a unified CI test suite (Playwright browser checks + Python pixel-level behavioural validation in scripts/verify_behavior.py) passing 100% of checks."
diagramId: "spectralx"
featured: true
---

## The problem

NASA's SPHEREx mission surveys the entire sky across 102 near-infrared spectral channels (0.75 to 5.0 micrometres) across multiple observation epochs. Comparing the same patch of sky across dates is the standard way to separate distant stationary stars from moving outer Solar System bodies such as Kuiper belt objects, cold brown dwarfs, and hypothetical Planet X candidates.

The difficulty is accessibility. Raw SPHEREx mission products live in large multi-extension FITS archives queried through Astronomical Data Query Language (ADQL) against NASA/IPAC's Infrared Science Archive (IRSA). Students and citizen scientists cannot open gigabyte FITS cubes in a browser, and naive web frontends that block on cold-starting cloud backends or slow upstream archive queries look broken on first paint.

## What I built

SPECTRALx was created with team PROJECT SPECTRALx for the NASA International Space Apps Challenge 2026 ("Planet X and SPHEREx" challenge). In the submission record, my listed role was Frontend Engineer and Astrometry, and all 21 commits on `Razor573/spectralx` capture my integration and engineering work across the browser client, live IRSA backend, container deployment, and automated testing:

1. **Full-bleed browser sky explorer (`app.js`, 1,074 lines; `index.html`; `styles.css`).** Renders curated multi-epoch SPHEREx fields and a 15-card astronomical image library with an interactive epoch time-slider, high-speed Blink Comparator (`startBlink` / `stopBlink`), six infrared band chips reflecting honest band availability per field (displaying an explicit notice where bands 3–6 were not observed rather than fabricating tiles), and RA/Dec coordinate slewing backed by angular-separation matching (`calculateAngularSeparationDeg`).
2. **Instant local render with live background merge (`62cc63a`, `9bc9718`, `ea6bdb9`).** On GitHub Pages, the static frontend renders its verified local dataset and 18 bundled astronomical assets immediately, while polling the containerised SnapDeploy Python backend in the background. When the container wakes and answers, live IRSA TAP provenance merges into the viewport and flips the HUD status indicator to `LIVE`.
3. **Python IRSA TAP backend (`backend/server.py`, 611 lines; `Dockerfile`).** A `ThreadingHTTPServer` microservice exposing `GET /api/sky-view?ra={ra}&dec={dec}`, `GET /api/targets`, and `GET /api/health` with full CORS headers. It executes ADQL cone queries (`1=CONTAINS(POINT('ICRS',s_ra,s_dec),CIRCLE('ICRS',ra,dec,5.0))`) against `https://irsa.ipac.caltech.edu/TAP/sync` on `spherex.obscore`, parses VOTABLE JSON responses, caches successful results to `assets/cache/irsa/`, and supports `SPECTRALX_OFFLINE_MODE=1` for deterministic local and CI execution.
4. **Automated quality and behavioural verification (`scripts/verify_behavior.py`, `scripts/test_v2_rebuild.js`, `scripts/test_step08_desktop.js`, `.github/workflows/self-check.yml`).** Combines Node syntax checks, API contract validation, image asset existence and `alt`-text checks, Playwright UI runners, and Python Pillow/NumPy pixel-level assertions verifying that paired epochs are genuinely distinct arrays rather than duplicate images.

## Architecture

The diagram above shows the split between static presentation and live scientific archive querying. Serving the frontend as static files removes the single biggest failure mode of hackathon demos: staring at a blank spinner while a free-tier container cold-starts or an external NASA TAP server takes several seconds to answer.

`app.js` detects whether it is hosted on `github.io` and sets `API_BASE_URL` to the SnapDeploy container URL, falling back to same-origin when run locally under `python3 server.py`. Inside `backend/server.py`, `handle_sky_view()` validates RA (`[0, 360]`) and Dec (`[-90, 90]`), checks the on-disk IRSA cache first, falls through to a live 30-second IRSA TAP sync query on a cache miss, and matches coordinates against the curated SPHEREx target catalogue with angular separation bounds.

## Hardest technical challenge

Synchronising asynchronous live backend responses with an interactive sky viewer without introducing race conditions or slow initial load was the trickiest part. Early versions awaited the live `/api/sky-view` request before displaying the hero sky field. When the SnapDeploy container had gone to sleep, first load stalled for tens of seconds; if the user clicked a different target or slewed to new coordinates before an earlier request returned, the older response could overwrite the active target on screen.

I solved this in two steps (`baae134` and `62cc63a`). First, I decoupled first paint from network readiness: `loadTarget()` immediately mounts local imagery and metadata so the Blink Comparator works at zero network latency, then fires a background refresh that polls until the waking container answers. Second, I added a stale-response guard tracking the active request token so late-arriving JSON from a previous target selection is discarded silently instead of mutating the current stage.

On the backend side, another subtle trap was caching failed upstream queries. `query_irsa_spherex_tap()` explicitly caches empty `[]` results when IRSA returns HTTP 200 with zero records, but refuses to cache timeouts or connection errors: a transient network timeout is not an empty patch of sky, so subsequent requests retry upstream.

## Key decisions and trade-offs

- **Zero-framework vanilla frontend.** Writing `app.js`, `index.html`, and `styles.css` without a bundler or SPA framework meant zero build drift during a tight Space Apps weekend and instant static serving from either GitHub Pages or Python's `SimpleHTTPRequestHandler`. The trade-off is a single 1,074-line `app.js` file that would benefit from modular ES splits if extended further.
- **Honest spectral band availability.** Rather than stretching placeholder imagery across all six SPHEREx bands on fields where only bands 1 and 2 exist, each target explicitly declares `available_bands` and renders an `unavailable_notice`. Scientific credibility matters more than making every button clickable.
- **Pre-seeded IRSA cache in git (`4495b7c`).** Committing 12 cached JSON responses in `assets/cache/irsa/` guarantees that the 8 curated targets return real IRSA TAP schemas immediately even if NASA's TAP service is slow or rate-limiting during judging, while still querying live for arbitrary new RA/Dec coordinates.

## Current status

Complete NASA Space Apps 2026 submission. All eight validation domains in `SELF-CHECK-REPORT.md` (JavaScript AST syntax, `/api/sky-view` contract, HTML and JS image resolution, accessibility alt text, 15-card gallery completeness, stylesheet tokens, and NumPy/Pillow pixel-correlation behavioural integrity) pass in GitHub Actions. Note that live backend queries depend on the external SnapDeploy container remaining active; if unavailable, the frontend continues functioning on its local verified dataset.

## What I would do next

1. Add server-side FITS cutout rendering via `astropy` and `reproject` so arbitrary user-entered RA/Dec coordinates render real WCS-aligned FITS stamps instead of falling back to the nearest curated target preview.
2. Break `app.js` into ES modules separating astrometry math, Blink Comparator timing, and API state management.
3. Introduce blinking speed controls (Hz slider) and side-by-side difference-image rendering (`Epoch 2 - Epoch 1`) to make faint proper-motion candidates easier to spot.

## Repository

Full frontend, Python IRSA TAP microservice, Dockerfile, and verification suite are available at [github.com/Razor573/spectralx](https://github.com/Razor573/spectralx).
