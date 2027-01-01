# Fuiz

Host live quizzes freely

<img src="website/static/favicon.svg" width="128" height="128" alt="Fuiz icon">

[![License](https://img.shields.io/gitlab/license/fuiz/fuiz?style=for-the-badge)](LICENSE)

Fuiz is at [fuiz.org](https://fuiz.org/). Its code is here, in these parts:

| Folder                | What it is                                                    |
| --------------------- | ------------------------------------------------------------- |
| [`website`](website/) | The website, in Svelte                                        |
| [`shared`](shared/)   | What a quiz is, which answers are right, and what the servers and the apps say to each other, in Rust |
| [`server`](server/)   | The servers for games, their pictures, the library and backups, in Rust |
| [`client`](client/)   | What an app needs to follow a live game or practice alone, in Rust. The website has it as WebAssembly |
| [`apps`](apps/)       | The apps. So far one for Linux, which isn't finished           |
| [`design`](design/)   | The colours, symbols, icons and logo, for the website and the apps |
| [`messages`](messages/) | What they say, in every language                            |

## Running it

To host Fuiz yourself, use [fuiz/self-hosted](https://gitlab.com/fuiz/self-hosted), a ready-to-use Docker Compose setup.

To work on it, start these two, each in its own terminal:

```bash
cargo run -p fuiz-server
```

```bash
client/build.sh
cd website && bun install && ADAPTER=node bun run dev
```

`client/build.sh` builds the [client](client/README.md#for-the-website) for the website, and only has to run again when that changes. The website needs a `.env.local`. See [its README](website/README.md#developing).

## Changing it

A change to several parts can be one commit. [`.gitlab-ci.yml`](.gitlab-ci.yml) checks and deploys only the parts that changed.

The server is updated apart from the website, and pages stay open for hours. So a change to what they say to each other has to work with the version before it. All of that is in [`shared/protocol`](shared/protocol/), which explains how.

## Versions

Everything here has one version, in [`Cargo.toml`](Cargo.toml), as in `1.4.2`. Raise it in the same push as the change:

- the last number for fixes,
- the middle one for something new that people notice,
- the first one when those who host Fuiz themselves have to change something, or an app has to be updated to keep working.

What is on fuiz.org goes out with every push to `main`, also between versions, so its [About page](https://fuiz.org/about) shows the commit as well.

## Status

[status.fuiz.org](https://status.fuiz.org/) shows whether everything is running.

## License

AGPL-3.0-or-later. See [LICENSE](LICENSE).

Developed by [Beyond Expiry](https://beyondexpiry.org/).
