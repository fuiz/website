# Client

What an app needs to follow a live game: what each message from the game server means for the screen, and what to send back. It is one crate, so that every app gets it right in the same way. The website uses it now, and apps for phones and computers can use it later.

It can also take someone through a quiz alone, without a server.

A `Player` or a `Host` gets every message just as the server sent it, and returns an update: the screen to show, what to send, and what to remember. It never connects to anything, reads a clock or stores something. That, the words in the reader's language and drawing the screens are up to the app.

```rust
let mut player = Player::new("12345", None);
let update = player.receive(message, now);
if let Some(answer) = update.send {
    socket.send(answer);
}
```

A `Practice` gets the quiz instead, and says what to show in the same way.

```rust
let mut practice = Practice::new(&quiz, seed);
practice.answer(answer);
practice.next();
let screen = practice.view();
```

What the messages look like is in [`shared/protocol`](../shared/protocol/), which the server uses too. So a change there that this isn't ready for doesn't compile. What a quiz is made of and which answers are right is in [`shared/quiz`](../shared/quiz/), also for both.

## Testing

```bash
cargo test
```

[`tests/games.rs`](tests/games.rs) plays random games on the real engine and checks that whoever followed one from the start sees the same as someone who has just come back, and that answers count the same on the server, on the player's screen and in practice. `GAMES=2000 cargo test` plays more of them.

## For the website

The website has this as WebAssembly, in `website/src/lib/client/generated`. That isn't in the repository: CI builds it for every deploy, and you build it before you work on the website.

```bash
./build.sh
```

This needs Rust from [rustup](https://rustup.rs/). With `--docker` it needs only Docker. Run it again after a change here, to the protocol or to the quiz, or after pulling one.

It also writes the types in [`src/view.rs`](src/view.rs) and those of a quiz and a game's options, in [`shared/quiz`](../shared/quiz), down in TypeScript, as `types.ts`, and how big a quiz may get as `limits.ts`. When something there changes, `bun run check` in the website finds every screen that has to follow.
