//! The slide a game is on, from its announcement to its results.

use fuiz_protocol::{
    IncomingPlayerMessage, Media,
    game::{self, Verdict},
    slides::{
        Question, SyncMessage, UpdateMessage, brainstorm, free_text, info_slide,
        multiple_choice::{self, PossiblyHidden},
        order, pin, poll, scale, slider, type_answer,
    },
};

use crate::view::{Answer, Asked, ChoiceResult, Coming, Outcome, PinPoint, RecapChoice, RecapEntry, SlideView, Task};

/// The slide that is up.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Slide {
    /// All the server has said about it, as it would to someone who has just connected.
    pub now: Box<SyncMessage<String>>,
    /// The part of it that was up before this one, if that was seen. The server doesn't repeat
    /// everything: with the results, it won't say how many answered.
    pub before: Option<Box<SyncMessage<String>>>,
    /// This player's own answer, which the server doesn't repeat.
    pub answered: Option<Answer>,
    /// The ideas this player put into a brainstorm, before the votes.
    pub contributed: Option<Vec<String>>,
}

impl Slide {
    /// What is up after hearing all about a slide, with what was up before.
    pub(crate) fn new(now: SyncMessage<String>, up: Option<&Self>) -> Self {
        // The same slide a moment ago.
        let up = up.filter(|up| up.now.kind() == now.kind() && up.index() == now.place().0 as u32);
        let own = up.filter(|_| now.is_open() || now.has_results());
        Self {
            before: up.and_then(|up| {
                if up.now.position() == now.position() {
                    up.before.clone()
                } else {
                    Some(up.now.clone())
                }
            }),
            answered: own.and_then(|up| up.answered.clone()),
            contributed: own.and_then(|up| up.contributed.clone()),
            now: Box::new(now),
        }
    }

    /// What is up after something new, or nothing if that is about a slide that isn't up.
    pub(crate) fn after(up: Option<&Self>, update: UpdateMessage<String>) -> Option<Self> {
        let now = SyncMessage::after(up.map(|up| *up.now.clone()), update)?;
        Some(Self::new(now, up))
    }

    /// Its place in the quiz, and how many slides that has.
    pub(crate) fn place(&self) -> (u32, u32) {
        let (index, count) = self.now.place();
        (index as u32, count as u32)
    }

    /// Its place in the quiz.
    pub(crate) fn index(&self) -> u32 {
        self.place().0
    }

    /// How long this part of it takes, in milliseconds, unless that is up to the host.
    pub(crate) fn lasts(&self) -> Option<u64> {
        self.now
            .duration()
            .map(|duration| u64::try_from(duration.as_millis()).unwrap_or(u64::MAX))
    }

    fn takes_ideas(&self) -> bool {
        use brainstorm::SyncMessage::IdeasAnnouncement;
        matches!(*self.now, SyncMessage::Brainstorm(IdeasAnnouncement { .. }))
    }

    /// Whether this player has given what is asked for now.
    pub(crate) fn has_answer(&self) -> bool {
        if self.takes_ideas() {
            self.contributed.is_some()
        } else {
            self.answered.is_some()
        }
    }

