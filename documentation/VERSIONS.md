# Documentation and package versions

The repository and development website can contain **Unreleased** features even while package.json
still carries the last release number. Read the top of [CHANGELOG](../CHANGELOG.md) and the
installed package declarations before choosing an API. The prepared `2.0.0-alpha.9` release includes
DDGI, local reflection probes, auxiliary SRP views, and the new Live2D, assets and audio addons.
Publication is pending; these APIs are absent from the alpha.8 tarballs. Verify the registry before
installing the candidate.

The October 2026 rendering expansion is **Unreleased source**, separate from the prepared alpha.9
feature list: texture/deformation-aware DDGI, atlas-shadowed volumetrics, `DecalProjector`,
`PBRMaterial.decals` and weighted-blended transparency. New recipes are checked against the packed
checkout; this does not assert availability in any published npm version.

MAT1 cloth sheen, thin diffuse transmission, `SubsurfaceScatteringProfile` and
`SubsurfaceScattering` are also **Unreleased source**. Their loader mappings and explicit rendering
limits are documented in [MAT1 surfaces](./MAT1_SURFACES.md); they are not alpha.9 registry APIs.

The [WebGPU Gaussian splatting addon](./GAUSSIAN_SPLATTING.md) is **Unreleased source**. Its
workspace version follows the current checkout. Use the core and addon from the same build.

## Install a matching release

For Hilo3D 2.0 alpha, use `npm install --save-exact hilo3d@next`. Resolve and pin the concrete
version; do not leave a moving dist-tag in a reproducible template. The 2026-10-09 registry check
returned `latest: 1.19.1` and `next: 2.0.0-alpha.8`; these are dated observations, not permanent tag
values. Live2D, assets and audio returned 404 on that date and need first-publication setup. Use
`npm view hilo3d dist-tags --json` to inspect current channels.

Optional `@hilo/addon-particle`, `@hilo/addon-physics`, `@hilo/addon-live2d`, `@hilo/addon-assets`,
`@hilo/addon-audio` and `@hilo/addon-gaussian-splatting` packages must match the exact core version.
The physics adapters also require the chosen dimension's Rapier peer. The installed `.d.ts` files
are the consumer's exact API reference; repository internals are not supported deep imports.

## Documentation builds

The site builder writes `documentation/build.json` containing the source commit, package version,
exact matching Git tag if present, and whether tracked or untracked source changes exist. It labels
an untagged or modified checkout as a development snapshot. A clean exact release-tag checkout is
labeled as release source, not as proof that npm accepted the publication.

The generated llms.txt links that provenance. Published Markdown repeats the build label; links to
source code outside the published document set use the full commit. For a dirty local build those
remote source links refer to the base commit, so local modifications are explicitly flagged. No live
npm network lookup is required during a reproducible site build.

## Consumer and contributor sources

| Task                                | Read first                                                                                                  |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Build with an installed npm version | Its declarations, release changelog/tag and matching recipes; reject APIs marked Unreleased.                |
| Work on the current checkout        | AGENTS, documentation index, relevant current contract, source and tests.                                   |
| Understand an old decision          | Archive with its frozen code baseline; never treat an old plan as an implementation instruction.            |
| Assess performance                  | The enrolled benchmark protocol and accepted capture for that workload/commit; local smoke is insufficient. |

When publishing a release, build documentation from the matching clean tag and keep its provenance.
A development deployment must remain labeled as development even when its package version equals a
published release. Recipes are verified against packed checkout packages; they must not be described
as verified against a registry release unless that separate consumer check actually ran.
