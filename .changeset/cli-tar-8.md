---
"@caatinga/cli": patch
---

`@caatinga/cli` now depends on `tar@^8.0.5` instead of `^7.5.23`. Every tar release up to 8.0.1 is affected by high-severity advisories (symlink escape on extraction, PAX header injection), so installing the CLI made `npm audit --audit-level=high` fail. `ctg identity` import/export behaves the same.
