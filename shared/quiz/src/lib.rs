//! A quiz: what it is made of, how big it may get, and what counts as right.
//!
//! The game server plays one, and an app can go through one alone. What is right is decided by the
//! functions in here for both, so an answer is never right in one and wrong in the other. A game's
//! results come without the quiz, so those functions take what is in them: the accepted answers,
//! say, rather than a [`SlideConfig`].

use std::time::Duration;

use garde::Validate;
use serde::{Deserialize, Serialize};

pub mod brainstorm;
pub mod free_text;
pub mod info_slide;
pub mod multiple_choice;
pub mod options;
pub mod order;
pub mod pin;
pub mod poll;
pub mod scale;
pub mod settings;
pub mod slider;
pub mod text;
pub mod type_answer;

use fuiz_protocol::Image;
pub use fuiz_protocol::game::Verdict;
use settings::Settings;

/// Something to look at.
pub type Media = fuiz_protocol::Media<String>;

/// Something to pick.
pub type TextOrMedia = fuiz_protocol::TextOrMedia<String>;

/// A whole quiz.
#[derive(Debug, Clone, Serialize, Deserialize, Default, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[garde(context(Settings as ctx))]
pub struct Fuiz {
    /// What it is called (currently unused in gameplay)
    #[garde(length(chars, max = ctx.fuiz.max_title_length))]
    pub title: String,

    /// Its questions, and whatever is between them
    #[garde(length(max = ctx.fuiz.max_slides_count), dive)]
    pub slides: Vec<SlideConfig>,
}

impl Fuiz {
    /// How many slides there are.
    pub fn len(&self) -> usize {
        self.slides.len()
    }

    /// Whether there are none.
    pub fn is_empty(&self) -> bool {
        self.slides.is_empty()
    }
}

