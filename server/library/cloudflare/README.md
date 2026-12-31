# Library Cloudflare

[The library](../README.md) of fuiz.org, as a Worker. What is said of each quiz is in D1 and the quizzes themselves in R2. Share
links are in KV, and what there still is to take over from GitLab is in a queue.

## Development

`wrangler dev` and `wrangler deploy` both run `worker-build`, so install it first:

```bash
cargo install worker-build --locked --version 0.8.7
rustup target add wasm32-unknown-unknown
bunx wrangler dev
```

## Deployment

GitLab does that, see `.gitlab-ci.yml`. A change to the database has to be made before, from `migrations`:

```bash
bunx wrangler d1 migrations apply fuiz --remote
```
