import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
    entryFileName, modulePage, entryFile, tsconfig, workPackageJson, indexPage, typedocOptions, typedocFailed, checkOutput, main, LOGOS,
    canonicalUrl, addCanonical, canonicalPrefix, sitemapXml,
} from '../build-api.mjs'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'apiref-test-'))

const families = {
    EasyQuery: { anchor: '@easyquery/core', version: '7.5.1', packages: ['@easyquery/core', '@easyquery/odata'] },
    EasyData: { anchor: '@easydata/core', version: '1.7.0', packages: ['@easydata/core'] },
}
const names = ['@easyquery/core', '@easyquery/odata', '@easydata/core']

test('entry file names its module after the package and re-exports it', () => {
    assert.equal(entryFileName('@easyquery/core'), 'easyquery-core.ts')
    assert.equal(entryFile('@easyquery/core'), '/**\n * @module @easyquery/core\n */\nexport * from "@easyquery/core";\n')
    assert.equal(modulePage('@easydata/ui'), 'modules/_easydata_ui.html')
})

test('tsconfig covers the entries with bundler resolution and the DOM', () => {
    const c = tsconfig()
    assert.deepEqual(c.include, ['entries/*.ts'])
    assert.equal(c.compilerOptions.moduleResolution, 'bundler')
    assert.ok(c.compilerOptions.lib.includes('DOM'))
})

test('the work package.json pins every package, @easydata/* included', () => {
    assert.deepEqual(workPackageJson(families).dependencies,
        { '@easyquery/core': '7.5.1', '@easyquery/odata': '7.5.1', '@easydata/core': '1.7.0' })
})

test('typedoc.json: relative posix entries, link back to the docs, css, footer with versions', () => {
    const o = typedocOptions({ base: '/easyquery-js', versions: { EasyQuery: '7.5.1', EasyData: '1.7.0' }, names })
    assert.deepEqual(o.entryPoints, ['entries/easyquery-core.ts', 'entries/easyquery-odata.ts', 'entries/easydata-core.ts'])
    assert.deepEqual(Object.keys(o.navigationLinks), ['EasyQuery.JS docs', 'Home', 'Demo'])
    assert.equal(o.navigationLinks['EasyQuery.JS docs'], '/easyquery-js/')
    assert.deepEqual(typedocOptions({ base: '/b', versions: {}, names, links: [{ label: 'X', link: 'https://x' }] }).navigationLinks,
        { 'EasyQuery.JS docs': '/b/', X: 'https://x' })
    assert.match(o.customFooterHtml, /Copyright by <a href="https:\/\/korzh\.com">Korzh\.com<\/a>/)
    assert.equal(o.hideGenerator, true)
    assert.equal(o.customCss, 'typedoc.css')
    assert.equal(o.readme, 'index.md')
    assert.deepEqual(o.externalPattern, [], 'the packages live in node_modules; external members would be hidden')
    assert.match(o.customFooterHtml, /EasyQuery 7\.5\.1, EasyData 1\.7\.0/)
})

test('index page lists the documented versions and links back to the docs', () => {
    const md = indexPage({ base: '/b', families })
    assert.match(md, /\| EasyQuery \| 7\.5\.1 \| `@easyquery\/core`, `@easyquery\/odata` \|/)
    assert.match(md, /\]\(\/b\/\)/)
})

test('typedoc counts as failed on a non-zero exit or any [error] line', () => {
    assert.equal(typedocFailed({ status: 0, output: '[warning] x\n[info] html generated at ./html' }), false)
    assert.equal(typedocFailed({ status: 0, output: '[error] Unknown option' }), true)
    assert.equal(typedocFailed({ status: 2, output: '' }), true)
})

test('output check: every package needs its module page', () => {
    const html = tmp()
    fs.mkdirSync(path.join(html, 'modules'))
    fs.writeFileSync(path.join(html, 'modules', '_easyquery_core.html'), '')
    assert.deepEqual(checkOutput(['@easyquery/core', '@easydata/ui'], html), ['@easydata/ui: no modules/_easydata_ui.html'])
})

test('canonical URL: lower case, no .html, an index page is its folder', () => {
    const p = 'https://docs.korzh.com/b/api/'
    assert.equal(canonicalUrl(p, 'Korzh.EasyQuery.Query.html'), 'https://docs.korzh.com/b/api/korzh.easyquery.query')
    assert.equal(canonicalUrl(p, path.join('interfaces', '_easyquery_ui.EqViewSlots.html')), 'https://docs.korzh.com/b/api/interfaces/_easyquery_ui.eqviewslots')
    assert.equal(canonicalUrl(p, 'index.html'), 'https://docs.korzh.com/b/api/')
    assert.equal(canonicalUrl(p, path.join('namespaces', 'index.html')), 'https://docs.korzh.com/b/api/namespaces/')
})

test('addCanonical adds one link per page with a <head>, nested ones included, and leaves the rest', () => {
    const dir = tmp()
    fs.mkdirSync(path.join(dir, 'sub'))
    fs.writeFileSync(path.join(dir, 'A.B.html'), '<html><head><title>x</title></head><body></body></html>')
    fs.writeFileSync(path.join(dir, 'sub', 'index.html'), '<head></head>')
    fs.writeFileSync(path.join(dir, 'has.html'), '<head><link rel="canonical" href="https://x/"></head>')
    fs.writeFileSync(path.join(dir, 'fragment.html'), '<ul></ul>')
    fs.writeFileSync(path.join(dir, 'style.css'), '</head>')
    assert.deepEqual(addCanonical(dir, 'https://d/b/api/'), ['https://d/b/api/a.b', 'https://d/b/api/sub/'])
    assert.equal(fs.readFileSync(path.join(dir, 'A.B.html'), 'utf8'),
        '<html><head><title>x</title><link rel="canonical" href="https://d/b/api/a.b">\n</head><body></body></html>')
    assert.match(fs.readFileSync(path.join(dir, 'sub', 'index.html'), 'utf8'), /href="https:\/\/d\/b\/api\/sub\/"/)
    assert.equal(fs.readFileSync(path.join(dir, 'has.html'), 'utf8'), '<head><link rel="canonical" href="https://x/"></head>')
    assert.equal(fs.readFileSync(path.join(dir, 'fragment.html'), 'utf8'), '<ul></ul>')
    assert.equal(fs.readFileSync(path.join(dir, 'style.css'), 'utf8'), '</head>')
    assert.deepEqual(addCanonical(dir, 'https://d/b/api/'), [])
})

