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
use fuiz_quiz::SlideConfig;
use serde::Deserialize;
use serde_json::Value;

use crate::{
    slide::Slide,
    view::{Answer, PracticeView, RecapEntry},
};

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
    pub fn new(quiz: &Value, seed: u64) -> Self {
        let slides = quiz["slides"].as_array().map_or(&[][..], Vec::as_slice);
        let read = |slide: &Value| SlideConfig::deserialize(slide).ok().filter(is_finished);
        let mut practice = Self {
            slides: slides.iter().map(read).collect(),
            run: Vec::new(),
            at: 0,
            up: None,
            recap: Vec::new(),
            rng: Rng::with_seed(seed),
        };
        practice.start_over();
        practice
    }

    /// Everything there is to draw.
    pub fn view(&self) -> PracticeView {
        PracticeView {
            slide: self.up.as_ref().map(Slide::view),
            at: self.at,
            of: self.run.len(),
            can_go_on: self.can_go_on(),
            recap: self.recap.clone(),
            missed: self.missed().count(),
        }
    }

    /// Answers the question that is up, and shows how that did. Nothing can be told about an
    /// opinion, so after one the next slide comes right away.
    pub fn answer(&mut self, answer: Answer) {
        if self.can_go_on() {
            return;
        }
        let (Some(config), Some(up)) = (self.config(), &self.up) else {
            return;
        };
        let mut open = up.clone();
        if open.give(answer).is_none() {
            return;
        }
        let results = results(config, &open.now);
        let is_opinion = results.is_none();
        self.up = Some(results.map_or_else(|| open.clone(), |results| Slide::new(results, Some(&open))));
        if is_opinion {
            self.go_on();
        }
    }

    /// Goes on to the next slide, once this one was read or answered.
    pub fn next(&mut self) {
        if self.can_go_on() {
            self.go_on();
        }
    }

    /// Goes through the whole quiz again.
    pub fn start_over(&mut self) {
        let there = |(index, slide): (usize, &Option<SlideConfig>)| slide.as_ref().map(|_| index);
        self.start(self.slides.iter().enumerate().filter_map(there).collect());
    }

    /// Goes through those questions again that weren't quite right.
    pub fn retry_missed(&mut self) {
        self.start(self.missed().collect());
    }

    fn start(&mut self, run: Vec<usize>) {
        self.run = run;
        self.at = 0;
        self.recap.clear();
        self.show();
    }

    fn go_on(&mut self) {
        if let Some(entry) = self.entry() {
            self.recap.push(entry);
        }
        self.at += 1;
        self.show();
    }

    fn show(&mut self) {
        let index = self.run.get(self.at).copied();
        let now = index.and_then(|index| {
            let config = self.slides.get(index)?.as_ref()?;
            Some(opened(config, index, self.slides.len(), &mut self.rng))
        });
        self.up = now.map(|now| Slide::new(now, None));
    }

    fn config(&self) -> Option<&SlideConfig> {
        self.slides.get(self.up.as_ref()?.index())?.as_ref()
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
            .filter(|entry| matches!(entry.told.verdict, Verdict::Incorrect | Verdict::Partial))
            .map(|entry| entry.told.index)
    }

    /// The question that is up, for looking back at, once it is answered.
    fn entry(&self) -> Option<RecapEntry> {
        let (up, config) = (self.up.as_ref()?, self.config()?);
        let answer = match (&up.answered, &up.contributed) {
            (Some(answer), _) => in_words(config, answer),
            (None, Some(ideas)) => Some(ideas.join(", ")),
            (None, None) => return None,
        };
        let index = up.index();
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
        };
        Some(RecapEntry::with(told, Some(up)))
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
    let media = slide.media().cloned();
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
                    .map(|answer| PossiblyHidden::Visible(answer.content.clone()))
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
            axis_labels: slide.axis_labels.clone(),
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
            labels: slide.labels.clone(),
            style: slide.style,
            answered_count,
        }),
        SlideConfig::Poll(slide) => SyncMessage::Poll(poll::SyncMessage::AnswersAnnouncement {
            index,
            count,
            question,
            media,
            duration,
            answers: slide.answers.clone(),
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
            max_entries: slide.max_entries,
            max_entry_length: slide.max_entry_length,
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
            max_ideas: slide.max_ideas_per_player,
            max_idea_length: slide.max_idea_length,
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
    let media = slide.media().cloned();
    let explanation = slide.explanation().map(str::to_owned);
    Some(match slide {
        SlideConfig::MultipleChoice(slide) => {
            SyncMessage::MultipleChoice(multiple_choice::SyncMessage::AnswersResults {
                index,
                count,
                question,
                media,
                answers: slide.answers.iter().map(|answer| answer.content.clone()).collect(),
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
            axis_labels: slide.axis_labels.clone(),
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
        (SlideConfig::MultipleChoice(slide), Answer::Pick(pick)) => slide.describe(&[*pick]),
        (SlideConfig::MultipleChoice(slide), Answer::Picks(picks)) => slide.describe(picks),
        (SlideConfig::Poll(slide), Answer::Pick(pick)) => slide.describe(*pick),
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
