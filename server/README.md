# Servers

What runs live games, and what holds their pictures, in Rust.

## Structure

Both do the same on fuiz.org, where they are on Cloudflare Workers, as on a computer of one's own. So what they do is in `logic`, and the rest is only how it is reached.

| Crate                                           | What it is                                                   |
| ----------------------------------------------- | ------------------------------------------------------------ |
| [`game/logic`](game/logic/)                     | The games                                                    |
| [`game/cloudflare`](game/cloudflare/)           | Runs them on Cloudflare, at `fuiz.org/api/game`              |
| [`corkboard/logic`](corkboard/logic/)           | Prepares pictures                                            |
| [`corkboard/cloudflare`](corkboard/cloudflare/) | Holds them on Cloudflare, at `fuiz.org/api/images`           |
| [`standalone`](standalone/)                     | Does both as one program, for hosting Fuiz yourself          |

What a quiz is, and what is said to the apps, is in [`shared`](../shared/).

## Running

```bash
cargo run -p fuiz-server
```

[Its README](standalone/README.md) has the settings and what it answers to.

## License

AGPL-3.0-or-later. See [LICENSE](../LICENSE).

Developed by [Beyond Expiry](https://beyondexpiry.org/).
