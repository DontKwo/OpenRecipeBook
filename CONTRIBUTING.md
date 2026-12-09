# Contributing to OpenRecipeBook

Thanks for taking the time. Bug reports, fixes, docs and translations are all welcome.

## Ground rules

- Open an issue before a large change so we can agree on the approach.
- One logical change per pull request.
- Add or update tests for behavior you change. Do not delete or weaken existing tests.
- Keep the style of the surrounding code. Functions carry type annotations.

## Set up, test and run

Prerequisites: Node 20 or newer, plus Python 3.12+ and `uv` for desktop bundles and lint checks.

1. Install dependencies: `npm ci`
2. Run unit tests: `npm test`
3. Start from source: `npm run dev`, then open the printed local address.
4. Build the Windows desktop executable: `npm run build:desktop`

The [Developer Guide](docs/DEVELOPMENT.md) has the exact commands for macOS, Linux, Android and linting.

## Pull requests

1. Fork, then branch from `main` (`fix/short-name` or `feat/short-name`).
2. Make the change and run the tests and the linter described in the [Developer Guide](docs/DEVELOPMENT.md).
3. Open a PR and fill in the template. CI must pass.

## Reporting security issues

Do not open a public issue. See the [Security Policy](SECURITY.md).

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).

## Related Documentation

- [Project Overview](README.md)
- [Developer Guide](docs/DEVELOPMENT.md)
