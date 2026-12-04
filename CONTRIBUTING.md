# Contributing to Taskmon

Start by running the application locally using the [setup guide](docs/SETUP.md). Use fictional task content and dedicated test accounts.

## Making a change

1. Create a branch with a short, descriptive name.
2. Keep the change focused and preserve existing board permissions and autosave behavior.
3. Add a numbered migration if the data model changes.
4. Update English, German and French interface dictionaries for new fixed labels.
5. Run the relevant tests and build, then inspect the diff.
6. Describe the user-visible result and verification in your pull request.

Use Node.js 24 or newer. The test command runs against synthetic, in-memory SQLite data.

```sh
npm ci
npm test
npm run build
git diff --check
```

Avoid formatting-only rewrites of existing modules. Prefer existing authorization, normalization, rendering and request helpers.

## Reporting problems

Include the browser, viewport size, interface language and steps to reproduce. Describe the expected and actual behavior. Share screenshots only after removing names, emails, tasks and other private content.

Follow [SECURITY.md](SECURITY.md) for suspected vulnerabilities.

## License

By contributing, you agree that your contribution will be available under the repository's MIT license.
