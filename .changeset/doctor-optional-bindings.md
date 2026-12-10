---
"@caatinga/cli": patch
---

`ctg doctor` and `ctg status` report bindings as skipped when the project has no `frontend` config, instead of a `✗ bindings unknown` line (doctor) or a warning (status) for every contract. `frontend` is optional, so a backend-only project can now finish `ctg doctor --strict`, `ctg status --strict` and `ctg ci run --strict` clean. When `frontend.bindingsOutput` is configured, stale, missing and unknown bindings are reported and block `--strict` exactly as before.
