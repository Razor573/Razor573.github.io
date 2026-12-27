---
title: "Nūs Companion Fork"
subtitle: "Model Context Protocol (MCP) server with OAuth 2.1 PKCE, Cloudflare tunnel, and Vertex AI provider for a Windows desktop agent"
summary: "Self-contained 10-commit fork contribution (+2,443 lines across 21 files) to potlakai/nus-companion exposing 9 Windows desktop tools over Streamable HTTP and stdio MCP with OAuth 2.1 PKCE, optional Cloudflare Quick Tunnel, and Vertex AI support."
rank: 4
category: "AI Systems"
ownership: "fork"
ownershipLabel: "Fork — MCP Server & Vertex AI"
upstreamRepo: "potlakai/nus-companion"
repoUrl: "https://github.com/Razor573/nus-companion"
status: "Complete feature branch merged to fork main (PR #1)"
timeframe: "Nov 2026"
stack: ["JavaScript", "Node.js", "Electron", "MCP SDK", "Zod", "OAuth 2.1", "PKCE S256", "Vertex AI", "Cloudflare Tunnel"]
highlights:
  - "Built a dual-transport MCP server (Streamable HTTP at /mcp and stdio) exposing 9 desktop perception and action tools via @modelcontextprotocol/sdk and zod."
  - "Implemented OAuth 2.1 with PKCE S256 verification, dynamic client registration, timing-safe token comparison, and an auth-gated Cloudflare Quick Tunnel manager."
  - "Added a pure-Node Vertex AI provider (Service Account JSON and ADC), Electron IPC & Settings UI wiring, and 459 lines of unit tests across three suites."
diagramId: "nus-companion"
featured: true
---

## The problem

Nūs Companion (`potlakai/nus-companion`) is a Windows Electron desktop assistant ("The Knot") that reads the active screen, guides users visually, and executes desktop actions via its built-in Hands layer and Windows UI probe. Out of the box, those screen-perception and action capabilities were locked inside Nūs's own prompt loop and supported only upstream's bundled LLM providers.

I wanted two capabilities that upstream lacked. First, I wanted external AI clients (such as CLI agents over stdio or remote browser developer tools over HTTPS) to call Nūs's desktop perception and action primitives cleanly over the Model Context Protocol (MCP), without weakening local security or exposing unauthenticated control over the open internet. Second, I wanted Nūs itself to run against Google Cloud Vertex AI using Service Account JSON or Application Default Credentials rather than being tied to consumer API keys.

## What I built

Upstream (`potlakai/nus-companion`) owns the Electron overlay ("The Knot"), Windows UI probe (`win/probe`), Hands action primitives (`hands/actions`), routine storage (`reflex/routines`), secret storage via Electron `safeStorage`, and core app shell. My contribution lives cleanly in merged PR #1 (`feat/vertex-ai-mcp-server`: 10 commits, 21 files changed, +2,443 insertions, -24 deletions):

1. **Dual-transport MCP server (`companion/src/mcp/server.js`, `stdio.js`, `tools.js`, `electron-bridge.js`).** Exposes nine dependency-injected desktop tools (`screenshot`, `get_screen_state`, `point_at_element`, `click`, `type`, `press_key`, `scroll`, `launch_app`, and `run_routine`) using the official `@modelcontextprotocol/sdk` and `zod` schema definitions. The HTTP server binds strictly to `127.0.0.1` by default at `/mcp` (protocol version `2025-03-26`), with a compliant JSON-RPC 2.0 Streamable HTTP fallback path so unit tests run cleanly even in minimal environments. `electron-bridge.js` wires the abstract tool handlers directly into Electron's `desktopCapturer`, Windows UI probe, Hands actions, and saved routines.
2. **OAuth 2.1 + PKCE S256 authentication and auth-gated Cloudflare tunnel (`companion/src/mcp/oauth.js`, `tunnel.js`).** Implements OAuth 2.1 authorisation with PKCE `S256` verification (`verifyPkceS256` using SHA-256 and `crypto.timingSafeEqual`), dynamic and manual client registration, bearer token generation, HTML escaping on consent pages, and a strict refusal to accept tokens or API keys in URL query parameters. `tunnel.js` spawns `cloudflared` to expose the local `/mcp` endpoint over a temporary `trycloudflare.com` HTTPS origin, and explicitly refuses to start unless both the local MCP server and authentication (Bearer token + OAuth) are active.
3. **Pure-Node Vertex AI provider and opt-in Gemini Web client (`companion/src/vertex.js`, `gemini-web.js`, `llm.js`, `store.js`).** Built a 339-line Vertex AI client supporting Service Account JSON and local Application Default Credentials, live model discovery, and multimodal `generateContent` / `streamGenerateContent` calls using Node's built-in `crypto` and `fetch`, with credentials stored encrypted via upstream's `store.js`. Wired Vertex AI, Gemini Web opt-in, MCP server lifecycle, and tunnel controls into `main-companion.js` IPC and the Settings UI (`companion/home/index.html`, `home.js`, `preload.js`).
4. **Unit test suites (`companion/test/mcp-server.test.js`, `vertex-provider.test.js`, `gemini-web.test.js`).** Added 459 lines of automated tests covering MCP tool dispatch, OAuth 2.1 PKCE verification, tunnel preconditions, Vertex AI auth and streaming, and Gemini Web opt-in gating, plus a Windows installer CI workflow template (`ci/windows-installer.yml`).

