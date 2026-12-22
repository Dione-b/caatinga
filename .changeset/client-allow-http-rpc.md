---
"@caatinga/client": patch
---

`createCaatingaClient` now accepts an optional `allowHttp` on `network` and forwards the resolved flag to the generated binding's `Client` and its `rpc.Server`. It defaults to `true` for `localhost`, `127.0.0.1`, and `[::1]`, so local `http://` Soroban RPC endpoints work without extra configuration, and an explicit `false` still rejects plain HTTP (#466).
