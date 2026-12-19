---
"@caatinga/core": patch
"@caatinga/cli": patch
---

An exact `expect` now matches a read that returns an `Address`, `String`, `Symbol` or 128-bit integer. Stellar CLI prints those as a JSON string with quotes (`"CAZP…"`), so `expect: "${contracts.vault.contractId}"` and `{ matcher: "equals" }` could never match, and address checks had to use the weaker `contains`. A plain string, `equals` and `matches` now compare against the raw output first and then against the value inside the quotes. Expectations that already passed are unaffected (#446).
