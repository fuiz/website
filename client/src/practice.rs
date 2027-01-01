//! A quiz gone through alone: no host, no code, no clock and nobody else.

use fastrand::Rng;
use fuiz_protocol::{
    game::{self, Verdict},
    slides::{
        SyncMessage, brainstorm, free_text, info_slide,
        multiple_choice::{self, AnswerChoiceResult, PossiblyHidden},
        order, pin, poll, scale, slider, type_answer,
    },
};
use fuiz_quiz::{SlideConfig, multiple_choice::AnswerChoice, order::symbols};
use serde::Serialize;

use crate::{
    message::Ignored,
    quiz::Quiz,
    slide::{Slide, places},
    view::{Answer, Media, PracticeView, RecapEntry, TextOrMedia},
};

/// What came of something: what to show from now on, or why it came to nothing.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PracticeUpdate {
    /// What to show from now on. There is nothing to send or to remember here.
    pub view: Option<PracticeView>,
    /// Nothing came of it, for this reason.
    pub ignored: Option<Ignored>,
}

/// Someone going through a quiz alone. It says what the server would have in a game, straight to
/// `Slide`, so the questions look as they do there.
#[derive(Debug, Clone)]
pub struct Practice {
    /// Those of the quiz, in its order, where one is nothing if it can't be gone through
    slides: Vec<Option<SlideConfig>>,
    /// Which to go through this time, by their place in the quiz
    run: Vec<usize>,
    /// How far into those
    at: usize,
    /// The one that is up
    up: Option<Slide>,
    /// The questions answered this time, without the one that is up
    recap: Vec<RecapEntry>,
    rng: Rng,
}

impl Practice {
    /// Starts a quiz. Things to put in order are mixed up by `seed`.
    pub fn new(quiz: Quiz, seed: u64) -> Self {
        let mut practice = Self {
            slides: quiz.slides.into_iter().map(|slide| slide.filter(is_finished)).collect(),
            run: Vec::new(),
            at: 0,
            up: None,
            recap: Vec::new(),
            rng: Rng::with_seed(seed),
        };
        practice.start_over();
        practice
    }

    /// Everything there is to draw. Updates say when that changes, so this is for the start, and for
    /// an app that has to draw it all over again.
    pub fn view(&self) -> PracticeView {
        PracticeView {
            slide: self.up.as_ref().map(Slide::view),
            at: self.at as u32,
            of: self.run.len() as u32,
            can_go_on: self.can_go_on(),
            recap: self.recap.clone(),
            missed: self.missed().count() as u32,
        }
    }

    /// Answers the question that is up, and shows how that did. Nothing can be told about an
    /// opinion, so after one the next slide comes right away.
    pub fn answer(&mut self, answer: Answer) -> PracticeUpdate {
        if self.can_go_on() {
            return out_of_place();
        }
        let (Some(config), Some(up)) = (self.config(), &self.up) else {
            return out_of_place();
        };
        let mut open = up.clone();
        if open.give(answer).is_none() {
            return out_of_place();
        }
        if let Some(results) = results(config, &open.now) {
            self.up = Some(Slide::new(results, Some(&open)));
        } else {
            self.up = Some(open);
            self.go_on();
        }
        self.show()
    }

    /// Goes on to the next slide, once this one was read or answered.
    #[allow(clippy::should_implement_trait)] // It is a button.
    pub fn next(&mut self) -> PracticeUpdate {
        if !self.can_go_on() {
            return out_of_place();
        }
        self.go_on();
        self.show()
    }

    /// Goes through the whole quiz again.
    pub fn start_over(&mut self) -> PracticeUpdate {
        let there = |(index, slide): (usize, &Option<SlideConfig>)| slide.as_ref().map(|_| index);
        self.start(self.slides.iter().enumerate().filter_map(there).collect())
    }

    /// Goes through those questions again that weren't quite right.
    pub fn retry_missed(&mut self) -> PracticeUpdate {
        self.start(self.missed().collect())
    }

