import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { main } from '../check.mjs'

const fakeFetch = index => async url => {
    const id = decodeURIComponent(url.split('/').at(-1))
    if (!(id in index)) return { ok: false, status: 404 }
    return { ok: true, status: 200, json: async () => ({ versions: Object.fromEntries(index[id].map(v => [v, {}])) }) }
}

function repo() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apiref-check-'))
    fs.mkdirSync(path.join(dir, 'tools', 'apiref'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'tools', 'apiref', 'apiref.json'), JSON.stringify({
        base: '/easyquery/javascript/docs',
        families: {
            EasyQuery: { anchor: '@easyquery/core', version: '7.5.1', packages: ['@easyquery/core', '@easyquery/ui'] },
            EasyData: { anchor: '@easydata/core', version: '1.7.0', packages: ['@easydata/core'] },
        },
    }, null, 2) + '\n')
    return dir
}
const read = dir => JSON.parse(fs.readFileSync(path.join(dir, 'tools', 'apiref', 'apiref.json'), 'utf8'))

const registry = {
    '@easyquery/core': ['7.5.1', '7.6.0'], '@easyquery/ui': ['7.5.1'], '@easydata/core': ['1.7.0', '1.7.1', '1.8.0-rc01'],
}

test('reports up to date / available / not ready and writes nothing without --write', async () => {
    const dir = repo(), lines = []
    assert.equal(await main([], { repoRoot: dir, fetch: fakeFetch(registry), log: l => lines.push(l) }), 0)
    assert.deepEqual(lines, [
        'EasyQuery 7.5.1: not ready — @easyquery/ui has no 7.6.0 yet',
        'EasyData 1.7.0: 1.7.1 available',
    ])
    assert.equal(read(dir).families.EasyData.version, '1.7.0')
})

test('--write records only the families with an update', async () => {
    const dir = repo(), lines = []
    assert.equal(await main(['--write'], { repoRoot: dir, fetch: fakeFetch(registry), log: l => lines.push(l) }), 0)
    const c = read(dir)
    assert.equal(c.families.EasyData.version, '1.7.1')
    assert.equal(c.families.EasyQuery.version, '7.5.1')
    assert.equal(c.base, '/easyquery/javascript/docs')
    assert.equal(lines.at(-1), 'apiref.json: EasyData → 1.7.1')
})

test('nothing new: up to date', async () => {
    const lines = []
    await main([], { repoRoot: repo(), log: l => lines.push(l), fetch: fakeFetch({
        '@easyquery/core': ['7.5.1'], '@easyquery/ui': ['7.5.1'], '@easydata/core': ['1.7.0'] }) })
    assert.deepEqual(lines, ['EasyQuery 7.5.1: up to date', 'EasyData 1.7.0: up to date'])
})

test('a major version change is reported as an error, not written', async () => {
    const dir = repo(), lines = []
    const code = await main(['--write'], { repoRoot: dir, log: l => lines.push(l), fetch: fakeFetch({
        '@easyquery/core': ['7.5.1', '8.0.0'], '@easyquery/ui': ['8.0.0'], '@easydata/core': ['1.7.0'] }) })
    assert.equal(code, 1)
    assert.match(lines[0], /major version changes from 7\.5\.1 to 8\.0\.0/)
    assert.equal(read(dir).families.EasyQuery.version, '7.5.1')
})
