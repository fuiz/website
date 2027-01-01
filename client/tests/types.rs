//! Writes down for TypeScript what there is to draw and to answer, and what the library says.
#![cfg(feature = "ts")]

use std::{any::TypeId, collections::BTreeMap, fs};

use fuiz_client::{
    HostUpdate, PlayerUpdate,
    view::{Answer, PracticeView},
};
use fuiz_protocol::library;
use ts_rs::{Config, TS, TypeVisitor};

/// These are in `$lib/types` already, as part of a quiz. There a picture can also be one that
/// hasn't been uploaded, which is how practice shows it on these screens.
const WEBSITES_OWN: [&str; 3] = ["TextOrMedia", "Media", "Image"];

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
        if T::output_path().is_some() && !WEBSITES_OWN.contains(&T::ident(&self.config).as_str()) {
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
    types.visit::<library::Listing>();
    types.visit::<library::Page>();
    types.visit::<library::Offers>();
    types.visit::<library::FoundPictures>();
    types.visit::<library::Account>();
    types.visit::<library::PublishCheck>();
    types.visit::<library::Publishing>();

    let mut text = "// Written by client/build.sh, from client/src/view.rs, shared/protocol and what is used there.\n\
        import type { FuizOptions, IdlessFuizConfig, Media, TextOrMedia } from '$lib/types';\n"
        .to_string();
    for one in types.found.values() {
        text.push('\n');
        text.push_str(one);
    }
    let text = text.replace("Media<string>", "Media");
    fs::write("../website/src/lib/client/generated/types.ts", text).unwrap();

    let version = env!("CARGO_PKG_VERSION");
    let text = format!("// Written by client/build.sh, from Cargo.toml.\nexport const version = '{version}';\n");
    fs::write("../website/src/lib/client/generated/version.ts", text).unwrap();
}