    /// Has this player give an answer. Returns what the server wants to hear, if the answer is of
    /// the right sort.
    pub(crate) fn give(&mut self, answer: Answer) -> Option<IncomingPlayerMessage> {
        use Answer::{Number, Pick, Picks, Point, Text, Texts};
        use IncomingPlayerMessage as Message;

        let mut answer = answer;
        if let (SyncMessage::MultipleChoice(_), Picks(picks)) = (&*self.now, &mut answer) {
            // The same choice twice would count twice.
            let mut once = Vec::with_capacity(picks.len());
            picks.retain(|pick| {
                !once.contains(pick) && {
                    once.push(*pick);
                    true
                }
            });
        }
        let message = match (&*self.now, answer.clone()) {
            (SyncMessage::MultipleChoice(_) | SyncMessage::Poll(_), Pick(pick)) => Message::IndexAnswer(pick as usize),
            (SyncMessage::MultipleChoice(_), Picks(picks)) => Message::IndexArrayAnswer(places(&picks)),
            (SyncMessage::Brainstorm(_), Picks(votes)) if !self.takes_ideas() => {
                Message::IndexArrayAnswer(places(&votes))
            }
            (SyncMessage::Brainstorm(_), Texts(ideas)) if self.takes_ideas() => Message::StringArrayAnswer(ideas),
            (SyncMessage::Order(_) | SyncMessage::FreeText(_), Texts(texts)) => Message::StringArrayAnswer(texts),
            (SyncMessage::TypeAnswer(_), Text(text)) => Message::StringAnswer(text),
            (SyncMessage::Slider(_) | SyncMessage::Scale(_), Number(number)) => Message::NumberAnswer(number),
            (SyncMessage::Pin(_), Point(PinPoint { x, y })) => Message::PointAnswer { x, y },
            _ => return None,
        };
        match answer {
            Texts(ideas) if self.takes_ideas() => self.contributed = Some(ideas),
            answer => self.answered = Some(answer),
        }
        Some(message)
    }

    /// Whether the results show that nobody gave this player's answer, not even them: it came in
    /// after the time was up. The server doesn't say so, and only some slides give it away.
    pub(crate) fn came_late(&self) -> bool {
        use Answer::{Number, Pick, Picks, Texts};

        let Some(answer) = &self.answered else { return false };
        match (&*self.now, answer) {
            (SyncMessage::MultipleChoice(multiple_choice::SyncMessage::AnswersResults { results, .. }), answer) => {
                let nobody = |pick: &u32| results.get(*pick as usize).is_some_and(|result| result.count == 0);
                match answer {
                    Pick(pick) => nobody(pick),
                    Picks(picks) => picks.iter().any(nobody),
                    _ => false,
                }
            }
            (SyncMessage::Poll(poll::SyncMessage::AnswersResults { results, .. }), Pick(pick)) => {
                results.counts.get(*pick as usize) == Some(&0)
            }
            (SyncMessage::Scale(scale::SyncMessage::AnswersResults { points, results, .. }), Number(given)) => {
                #[allow(clippy::cast_precision_loss, clippy::float_cmp)]
                let at = points.iter().position(|point| *point as f64 == *given);
                at.is_some_and(|at| results.counts.get(at) == Some(&0))
            }
            (SyncMessage::Slider(slider::SyncMessage::AnswersResults { range, results, .. }), Number(given)) => {
                // The server puts what it gets on the nearest step.
                !results
                    .distribution
                    .iter()
                    .any(|bar| (bar.value - given).abs() <= range.step * 0.51)
            }
            (SyncMessage::Order(order::SyncMessage::AnswersResults { answers, results, .. }), Texts(given)) => {
                let (right, wrong) = *results;
                (if answers == given { right } else { wrong }) == 0
            }
            (SyncMessage::Brainstorm(brainstorm::SyncMessage::AnswersResults { results, .. }), Picks(votes)) => {
                self.voted_for(votes).any(|idea| {
                    let mut same = results.ideas.iter().filter(|result| result.text == *idea).peekable();
                    same.peek().is_some() && same.all(|result| result.votes == 0)
                })
            }
            _ => false,
        }
    }

