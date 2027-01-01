//! Writes down for TypeScript what there is to draw and to answer, what a quiz is and how big it may
//! get, and what the library says.
#![cfg(feature = "ts")]

use std::{any::TypeId, collections::BTreeMap, fs};

use fuiz_client::{
    Happened, HostUpdate, PlayerUpdate, Todo,
    view::{Answer, PracticeView},
};
use fuiz_protocol::library;
use fuiz_quiz::{
    options::{GameRequest, MAX_TEAM_SIZE},
    settings::Settings,
};
use ts_rs::{Config, TS, TypeVisitor};

const GENERATED: &str = "../website/src/lib/client/generated";

/// A type and every type in it, by name.
struct Types {
    config: Config,
    seen: Vec<TypeId>,
    found: BTreeMap<String, String>,
}

impl TypeVisitor for Types {
    fn visit<T: TS + 'static + ?Sized>(&mut self) {
        if self.seen.contains(&TypeId::of::<T>()) {
            return;
        }
        self.seen.push(TypeId::of::<T>());
        // Those of Rust itself, like a list, have no place to be written to.
        if T::output_path().is_some() {
            let docs = T::docs().unwrap_or_default();
            let text = format!("{docs}export {}\n", T::decl(&self.config));
            let name = T::ident(&self.config);
            let other = self.found.insert(name.clone(), text.clone());
            assert!(other.is_none_or(|other| other == text), "two types are called {name}");
        }
        T::visit_dependencies(self);
        T::visit_generics(self);
    }
}

#[test]
#[ignore = "it writes to the repository. build.sh runs it"]
fn write_types() {
    let mut types = Types {
        config: Config::new().with_large_int("number"),
        seen: Vec::new(),
        found: BTreeMap::new(),
    };
    types.visit::<PlayerUpdate>();
    types.visit::<HostUpdate>();
    types.visit::<PracticeView>();
    types.visit::<Answer>();
    types.visit::<GameRequest>();
    types.visit::<Happened>();
    types.visit::<Todo>();
    types.visit::<library::Listing>();
    types.visit::<library::Page>();
    types.visit::<library::Offers>();
    types.visit::<library::FoundPictures>();
    types.visit::<library::Account>();
    types.visit::<library::PublishCheck>();
    types.visit::<library::Publishing>();

    let mut text =
        "// Written by client/build.sh, from client/src, shared/quiz, shared/protocol and what is used there.\n"
            .to_string();
    for one in types.found.values() {
        text.push('\n');
        text.push_str(one);
    }
    fs::write(format!("{GENERATED}/types.ts"), text).unwrap();
}

#[test]
#[ignore = "it writes to the repository. build.sh runs it"]
fn write_limits() {
    let settings = serde_json::to_string_pretty(&Settings::default()).unwrap();
    let text = format!(
        "// Written by client/build.sh, from shared/quiz/src/settings.rs and options.rs, which say what each is.\n\
        export const serverLimits = {settings} as const;\n\n\
        export const MAX_TEAM_SIZE = {MAX_TEAM_SIZE};\n"
    );
    fs::write(format!("{GENERATED}/limits.ts"), text).unwrap();
}

#[test]
#[ignore = "it writes to the repository. build.sh runs it"]
fn write_version() {
    let version = env!("CARGO_PKG_VERSION");
    let text = format!("// Written by client/build.sh, from Cargo.toml.\nexport const version = '{version}';\n");
    fs::write(format!("{GENERATED}/version.ts"), text).unwrap();
}
