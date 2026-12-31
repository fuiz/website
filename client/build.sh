#!/bin/sh
# Builds this crate for the website, into website/src/lib/client/generated.
#
# The result is committed, as the website is also built where there is no Rust. CI builds it
# again and fails if it comes out different, so run this after any change here. It gives the
# same bytes everywhere only with the compiler CI uses: `./build.sh --docker` runs it in there.
set -eu
cd "$(dirname "$0")"
image=rust:1.101.0
bindgen=0.2.122
out=../website/src/lib/client/generated

if [ "${1:-}" = --docker ]; then
	exec docker run --rm -e CARGO_TARGET_DIR=/tmp/target -e OWNER="$(id -u):$(id -g)" \
		-v "$(cd .. && pwd):/repo" -w /repo/client "$image" \
		sh -c './build.sh && chown -R "$OWNER" ../website/src/lib/client/generated Cargo.lock'
fi

# Where `cargo install` puts things
PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"

rustup target add wasm32-unknown-unknown 2>/dev/null || true
if [ "$(wasm-bindgen --version 2>/dev/null)" != "wasm-bindgen $bindgen" ]; then
	cargo install --locked wasm-bindgen-cli --version "$bindgen"
fi
# Cargo names what it builds after the full path of a crate outside this folder, as the protocol
# is, and that changes the result. So it goes through a link that is called the same everywhere.
repo=/tmp/fuiz-client-build
ln -sfn "$(cd .. && pwd)" "$repo"
# Where the code lies on this computer is none of the page's business.
RUSTFLAGS="--remap-path-prefix=$(cd .. && pwd)=fuiz --remap-path-prefix=$repo=fuiz --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo" \
	cargo build --locked --release --features web --lib --target wasm32-unknown-unknown \
	--manifest-path "$repo/client/Cargo.toml" --target-dir "${CARGO_TARGET_DIR:-target}"
wasm-bindgen --target web --out-dir "$out" --out-name client \
	"${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/fuiz_client.wasm"
# The types of what it says, for TypeScript
cargo test --locked --release --features ts --test types -- --ignored
