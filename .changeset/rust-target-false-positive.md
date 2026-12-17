---
"@caatinga/core": patch
---

`ctg build` no longer reports an ordinary compile error as `CAATINGA_RUST_TARGET_NOT_FOUND`. The missing-target check looked for the target name and for wording such as "not found" anywhere in the build output; Stellar CLI echoes the cargo command (`--target=wasm32v1-none`) on every build, so a typo that makes rustc say `not found in this scope` was turned into "Required Rust wasm target is missing" with a `rustup target add` hint, hiding the compiler error. The name and the wording must now be on the same line. Compile errors are reported as `CAATINGA_BUILD_FAILED` with the compiler output in the hint, as documented.
