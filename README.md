# EasyQuery.JS Documentation

[![Built with Starlight](https://astro.badg.es/v2/built-with-starlight/tiny.svg)](https://starlight.astro.build)

The official documentation site for **EasyQuery.JS** — a platform-independent JavaScript/TypeScript solution for embedding ad‑hoc reporting and advanced search (query/filter building) into web applications. This repository holds the documentation content (introduction, tutorials, the EasyQuery Web Service API, changelog, and the API reference of older versions; the current one is generated at build time) together with the Astro project that builds it into a static site.

The published site is served at **https://docs.korzh.com/easyquery-js/**, through the [docs-hub](https://github.com/korzhcom-content/docs-hub) site (see [Served at docs.korzh.com](#served-at-docskorzhcom)).

## Approach

The site is a static documentation site built with [Astro](https://astro.build) and the [Starlight](https://starlight.astro.build) docs framework.

It is intentionally **content‑driven**: you add and edit Markdown/MDX and the navigation builds itself.

- All content lives under `src/content/docs/` as `.md` / `.mdx` files.
- The **sidebar is generated from the folder tree** (`tools/get-sidebar.js`), not hand‑maintained in config. Folder labels come from a `__section.md` heading, and ordering comes from `sidebar.order` in article frontmatter / `frontmatter.json` in folders. A few entries are listed by hand in `astro.config.mjs`: Introduction, EasyQuery Web Service API, Changelog, and the API reference link.
- During the build, **section landing pages (`index.md`) are generated** from each `__section.md` (`tools/add-indexes.js`), including auto‑built "In this section" and "Subsections" link lists. Do not hand‑edit a generated `index.md` — edit the `__section.md` or the underlying articles instead.
- A small rehype plugin (`plugins/rehype-links.js`) rewrites internal links to the deployment base path, so links are authored root‑relative (e.g. `/introduction`).

The site is built under the base path `easyquery-js` and output to `./dist/easyquery-js`. This base path must stay aligned with the docs-hub proxy rule (see [Served at docs.korzh.com](#served-at-docskorzhcom)).

## Local development

Requires Node.js 22+ and npm. All commands run from the repository root:

| Command | Action |
| :-- | :-- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server at `localhost:4321` (pages live under `/easyquery-js`) |
| `npm run start` | Same as `dev`, but opens the browser automatically |
| `npm run build` | Build the API reference (see below), generate section indexes, then build the production site to `./dist/easyquery-js` |
| `npm run preview` | Preview the production build locally |
| `npm run check` | Crawl the **running** dev server for broken links (start `npm run dev` first) |

`npm run build` is **not** plain `astro build` — it first builds the API reference and runs `tools/add-indexes.js` to (re)generate the section `index.md` pages. `npm run dev` does neither: run `npm run apiref:build` once to see the API reference in the dev server.

To validate internal links at build time, set `CHECK_LINKS` to enable the links validator (PowerShell):

```powershell
$env:CHECK_LINKS=1; npm run build
```

## API reference

The API reference at `/easyquery-js/api/` is **generated at build time** — nothing of it is committed, and there is nothing to edit by hand. `npm run build` first runs `tools/apiref/build-api.mjs`, which installs the npm packages of EasyQuery.JS and EasyData at the versions recorded in `tools/apiref/apiref.json` into a temporary folder, runs typedoc (pinned in `devDependencies`) over one wrapper entry per package, so each module is named after its package, and writes the HTML to `public/api/` (git-ignored), which Astro copies into the site. `tools/apiref/typedoc.css` gives it the docs site's colours, fonts, logo, header and footer; the toolbar links end with the site's header links from `links.js`. If the install, typedoc or the output check fails, the build fails and Netlify keeps the previous deploy. The API step takes about 20 seconds.

| Command | Action |
| :-- | :-- |
| `npm run apiref:check` | Report, per family, whether npm has a newer stable release |
| `npm run apiref:check -- --write` | Same, and record the new versions in `apiref.json` |
| `npm run apiref:build` | Build only the API reference into `public/api/` (the typedoc log goes to `typedoc.log`) |
| `npm run test:apiref` | Run the scripts' unit tests |

Updating the reference after a release is a change of the versions in `apiref.json`: `apiref:check -- --write`, `npm run build` and look at the result, then a pull request with that one file. A family is updated only when all its packages have the new version (otherwise "not ready"); a version older than the recorded one is never taken (a stale registry answer); a major version change stops the check.

What is documented: EasyQuery.JS `@easyquery/core`, `ui`, `enterprise`, `locales`, `odata`, and EasyData `@easydata/core`, `ui`. `@easydata/*` is installed explicitly, because `@easyquery/core` does not declare it as a dependency.

How the reference is laid out:

- typedoc's usual folders under `api/`: `modules/_easyquery_core.html`, `classes/_easyquery_core.EqContext.html` with member anchors such as `#loadmodel`, and `interfaces/`, `types/`, `functions/`, `variables/`, `enums/`. Members added by module augmentation (`@easyquery/odata`'s `useOData` on `EqContext`) appear on the augmented type. The typedoc navbar links back to the docs.
- typedoc counts everything under `node_modules` as external and hides it by default; the generator sets `externalPattern: []`, since all documented code is there.
- The docs sidebar's "API reference" entry links to `/api/index.html` (Starlight prepends the base). It names `index.html` because typedoc pages load their assets by relative links, and with `trailingSlash: "never"` a link to `api/` would lose the slash.
- On Netlify, Pretty URLs answer `api/classes/_easyquery_core.EqContext.html` with a 301 to `api/classes/_easyquery_core.eqcontext` (lower case, no extension); the pages then load normally.
- The API pages are not in the site's own search (Pagefind indexes only Starlight pages); typedoc has its own search box.

Older references in the content folder:

- The earlier, committed Markdown reference (`src/content/docs/api-reference-7x/`) is gone. Its URLs redirect to the generated pages on docs.korzh.com (the `docs-hub` repository's `_redirects`, made by its `tools/maps/js-api-map.mjs`).
- `api-reference-old/` holds the frozen references of versions 4.x to 6.x. It is still built, so direct links keep working, but it is not in the sidebar.
- Link to an API page from an article as `/api/<path>.html` (e.g. `/api/classes/_easyquery_core.EqContext.html`); the link check (`CHECK_LINKS=1`) skips `api/`.

## Dependencies

This is a self‑contained Astro project — there are **no git submodules and no sibling repositories required** to build it. All dependencies are npm packages declared in `package.json`, most notably:

- `astro` + `@astrojs/starlight` — site framework and docs theme.
- Starlight theme/plugins wired in `astro.config.mjs`: `starlight-theme-rapide`, `starlight-image-zoom`, and `starlight-links-validator` when `CHECK_LINKS` is set. (`starlight-showcases` is installed but not enabled.)
- `typedoc` (dev dependency) — the API reference.
- Code‑block rendering: `@expressive-code/plugin-line-numbers` (configured in `ec.config.mjs`).
- Build/content tooling: `gray-matter`, `glob`, `fs-extra`, `unist-util-visit`, `sharp`, `@olton/spider` (link crawler), `@olton/terminal`.

The API packages themselves are installed from npm at build time, into a temporary folder (not this project's `node_modules`).

The repository it depends on at runtime is, in effect, **docs-hub**, which serves this documentation at docs.korzh.com through a Netlify rewrite (see below).

## Contributing & branching

- **Never push directly to `main`.** All changes to `main` must go through a **Pull Request**.
- Day‑to‑day work happens on `dev` (and feature branches), which is also deployed for preview/review.

## Deployment

Deployment is handled by **Netlify** and triggered automatically on branch changes, through two Netlify sites:

- **`main`** — production documentation, site `easyqueryjs-docs-astro`.
- **`dev`** — staging of in‑progress docs, site `easyqueryjs-docs-dev`, which also builds a **deploy preview for every pull request** (`deploy-preview-<n>--easyqueryjs-docs-dev.netlify.app`).

Both build with `npm run build` and publish `dist` (the site is built into `dist/easyquery-js/`, so its pages live under `/easyquery-js/`). A doc change reaches the web only once it is merged into `main`.

Astro caches rendered Markdown in `node_modules/.astro`, and Netlify keeps that cache between builds. After a change to a file under `plugins/`, deploy with **Deploys → Trigger deploy → Clear cache and deploy site**, or the old output is republished.

### Served at docs.korzh.com

Readers reach this site at **https://docs.korzh.com/easyquery-js/**. docs.korzh.com is a separate Netlify site, [docs-hub](https://github.com/korzhcom-content/docs-hub): its `_redirects` proxies `/easyquery-js/*` to this site's deploy with a `200!` rewrite, so the pages appear under docs.korzh.com while this stays a separate repository and deploy. That is why the project is built under the `easyquery-js` base path — it must match the hub's rule.

The previous address, `https://korzh.com/easyquery/javascript/docs`, redirects permanently to the same page on docs.korzh.com once the move is live. **Until then**, `main` (production) still serves the previous build under `/easyquery/javascript/docs`, which korzh.com proxies as before, while `dev` and the deploy previews already use `/easyquery-js`.

## Redirects

- Within this site, the root `netlify.toml`: `/` → `/easyquery-js/introduction` (the documentation entry page). Add an entry there when an article is moved or renamed.
- The old korzh.com addresses and the old Markdown API reference pages are redirected outside this repository: korzh.com's own `_redirects` (website repo) sends `https://korzh.com/easyquery/javascript/docs/…` to the same page on docs.korzh.com, and docs-hub's `_redirects` holds the API page maps and the redirects for retired URLs.
- `src/content/docs/_redirects` lists earlier moves but is **not published**: Netlify reads `_redirects` only from the publish root, and this file stays in the content folder (its rules answer 404). Put a working redirect into `netlify.toml` instead.
