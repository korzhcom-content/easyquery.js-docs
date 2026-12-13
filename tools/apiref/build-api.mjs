#!/usr/bin/env node
// Builds the EasyQuery.JS API reference (HTML, typedoc) from the npm packages pinned in apiref.json
// and puts it into public/api/, which Astro copies to <base>/api/. Nothing it writes is committed.
// Usage: node tools/apiref/build-api.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import headerLinks from '../../links.js'

const here = path.dirname(fileURLToPath(import.meta.url))

// '@easyquery/core' -> 'easyquery-core.ts' (entry file) and 'modules/_easyquery_core.html' (typedoc's page).
export const entryFileName = name => `${name.replace(/^@/, '').replace('/', '-')}.ts`
export const modulePage = name => `modules/_${name.replace(/^@/, '').replace(/[/.-]/g, '_')}.html`

// One wrapper per package, so typedoc names each module after the package, not …/dist/types/public_api.
export const entryFile = name => `/**\n * @module ${name}\n */\nexport * from "${name}";\n`

export const tsconfig = () => ({
    compilerOptions: { target: 'ES2020', module: 'ESNext', moduleResolution: 'bundler', lib: ['ES2020', 'DOM'], skipLibCheck: true },
    include: ['entries/*.ts'],
})

// The temp project's package.json: every package at its family's pinned version. @easydata/* is listed
// explicitly: @easyquery/core does not declare it as a dependency.
export function workPackageJson(families) {
    const dependencies = {}
    for (const f of Object.values(families)) for (const p of f.packages) dependencies[p] = f.version
    return { name: 'apiref-work', private: true, dependencies }
}

