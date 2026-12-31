//! What is in a quiz, however old or new its questions are: they are taken as they come, rather
//! than as what the apps make of them.

use std::collections::BTreeSet;

use serde_json::{Map, Value, json};
use unicode_normalization::UnicodeNormalization;

/// A picture of a quiz: the name of a file next to it, and what it shows.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct Picture {
    pub file: String,
    pub alt: String,
}

fn text(value: Option<&Value>) -> &str {
    value.and_then(Value::as_str).unwrap_or_default()
}

/// The picture in `{"Image": {"Url": {"url": …, "alt": …}}}`
fn picture(media: &Value) -> Option<Picture> {
    let picture = media.get("Image")?.get("Url")?;
    Some(Picture {
        file: picture.get("url")?.as_str()?.to_owned(),
        alt: text(picture.get("alt")).to_owned(),
    })
}

/// A slide is an object with its type as the only key.
fn body(slide: &Value) -> Option<&Map<String, Value>> {
    slide.as_object()?.values().next()?.as_object()
}

fn slides(quiz: &Value) -> impl Iterator<Item = &Value> {
    quiz.get("slides").and_then(Value::as_array).into_iter().flatten()
}

/// What an answer holds. Some kinds of question say more about each answer than that.
fn held(answer: &Value) -> &Value {
    answer.get("content").unwrap_or(answer)
}

/// The picture of each slide that has one, leaving out those among its answers.
pub(crate) fn slide_pictures(quiz: &Value) -> Vec<Picture> {
    let media = slides(quiz).filter_map(|slide| body(slide)?.get("media"));
    media.filter_map(picture).collect()
}

/// The files of all pictures, each once.
pub(crate) fn pictures(quiz: &Value) -> BTreeSet<String> {
    let of_slide = |slide: &Value| -> Vec<Picture> {
        let Some(body) = body(slide) else {
            return Vec::new();
        };
        let answers = body.get("answers").and_then(Value::as_array).into_iter().flatten();
        let answers = answers.filter_map(|answer| held(answer).get("Media"));
        body.get("media")
            .into_iter()
            .chain(answers)
            .filter_map(picture)
            .collect()
    };
    let all = slides(quiz).flat_map(of_slide);
    all.map(|picture| picture.file).collect()
}

/// Has each picture be where `address` says it is. One that is nowhere is left out, and what it
/// shows is said in words where it was an answer.
pub(crate) fn place_pictures(quiz: &mut Value, address: impl Fn(&str) -> Option<String>) {
    let place = |media: &Value| {
        let Picture { file, alt } = picture(media)?;
        Some(json!({"Image": {"Url": {"url": address(&file)?, "alt": alt}}}))
    };
    let slides = quiz.get_mut("slides").and_then(Value::as_array_mut);
    for slide in slides.into_iter().flatten() {
        let body = slide.as_object_mut().and_then(|slide| slide.values_mut().next());
        let Some(body) = body.and_then(Value::as_object_mut) else {
            continue;
        };
        if let Some(media) = body.remove("media")
            && let Some(placed) = place(&media)
        {
            body.insert("media".to_owned(), placed);
        }
        let answers = body.get_mut("answers").and_then(Value::as_array_mut);
        for answer in answers.into_iter().flatten() {
            let held = if answer.get("content").is_some() {
                &mut answer["content"]
            } else {
                answer
            };
            if let Some(media) = held.get("Media") {
                let in_words = || json!({"Text": picture(media).unwrap_or_default().alt});
                *held = place(media).map_or_else(in_words, |media| json!({ "Media": media }));
            }
        }
    }
}

/// Collects what people read in a question, leaving out pictures and settings.
fn texts<'a>(value: &'a Value, into: &mut Vec<&'a str>) {
    match value {
        Value::String(text) => into.push(text),
        Value::Array(items) => items.iter().for_each(|item| texts(item, into)),
        Value::Object(fields) => {
            for (name, value) in fields {
                match name.as_str() {
                    "title" | "body" | "Text" | "text" if value.is_string() => texts(value, into),
                    "answers" | "content" => texts(value, into),
                    _ => {}
                }
            }
        }
        _ => {}
    }
}

