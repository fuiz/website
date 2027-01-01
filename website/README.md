# Website

This is the code for the website (developed in Svelte). It relies on three other components to function properly:

- Backend game server: Code is under [`server/game`](../server/game/). The website looks for it at its own address, under `/api/game`, unless `PUBLIC_BACKEND_URL` says otherwise.
- Backend image server: Code is under [`server/corkboard`](../server/corkboard/). It is looked for under `/api/images`, unless `PUBLIC_CORKBOARD_URL` says otherwise.
- Library server: Code is under [`server/library`](../server/library/). It is looked for under `/api/library`, and the website's own server asks at `LIBRARY_URL` if there is one. It also publishes to the library, keeps what share links lead to, and searches for free pictures.

All have standalone server and Cloudflare Worker implementations. In production, Cloudflare sends what is for them to their Workers, and everything else to the website's.

## Self-Hosting

The website keeps nothing itself. It can be built with either the Cloudflare or Node adapter (controlled by the `ADAPTER` environment variable, defaults to `cloudflare`).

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

While we use `bun` ourselves, `npm` should work just as fine.

The servers come from the top of the repository. The website passes on what is meant for them:

```bash
cargo run -p fuiz-server
```

You need these environment variables (`.env.local`):

```bash
# the link to the current hosted version, production: fuiz.org
PUBLIC_DISPLAY_PLAY_URL="localhost:5173"
# same as above but with the actual protocol, production: https://fuiz.org
PUBLIC_PLAY_URL="http://localhost:5173"
# where the website's own server finds the library
LIBRARY_URL="http://localhost:8080"
```

Publishing, share links and backing up to Google Drive are up to the server. [Its README](../server/standalone/README.md) has what those need.

## Bold text

What is bold is read first, so most text isn't:

- Bold: headings, scores and other numbers that are the point of a screen, and a few words in a sentence.
- Weight 500: buttons, and the name of a card or a row with details under it.
- Regular: everything else. Links are underlined, and what is picked or current has a background, so neither needs
  to be bold as well. Nor does a list in which every row would be.

Question and answers in a game are an exception, since they are read from across the room.
