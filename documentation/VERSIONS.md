# Documentation and package versions

The repository and development site may include **Unreleased** changes. Check the installed
declarations and [changelog](../CHANGELOG.md) before choosing an API.

- **2.0.0-alpha.9** introduced DDGI, local reflection probes, auxiliary SRP views, Live2D, assets
  and audio.
- **2.0.0-alpha.10** adds world-cell and meshlet streaming, baked cell lighting, rolling DDGI,
  texture/deformation-aware GI, atlas-shadowed volumetrics, projected decals, weighted-blended
  transparency, [MAT1 surfaces](./MAT1_SURFACES.md) and the optional
  [WebGPU Gaussian splatting addon](./GAUSSIAN_SPLATTING.md).

On 2026-12-12, npm listed all seven alpha.10 packages on `next`. Core `latest` remained 1.19.1.

**Unreleased** [MuTracer preview](./MUTRACER.md) is a new WebGPU-only workspace. Its exact peer
tracks the checkout version. The earlier alpha.10 release did not include this addon.

## Install a matching release

Use `npm view hilo3d dist-tags --json` to check the current channels. For the 2.0 alpha, run
`npm install --save-exact hilo3d@next` and keep the resolved version in the project manifest.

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