/// What each question asks, with its answers. That is the same for two that ask the same with the
/// same answers in any order.
pub(crate) fn questions(slides: &[Value]) -> Vec<String> {
    let questions = slides.iter().map(|slide| {
        let mut found = Vec::new();
        for body in slide.as_object().into_iter().flat_map(Map::values) {
            texts(body, &mut found);
        }
        let plain = found.into_iter().map(|text| {
            let text = text.nfkc().collect::<String>().to_lowercase();
            text.split_whitespace().collect::<Vec<_>>().join(" ")
        });
        let mut plain: Vec<_> = plain.filter(|text| !text.is_empty()).collect();
        plain.sort();
        plain.join("\n")
    });
    questions.filter(|question| !question.is_empty()).collect()
}

/// What each slide asks, in the words of its author.
pub(crate) fn titles(quiz: &Value) -> Vec<&str> {
    let titles = slides(quiz).filter_map(|slide| body(slide)?.get("title")?.as_str());
    titles.filter(|title| !title.is_empty()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn media(url: &str) -> Value {
        json!({"Image": {"Url": {"url": url, "alt": format!("about {url}")}}})
    }

    fn quiz() -> Value {
        json!({"title": "Space", "slides": [
            {"MultipleChoice": {
                "title": "Largest  planet?",
                "answer_mode": "SingleAnswer",
                "media": media("a.webp"),
                "answers": [
                    {"content": {"Media": media("b.webp")}, "correct": true},
                    {"content": {"Text": "Mars"}, "correct": false},
                    {"content": {"Media": media("gone.webp")}, "correct": false},
                ],
            }},
            {"Order": {"title": "By size", "media": media("gone.webp"), "answers": [{"Media": media("a.webp")}, "Mars"]}},
            {"TypeAnswer": {"title": "Capital of France?", "answers": ["Paris", "paris"]}},
        ]})
    }

    #[test]
    fn pictures_are_found_wherever_they_are() {
        let found: Vec<_> = pictures(&quiz()).into_iter().collect();
        assert_eq!(found, ["a.webp", "b.webp", "gone.webp"]);
        let of_slides: Vec<_> = slide_pictures(&quiz())
            .into_iter()
            .map(|picture| picture.file)
            .collect();
        assert_eq!(of_slides, ["a.webp", "gone.webp"]);
    }

    #[test]
    fn a_picture_that_is_gone_leaves_its_words() {
        let mut quiz = quiz();
        place_pictures(&mut quiz, |file| (file != "gone.webp").then(|| format!("/{file}")));
        let at = |path: &str| quiz.pointer(path).cloned();
        let placed = |file| json!({"Image": {"Url": {"url": format!("/{file}"), "alt": format!("about {file}")}}});
        assert_eq!(at("/slides/0/MultipleChoice/media"), Some(placed("a.webp")));
        let answers = "/slides/0/MultipleChoice/answers";
        assert_eq!(at(&format!("{answers}/0/content/Media")), Some(placed("b.webp")));
        assert_eq!(at(&format!("{answers}/0/correct")), Some(json!(true)));
        assert_eq!(
            at(&format!("{answers}/2/content")),
            Some(json!({"Text": "about gone.webp"}))
        );
        assert_eq!(at("/slides/1/Order/media"), None);
        assert_eq!(at("/slides/1/Order/answers/0/Media"), Some(placed("a.webp")));
        assert_eq!(at("/slides/1/Order/answers/1"), Some(json!("Mars")));
    }

    #[test]
    fn the_same_question_is_found_with_its_answers_moved() {
        let question = |title: &str, answers: [&str; 2]| {
            let answers = answers.map(|text| json!({"content": {"Text": text}, "correct": true}));
            questions(&[json!({"MultipleChoice": {"title": title, "answer_mode": "SingleAnswer", "answers": answers}})])
        };
        let one = question("Largest planet?", ["Jupiter", "Mars"]);
        assert_eq!(one, ["jupiter\nlargest planet?\nmars"]);
        assert_eq!(one, question("largest  planet?", ["Mars", "Jupiter "]));
        assert_ne!(one, question("Largest planet?", ["Jupiter", "Venus"]));
        assert_eq!(questions(&[json!({"Info": {"title": " "}})]), [""; 0]);
    }

    #[test]
    fn titles_are_what_the_slides_ask() {
        assert_eq!(titles(&quiz()), ["Largest  planet?", "By size", "Capital of France?"]);
    }
}
