# Contributing to NEX

Read the [setup instructions](docs/getting-started.md), [architecture](docs/architecture.md) and [developer guide](docs/development.md). Keep a change focused on one observable behavior. Discuss a breaking interface or major new dependency before undertaking a large change.

## Report a problem

Use the bug form with the exact revision, host tools, target, a minimal reproduction, expected behavior and actual output. For compiler issues include a small NEX source, CLI arguments and the relevant backend. Remove personal paths and any credentials. Use [private reporting](SECURITY.md) for sensitive issues.

## Develop and verify

1. Add a minimal regression to the relevant test file. Cover valid and rejected input.
2. Run `make -j1 test-host`. Compare C11 and Wasm where both are supported. Include the Linux raster tests when touching pixel code.
3. For distributed files, review the SDK input list, run `make refresh-sdk` and inspect the resulting `sdk.json` diff. Run `make -j1 test` including the extracted distribution.
4. Document changes to the language, CLI and profiles. Identify any impact on [the OS contract](docs/integration.md) and share new test vectors where appropriate.

Follow the existing source style. Keep generated binaries and local data out of Git. Keep the manifest and small reference fixtures in Git. Explain any expected-output changes independently of the code being tested. Include provenance and redistribution terms for new third-party materials.

## Submit a pull request

Describe the problem, implementation, affected interfaces, tests actually run and known limitations. Include a small example for user-visible changes. Update the [changelog](CHANGELOG.md) under Unreleased and check English documentation links. Mention any migration, rollback or compatibility implications. Never attach credentials or personal data.

Only submit work you have permission to contribute under the repository's [license](LICENSE). Follow the [community guidelines](CODE_OF_CONDUCT.md).
