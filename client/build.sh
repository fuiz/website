#!/bin/sh
# Builds this crate for the website, into website/src/lib/client/generated. Run it after any
# change here or to the protocol:
#
#   ./build.sh --docker   with the compiler the servers are built with
#   ./build.sh            with the one on this computer
#   ./build.sh --check    only says whether it has to be run again, as CI does
#
# The result is committed, as the website is also built where there is no Rust. `built-from`
# next to it is a fingerprint of the code it was made from.
set -eu
cd "$(dirname "$0")"
image=rust:1.101.0
bindgen=0.2.122
out=../website/src/lib/client/generated

fingerprint() {
	find src tests/types.rs Cargo.toml Cargo.lock build.sh ../server/game/protocol/src ../server/game/protocol/Cargo.toml -type f |
		LC_ALL=C sort | xargs sha256sum | sha256sum | cut -d ' ' -f 1
}

case "${1:-}" in
--check)
	[ "$(fingerprint)" = "$(cat "$out/built-from")" ] && exit
	echo "The website has an older client than this one. Run client/build.sh --docker and commit what changes."
	exit 1
	;;
--docker)
	exec docker run --rm -e CARGO_TARGET_DIR=/tmp/target -e OWNER="$(id -u):$(id -g)" \
		-v "$(cd .. && pwd):/repo" -w /repo/client "$image" \
		sh -c './build.sh && chown -R "$OWNER" ../website/src/lib/client/generated Cargo.lock'
	;;
esac

# Where `cargo install` puts things
PATH="${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"

rustup target add wasm32-unknown-unknown 2>/dev/null || true
if [ "$(wasm-bindgen --version 2>/dev/null)" != "wasm-bindgen $bindgen" ]; then
	cargo install --locked wasm-bindgen-cli --version "$bindgen"
fi
# Where the code lies on this computer is none of the page's business.
RUSTFLAGS="--remap-path-prefix=$(cd .. && pwd)=fuiz --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo" \
	cargo build --locked --release --features web --lib --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir "$out" --out-name client \
	"${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release/fuiz_client.wasm"
# The types of what it says, for TypeScript
cargo test --locked --release --features ts --test types -- --ignored
fingerprint > "$out/built-from"