test('sitemap lists the URLs, escaped', () => {
    assert.equal(sitemapXml(['https://d/a', 'https://d/b?x&y']),
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        '<url><loc>https://d/a</loc></url>\n<url><loc>https://d/b?x&amp;y</loc></url>\n</urlset>\n')
})

test('canonical prefix needs apiref.json "site" as a bare https origin', () => {
    assert.equal(canonicalPrefix({ site: 'https://docs.korzh.com', base: '/b' }), 'https://docs.korzh.com/b/api/')
    for (const site of [undefined, 'https://docs.korzh.com/', 'http://docs.korzh.com'])
        assert.throws(() => canonicalPrefix({ site, base: '/b' }), /"site" must be the docs origin/)
})

function fixtureRepo() {
    const repo = tmp()
    fs.mkdirSync(path.join(repo, 'tools', 'apiref'), { recursive: true })
    fs.writeFileSync(path.join(repo, 'tools', 'apiref', 'apiref.json'), JSON.stringify({ site: 'https://docs.korzh.com', base: '/easyquery-js', families }))
    fs.writeFileSync(path.join(repo, 'tools', 'apiref', 'typedoc.css'), '')
    fs.mkdirSync(path.join(repo, 'public', 'api'), { recursive: true })
    fs.writeFileSync(path.join(repo, 'public', 'favicon.ico'), '')
    fs.writeFileSync(path.join(repo, 'public', 'api', 'stale.html'), 'old')
    fs.mkdirSync(path.join(repo, 'src', 'assets'), { recursive: true })
    for (const logo of LOGOS) fs.writeFileSync(path.join(repo, 'src', 'assets', logo), 'png')
    return repo
}

// Fakes a typedoc run: checks what it was given, writes a module page per package it is told to.
const fakeTypedoc = (pages, output = '[info] html generated at ./html') => optionsPath => {
    const work = path.dirname(optionsPath)
    const o = JSON.parse(fs.readFileSync(optionsPath, 'utf8'))
    for (const e of o.entryPoints) assert.ok(fs.existsSync(path.join(work, e)), e)
    for (const f of ['tsconfig.json', 'index.md', 'typedoc.css', 'favicon.ico']) assert.ok(fs.existsSync(path.join(work, f)), f)
    fs.mkdirSync(path.join(work, 'html', 'modules'), { recursive: true })
    fs.mkdirSync(path.join(work, 'html', 'assets'), { recursive: true })
    for (const n of pages) fs.writeFileSync(path.join(work, 'html', modulePage(n)), '')
    fs.writeFileSync(path.join(work, 'html', 'index.html'), '<head></head>')
    return { status: 0, output }
}

test('main installs the pinned packages, builds public/api and replaces what was there', async () => {
    const repo = fixtureRepo()
    let installed
    const code = await main({ repoRoot: repo, log: () => {}, runNpm: work => { installed = JSON.parse(fs.readFileSync(path.join(work, 'package.json'), 'utf8')) },
        runTypedoc: fakeTypedoc(names) })
    assert.equal(code, 0)
    assert.equal(installed.dependencies['@easydata/core'], '1.7.0')
    assert.deepEqual(fs.readdirSync(path.join(repo, 'public', 'api')).sort(), ['assets', 'index.html', 'modules', 'sitemap.xml'])
    assert.deepEqual(fs.readdirSync(path.join(repo, 'public', 'api', 'assets')).sort(), [...LOGOS].sort())
    assert.ok(fs.existsSync(path.join(repo, 'typedoc.log')))
    assert.equal(fs.readFileSync(path.join(repo, 'public', 'api', 'index.html'), 'utf8'),
        '<head><link rel="canonical" href="https://docs.korzh.com/easyquery-js/api/">\n</head>')
    assert.match(fs.readFileSync(path.join(repo, 'public', 'api', 'sitemap.xml'), 'utf8'), /<loc>https:\/\/docs\.korzh\.com\/easyquery-js\/api\/<\/loc>/)
})

test('main fails and leaves public/api alone when a package has no module page', async () => {
    const repo = fixtureRepo()
    await assert.rejects(main({ repoRoot: repo, log: () => {}, runNpm: () => {}, runTypedoc: fakeTypedoc(['@easyquery/core', '@easydata/core']) }),
        /@easyquery\/odata: no modules\/_easyquery_odata\.html/)
    assert.deepEqual(fs.readdirSync(path.join(repo, 'public', 'api')), ['stale.html'])
})

test('main fails on typedoc errors and on a failed install', async () => {
    await assert.rejects(main({ repoRoot: fixtureRepo(), log: () => {}, runNpm: () => {},
        runTypedoc: fakeTypedoc(names, '[error] Found 1 errors') }), /typedoc failed/)
    await assert.rejects(main({ repoRoot: fixtureRepo(), log: () => {}, runNpm: () => { throw new Error('npm install of the API packages failed') },
        runTypedoc: fakeTypedoc(names) }), /npm install/)
})
