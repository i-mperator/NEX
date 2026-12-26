# Dependencies and distribution

The host compiler and the SDK use the project's JavaScript modules and Node built-ins. This checkout has no npm runtime dependencies or bundled copy of Node. The SDK file list and each input digest are in [sdk.json](sdk.json). See [LICENSE](LICENSE) for the repository license.

## Software supplied by the host

| Software | Use | Upstream information |
|---|---|---|
| Node.js | Run the compiler, WebAssembly examples, workers and JavaScript tests | [Node.js license and component notices](https://raw.githubusercontent.com/nodejs/node/main/LICENSE) |
| GCC and the host C toolchain | Compile object files, run native tests and exercise the sanitizer | [GCC licensing](https://gcc.gnu.org/onlinedocs/gcc/Copying.html) and the notices in the host distribution |
| GNU Make and Bash | Build examples and run the test recipes | [GNU Make](https://www.gnu.org/software/make/) and [Bash](https://www.gnu.org/software/bash/) |
| Python | Check manifests, package and exercise the extracted SDK | [Python license history](https://docs.python.org/3/license.html) |

The standalone Playground embeds NEX sources and uses system fonts. Browser tests on CI use [Playwright for Python](https://github.com/microsoft/playwright-python/blob/main/LICENSE) and its Chromium build, plus [axe-core](https://github.com/dequelabs/axe-core/blob/develop/LICENSE). These test tools are absent from both the page and the SDK. Version pins and the axe-core checksum are in [the workflow](.github/workflows/verify.yml).

The SDK contains source examples and small reference data. It omits generated executables, recordings, OS images, build dependencies and CI actions. The [OS integration guide](docs/integration.md) identifies the boundary with NEXUS OS.

When adding a runtime, copying code, or including an external asset, record the upstream version, license, local changes and required notices. Check the actual files shipped by each distribution. A dependency available on a developer machine does not automatically belong in an archive.
