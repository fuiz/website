#!/bin/sh
# Builds this crate for the website, into website/src/lib/client/generated. The website needs it
# to run, so do this once, and again after a change here or in shared:
#
#   ./build.sh            with Rust from rustup
#   ./build.sh --docker   without
set -eu
cd "$(dirname "$0")"
image=rust:1.101.0
bindgen=0.2.129
out=../website/src/lib/client/generated

if [ "${1:-}" = --docker ]; then
	# What was built is kept in a volume, so the next time is quick
	exec docker run --rm -v fuiz-client-build:/build -e CARGO_HOME=/build/cargo -e CARGO_TARGET_DIR=/build/target \
		-e OWNER="$(id -u):$(id -g)" -v "$(cd .. && pwd):/repo" -w /repo/client "$image" \
		sh -c './build.sh && chown -R "$OWNER" ../website/src/lib/client/generated'
fi

# Where `cargo install` puts things
PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"

rustup target add wasm32-unknown-unknown
if [ "$(wasm-bindgen --version 2>/dev/null)" != "wasm-bindgen $bindgen" ]; then
	cargo install --locked wasm-bindgen-cli --version "$bindgen"
fi
# Where the code lies on this computer is none of the page's business.
RUSTFLAGS="--remap-path-prefix=$(cd .. && pwd)=fuiz --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo" \
	cargo build --locked --profile client --features web --lib --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir "$out" --out-name client \
	"${CARGO_TARGET_DIR:-../target}/wasm32-unknown-unknown/client/fuiz_client.wasm"
# The types of what it says and of a quiz, the limits of that, and the version, for TypeScript
cargo test --locked --release --features ts --test types -- --ignored
