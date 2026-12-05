import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareVersions, latestStable, npmVersions, resolveFamilies } from '../lib/registry.mjs'

const fakeFetch = index => async url => {
    const id = decodeURIComponent(url.split('/').at(-1))
    if (!(id in index)) return { ok: false, status: 404 }
    return { ok: true, status: 200, json: async () => ({ versions: Object.fromEntries(index[id].map(v => [v, {}])) }) }
}

const config = {
    families: {
        EasyQuery: { anchor: '@easyquery/core', version: '7.4.2', packages: ['@easyquery/core', '@easyquery/ui'] },
        EasyData: { anchor: '@easydata/core', version: '1.6.0', packages: ['@easydata/core'] },
    },
}

test('compareVersions and latestStable skip prereleases', () => {
    assert.ok(compareVersions('7.10.0', '7.9.1') > 0)
    assert.equal(latestStable(['7.4.2', '7.5.0-rc03', '7.5.0', '7.6.0-rc01']), '7.5.0')
    assert.equal(latestStable(['1.0.0-beta']), null)
})

test('a new stable release of the anchor marks the family for update', async () => {
    const plan = await resolveFamilies(config, {}, fakeFetch({
        '@easyquery/core': ['7.4.2', '7.5.0'], '@easyquery/ui': ['7.4.2', '7.5.0'], '@easydata/core': ['1.6.0'],
    }))
    assert.deepEqual(plan.EasyQuery, { version: '7.5.0', update: true })
    assert.deepEqual(plan.EasyData, { version: '1.6.0', update: false })
})

test('nothing new means nothing to update', async () => {
    const plan = await resolveFamilies(config, {}, fakeFetch({
        '@easyquery/core': ['7.4.2'], '@easyquery/ui': ['7.4.2'], '@easydata/core': ['1.6.0'],
    }))
    assert.equal(Object.values(plan).some(f => f.update), false)
})

test('a half-published family is left alone and reported, keeping its recorded version as context', async () => {
    const plan = await resolveFamilies(config, {}, fakeFetch({
        '@easyquery/core': ['7.4.2', '7.5.0'], '@easyquery/ui': ['7.4.2'], '@easydata/core': ['1.6.0'],
    }))
    assert.deepEqual(plan.EasyQuery, { version: '7.4.2', update: false, notReady: '@easyquery/ui has no 7.5.0 yet' })
})

test('a registry that reports an older latest version than recorded is not an update (no silent downgrade)', async () => {
    const plan = await resolveFamilies(config, {}, fakeFetch({
        '@easyquery/core': ['7.4.1'], '@easyquery/ui': ['7.4.1'], '@easydata/core': ['1.6.0'],
    }))
    assert.deepEqual(plan.EasyQuery, { version: '7.4.2', update: false })
})

test('an explicit older version is an intentional regeneration', async () => {
    const plan = await resolveFamilies(config, { family: 'EasyQuery', version: '7.4.1' }, fakeFetch({
        '@easyquery/core': ['7.4.1', '7.4.2'], '@easyquery/ui': ['7.4.1', '7.4.2'], '@easydata/core': ['1.6.0'],
    }))
    assert.deepEqual(plan.EasyQuery, { version: '7.4.1', update: true })
})

test('an explicit version that some package lacks is an error', async () => {
    await assert.rejects(resolveFamilies(config, { family: 'EasyQuery', version: '7.5.0' }, fakeFetch({
        '@easyquery/core': ['7.5.0'], '@easyquery/ui': ['7.4.2'], '@easydata/core': ['1.6.0'],
    })), /@easyquery\/ui has no 7\.5\.0/)
})

test('--family limits the update; other families stay at their recorded version', async () => {
    const plan = await resolveFamilies(config, { family: 'EasyData' }, fakeFetch({
        '@easyquery/core': ['7.5.0'], '@easyquery/ui': ['7.5.0'], '@easydata/core': ['1.6.0', '1.7.0'],
    }))
    assert.deepEqual(plan.EasyQuery, { version: '7.4.2', update: false })
    assert.deepEqual(plan.EasyData, { version: '1.7.0', update: true })
})

test('a major version change stops the run', async () => {
    await assert.rejects(resolveFamilies(config, {}, fakeFetch({
        '@easyquery/core': ['8.0.0'], '@easyquery/ui': ['8.0.0'], '@easydata/core': ['1.6.0'],
    })), /major version/)
})

test('an unknown --family is an error', async () => {
    await assert.rejects(resolveFamilies(config, { family: 'Nope' }, fakeFetch({})), /Unknown family Nope/)
})

test('a never-generated family (version null) updates to the latest stable', async () => {
    const fresh = structuredClone(config)
    fresh.families.EasyQuery.version = null
    const plan = await resolveFamilies(fresh, {}, fakeFetch({
        '@easyquery/core': ['7.5.0'], '@easyquery/ui': ['7.5.0'], '@easydata/core': ['1.6.0'],
    }))
    assert.deepEqual(plan.EasyQuery, { version: '7.5.0', update: true })
})

test('npmVersions asks the registry for the scoped name and reads the version keys', async () => {
    const urls = []
    const versions = await npmVersions('@easyquery/core', async url => {
        urls.push(url)
        return { ok: true, status: 200, json: async () => ({ versions: { '7.5.0': {}, '7.5.1': {} } }) }
    })
    assert.deepEqual(urls, ['https://registry.npmjs.org/@easyquery%2fcore'])
    assert.deepEqual(versions, ['7.5.0', '7.5.1'])
    assert.deepEqual(await npmVersions('@x/none', async () => ({ ok: false, status: 404 })), [])
})