    fn show(&self) -> PracticeUpdate {
        PracticeUpdate {
            view: Some(self.view()),
            ignored: None,
        }
    }

    fn start(&mut self, run: Vec<usize>) -> PracticeUpdate {
        self.run = run;
        self.at = 0;
        self.recap.clear();
        self.open();
        self.show()
    }

    fn go_on(&mut self) {
        if let Some(entry) = self.entry() {
            self.recap.push(entry);
        }
        self.at += 1;
        self.open();
    }

    /// Puts up the slide it has got to, if there is one left.
    fn open(&mut self) {
        let index = self.run.get(self.at).copied();
        let now = index.and_then(|index| {
            let config = self.slides.get(index)?.as_ref()?;
            Some(opened(config, index, self.slides.len(), &mut self.rng))
        });
        self.up = now.map(|now| Slide::new(now, None));
    }

    fn config(&self) -> Option<&SlideConfig> {
        self.slides.get(self.up.as_ref()?.index() as usize)?.as_ref()
    }

    fn can_go_on(&self) -> bool {
        self.up
            .as_ref()
            .is_some_and(|up| up.has_answer() || matches!(*up.now, SyncMessage::InfoSlide(_)))
    }

    /// The places of the questions that weren't quite right.
    fn missed(&self) -> impl Iterator<Item = usize> {
        self.recap
            .iter()
            .filter(|entry| matches!(entry.verdict, Verdict::Incorrect | Verdict::Partial))
            .map(|entry| entry.index as usize)
    }

    /// The question that is up, for looking back at, once it is answered.
    fn entry(&self) -> Option<RecapEntry> {
        let (up, config) = (self.up.as_ref()?, self.config()?);
        let answer = match (&up.answered, &up.contributed) {
            (Some(answer), _) => in_words(config, answer),
            (None, Some(ideas)) => Some(ideas.join(", ")),
            (None, None) => return None,
        };
        let index = up.index() as usize;
        let is_question = |slide: &&Option<SlideConfig>| !matches!(slide, Some(SlideConfig::InfoSlide(_)));
        let verdict = up.verdict();
        let told = game::RecapEntry {
            index,
            number: self.slides[..=index].iter().filter(is_question).count(),
            question: config.title().to_owned(),
            answer,
            answered_by: None,
            correct_answer: right_in_words(config),
            explanation: config.explanation().map(str::to_owned),
            graded: verdict != Verdict::Recorded,
            verdict,
            points: None,
            choices: match config {
                SlideConfig::MultipleChoice(config) => {
                    Some(config.answers.iter().map(AnswerChoice::to_message).collect())
                }
                _ => None,
            },
            symbols: match &*up.now {
                SyncMessage::Order(order::SyncMessage::AnswersResults { answers, shown, .. }) => {
                    Some(symbols(shown, answers))
                }
                _ => None,
            },
        };
        Some(told.into())
    }
}

fn out_of_place() -> PracticeUpdate {
    PracticeUpdate {
        view: None,
        ignored: Some(Ignored::OutOfPlace),
    }
}

/// Whether a slide can be gone through, which a question that was never finished can't be.
fn is_finished(slide: &SlideConfig) -> bool {
    match slide {
        SlideConfig::MultipleChoice(slide) => slide.answers.iter().any(|answer| answer.correct),
        SlideConfig::TypeAnswer(slide) => !slide.accepted().is_empty(),
        SlideConfig::Order(slide) => slide.answers.len() > 1,
        SlideConfig::Slider(slide) => fuiz_quiz::slider::stops(&slide.range).is_some(),
        SlideConfig::Scale(slide) => slide.min <= slide.max,
        SlideConfig::Poll(slide) => !slide.answers.is_empty(),
        SlideConfig::Pin(slide) => {
            slide.media.is_some() && !slide.correct_area.as_ref().is_some_and(fuiz_quiz::pin::is_degenerate)
        }
        SlideConfig::FreeText(_) | SlideConfig::Brainstorm(_) | SlideConfig::InfoSlide(_) => true,
    }
}