    /// How this player's answer did, once the results are up.
    pub(crate) fn verdict(&self) -> Verdict {
        use Answer::{Number, Pick, Picks, Point, Text, Texts};

        let right = |right: bool| fuiz_quiz::verdict(if right { 1.0 } else { 0.0 });
        let Some(answer) = &self.answered else {
            // Whoever had ideas took part, even without a vote.
            return match self.contributed {
                Some(_) => Verdict::Recorded,
                None => Verdict::Unanswered,
            };
        };
        match (&*self.now, answer) {
            (
                SyncMessage::MultipleChoice(multiple_choice::SyncMessage::AnswersResults {
                    results, answer_mode, ..
                }),
                Pick(_) | Picks(_),
            ) => {
                let picks = self.picks().unwrap_or_default();
                let choices: Vec<bool> = results.iter().map(|result| result.correct).collect();
                fuiz_quiz::verdict(fuiz_quiz::multiple_choice::credit(
                    &places(&picks),
                    &choices,
                    *answer_mode,
                ))
            }
            (
                SyncMessage::TypeAnswer(type_answer::SyncMessage::AnswersResults {
                    answers,
                    case_sensitive,
                    ..
                }),
                Text(typed),
            ) => right(fuiz_quiz::type_answer::is_right(typed, answers, *case_sensitive)),
            (SyncMessage::Order(order::SyncMessage::AnswersResults { answers, .. }), Texts(given)) => {
                right(answers == given)
            }
            (
                SyncMessage::Slider(slider::SyncMessage::AnswersResults {
                    range,
                    correct,
                    tolerance,
                    ..
                }),
                Number(given),
            ) => right(fuiz_quiz::slider::is_right(*given, *correct, *tolerance, range)),
            (
                SyncMessage::Pin(pin::SyncMessage::AnswersResults {
                    correct_area: Some(area),
                    ..
                }),
                Point(given),
            ) => right(fuiz_quiz::pin::is_right(*given, area)),
            _ => Verdict::Recorded,
        }
    }

    /// The ideas behind some votes, as far as it is known what could be voted for.
    fn voted_for<'a>(&'a self, votes: &'a [u32]) -> impl Iterator<Item = &'a String> {
        let ideas: &[String] = match self.before.as_deref() {
            Some(SyncMessage::Brainstorm(brainstorm::SyncMessage::VotingAnnouncement { ideas, .. })) => ideas,
            _ => &[],
        };
        votes.iter().filter_map(|vote| ideas.get(*vote as usize))
    }
}

/// What there is to draw of each kind of slide.
impl Slide {
    /// The slide as it is drawn.
    pub(crate) fn view(&self) -> SlideView {
        match &*self.now {
            SyncMessage::MultipleChoice(now) => self.multiple_choice(now),
            SyncMessage::TypeAnswer(now) => self.type_answer(now),
            SyncMessage::Order(now) => self.order(now),
            SyncMessage::Slider(now) => self.slider(now),
            SyncMessage::Scale(now) => self.scale(now),
            SyncMessage::Poll(now) => self.poll(now),
            SyncMessage::Pin(now) => self.pin(now),
            SyncMessage::FreeText(now) => self.free_text(now),
            SyncMessage::Brainstorm(now) => self.brainstorm(now),
            SyncMessage::InfoSlide(now) => info_slide(now),
        }
    }

