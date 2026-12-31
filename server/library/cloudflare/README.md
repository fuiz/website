# Library Cloudflare

The library and the picture search of fuiz.org, as a Worker. The quizzes are in D1 and R2, where the
website puts them when they change on GitLab.

## Development

`wrangler dev` and `wrangler deploy` both run `worker-build`, so install it first:

```bash
cargo install worker-build --locked --version 0.8.7
rustup target add wasm32-unknown-unknown
bunx wrangler dev
```

## Deployment

GitLab does that, see `.gitlab-ci.yml`.
