# Backup Cloudflare

Backs up what people make on fuiz.org to their own Google Drive or OneDrive, as a Worker. It keeps nothing.

## Development

`wrangler dev` and `wrangler deploy` both run `worker-build`, so install it first:

```bash
cargo install worker-build --locked --version 0.8.7
rustup target add wasm32-unknown-unknown
bunx wrangler dev
```

## Deployment

GitLab does that, see `.gitlab-ci.yml`.
