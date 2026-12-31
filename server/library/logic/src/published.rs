//! Looks whether a quiz is in the library already, or on its way there, before someone publishes it.

use std::collections::HashSet;

use fuiz_protocol::library::{FoundInLibrary, PublishCheck, Quiz};
use serde::Deserialize;
use serde_json::Value;

use crate::{
    Broken, Host, content,
    gitlab::{self, GitLab},
    publish::request_title,
    quiz::quiz,
    search::{Filters, search},
};

/// As many with the same words in the title are compared.
const COMPARED: u32 = 5;

/// A quiz that is about to be published.
#[derive(Deserialize)]
pub(crate) struct Asked {
    title: String,
    slides: Vec<Value>,
    /// The one in the library that it was copied from on that device
    source: Option<String>,
}

/// The quiz in the library that has at least half of its questions, if there is one. Those who
/// publish a copy tend to leave the title as it was.
async fn alike(host: &impl Host, asked: &Asked) -> Result<Option<FoundInLibrary>, Broken> {
    let questions = content::questions(&asked.slides);
    if questions.is_empty() {
        return Ok(None);
    }
    let mut others: Vec<Quiz> = Vec::new();
    if let Some(source) = &asked.source {
        others.extend(quiz(host, source).await?);
    }
    if !asked.title.trim().is_empty() {
        let found = search(host, &asked.title, &Filters::default(), COMPARED, 0).await?;
        others.extend(found.results);
    }
    for quiz in others {
        let Some(published) = host.file(&quiz.id).await? else {
            continue;
        };
        let published = published.whole().await.map_err(Broken::new)?;
        let published: Value = serde_json::from_slice(&published).map_err(Broken::new)?;
        let slides = published["config"]["slides"].as_array();
        let there: HashSet<_> = content::questions(slides.map_or(&[], Vec::as_slice))
            .into_iter()
            .collect();
        let same = questions.iter().filter(|question| there.contains(*question)).count();
        if same * 2 >= questions.len() {
            let all = same == questions.len();
            return Ok(Some(FoundInLibrary { quiz, all }));
        }
    }
    Ok(None)
}

/// Where someone's own merge request for a quiz with this title is, if it is still open.
async fn waiting<H: Host>(gitlab: &GitLab<'_, H>, title: &str) -> Result<Option<String>, gitlab::Error> {
    let plain = |title: &str| title.split_whitespace().collect::<Vec<_>>().join(" ");
    let wanted = plain(&request_title(title));
    let mut open = gitlab.waiting().await?.into_iter();
    Ok(open
        .find(|request| plain(&request.title) == wanted)
        .map(|request| request.url))
}

/// Looks in both places. When it can't in one of them, that is no reason not to publish.
pub(crate) async fn check<H: Host>(gitlab: &GitLab<'_, H>, asked: &Asked) -> PublishCheck {
    let (in_library, waiting) = futures_util::join!(alike(gitlab.host, asked), waiting(gitlab, &asked.title));
    PublishCheck {
        in_library: in_library.unwrap_or_else(|error| {
            log::error!("A quiz couldn't be compared with the library: {error}");
            None
        }),
        waiting: waiting.unwrap_or_else(|error| {
            log::error!("Open merge requests couldn't be looked through: {error}");
            None
        }),
    }
}
