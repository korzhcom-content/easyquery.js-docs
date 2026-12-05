// Version rules for the API reference, as on the .NET docs site with npm in place of nuget.org:
// a family moves in lockstep with its anchor package, to the latest stable version, never across a major.
const REGISTRY = 'https://registry.npmjs.org'

const parts = v => v.split('-')[0].split('.').map(Number)

export function compareVersions(a, b) {
    const pa = parts(a), pb = parts(b)
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] ?? 0) - (pb[i] ?? 0)
        if (d) return d
    }
    return 0
}

export const latestStable = versions => versions.filter(v => !v.includes('-')).sort(compareVersions).at(-1) ?? null

export async function npmVersions(name, fetchImpl = fetch) {
    const res = await fetchImpl(`${REGISTRY}/${name.replace('/', '%2f')}`)
    if (res.status === 404) return []
    if (!res.ok) throw new Error(`npm registry returned ${res.status} for ${name}`)
    return Object.keys((await res.json()).versions ?? {})
}

const major = v => parts(v)[0]

// Decides, per family, which version to document and whether it is an update.
export async function resolveFamilies(config, { family, version } = {}, fetchImpl = fetch) {
    if (family && !(family in config.families)) throw new Error(`Unknown family ${family}`)
    const plan = {}

    for (const [name, fam] of Object.entries(config.families)) {
        const selected = !family || family === name
        const anchorVersions = await npmVersions(fam.anchor, fetchImpl)
        const recorded = fam.version

        if (!selected) {
            plan[name] = { version: recorded ?? latestStable(anchorVersions), update: false }
            continue
        }

        const target = version ?? latestStable(anchorVersions)
        if (!target) throw new Error(`${fam.anchor} has no stable version on npm`)

        // Only a newer release is an update. A registry answer older than what
        // the reference already documents (a stale cache) must not roll it back;
        // an explicit version is the way to document an older release.
        if (!version && recorded && compareVersions(target, recorded) <= 0) {
            plan[name] = { version: recorded, update: false }
            continue
        }

        if (recorded && major(target) !== major(recorded))
            throw new Error(`${name}: major version changes from ${recorded} to ${target}. Decide how the previous major's reference stays available before raising it by hand.`)

        let missing = null
        for (const id of fam.packages) {
            const vs = id === fam.anchor ? anchorVersions : await npmVersions(id, fetchImpl)
            if (!vs.includes(target)) { missing = `${id} has no ${target} yet`; break }
        }
        if (missing) {
            if (version) throw new Error(missing)
            if (!recorded) throw new Error(`${name}: ${missing}, and no recorded version to fall back on`)
            plan[name] = { version: recorded, update: false, notReady: missing }
            continue
        }

        plan[name] = { version: target, update: Boolean(version) || target !== recorded }
    }
    return plan
}