## Architecture

The diagram above separates the new fork modules from upstream's Electron host. Notice the clean dependency boundary in `tools.js`: tool schemas and handlers accept injected primitives (`readScreen`, `getActions`, `screenshot`, `runRoutine`) rather than importing Electron directly. That single decision lets `server.js`, `oauth.js`, `tools.js`, and `stdio.js` execute and pass unit tests under plain Node.js without booting an Electron window, while `electron-bridge.js` supplies the real Windows integrations at runtime.

For external access, remote MCP clients never talk to an unauthenticated localhost port. `tunnel.js` verifies `isMcpRunning()` and `hasAuth()` before spawning `cloudflared`, and `server.js` derives the OAuth issuer dynamically from `getPublicOrigin()` so OAuth metadata discovery advertises the active public tunnel URL when exposed and `127.0.0.1` when strictly local.

## Hardest technical challenge

Getting OAuth 2.1 discovery, PKCE verification, Streamable HTTP session handling, and Cloudflare Quick Tunnel origin rewriting to work together without security holes was the hardest part. An MCP server exposed over an ephemeral `trycloudflare.com` tunnel cannot hardcode its OAuth issuer URL at boot because the hostname is only printed to `cloudflared`'s stderr stream after the tunnel establishes. At the same time, passing desktop automation tools like `click`, `type`, and `launch_app` over a public URL demands strict auth invariants: no query-string credentials (which leak into logs and referrers), constant-time comparisons on PKCE digests and bearer tokens, bounded request body sizes (2 MB cap in `readBody`), and no possibility of accidentally starting a tunnel before auth is active.

Solving this cleanly meant parsing the tunnel origin reactively via regex in `tunnel.js`, injecting `getPublicOrigin` into `server.js` so `issuerFromReq()` always reports the live origin on OAuth metadata routes, and guarding both `tunnel.start()` and `/mcp` request dispatch against missing credentials before touching any tool handler.

## Key decisions and trade-offs

- **Dependency-injected tool layer over direct Electron coupling.** Injecting host actions into `createToolHandlers()` added a thin `electron-bridge.js` adapter (106 lines), but unlocked fast, deterministic Node tests for all 9 MCP tools and OAuth flows.
- **Explicit authentication precondition for public tunnels.** Rather than allowing a "quick insecure test mode" on `cloudflared`, `tunnel.js` throws if auth is unconfigured. Local desktop control over an unauthenticated public URL is too risky even for personal development.
- **Both Streamable HTTP and stdio transports.** Supporting `/mcp` over HTTP covers remote and browser-based MCP clients (such as Gemini Web Developer Mode), while `stdio.js` makes local CLI agents straightforward to connect without port management.

## Current status

Complete on `Razor573/nus-companion` `main` (merged via PR #1 on 21 November 2026; 10 commits ahead and 16 commits behind current upstream `potlakai/nus-companion`). Not upstreamed yet.

## What I would do next

1. Move default Vertex project configuration exclusively into user settings and Service Account JSON rather than relying on fallback defaults in code.
2. Add per-tool confirmation policies (for example, allowing read-only `screenshot` and `get_screen_state` automatically while prompting on destructive `click`, `type`, or `launch_app` calls from remote OAuth clients).
3. Sync with the 16 upstream commits added since late November 2026 and evaluate splitting the MCP server and Vertex provider into separate upstream PRs.

## Repository

Full diff, MCP implementation, Vertex AI provider, and test suites are public at [github.com/Razor573/nus-companion](https://github.com/Razor573/nus-companion).
