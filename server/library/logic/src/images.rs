//! Where the pictures of quizzes in the library are: each in a file of its own, so that pages stay
//! small and browsers keep them.

/// Ids are UUIDs, so none has a slash or `..` in it.
pub(crate) fn is_id(id: &str) -> bool {
    !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
}

/// Pictures are called `<hash>.<ending>`.
pub(crate) fn is_file(name: &str) -> bool {
    let is_name = |text: &str| {
        let mut bytes = text.bytes();
        !text.is_empty() && bytes.all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
    };
    name.split_once('.').is_some_and(|(name, ending)| {
        is_name(name) && !ending.is_empty() && ending.bytes().all(|b| b.is_ascii_alphanumeric())
    })
}

/// Under which name a picture of a quiz is stored. Nothing for what can't be one.
pub(crate) fn key(id: &str, file: &str) -> Option<String> {
    (is_id(id) && is_file(file)).then(|| format!("{}{file}", keys_of(id)))
}

/// How the names of all pictures of a quiz start.
pub(crate) fn keys_of(id: &str) -> String {
    format!("library/{id}/")
}

/// Where a browser finds it. The version is another one whenever the quiz changes, so that what is
/// at this address never does.
pub(crate) fn address(id: &str, file: &str, version: Option<&str>) -> String {
    let version = version.map(|version| form_urlencoded::byte_serialize(version.as_bytes()).collect::<String>());
    let version = version.map_or_default(|version| format!("?v={version}"));
    format!("/api/library/image/{id}/{file}{version}")
}

/// The kind of a file that isn't a picture.
pub(crate) const UNKNOWN: &str = "application/octet-stream";

/// What kind of picture a file is, by its ending.
pub(crate) fn content_type(file: &str) -> &'static str {
    match file.rsplit('.').next().unwrap_or_default() {
        "apng" => "image/apng",
        "avif" => "image/avif",
        "gif" => "image/gif",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "webp" => "image/webp",
        _ => UNKNOWN,
    }
}

/// How long a browser may keep a picture, given what came after the `?` of its address.
pub(crate) fn cache_control(query: &str) -> &'static str {
    if form_urlencoded::parse(query.as_bytes()).any(|(name, _)| name == "v") {
        "public, max-age=31536000, immutable"
    } else {
        "public, max-age=3600"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_leads_nowhere_else() {
        assert_eq!(key("a-1", "0f_-.webp").as_deref(), Some("library/a-1/0f_-.webp"));
        for (id, file) in [
            ("..", "a.png"),
            ("", "a.png"),
            ("a/b", "a.png"),
            ("a", "../b.png"),
            ("a", "a.b.png"),
            ("a", ".png"),
            ("a", "png"),
            ("a", "a."),
        ] {
            assert_eq!(key(id, file), None, "{id} {file}");
        }
    }

    #[test]
    fn a_picture_with_a_version_is_kept() {
        assert_eq!(address("a", "b.png", Some("1 2")), "/api/library/image/a/b.png?v=1+2");
        assert_eq!(address("a", "b.png", None), "/api/library/image/a/b.png");
        assert!(cache_control("v=1").contains("immutable"));
        assert_eq!(cache_control(""), "public, max-age=3600");
    }
}