/// In another order than the right one, unless there is only one.
fn mixed_up(items: &[String], rng: &mut Rng) -> Vec<String> {
    let mut mixed = items.to_vec();
    rng.shuffle(&mut mixed);
    if mixed == items {
        mixed.rotate_left(1);
    }
    mixed
}

/// What the server says once a slide can be answered. There is nobody to wait for, so it starts
/// there.
#[allow(clippy::too_many_lines)] // One kind after the other
fn opened(slide: &SlideConfig, index: usize, count: usize, rng: &mut Rng) -> SyncMessage<String> {
    let question = slide.title().to_owned();
    let media = slide.media().map(Media::to_message);
    let (duration, answered_count) = (None, 0);
    match slide {
        SlideConfig::MultipleChoice(slide) => {
            SyncMessage::MultipleChoice(multiple_choice::SyncMessage::AnswersAnnouncement {
                index,
                count,
                question,
                media,
                duration,
                answers: slide
                    .answers
                    .iter()
                    .map(|answer| PossiblyHidden::Visible(answer.content.to_message()))
                    .collect(),
                answered_count,
                answer_mode: slide.answer_mode,
            })
        }
        SlideConfig::TypeAnswer(_) => SyncMessage::TypeAnswer(type_answer::SyncMessage::QuestionAnnouncement {
            index,
            count,
            question,
            media,
            duration,
            accept_answers: true,
            answered_count: None,
        }),
        SlideConfig::Order(slide) => SyncMessage::Order(order::SyncMessage::AnswersAnnouncement {
            index,
            count,
            question,
            axis_labels: slide.axis_labels.to_message(),
            media,
            answers: mixed_up(&slide.answers, rng),
            duration,
            answered_count,
        }),
        SlideConfig::Slider(slide) => SyncMessage::Slider(slider::SyncMessage::AnswersAnnouncement {
            index,
            count,
            question,
            media,
            duration,
            range: slide.range,
            unit: slide.unit.clone(),
            answered_count,
        }),
        SlideConfig::Scale(slide) => SyncMessage::Scale(scale::SyncMessage::AnswersAnnouncement {
            index,
            count,
            question,
            media,
            duration,
            points: slide.points(),
            labels: slide.labels.to_message(),
            style: slide.style,
            answered_count,
        }),
        SlideConfig::Poll(slide) => SyncMessage::Poll(poll::SyncMessage::AnswersAnnouncement {
            index,
            count,
            question,
            media,
            duration,
            answers: slide.answers.iter().map(TextOrMedia::to_message).collect(),
            answered_count,
        }),
        SlideConfig::Pin(slide) => SyncMessage::Pin(pin::SyncMessage::AnswersAnnouncement {
            index,
            count,
            question,
            media,
            duration,
            scored: slide.correct_area.is_some(),
            answered_count,
        }),
        SlideConfig::FreeText(slide) => SyncMessage::FreeText(free_text::SyncMessage::AnswersAnnouncement {
            index,
            count,
            question,
            media,
            duration,
            mode: slide.mode,
            max_entries: slide.max_entries as usize,
            max_entry_length: slide.max_entry_length as usize,
            answered_count,
            own_entries: None,
        }),
        // Only the ideas, as alone there are none of others to vote for.
        SlideConfig::Brainstorm(slide) => SyncMessage::Brainstorm(brainstorm::SyncMessage::IdeasAnnouncement {
            index,
            count,
            question,
            media,
            duration,
            ideas: Vec::new(),
            max_ideas: slide.max_ideas_per_player as usize,
            max_idea_length: slide.max_idea_length as usize,
            own_ideas: None,
            answered_count,
        }),
        SlideConfig::InfoSlide(slide) => SyncMessage::InfoSlide(info_slide::SyncMessage::ContentAnnouncement {
            index,
            count,
            title: question,
            body: slide.body.clone(),
            media,
            duration,
        }),
    }
}

