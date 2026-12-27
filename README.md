# razor573.github.io

Personal portfolio, project case studies, technical blog, and printable CV for **Vagif Novruzov**, published on GitHub Pages at [https://razor573.github.io](https://razor573.github.io).

## Stack

- **Astro 7.4** static site generation (`output: 'static'`) with zero client-side JS frameworks
- **Content Collections** (`src/content/projects/`, `src/content/blog/`) with Zod schema validation and dual-theme Shiki syntax highlighting
- **Custom CSS** with warm-paper light mode, charcoal dark mode, inline theme-aware SVG architecture diagrams, and dedicated A4 `@media print` rules for `/cv`
- **GitHub Actions** deployment via `withastro/action@v6` and `actions/deploy-pages@v5`

## Local development

Requires Node.js `>=22.22.0` (verified on Node `22.23.3` locally and Node `24` in GitHub Actions).

```bash
npm install
npm run dev      # local dev server at http://localhost:4321
npm run check    # TypeScript and Astro diagnostics
npm run build    # build static output into dist/
npm run preview  # preview built dist/ locally
```

## Updating content

- **Profile, education, experience, skills, timeline, and CV:** edit `src/data/profile.ts`
- **Project case studies:** add or edit Markdown files in `src/content/projects/`
- **Blog posts:** add or edit Markdown files in `src/content/blog/`
- **Deploy:** commit and push to `main` — `.github/workflows/deploy.yml` builds and publishes automatically to GitHub Pages.
