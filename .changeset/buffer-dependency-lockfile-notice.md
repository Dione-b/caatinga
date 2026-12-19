---
"@caatinga/cli": patch
---

When bindings generation adds `buffer` to the frontend `package.json`, `ctg deploy` and `ctg upgrade --generate` now say so, as `ctg generate` already did. All three print a warning with the command that updates the lockfile for the package manager in use (`npm install --package-lock-only`, `pnpm install --lockfile-only`, `bun install --lockfile-only`, `yarn install`). Before, a deploy edited `package.json` silently and the next `npm ci` failed with `Missing: buffer@6.0.3 from lock file` (#447).
