//! GitLab tells of everything that is pushed to the repository, in a
//! [webhook](https://docs.gitlab.com/user/project/integrations/webhook_events/#push-events).

use serde::Deserialize;

use crate::{
    Host, Task,
    gitlab::GitLab,
    sync::{Error, PushedCommit, everything, pushed},
};

/// GitLab stops comparing around so many files.
const COMPARED: usize = 1000;

#[derive(Debug, Deserialize)]
pub(crate) struct Push {
    #[serde(rename = "ref")]
    branch: String,
    /// The commit there was, or zeros for a new branch
    before: String,
    /// The commit there is now
    after: String,
    total_commits_count: usize,
    /// No more than the last 20
    commits: Vec<PushedCommit>,
}

/// What to do about it. Only what is in the branch that people see matters.
pub(crate) async fn tasks<H: Host>(gitlab: &GitLab<'_, H>, push: &Push) -> Result<Vec<Task>, Error> {
    if push.branch != format!("refs/heads/{}", gitlab.repository.branch) {
        return Ok(Vec::new());
    }
    let is_new = push.before.bytes().all(|byte| byte == b'0');
    let files = if is_new || push.total_commits_count <= push.commits.len() {
        push.commits.iter().flat_map(PushedCommit::paths).cloned().collect()
    } else {
        gitlab.changed(&push.before, &push.after).await?
    };
    if files.len() >= COMPARED {
        return Ok(vec![everything(gitlab, false).await?]);
    }
    Ok(pushed(&files, &push.after, &push.commits))
}
