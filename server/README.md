# Servers

What runs live games, what holds their pictures, what looks things up in the library, and what backs up to people's own clouds, in Rust.

## Structure

All of them do the same on fuiz.org, where they are on Cloudflare Workers, as on a computer of one's own. So what they do is in `logic`, and the rest is only how it is reached.

| Crate                                           | What it is                                                   |
| ----------------------------------------------- | ------------------------------------------------------------ |
| [`game/logic`](game/logic/)                     | The games                                                    |
| [`game/cloudflare`](game/cloudflare/)           | Runs them on Cloudflare, at `fuiz.org/api/game`              |
| [`corkboard/logic`](corkboard/logic/)           | Prepares pictures                                            |
| [`corkboard/cloudflare`](corkboard/cloudflare/) | Holds them on Cloudflare, at `fuiz.org/api/images`           |
| [`library/logic`](library/)                     | The library, publishing to it, share links, and the search for free pictures |
| [`library/cloudflare`](library/cloudflare/)     | Has them on Cloudflare, at `fuiz.org/api/library`, `/api/git`, `/api/share` and `/api/pictures` |
| [`backup/logic`](backup/logic/)                 | Backs up quizzes and reports to someone's own cloud          |
| [`backup/cloudflare`](backup/cloudflare/)       | Does that on Cloudflare, at `fuiz.org/api/gdrive` and `/api/onedrive` |
| [`common`](common/)                             | What the library and backups share, such as logging in       |
| [`standalone`](standalone/)                     | Does all of it as one program, for hosting Fuiz yourself     |

What a quiz is, and what is said to the apps, is in [`shared`](../shared/).

## Running

```bash
cargo run -p fuiz-server
```

[Its README](standalone/README.md) has the settings and what it answers to.

## License

AGPL-3.0-or-later. See [LICENSE](../LICENSE).

Developed by [Beyond Expiry](https://beyondexpiry.org/).
