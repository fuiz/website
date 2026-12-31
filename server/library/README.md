# Library

What has been published for everyone, and how it gets there. The search for free pictures and share links are here too.

The quizzes are in [a repository on GitLab](https://gitlab.com/fuiz/library), each in a folder of its own with a `config.toml` and its pictures. The library is a copy of that, made for looking things up.

1. Someone logs in to GitLab on the publish page and sends their quiz. The server opens a merge request with it, in their name.
2. Somebody looks at it and merges it.
3. GitLab tells the server, which takes the quiz over.

An update goes the same way, and a quiz whose folder is gone leaves the library.

## Publishing

This needs a repository on GitLab, and these settings:

| Setting                                      | What it is                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------- |
| `GIT_REPO_OWNER`, `GIT_REPO_NAME`, `GIT_DEFAULT_BRANCH` | Which repository, `fuiz`, `library` and `main` unless set         |
| `GITLAB_CLIENT_ID`, `GITLAB_CLIENT_SECRET`   | An [application on GitLab](https://gitlab.com/-/user_settings/applications) with the scope `api`, which people log in with |
| `GITLAB_REDIRECT_URI`                        | `https://<your domain>/api/git/callback`, which that application has to be told as well |
| `GIT_WEBHOOK_SECRET`                         | Any long random text, such as from `openssl rand -hex 32`                    |
| `GIT_BOT_TOKEN`                              | An [access token](https://gitlab.com/-/user_settings/personal_access_tokens) with the scope `read_api`. A public repository can be read without, but GitLab allows that only a few times an hour |

Then add a webhook to the repository, under Settings > Webhooks: for push events, to `https://<your domain>/api/library/git-webhook`, with `GIT_WEBHOOK_SECRET` as its secret token.

To make up for a push that got lost, go through all of the repository again. Only what changed is taken over, unless `?force=true` is added:

```bash
curl -X POST -H "Authorization: Bearer $GIT_WEBHOOK_SECRET" https://<your domain>/api/library/manual-sync
```

fuiz.org does that every night. To start with a library that is already large, [import it](../standalone/README.md#library) instead.
