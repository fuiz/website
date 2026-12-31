# Website

This is the code for the website (developed in Svelte). It relies on two other components to function properly:

- Backend game server: Code is under [`server/game`](../server/game/). The website looks for it at its own address, under `/api/game`, unless `PUBLIC_BACKEND_URL` says otherwise.
- Backend image server: Code is under [`server/corkboard`](../server/corkboard/). It is looked for under `/api/images`, unless `PUBLIC_CORKBOARD_URL` says otherwise.

Both have standalone server and Cloudflare Worker implementations. In production, Cloudflare sends `fuiz.org/api/game` and `fuiz.org/api/images` to their Workers, and everything else to the website's. The Workers still answer at `api.fuiz.org` and `corkboard.fuiz.org` too, where they used to be.

## Self-Hosting

The website can be built with either the Cloudflare or Node adapter (controlled by the `ADAPTER` environment variable, defaults to `cloudflare`). When running outside of Cloudflare, the following services fall back to local alternatives:

| Service             | Cloudflare    | Self-Hosted               |
| ------------------- | ------------- | ------------------------- |
| Database            | D1            | SQLite                    |
| Blob Storage        | R2            | Filesystem                |
| Key-Value Store     | KV            | SQLite                    |
| AI (tag derivation) | Cloudflare AI | Any OpenAI-compatible API |

See [fuiz/self-hosted](https://gitlab.com/fuiz/self-hosted) for a ready-to-use Docker Compose setup.

## Developing

First build the [client](../client/README.md#for-the-website), which follows a live game and is written in Rust. Without Rust, add `--docker`:

```bash
../client/build.sh
```

Then, after installing dependencies with `bun install`, start a development server with the Node adapter:

```bash
ADAPTER=node bun run dev
```

With the default Cloudflare adapter, development runs against Cloudflare's bindings, and the Workers AI binding always runs remotely, so it needs a Cloudflare login. The Node adapter uses the local fallbacks listed above instead.

While we use `bun` ourselves, `npm` should work just as fine.

You might need the following environment variables (`.env.local`). The backend URLs match `cargo run -p fuiz-server` and `cargo run -p corkboard-server` from [`server`](../server/):

```bash
# the link to the current hosted version, production: fuiz.org
PUBLIC_DISPLAY_PLAY_URL="localhost:5173"
# same as above but with the actual protocol, production: https://fuiz.org
PUBLIC_PLAY_URL="http://localhost:5173"
# the game server, which isn't at the same address in development
PUBLIC_BACKEND_URL="http://localhost:8080"
# neither is the image server
PUBLIC_CORKBOARD_URL="http://localhost:5040"
```

If you would like to setup backing up to gDrive then you need to create a Google application and set:

```bash
# Google Auth Client Id and Secret Key
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
# usually is your domain + /api/gdrive/callback
AUTH_GOOGLE_REDIRECT_URI=
```

## Library Publishing System

Fuiz uses a GitLab-based publishing system where users authenticate with GitLab OAuth, submit fuizzes via pull requests, and maintainers review before merging. Once merged, a webhook automatically syncs the fuiz to the live library.

See [GITLAB_PUBLISHING_SETUP.md](./GITLAB_PUBLISHING_SETUP.md) for complete setup instructions and environment variables.