/// What the server says once the answers are in, or nothing if none of them is right. Players
/// aren't told how others did, so that there are none doesn't show.
fn results(slide: &SlideConfig, open: &SyncMessage<String>) -> Option<SyncMessage<String>> {
    let (index, count) = open.place();
    let question = slide.title().to_owned();
    let media = slide.media().map(Media::to_message);
    let explanation = slide.explanation().map(str::to_owned);
    Some(match slide {
        SlideConfig::MultipleChoice(slide) => {
            SyncMessage::MultipleChoice(multiple_choice::SyncMessage::AnswersResults {
                index,
                count,
                question,
                media,
                answers: slide.answers.iter().map(|answer| answer.content.to_message()).collect(),
                results: slide
                    .right()
                    .into_iter()
                    .map(|correct| AnswerChoiceResult { correct, count: 0 })
                    .collect(),
                answer_mode: slide.answer_mode,
                explanation,
            })
        }
        SlideConfig::TypeAnswer(slide) => SyncMessage::TypeAnswer(type_answer::SyncMessage::AnswersResults {
            index,
            count,
            question,
            media,
            answers: slide.accepted(),
            results: Vec::new(),
            case_sensitive: slide.case_sensitive,
            explanation,
        }),
        SlideConfig::Order(slide) => SyncMessage::Order(order::SyncMessage::AnswersResults {
            index,
            count,
            question,
            axis_labels: slide.axis_labels.to_message(),
            media,
            answers: slide.answers.clone(),
            shown: match open {
                SyncMessage::Order(order::SyncMessage::AnswersAnnouncement { answers, .. }) => answers.clone(),
                _ => slide.answers.clone(),
            },
            results: (0, 0),
            explanation,
        }),
        SlideConfig::Slider(slide) => SyncMessage::Slider(slider::SyncMessage::AnswersResults {
            index,
            count,
            question,
            media,
            range: slide.range,
            unit: slide.unit.clone(),
            correct: slide.correct,
            tolerance: slide.tolerance,
            results: slider::Results {
                distribution: Vec::new(),
                average: None,
                correct_count: 0,
                total_count: 0,
            },
            explanation,
        }),
        SlideConfig::Pin(slide) => SyncMessage::Pin(pin::SyncMessage::AnswersResults {
            index,
            count,
            question,
            media,
            correct_area: Some(slide.correct_area.clone()?),
            results: None,
            explanation,
        }),
        SlideConfig::Scale(_)
        | SlideConfig::Poll(_)
        | SlideConfig::FreeText(_)
        | SlideConfig::Brainstorm(_)
        | SlideConfig::InfoSlide(_) => return None,
    })
}

/// An answer as a game's recap has it, or nothing if words don't say it.
fn in_words(slide: &SlideConfig, answer: &Answer) -> Option<String> {
    Some(match (slide, answer) {
        (SlideConfig::MultipleChoice(slide), Answer::Pick(pick)) => slide.describe(&[*pick as usize]),
        (SlideConfig::MultipleChoice(slide), Answer::Picks(picks)) => slide.describe(&places(picks)),
        (SlideConfig::Poll(slide), Answer::Pick(pick)) => slide.describe(*pick as usize),
        (SlideConfig::Order(_), Answer::Texts(items)) => fuiz_quiz::order::describe(items),
        (SlideConfig::Slider(slide), Answer::Number(number)) => slide.describe(*number),
        (_, Answer::Number(number)) => number.to_string(),
        (_, Answer::Text(text)) => text.clone(),
        (_, Answer::Texts(texts)) => texts.join(", "),
        _ => return None,
    })
}

/// The right answer as a game's recap has it.
fn right_in_words(slide: &SlideConfig) -> Option<String> {
    match slide {
        SlideConfig::MultipleChoice(slide) => slide.describe_right(),
        SlideConfig::TypeAnswer(slide) => slide.describe_right(),
        SlideConfig::Order(slide) => Some(fuiz_quiz::order::describe(&slide.answers)),
        SlideConfig::Slider(slide) => Some(slide.describe_right()),
        _ => None,
    }
}
