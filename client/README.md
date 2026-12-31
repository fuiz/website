# Client

What an app needs to follow a live game: what each message from the game server means for the screen, and what to send back. It is one crate, so that every app gets it right in the same way. The website uses it now, and apps for phones and computers can use it later.

A `Player` or a `Host` gets every message just as the server sent it, and returns an update: the screen to show, what to send, and what to remember. It never connects to anything, reads a clock or stores something. That, the words in the reader's language and drawing the screens are up to the app.

```rust
let mut player = Player::new("12345", None);
let update = player.receive(message, now);
if let Some(answer) = update.send {
    socket.send(answer);
}
```

What the messages look like is in [`server/game/protocol`](../server/game/protocol/), which the server uses too. So a change there that this isn't ready for doesn't compile.

## Testing

```bash
cargo test
```

[`tests/games.rs`](tests/games.rs) plays random games on the real engine and checks that whoever followed one from the start sees the same as someone who has just come back. `GAMES=2000 cargo test` plays more of them. After a change to the server's dependencies, `Cargo.lock` here may need `cargo update --workspace`.

## For the website

The website has this as WebAssembly, in `website/src/lib/client/generated`. That isn't in the repository: CI builds it for every deploy, and you build it before you work on the website.

```bash
./build.sh
```

This needs Rust from [rustup](https://rustup.rs/). With `--docker` it needs only Docker. Run it again after a change here or to the protocol, or after pulling one.

It also writes the types in [`src/view.rs`](src/view.rs) down in TypeScript, as `types.ts`. When something there changes, `bun run check` in the website finds every screen that has to follow.