export function indexPage({ base, families }) {
    const rows = Object.entries(families)
        .map(([name, f]) => `| ${name} | ${f.version} | ${f.packages.map(p => `\`${p}\``).join(', ')} |`)
    // No heading: typedoc already titles the page with the project name.
    return [
        'Generated from the published npm packages of these versions:',
        '',
        '| Family | Version | Packages |',
        '|---|---|---|',
        ...rows,
        '',
        'Pick a package on the left, or search with the box at the top.',
        '',
        `Back to the [EasyQuery.JS documentation](${base}/).`,
        '',
    ].join('\n')
}

// typedoc.json in the work dir. Paths are relative to it and use '/': typedoc reads entry points as
// globs and rejects Windows separators. The repo's own files are copied in for the same reason.
export function typedocOptions({ base, versions, names, links = headerLinks }) {
    return {
        entryPoints: names.map(n => `entries/${entryFileName(n)}`),
        tsconfig: 'tsconfig.json',
        out: 'html',
        name: 'EasyQuery.JS API',
        readme: 'index.md',
        // The docs, then the docs site's own header links (links.js).
        navigationLinks: { 'EasyQuery.JS docs': `${base}/`, ...Object.fromEntries(links.map(l => [l.label, l.link])) },
        customCss: 'typedoc.css',
        favicon: 'favicon.ico',
        customFooterHtml: `<p>EasyQuery ${versions.EasyQuery}, EasyData ${versions.EasyData}. Generated from the published npm packages.</p>` +
            '<p>Copyright by <a href="https://korzh.com">Korzh.com</a>. All rights reserved.</p>',
        hideGenerator: true,
        // The documented code is all in node_modules, which typedoc counts as external and hides by default.
        externalPattern: [],
        excludePrivate: true,
        disableSources: true,
    }
}

export const LOGOS = ['korzh-docs-black.png', 'korzh-docs-white.png'] // as astro.config.mjs

export const typedocFailed = ({ status, output }) => status !== 0 || /\[error\]/.test(output)

// Every package must have its module page.
export function checkOutput(names, htmlDir) {
    return names.filter(n => !fs.existsSync(path.join(htmlDir, modulePage(n)))).map(n => `${n}: no ${modulePage(n)}`)
}

// Netlify serves a generated page at its path in lower case, without .html, and an index.html as its folder
// (Pretty URLs: Korzh.EasyQuery.Query.html is at korzh.easyquery.query); the canonical URL is that address.
export const canonicalUrl = (prefix, rel) =>
    prefix + rel.split(path.sep).join('/').toLowerCase().replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '')

const attr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

// Gives every generated page a canonical URL on docs.korzh.com. The same pages are also served by this site's
// own Netlify hosts (the production one is what docs.korzh.com proxies to, so it can carry neither a noindex nor
// a redirect); the generators write no canonical themselves. Pages without a <head>, or that already have a
// canonical, are left alone. Returns the canonical URLs it added, sorted.
export function addCanonical(dir, prefix) {
    const urls = []
    const walk = rel => {
        for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
            const r = path.join(rel, e.name)
            if (e.isDirectory()) { walk(r); continue }
            if (!e.name.endsWith('.html')) continue
            const file = path.join(dir, r), html = fs.readFileSync(file, 'utf8')
            if (!html.includes('</head>') || /<link\s+rel="canonical"/i.test(html)) continue
            fs.writeFileSync(file, html.replace('</head>', `<link rel="canonical" href="${attr(canonicalUrl(prefix, r))}">\n</head>`))
            urls.push(canonicalUrl(prefix, r))
        }
    }
    walk('')
    return urls.sort()
}

// api/sitemap.xml: Astro's sitemap lists only the pages Astro builds, not public/api/. It lists the canonical
// URLs; docs-hub's robots.txt names it.
export const sitemapXml = urls =>
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `<url><loc>${attr(u)}</loc></url>\n`).join('') + '</urlset>\n'

// apiref.json "site" (as astro.config.mjs) + "base": where docs.korzh.com serves this reference.
export function canonicalPrefix(config) {
    if (!/^https:\/\/[^/]+$/.test(config.site ?? '')) throw new Error('apiref.json: "site" must be the docs origin, e.g. "https://docs.korzh.com"')
    return `${config.site}${config.base}/api/`
}

const npmCli = () => process.platform === 'win32' ? 'npm.cmd' : 'npm'

function runNpmReal(work) {
    const r = spawnSync(npmCli(), ['install', '--no-save', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'],
        { cwd: work, encoding: 'utf8', shell: process.platform === 'win32' })
    if (r.status !== 0) throw new Error(`npm install of the API packages failed:\n${r.stdout}${r.stderr}`)
}

function runTypedocReal(repoRoot) {
    return optionsPath => {
        const r = spawnSync(process.execPath, [path.join(repoRoot, 'node_modules', 'typedoc', 'bin', 'typedoc'), '--options', optionsPath],
            { cwd: path.dirname(optionsPath), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } })
        return { status: r.status, output: (r.stdout ?? '') + (r.stderr ?? '') }
    }
}

export async function main(deps = {}) {
    const repoRoot = deps.repoRoot ?? path.resolve(here, '..', '..')
    const log = deps.log ?? console.log
    const runNpm = deps.runNpm ?? runNpmReal
    const runTypedoc = deps.runTypedoc ?? runTypedocReal(repoRoot)

    const config = JSON.parse(fs.readFileSync(path.join(repoRoot, 'tools', 'apiref', 'apiref.json'), 'utf8'))
    const versions = Object.fromEntries(Object.entries(config.families).map(([n, f]) => [n, f.version]))
    const names = Object.values(config.families).flatMap(f => f.packages)
    log(`API reference: ${Object.entries(versions).map(([n, v]) => `${n} ${v}`).join(', ')}`)

    const work = deps.workDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'apiref-'))
    fs.mkdirSync(path.join(work, 'entries'), { recursive: true })
    fs.writeFileSync(path.join(work, 'package.json'), JSON.stringify(workPackageJson(config.families), null, 2))
    runNpm(work)
    log(`${names.length} packages installed`)

    for (const n of names) fs.writeFileSync(path.join(work, 'entries', entryFileName(n)), entryFile(n))
    fs.writeFileSync(path.join(work, 'tsconfig.json'), JSON.stringify(tsconfig(), null, 2))
    fs.writeFileSync(path.join(work, 'index.md'), indexPage({ base: config.base, families: config.families }))
    fs.copyFileSync(path.join(repoRoot, 'tools', 'apiref', 'typedoc.css'), path.join(work, 'typedoc.css'))
    fs.copyFileSync(path.join(repoRoot, 'public', 'favicon.ico'), path.join(work, 'favicon.ico'))
    const optionsPath = path.join(work, 'typedoc.json')
    fs.writeFileSync(optionsPath, JSON.stringify(typedocOptions({ base: config.base, versions, names }), null, 2))

    const result = runTypedoc(optionsPath)
    const logPath = path.join(repoRoot, 'typedoc.log')
    fs.writeFileSync(logPath, result.output)
    if (typedocFailed(result)) {
        log(result.output.split('\n').filter(l => /\[error\]/.test(l)).slice(0, 30).join('\n'))
        throw new Error(`typedoc failed (exit ${result.status}); full log: ${logPath}`)
    }
    log(`typedoc: ${(result.output.match(/\[warning\]/g) ?? []).length} warning(s), log: ${logPath}`)

    const htmlDir = path.join(work, 'html')
    // typedoc.css shows the docs site's logos in the toolbar; it is served from html/assets/.
    for (const logo of LOGOS) fs.copyFileSync(path.join(repoRoot, 'src', 'assets', logo), path.join(htmlDir, 'assets', logo))
    const problems = checkOutput(names, htmlDir)
    if (problems.length) throw new Error(`Generated API reference is incomplete:\n  ${problems.join('\n  ')}`)

    const prefix = canonicalPrefix(config)
    const urls = addCanonical(htmlDir, prefix)
    fs.writeFileSync(path.join(htmlDir, 'sitemap.xml'), sitemapXml(urls))
    log(`canonical URLs (${prefix}): ${urls.length} pages, listed in api/sitemap.xml`)

    const target = path.join(repoRoot, 'public', 'api')
    fs.rmSync(target, { recursive: true, force: true })
    fs.cpSync(htmlDir, target, { recursive: true })
    log(`API reference written to ${path.relative(repoRoot, target)}`)
    if (!deps.workDir) fs.rmSync(work, { recursive: true, force: true })
    return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().then(code => process.exit(code), e => { console.error(e.message); process.exit(1) })
}
