# Working on GP Producer

## Shipping changes (the owner's standing instruction, 2026-12-08)

Push finished changes straight to `main`. Do not open a pull request and do not ask for approval to merge or push: one request from the owner is enough.
Before pushing, run `npm test` and `npm run build` (and `npx playwright test --trace off` when the UI changed). The Pages deploy on `main` runs the tests and the build again and only publishes when they pass.
After the push, check that the Pages deploy succeeded, then tell the owner to hard-refresh (Ctrl+Shift+R). GitHub's own cache can serve the old app for up to about 10 minutes after a deploy.

If `docs/templates/render-shots.ipynb` changes, tell the owner which Colab cell to replace (cell B is the render cell; cell A holds their settings and SHOTS and never changes).
