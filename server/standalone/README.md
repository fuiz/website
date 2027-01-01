# Fuiz Server

Runs games, holds their pictures, looks things up in the library and backs up to people's own clouds: all that Fuiz needs besides the [website](../../website/). [fuiz/self-hosted](https://gitlab.com/fuiz/self-hosted) runs the two together. The Docker image is `registry.gitlab.com/fuiz/fuiz/fuiz-server`.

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
| `GITLAB_…`, `GIT_…`     |                    | What [publishing](../library/README.md#publishing) needs                       |
| `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `AI_MODEL` | | A model to find keywords for what is published, at anything that works like OpenAI. `AI_MODEL` is `gpt-4o-mini` unless set |
| `OPENVERSE_CLIENT_ID`, `OPENVERSE_CLIENT_SECRET` | | An [account at Openverse](https://api.openverse.org/v1/#tag/auth), to search for free pictures |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_GOOGLE_REDIRECT_URI` | | What Google knows this by, for [backups](#backup) |
| `AUTH_ONEDRIVE_ID`, `AUTH_ONEDRIVE_SECRET`, `AUTH_ONEDRIVE_REDIRECT_URI` | | The same for Microsoft |

The limits in [settings.rs](../../shared/quiz/src/settings.rs) can be changed with `FUIZ_SETTINGS_`, using `__` between levels:

```bash
FUIZ_SETTINGS_FUIZ__MAX_PLAYER_COUNT=500
FUIZ_SETTINGS_QUESTION__MAX_TIME_LIMIT=300
```

The website is built with the ones written in settings.rs, and doesn't hear of a change made this way. To have its editor follow, change them there and run [client/build.sh](../../client/build.sh) before building it.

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

These are under `/api/library`. [How quizzes get there](../library/README.md) is told apart. All of a repository can be imported at once, from a copy of it on this computer:

```bash
git clone https://gitlab.com/fuiz/library
cargo run --release -p fuiz-server import-library library
```

| Request                    | What it does                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `GET /browse`              | What there is for `?q=`, `lang`, `subject`, `grade` and `community`, or a row for each subject. Without `lang` that is in the language of `locale` |
| `GET /more`                | Another page of that, from `offset`                                                        |
| `GET /ready-made`          | Three good ones in the language of `locale`                                                |
| `GET /quiz/{id}`           | What is said of a quiz                                                                     |
| `GET /quiz/{id}/questions` | The quiz itself                                                                            |
| `GET /image/{id}/{file}`   | A picture in it                                                                            |
| `GET /offers`              | Whether there is a library here, a search for pictures, and a way to publish               |
| `POST /publish-check`      | Whether something like a quiz is there already, before it is published                      |
| `POST /publish`            | Sends a quiz to the repository, and tells how far that is, a line at a time                 |
| `POST /git-webhook`, `/manual-sync` | Takes over what changed in the repository                                          |

What comes back is in [`shared/protocol`](../../shared/protocol/src/library.rs). `GET /api/pictures?q=` searches for free pictures.

People log in to publish at `/api/git/login` and come back to the page in `return`. `GET /api/git/account` says who they are. Nothing of that is kept here either: the login is in a cookie.

`POST /api/share` keeps a quiz for 30 days and returns an id, and `GET /api/share/{id}` returns the quiz.

## Backup

People can keep a copy of their quizzes and reports in their own Google Drive or OneDrive. Each is offered once its three variables above are set.

For Google Drive, make an OAuth client for a web application in the [Google Cloud console](https://console.cloud.google.com/auth/clients), in a project with the Drive API. `AUTH_GOOGLE_REDIRECT_URI` is `https://<your domain>/api/gdrive/callback`, and Google has to be told the same.

For OneDrive, register an app in [Microsoft Entra](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade) for accounts of any organisation and personal ones, with a client secret and the delegated permission `Files.ReadWrite.AppFolder`. `AUTH_ONEDRIVE_REDIRECT_URI` is `https://<your domain>/api/onedrive/callback`, which goes there as a redirect URI for the web.

These are under `/api/gdrive` and under `/api/onedrive`. Nothing is kept here: the login is in a cookie.

| Request                                | What it does                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------- |
| `GET /status`                          | Whether there are backups here, and whether they are logged in                   |
| `GET /login`, `/callback`, `/logout`   | Go to log in and come back to the page in `return`                               |
| `GET /fuiz`, `/reports`                | Which quizzes or reports there are, and which version of each                    |
| `GET`, `POST`, `PUT`, `DELETE /fuiz/{id}` or `/reports/{id}` | One of them. With `replaces`, only if it is still that version |
| `HEAD`, `GET`, `POST /images/{hash}`   | A picture in them                                                                |