    fn multiple_choice(&self, now: &multiple_choice::SyncMessage<String>) -> SlideView {
        use multiple_choice::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement {
                points_awarded,
                answer_mode,
                ..
            } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::MultipleChoice {
                    answer_mode: *answer_mode,
                },
            },
            Now::QuestionAnnouncement(question) => asked_alone(question),
            Now::AnswersAnnouncement {
                question,
                media,
                answered_count,
                answers,
                answer_mode,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::MultipleChoice {
                    choices: answers
                        .iter()
                        .map(|choice| match choice {
                            PossiblyHidden::Visible(choice) => Some(choice.clone().into()),
                            PossiblyHidden::Hidden => None,
                        })
                        .collect(),
                    answer_mode: *answer_mode,
                    given: self.picks(),
                },
            },
            Now::AnswersResults {
                question,
                media,
                answers,
                results,
                answer_mode,
                explanation,
                ..
            } => {
                // The server doesn't repeat this one.
                let count = match self.before.as_deref() {
                    Some(SyncMessage::MultipleChoice(Now::AnswersAnnouncement { answered_count, .. })) => {
                        Some(*answered_count as u32)
                    }
                    _ => None,
                };
                SlideView::Results {
                    asked: asked(question, media.as_ref()),
                    verdict: self.verdict(),
                    outcome: Outcome::MultipleChoice {
                        choices: answers
                            .iter()
                            .zip(results)
                            .map(|(content, result)| ChoiceResult {
                                content: content.clone().into(),
                                correct: result.correct,
                                count: result.count as u32,
                            })
                            .collect(),
                        answer_mode: *answer_mode,
                        answered_count: count,
                        given: self.picks(),
                    },
                    explanation: explanation.clone(),
                }
            }
        }
    }

    fn type_answer(&self, now: &type_answer::SyncMessage<String>) -> SlideView {
        use type_answer::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement { points_awarded, .. } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::TypeAnswer,
            },
            Now::QuestionAnnouncement {
                question,
                media,
                accept_answers: false,
                ..
            } => SlideView::Asked {
                question: question.clone(),
                media: media.clone().map(Into::into),
            },
            Now::QuestionAnnouncement {
                question,
                media,
                accept_answers: true,
                answered_count,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: answered_count.unwrap_or_default() as u32,
                task: Task::TypeAnswer { given: self.text() },
            },
            Now::AnswersResults {
                question,
                media,
                answers,
                results,
                case_sensitive,
                explanation,
                ..
            } => SlideView::Results {
                asked: asked(question, media.as_ref()),
                verdict: self.verdict(),
                outcome: Outcome::TypeAnswer {
                    answers: answers.clone(),
                    case_sensitive: *case_sensitive,
                    results: results.iter().cloned().map(Into::into).collect(),
                    given: self.text(),
                },
                explanation: explanation.clone(),
            },
        }
    }

    fn order(&self, now: &order::SyncMessage<String>) -> SlideView {
        use order::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement { points_awarded, .. } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::Order,
            },
            Now::QuestionAnnouncement(question) => asked_alone(question),
            Now::AnswersAnnouncement {
                question,
                media,
                answered_count,
                answers,
                axis_labels,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::Order {
                    items: answers.clone(),
                    axis_labels: axis_labels.clone().into(),
                    given: self.texts(),
                },
            },
            Now::AnswersResults {
                question,
                media,
                answers,
                shown,
                axis_labels,
                results,
                explanation,
                ..
            } => SlideView::Results {
                asked: asked(question, media.as_ref()),
                verdict: self.verdict(),
                outcome: Outcome::Order {
                    items: answers.clone(),
                    shown: shown.clone(),
                    axis_labels: axis_labels.clone().into(),
                    right_count: results.0 as u32,
                    wrong_count: results.1 as u32,
                    given: self.texts(),
                },
                explanation: explanation.clone(),
            },
        }
    }

    fn slider(&self, now: &slider::SyncMessage<String>) -> SlideView {
        use slider::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement { points_awarded, .. } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::Slider,
            },
            Now::QuestionAnnouncement(question) => asked_alone(question),
            Now::AnswersAnnouncement {
                question,
                media,
                answered_count,
                range,
                unit,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::Slider {
                    range: *range,
                    unit: unit.clone(),
                    given: self.number(),
                },
            },
            Now::AnswersResults {
                question,
                media,
                range,
                unit,
                correct,
                tolerance,
                results,
                explanation,
                ..
            } => SlideView::Results {
                asked: asked(question, media.as_ref()),
                verdict: self.verdict(),
                outcome: Outcome::Slider {
                    range: *range,
                    unit: unit.clone(),
                    correct: *correct,
                    tolerance: *tolerance,
                    results: results.clone().into(),
                    given: self.number(),
                },
                explanation: explanation.clone(),
            },
        }
    }

    fn scale(&self, now: &scale::SyncMessage<String>) -> SlideView {
        use scale::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement {
                points_awarded, style, ..
            } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::Scale { style: *style },
            },
            Now::QuestionAnnouncement(question) => asked_alone(question),
            Now::AnswersAnnouncement {
                question,
                media,
                answered_count,
                points,
                labels,
                style,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::Scale {
                    points: points.clone(),
                    labels: labels.clone().into(),
                    style: *style,
                    given: self.number(),
                },
            },
            Now::AnswersResults {
                question,
                media,
                points,
                labels,
                style,
                results,
                ..
            } => SlideView::Results {
                asked: asked(question, media.as_ref()),
                verdict: self.verdict(),
                outcome: Outcome::Scale {
                    points: points.clone(),
                    labels: labels.clone().into(),
                    style: *style,
                    results: results.clone().into(),
                    given: self.number(),
                },
                explanation: None,
            },
        }
    }

    fn poll(&self, now: &poll::SyncMessage<String>) -> SlideView {
        use poll::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement { points_awarded, .. } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::Poll,
            },
            Now::QuestionAnnouncement(question) => asked_alone(question),
            Now::AnswersAnnouncement {
                question,
                media,
                answered_count,
                answers,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::Poll {
                    choices: answers.iter().cloned().map(Into::into).collect(),
                    given: self.pick(),
                },
            },
            Now::AnswersResults {
                question,
                media,
                answers,
                results,
                ..
            } => SlideView::Results {
                asked: asked(question, media.as_ref()),
                verdict: self.verdict(),
                outcome: Outcome::Poll {
                    choices: answers.iter().cloned().map(Into::into).collect(),
                    results: results.clone().into(),
                    given: self.pick(),
                },
                explanation: None,
            },
        }
    }

    fn pin(&self, now: &pin::SyncMessage<String>) -> SlideView {
        use pin::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement {
                points_awarded, scored, ..
            } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::Pin { scored: *scored },
            },
            Now::QuestionAnnouncement(question) => asked_alone(question),
            Now::AnswersAnnouncement {
                question,
                media,
                answered_count,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::Pin { given: self.point() },
            },
            Now::AnswersResults {
                question,
                media,
                correct_area,
                results,
                explanation,
                ..
            } => SlideView::Results {
                asked: asked(question, media.as_ref()),
                verdict: self.verdict(),
                outcome: Outcome::Pin {
                    correct_area: correct_area.clone(),
                    results: results.clone().map(Into::into),
                    given: self.point(),
                },
                explanation: explanation.clone(),
            },
        }
    }

    fn free_text(&self, now: &free_text::SyncMessage<String>) -> SlideView {
        use free_text::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement {
                points_awarded, mode, ..
            } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::FreeText { mode: *mode },
            },
            Now::QuestionAnnouncement(question) => asked_alone(question),
            Now::AnswersAnnouncement {
                question,
                media,
                answered_count,
                mode,
                max_entries,
                max_entry_length,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::FreeText {
                    mode: *mode,
                    max_entries: *max_entries as u32,
                    max_entry_length: *max_entry_length as u32,
                    given: self.texts(),
                },
            },
            Now::AnswersResults {
                question,
                media,
                mode,
                results,
                ..
            } => SlideView::Results {
                asked: asked(question, media.as_ref()),
                verdict: self.verdict(),
                outcome: Outcome::FreeText {
                    mode: *mode,
                    results: results.clone().map(Into::into),
                    given: self.texts(),
                },
                explanation: None,
            },
        }
    }

    fn brainstorm(&self, now: &brainstorm::SyncMessage<String>) -> SlideView {
        use brainstorm::SyncMessage as Now;
        match now {
            Now::SlideAnnouncement { points_awarded, .. } => SlideView::Announced {
                points_awarded: *points_awarded,
                coming: Coming::Brainstorm,
            },
            Now::QuestionAnnouncement(question) => asked_alone(question),
            Now::IdeasAnnouncement {
                question,
                media,
                answered_count,
                ideas,
                max_ideas,
                max_idea_length,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::Ideas {
                    ideas: ideas.clone(),
                    max_ideas: *max_ideas as u32,
                    max_idea_length: *max_idea_length as u32,
                    given: self.contributed.clone(),
                },
            },
            Now::VotingAnnouncement {
                question,
                media,
                answered_count,
                ideas,
                max_votes,
                ..
            } => SlideView::Open {
                asked: asked(question, media.as_ref()),
                answered_count: *answered_count as u32,
                task: Task::Votes {
                    ideas: ideas.clone(),
                    max_votes: *max_votes as u32,
                    given: self.picks(),
                },
            },
            Now::AnswersResults {
                question,
                media,
                results,
                ..
            } => SlideView::Results {
                asked: asked(question, media.as_ref()),
                verdict: self.verdict(),
                outcome: Outcome::Brainstorm {
                    results: results.clone().into(),
                    ideas: self.contributed.clone(),
                    votes: self.picks().map(|votes| self.voted_for(&votes).cloned().collect()),
                },
                explanation: None,
            },
        }
    }

    fn picks(&self) -> Option<Vec<u32>> {
        match self.answered.as_ref()? {
            Answer::Pick(pick) => Some(vec![*pick]),
            Answer::Picks(picks) => Some(picks.clone()),
            _ => None,
        }
    }

    fn pick(&self) -> Option<u32> {
        match self.answered {
            Some(Answer::Pick(pick)) => Some(pick),
            _ => None,
        }
    }

    fn number(&self) -> Option<f64> {
        match self.answered {
            Some(Answer::Number(number)) => Some(number),
            _ => None,
        }
    }

    fn texts(&self) -> Option<Vec<String>> {
        match &self.answered {
            Some(Answer::Texts(texts)) => Some(texts.clone()),
            _ => None,
        }
    }

    fn text(&self) -> Option<String> {
        match &self.answered {
            Some(Answer::Text(text)) => Some(text.clone()),
            _ => None,
        }
    }

    fn point(&self) -> Option<PinPoint> {
        match self.answered {
            Some(Answer::Point(point)) => Some(point),
            _ => None,
        }
    }
}

