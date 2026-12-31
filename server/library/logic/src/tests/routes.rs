use serde_json::json;

use super::*;
use crate::testing::Entry;

#[tokio::test]
async fn a_quiz_is_found_with_its_questions_and_its_picture() {
    let (library, _gitlab) = library().await;
    library.host.add(&Entry {
        title: "Volcanoes",
        cover: Some("a.webp"),
        ..Entry::new("one")
    });
    let files = [("one", r#"{"config":{}}"#), ("library/one/a.webp", "picture")];
    let files = files.map(|(name, text)| (name.to_owned(), Bytes::from_static(text.as_bytes())));
    library.host.files.borrow_mut().extend(files);

    let listing = json(get(&library, "/api/library/browse?q=volcano").await).await;
    let image = "/api/library/image/one/a.webp";
    assert_eq!(listing["results"][0]["thumbnail"], image);
    let quiz = json(get(&library, "/api/library/quiz/one").await).await;
    assert_eq!(quiz, listing["results"][0]);
    let more = json(get(&library, "/api/library/more?q=volcano").await).await;
    assert_eq!(more["results"][0], quiz);

    let questions = get(&library, "/api/library/quiz/one/questions").await;
    assert_eq!(questions.headers()["content-type"], "application/json");
    assert_eq!(body(questions).await, r#"{"config":{}}"#);

    let picture = get(&library, &format!("{image}?v=1")).await;
    assert_eq!(picture.headers()["content-type"], "image/webp");
    assert!(
        picture.headers()["cache-control"]
            .to_str()
            .unwrap()
            .contains("immutable")
    );
    assert_eq!(body(picture).await, "picture");
    let moved = get(&library, "/api/library/thumbnail/one").await;
    assert_eq!(
        (moved.status().as_u16(), &moved.headers()["location"]),
        (301, &image.parse().unwrap())
    );

    let offers = json(get(&library, "/api/library/offers").await).await;
    assert_eq!(offers, json!({"library": true, "pictures": false, "publishing": true}));

    for path in [
        "/api/library",
        "/api/library/quiz/two",
        "/api/library/quiz/two/questions",
        "/api/library/quiz/..%2Fone/questions",
        "/api/library/image/one/b.webp",
        "/api/library/thumbnail/two",
        "/api/library/publish",
        "/api/pictures?q=sun",
        "/api/share/one",
    ] {
        assert_eq!(get(&library, path).await.status(), 404, "{path}");
    }
}

#[tokio::test]
async fn a_quiz_is_shared_with_whoever_has_the_link() {
    let (library, _gitlab) = library().await;
    let share = async |quiz: String| ask(&library, "POST", "/api/share", ("", ""), quiz).await;
    let quiz = r#"{"title":"Mine","slides":[{"Info":{}}]}"#;
    let shared = share(quiz.to_owned()).await;
    let id = json(shared).await.as_str().unwrap().to_owned();
    assert_eq!(library.host.notes.borrow()[&id].1, 30 * 24 * 60 * 60);
    assert_eq!(body(get(&library, &format!("/api/share/{id}")).await).await, quiz);
    let upper = id.to_uppercase();
    assert_eq!(body(get(&library, &format!("/api/share/{upper}")).await).await, quiz);

    for other in ["", "[]", r#"{"title":"Mine"}"#, r#"{"title":1,"slides":[]}"#] {
        assert_eq!(share(other.to_owned()).await.status(), 400, "{other}");
    }
    assert_eq!(share(" ".repeat((25 << 20) + 1)).await.status(), 413);

    // Something else is kept in the same place
    let token = ("openverse-token".to_owned(), ("secret".to_owned(), 60));
    library.host.notes.borrow_mut().extend([token]);
    assert_eq!(get(&library, "/api/share/openverse-token").await.status(), 404);
}
