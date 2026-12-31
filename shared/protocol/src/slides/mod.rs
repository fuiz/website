//! About the slides, a module for each kind.
//!
//! To add a kind, write its module after the others, and add it to the list at the end of this one.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_with::DurationMilliSeconds;

use crate::content::{Media, known_media};

/// A question before it can be answered.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Question<S> {
    /// The slide's place in the quiz, counted from 0
    pub index: usize,
    /// How many slides that has
    pub count: usize,
    /// What is asked
    pub question: S,
    /// The picture that comes with it
    #[serde(deserialize_with = "known_media")]
    pub media: Option<Media<S>>,
    /// How long until it can be answered, or `None` when that is up to the host
    #[serde(default, with = "serde_with::As::<Option<DurationMilliSeconds<u64>>>")]
    pub duration: Option<Duration>,
}

/// What a question is about, which only comes once to those who stay.
struct Asked<S> {
    index: usize,
    count: usize,
    question: S,
    media: Option<Media<S>>,
}

/// What most kinds have in common: they show what is coming, then the question, then its answers
/// and then how everyone did.
macro_rules! usual_phases {
    () => {
        impl<S> SyncMessage<S> {
            /// The part the slide is at.
            pub fn phase(&self) -> Phase {
                match self {
                    Self::SlideAnnouncement { .. } => Phase::Unstarted,
                    Self::QuestionAnnouncement { .. } => Phase::Question,
                    Self::AnswersAnnouncement { .. } => Phase::Answers,
                    Self::AnswersResults { .. } => Phase::AnswersResults,
                }
            }

            /// The slide's place in the quiz, and how many slides that has.
            pub(super) fn place(&self) -> (usize, usize) {
                let (Self::SlideAnnouncement { index, count, .. }
                | Self::QuestionAnnouncement(Question { index, count, .. })
                | Self::AnswersAnnouncement { index, count, .. }
                | Self::AnswersResults { index, count, .. }) = self;
                (*index, *count)
            }

            /// How long this part takes, unless that is up to the host.
            pub(super) fn duration(&self) -> Option<Duration> {
                match self {
                    Self::SlideAnnouncement { duration, .. }
                    | Self::QuestionAnnouncement(Question { duration, .. })
                    | Self::AnswersAnnouncement { duration, .. } => *duration,
                    Self::AnswersResults { .. } => None,
                }
            }

            /// Whether players are asked for something now.
            pub(super) fn is_open(&self) -> bool {
                matches!(self, Self::AnswersAnnouncement { .. })
            }

            /// Whether its results are up.
            pub(super) fn has_results(&self) -> bool {
                matches!(self, Self::AnswersResults { .. })
            }

            fn asked(self) -> Option<Asked<S>> {
                let (Self::QuestionAnnouncement(Question {
                    index,
                    count,
                    question,
                    media,
                    ..
                })
                | Self::AnswersAnnouncement {
                    index,
                    count,
                    question,
                    media,
                    ..
                }
                | Self::AnswersResults {
                    index,
                    count,
                    question,
                    media,
                    ..
                }) = self
                else {
                    return None;
                };
                Some(Asked {
                    index,
                    count,
                    question,
                    media,
                })
            }

            /// With as many answers, if any can be given now.
            fn with_answers(mut self, answers: usize) -> Self {
                if let Self::AnswersAnnouncement { answered_count, .. } = &mut self {
                    *answered_count = answers;
                }
                self
            }
        }
    };
}

// After the macro, for them to know it.
pub mod brainstorm;
pub mod free_text;
pub mod info_slide;
pub mod multiple_choice;
pub mod order;
pub mod pin;
pub mod poll;
pub mod scale;
pub mod slider;
pub mod type_answer;

