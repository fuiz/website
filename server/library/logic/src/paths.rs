//! Where quizzes are in the library's repository. Each is in a directory named by its id, with its
//! `config.toml` and its pictures. Those are in others of any depth that group them:
//!
//! ```text
//! community/{id}/config.toml            published on the website
//! generated/{source}/{id}/config.toml   made from open data
//! ```

use uuid::Uuid;

/// Where quizzes go that are published on the website.
pub(crate) const COMMUNITY: &str = "community";

/// The file a quiz is in.
pub(crate) const CONFIG: &str = "config.toml";

/// Whether a directory with this name is a quiz.
pub(crate) fn is_quiz(name: &str) -> bool {
    // There are other ways to write one, which aren't used
    name.len() == 36 && Uuid::try_parse(name).is_ok()
}

/// The id of the quiz in this directory, or just its name if it has none.
pub(crate) fn id_of(directory: &str) -> &str {
    directory.rsplit('/').next().unwrap_or(directory)
}

/// The directory of the quiz a file belongs to. Quizzes have no directories of their own.
fn directory_of(file: &str) -> Option<&str> {
    let mut end = 0;
    for part in file.split('/') {
        end += part.len();
        if is_quiz(part) {
            return (end < file.len()).then(|| &file[..end]);
        }
        end += 1;
    }
    None
}

/// The directories of the quizzes that these files belong to, each once.
pub(crate) fn directories_of<'a>(files: impl IntoIterator<Item = &'a String>) -> Vec<&'a str> {
    let mut directories = Vec::new();
    for directory in files.into_iter().filter_map(|file| directory_of(file)) {
        if !directories.contains(&directory) {
            directories.push(directory);
        }
    }
    directories
}

#[cfg(test)]
mod tests {
    use super::*;

    const A: &str = "0b6f3c2e-1d4a-4f6b-9c1e-2a3b4c5d6e7f";

    #[test]
    fn a_file_leads_to_the_quiz_it_belongs_to() {
        let at = |path: &str| path.replace('A', A);
        let files = [
            "A/config.toml",
            "community/A/config.toml",
            "community/A/picture.webp",
            "generated/math/A/config.toml",
            "README.md",
            "generated/README.md",
            "community/A",
        ]
        .map(at);
        let expected = ["A", "community/A", "generated/math/A"].map(at);
        assert_eq!(directories_of(&files), expected);
        assert_eq!(id_of(&expected[2]), A);
    }

    #[test]
    fn only_ids_as_they_are_usually_written_are_quizzes() {
        assert!(is_quiz(A) && is_quiz(&A.to_uppercase()));
        for name in ["community", "", &A.replace('-', ""), &format!("{{{A}}}")] {
            assert!(!is_quiz(name), "{name}");
        }
    }
}