/// One question, or something between them.
#[derive(Debug, Serialize, Deserialize, Clone, Validate)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[garde(context(Settings as ctx))]
pub enum SlideConfig {
    /// A multiple choice question with predefined answer options
    MultipleChoice(#[garde(dive)] multiple_choice::SlideConfig),
    /// A type answer question where players enter free text
    TypeAnswer(#[garde(dive)] type_answer::SlideConfig),
    /// An order question where players arrange items in sequence
    Order(#[garde(dive)] order::SlideConfig),
    /// A slider question where players estimate a value on a numeric range
    Slider(#[garde(dive)] slider::SlideConfig),
    /// A scale question where players rate on an agreement or NPS scale
    Scale(#[garde(dive)] scale::SlideConfig),
    /// A poll where players vote between options with no right answer
    Poll(#[garde(dive)] poll::SlideConfig),
    /// A pin question where players drop a marker on an image
    Pin(#[garde(dive)] pin::SlideConfig),
    /// A free-text question collecting a word cloud or open-ended responses
    FreeText(#[garde(dive)] free_text::SlideConfig),
    /// A brainstorm where players contribute ideas and then vote on them
    Brainstorm(#[garde(dive)] brainstorm::SlideConfig),
    /// An info slide that presents content without asking anything
    InfoSlide(#[garde(dive)] info_slide::SlideConfig),
}

/// Gives the same part of whatever kind of slide it is.
macro_rules! of_any {
    ($slide:expr, $inner:ident => $part:expr) => {
        match $slide {
            SlideConfig::MultipleChoice($inner) => $part,
            SlideConfig::TypeAnswer($inner) => $part,
            SlideConfig::Order($inner) => $part,
            SlideConfig::Slider($inner) => $part,
            SlideConfig::Scale($inner) => $part,
            SlideConfig::Poll($inner) => $part,
            SlideConfig::Pin($inner) => $part,
            SlideConfig::FreeText($inner) => $part,
            SlideConfig::Brainstorm($inner) => $part,
            SlideConfig::InfoSlide($inner) => $part,
        }
    };
}

impl SlideConfig {
    /// What it asks, or is called.
    pub fn title(&self) -> &str {
        of_any!(self, slide => &slide.title)
    }

    /// The picture that comes with it.
    pub fn media(&self) -> Option<&Media> {
        of_any!(self, slide => slide.media.as_ref())
    }

    /// Why the right answer is right, if there is one and that was written down.
    pub fn explanation(&self) -> Option<&str> {
        match self {
            Self::MultipleChoice(slide) => slide.explanation.as_deref(),
            Self::TypeAnswer(slide) => slide.explanation.as_deref(),
            Self::Order(slide) => slide.explanation.as_deref(),
            Self::Slider(slide) => slide.explanation.as_deref(),
            Self::Pin(slide) => slide.explanation.as_deref(),
            Self::Scale(_) | Self::Poll(_) | Self::FreeText(_) | Self::Brainstorm(_) | Self::InfoSlide(_) => None,
        }
    }
}

/// How an answer that earns this much of the points fared.
pub fn verdict(credit: f64) -> Verdict {
    if credit >= 1.0 {
        Verdict::Correct
    } else if credit > 0.0 {
        Verdict::Partial
    } else {
        Verdict::Incorrect
    }
}

/// A choice in words: what it says, or what describes its picture. Where nothing does, it goes by
/// its place.
fn in_words(choice: Option<&TextOrMedia>, index: usize) -> String {
    match choice {
        Some(TextOrMedia::Text(text)) => text.clone(),
        Some(TextOrMedia::Media(media)) if !media.alt().trim().is_empty() => media.alt().clone(),
        Some(TextOrMedia::Media(_)) | None => format!("#{}", index + 1),
    }
}

/// Default duration of the slide-announcement intro when the config omits the
/// field. `Some` means auto-advance after this long; an explicit `null` in the
/// config maps to `None` (host-paced). Used as the `serde(default)` for each
/// slide type's `introduce_slide`, so it must return the field type
/// (`Option<Duration>`) even though it's always `Some`.
#[allow(clippy::unnecessary_wraps)]
fn default_introduce_slide() -> Option<Duration> {
    Some(Duration::from_secs(2))
}

/// Everyone in a game has to be able to see its pictures, so they have to be on the server for
/// them.
#[allow(clippy::ref_option)] // What garde gives
fn uploaded(media: &Option<Media>, limits: &Settings) -> garde::Result {
    media.as_ref().map_or(Ok(()), |media| valid_media(media, limits))
}

fn valid_media(Media::Image(image): &Media, limits: &Settings) -> garde::Result {
    let limits = &limits.corkboard;
    match image {
        Image::Corkboard { id, .. } if id.len() != limits.id_length => {
            Err(garde::Error::new("no picture is called that"))
        }
        Image::Corkboard { alt, .. } if alt.len() > limits.max_alt_length => {
            Err(garde::Error::new("the description of a picture is too long"))
        }
        Image::Corkboard { .. } => Ok(()),
        Image::Url { .. } | Image::Base64 { .. } => Err(garde::Error::new("a picture wasn't uploaded")),
    }
}

fn valid_content(content: &TextOrMedia, limits: &Settings) -> garde::Result {
    match content {
        TextOrMedia::Media(media) => valid_media(media, limits),
        TextOrMedia::Text(text) if text.chars().count() > limits.answer_text.max_length => {
            Err(garde::Error::new("an answer is too long"))
        }
        TextOrMedia::Text(_) => Ok(()),
    }
}

fn valid_label(label: Option<&String>, most: usize) -> garde::Result {
    if label.is_some_and(|label| label.chars().count() > most) {
        return Err(garde::Error::new("a label is too long"));
    }
    Ok(())
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests {
    use super::*;

    fn picture(id: &str, alt: &str) -> TextOrMedia {
        TextOrMedia::Media(Media::Image(Image::Corkboard {
            id: id.to_owned(),
            alt: alt.to_owned(),
        }))
    }

    #[test]
    fn choices_have_to_fit() {
        let limits = Settings::default();
        let fits = |choice: &TextOrMedia| valid_content(choice, &limits).is_ok();
        let most = limits.answer_text.max_length;
        assert!(fits(&TextOrMedia::Text("é".repeat(most))));
        assert!(!fits(&TextOrMedia::Text("é".repeat(most + 1))));
        assert!(fits(&picture("0123456789abcdef", "A cat")));
        assert!(!fits(&picture("0123", "A cat")));
        assert!(!fits(&picture("0123456789abcdef", &"x".repeat(201))));
    }

    #[test]
    fn a_game_takes_only_pictures_that_were_uploaded() {
        let elsewhere = Media::Image(Image::Url {
            url: "https://example.com/cat.png".to_owned(),
            alt: String::new(),
        });
        assert!(uploaded(&Some(elsewhere), &Settings::default()).is_err());
        assert!(uploaded(&None, &Settings::default()).is_ok());
    }

    #[test]
    fn a_picture_goes_by_its_description_or_its_place() {
        assert_eq!(in_words(Some(&picture("", "A cat")), 1), "A cat");
        assert_eq!(in_words(Some(&picture("", " ")), 1), "#2");
        assert_eq!(in_words(None, 2), "#3");
    }
}