/// Everything that is the same for each kind of slide.
macro_rules! kinds {
    ($($(#[$doc:meta])* $kind:ident: $module:ident,)*) => {
        /// The kinds of slides.
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
        pub enum Kind {
            $($(#[$doc])* $kind,)*
        }

        /// Everything there is to the slide that is up.
        #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
        pub enum SyncMessage<S> {
            $($(#[$doc])* $kind($module::SyncMessage<S>),)*
        }

        /// Something new about the slide that is up.
        #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
        pub enum UpdateMessage<S> {
            $($(#[$doc])* $kind($module::UpdateMessage<S>),)*
        }

        /// Which part of which slide is up.
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
        #[cfg_attr(feature = "ts", derive(ts_rs::TS))]
        pub enum SlidePosition {
            $(
                $(#[$doc])*
                $kind {
                    /// The slide's place in the quiz.
                    index: usize,
                    /// The part it is at.
                    #[cfg_attr(feature = "ts", ts(type = "string"))]
                    phase: $module::Phase,
                },
            )*
        }

        impl<S: Clone> SyncMessage<S> {
            /// What kind of slide it is.
            pub fn kind(&self) -> Kind {
                match self {
                    $(Self::$kind(_) => Kind::$kind,)*
                }
            }

            /// Which part of which slide this is.
            pub fn position(&self) -> SlidePosition {
                match self {
                    $(Self::$kind(slide) => SlidePosition::$kind {
                        index: slide.place().0,
                        phase: slide.phase(),
                    },)*
                }
            }

            /// The slide's place in the quiz, and how many slides that has.
            pub fn place(&self) -> (usize, usize) {
                match self {
                    $(Self::$kind(slide) => slide.place(),)*
                }
            }

            /// How long this part takes, unless that is up to the host.
            pub fn duration(&self) -> Option<Duration> {
                match self {
                    $(Self::$kind(slide) => slide.duration(),)*
                }
            }

            /// Whether players are asked for something now.
            pub fn is_open(&self) -> bool {
                match self {
                    $(Self::$kind(slide) => slide.is_open(),)*
                }
            }

            /// Whether its results are up.
            pub fn has_results(&self) -> bool {
                match self {
                    $(Self::$kind(slide) => slide.has_results(),)*
                }
            }

            /// What is up after an update to `before`: just what someone who connects then is
            /// sent. `None` if the update is about a slide that wasn't up.
            pub fn after(before: Option<Self>, update: UpdateMessage<S>) -> Option<Self> {
                Some(match update {
                    $(UpdateMessage::$kind(update) => {
                        let before = match before {
                            Some(Self::$kind(before)) => Some(before),
                            _ => None,
                        };
                        Self::$kind($module::SyncMessage::after(before, update)?)
                    })*
                })
            }
        }

        $(
            impl<S> From<$module::SyncMessage<S>> for SyncMessage<S> {
                fn from(message: $module::SyncMessage<S>) -> Self {
                    Self::$kind(message)
                }
            }

            impl<S, Q, O> From<$module::SyncMessage<S>> for crate::SyncMessage<S, Q, O> {
                fn from(message: $module::SyncMessage<S>) -> Self {
                    Self::Slide(message.into())
                }
            }

            impl<S, Q, O> From<$module::UpdateMessage<S>> for crate::UpdateMessage<S, Q, O> {
                fn from(message: $module::UpdateMessage<S>) -> Self {
                    Self::Slide(UpdateMessage::$kind(message))
                }
            }
        )*
    };
}

kinds! {
    /// Some choices, of which one or more are right.
    MultipleChoice: multiple_choice,
    /// An answer that is typed.
    TypeAnswer: type_answer,
    /// Things to put in order.
    Order: order,
    /// A number on a line.
    Slider: slider,
    /// How much something applies.
    Scale: scale,
    /// Some choices, none of them wrong.
    Poll: poll,
    /// A spot on a picture.
    Pin: pin,
    /// Words of the players' own.
    FreeText: free_text,
    /// Ideas, and then votes for them.
    Brainstorm: brainstorm,
    /// Something to read.
    InfoSlide: info_slide,
}
