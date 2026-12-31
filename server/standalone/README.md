# Fuiz Server

Runs games, holds their pictures and looks things up in the library: all that Fuiz needs besides the [website](../../website/). [fuiz/self-hosted](https://gitlab.com/fuiz/self-hosted) runs the two together. The Docker image is `registry.gitlab.com/fuiz/fuiz/fuiz-server`.

## Running

```bash
cargo run -p fuiz-server
```

Or in Docker, from the top of the repository:

```bash
docker build -f server/Dockerfile -t fuiz-server .
```

## Settings

They are environment variables:

| Variable                | Default            | Description                                                                   |
| ----------------------- | ------------------ | ----------------------------------------------------------------------------- |
| `FUIZ_HOSTNAME`         | `0.0.0.0`          | Address to bind to                                                            |
| `FUIZ_PORT`             | `8080`             | Port to listen on                                                             |
| `FUIZ_ALLOWED_ORIGINS`  | `[]`               | Websites at other addresses that may use this (JSON array); empty lets all of them |
| `CORKBOARD_STORAGE_DIR` | `./corkboard-data` | Where pictures are stored; `/data` in the Docker image                        |
| `CORKBOARD_CACHE_SIZE`  | `268435456`        | How many bytes of them are also kept in memory                                |
| `LIBRARY_DATABASE`      | `./library-data/fuiz.db` | What is said of each quiz in the library, in SQLite. It is made when there is none |
| `LIBRARY_STORAGE_DIR`   | `./library-data/storage` | Where the questions and pictures of those are                            |
| `OPENVERSE_CLIENT_ID`, `OPENVERSE_CLIENT_SECRET` | | An [account at Openverse](https://api.openverse.org/v1/#tag/auth), to search for free pictures |

The limits in [settings.rs](../../shared/quiz/src/settings.rs) can be changed with `FUIZ_SETTINGS_`, using `__` between levels:

```bash
FUIZ_SETTINGS_FUIZ__MAX_PLAYER_COUNT=500
FUIZ_SETTINGS_QUESTION__MAX_TIME_LIMIT=300
```

The website has its own copy of these in [limits.ts](../../website/src/lib/limits.ts), so keep the two the same.

## Games

These are under `/api/game`.

| Request                               | What it does                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `POST /add`                           | Starts a game from `{ "config", "options" }`, and returns `{ "game_id", "watcher_id" }`           |
| `GET /alive/{game_id}`                | Returns whether that game is going on, as `true` or `false`                                      |
| `GET /watch/{game_id}/{watcher_id}`   | The WebSocket a game is hosted or played over. What is said there is in [`shared/protocol`](../../shared/protocol/) |

## Pictures

These are under `/api/images`. A picture is sent as the `image` field of a multipart form.

| Request           | What it does                                                             |
| ----------------- | ------------------------------------------------------------------------ |
| `POST /upload`    | Keeps a picture for a day, and returns its id                            |
| `GET /get/{id}`   | Returns that picture                                                     |
| `POST /thumbnail` | Returns a small version of a picture as PNG, and keeps nothing           |

JPEG, PNG, GIF, WebP and still AVIF pictures keep their format, and lose all metadata but the color profile and orientation. HEIC, JPEG XL and animated AVIF are refused with `415`, since only Safari displays them. Others become PNG. Pictures over 50 million pixels are refused. Still AVIF pictures can't be made smaller, so those up to 1 MiB are their own thumbnail.

Everything is also at the root, without `/api/game` and `/api/images`, for installations from when these were two servers.

## Library

These are under `/api/library`. The website puts quizzes in the library, in the same database and files.

| Request                    | What it does                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `GET /browse`              | What there is for `?q=`, `lang`, `subject`, `grade` and `community`, or a row for each subject. Without `lang` that is in the language of `locale` |
| `GET /more`                | Another page of that, from `offset`                                                        |
| `GET /ready-made`          | Three good ones in the language of `locale`                                                |
| `GET /quiz/{id}`           | What is said of a quiz                                                                     |
| `GET /quiz/{id}/questions` | The quiz itself                                                                            |
| `GET /image/{id}/{file}`   | A picture in it                                                                            |
| `GET /offers`              | Whether there is a library here, and a search for pictures                                 |

What comes back is in [`shared/protocol`](../../shared/protocol/src/library.rs). `GET /api/pictures?q=` searches for free pictures.
