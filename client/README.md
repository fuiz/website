# Client

What an app needs to follow a live game: what each message from the game server means for the screen, and what to send back. It is one crate, so that every app gets it right in the same way. The website uses it now, and apps for phones and computers can use it later.

It can also take someone through a quiz alone, without a server.

## How an app uses it

A `Player`, a `Host` and a `Practice` are used in the same way: call something, and do what the update it returns says. Every part of an update is there only if it has changed, so one function in the app can take all of them, whatever they came of.

```rust
fn apply(&mut self, update: PlayerUpdate) {
    if let Some(view) = update.view {
        self.draw(view); // show
    }
    if let Some(id) = update.remember {
        self.store.set("id", id); // remember
    }
    if let Some(message) = update.send {
        self.socket.send(message); // send
    }
    for what in update.tell {
        self.tell(what); // and tell the connection
    }
    // …and so on for the player's name, the recap, and what else there is
}
```

A `Player` and a `Host` get every message just as the server sent it, and everything that is done on the screen. They never connect to anything, read a clock or store something. That, the words in the reader's language and drawing the screens are up to the app.

```rust
let mut player = Player::new("12345", None);
self.apply(player.receive(message, now));
self.apply(player.answer(Answer::Pick(2), now));

let mut host = Host::new();
self.apply(host.receive(message));
self.apply(host.next());
```

A `Practice` gets the quiz instead. Its updates only say what to show, as there is no server.

```rust
let mut practice = Practice::new(read_quiz(file)?, seed);
self.draw(practice.view());
self.apply(practice.answer(answer));
self.apply(practice.next());
```

A `Connection` says when to connect, how long to wait for the server, and when to try again or give up. It is told what happened and when, which is in part what the updates above say to `tell` it, and returns what to do. It is the same for players and hosts.

```rust
let mut connection = Connection::new(Role::Player, Past::New, luck, now);
let todo = connection.tell(Happened::Closed { code: 1006 }, now);
for step in todo.steps {
    // Open a connection, close it, show that it is being brought back…
}
// And tell it Happened::Wake in todo.wake_in milliseconds
```

### When something is wrong

Nothing here stops a game. Where nothing came of a call, the update says why in `ignored`, and all goes on as it was:

- `NotUnderstood`: the server said something that this version doesn't know, as a newer one may. An app can write that down, or suggest an update.
- `OutOfPlace`: it doesn't go with what is on screen, like an answer that came too late.

`read_quiz` returns an error for what is no quiz. A slide that only a newer version knows is no error: it is `None` in `Quiz::slides`, and the others keep their places.

### In other languages

What goes in and comes out is plain: structs, enums, lists and numbers of a known size, with no generics and no pairs without names. So tools like [UniFFI](https://mozilla.github.io/uniffi-rs/) can make the same types for Kotlin or Swift. The messages themselves stay text to the app.

## What it builds on

What the messages look like is in [`shared/protocol`](../shared/protocol/), which the server uses too. So a change there that this isn't ready for doesn't compile. What a quiz is made of and which answers are right is in [`shared/quiz`](../shared/quiz/), also for both.

## Testing

```bash
cargo test
```

[`tests/connection.rs`](tests/connection.rs) puts a connection through everything that can go wrong with it, on a clock of its own. [`tests/games.rs`](tests/games.rs) plays random games on the real engine and checks that whoever followed one from the start sees the same as someone who has just come back, and that answers count the same on the server, on the player's screen and in practice. `GAMES=2000 cargo test` plays more of them.

## For the website

The website has this as WebAssembly, in `website/src/lib/client/generated`. That isn't in the repository: CI builds it for every deploy, and you build it before you work on the website.

```bash
./build.sh
```

This needs Rust from [rustup](https://rustup.rs/). With `--docker` it needs only Docker. Run it again after a change here, to the protocol or to the quiz, or after pulling one.

It also writes the types in [`src/view.rs`](src/view.rs), [`src/told.rs`](src/told.rs) and [`src/connection.rs`](src/connection.rs), and those of a quiz and a game's options, in [`shared/quiz`](../shared/quiz), down in TypeScript, as `types.ts`, and how big a quiz may get as `limits.ts`. When something there changes, `bun run check` in the website finds every screen that has to follow.
