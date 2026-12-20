# Versioning and release checklist

The current development line is `0.3.0-dev.0`. It identifies a pre-release source snapshot. It carries no guarantee of a published package, stable ABI or supported release series. The package is private in npm metadata to prevent accidental registry publication.

## Version boundaries

Follow [Semantic Versioning](https://semver.org/) for the host toolchain. Before 1.0, use a minor version for incompatible language, standard library or CLI changes. Use a patch version for compatible fixes. Label pre-releases explicitly. Document any affected programs and migration steps.

Version the SDK manifest schema independently of the toolchain. Record data format changes explicitly. NEXUS OS consumes a content digest and tests its own version pair. Its release number can differ.

## Prepare a candidate

1. Review the intended version in `package.json`, changes in [the changelog](../CHANGELOG.md), supported hosts and outstanding limitations.
2. Run `make refresh-sdk` after reviewing SDK inputs and compare `sdk.json` with the previous manifest. Confirm that only approved inputs are present.
3. Build from a clean checkout with `make -j1 all test sdk`. Confirm a second clean build and an extracted SDK pass. Validate sample programs, links and notices.
4. Record the source revision, exact tool versions, manifest digest, SDK archive digest and tested OS pairing. Keep measurements separate from pass and fail results.
5. Scan the publication candidates and review author information, licenses and redistribution rights. Prepare notes with upgrade steps and any compatibility breaks.

The intended sequence is an initial preview, a candidate after consumer verification and a release after maintainer review. No calendar date or tag is implied. Publishing the source or binaries requires an explicit maintainer decision. The verification workflow has no publishing step.