fn info_slide(now: &info_slide::SyncMessage<String>) -> SlideView {
    let info_slide::SyncMessage::ContentAnnouncement { title, body, media, .. } = now;
    SlideView::Info {
        title: title.clone(),
        body: body.clone(),
        media: media.clone().map(Into::into),
    }
}

fn asked(question: &str, media: Option<&Media<String>>) -> Asked {
    Asked {
        question: question.into(),
        media: media.cloned().map(Into::into),
    }
}

/// A question that can't be answered yet.
fn asked_alone(from: &Question<String>) -> SlideView {
    SlideView::Asked {
        question: from.question.clone(),
        media: from.media.clone().map(Into::into),
    }
}

/// Places in a list as Rust has them.
pub(crate) fn places(picks: &[u32]) -> Vec<usize> {
    picks.iter().map(|pick| *pick as usize).collect()
}

impl RecapEntry {
    /// An entry with what its slide looked like, if the results of that are still up.
    pub(crate) fn with(told: game::RecapEntry<String>, up: Option<&Slide>) -> Self {
        let mut entry = Self::from(told);
        match up.filter(|up| up.index() == entry.index).map(|up| &*up.now) {
            Some(SyncMessage::MultipleChoice(multiple_choice::SyncMessage::AnswersResults {
                answers,
                results,
                ..
            })) => {
                let choices = answers.iter().zip(results).map(|(content, result)| RecapChoice {
                    content: content.clone().into(),
                    correct: result.correct,
                });
                entry.choices = Some(choices.collect());
            }
            Some(SyncMessage::Order(order::SyncMessage::AnswersResults { answers, shown, .. })) => {
                entry.symbols = Some(symbols(shown, answers));
            }
            _ => {}
        }
        entry
    }
}

/// The symbol each item, now in the right order, had while players were sorting them: its place
/// back then. Someone looking for "the green one" finds it under the same symbol.
fn symbols(shown: &[String], right: &[String]) -> Vec<u32> {
    let mut left: Vec<Option<&String>> = shown.iter().map(Some).collect();
    let found: Option<Vec<u32>> = right
        .iter()
        .map(|item| {
            let at = left.iter().position(|other| *other == Some(item))?;
            left[at] = None;
            Some(at as u32)
        })
        .collect();
    found.unwrap_or_else(|| (0..right.len() as u32).collect())
}
