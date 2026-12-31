# syntax=docker/dockerfile:1
# Built from the top of the repository: docker build -f server/Dockerfile .

# Stage 1: Build
# Keep the version the same as in .gitlab-ci.yml
FROM rust:1.101.0-trixie AS builder

WORKDIR /app

# Copy manifests first for dependency caching
COPY Cargo.toml Cargo.lock ./
COPY --parents shared/*/Cargo.toml client/Cargo.toml server/*/Cargo.toml server/*/*/Cargo.toml ./

# Create stub source files so cargo can resolve the workspace and cache dependencies
RUN for manifest in $(find shared client server -name Cargo.toml); do \
        crate=$(dirname "$manifest"); \
        mkdir -p "$crate/src"; \
        echo '//! stub' > "$crate/src/lib.rs"; \
        for test in $(sed -n '/^\[\[test\]\]/,/^$/s/^name = "\(.*\)"/\1/p' "$manifest"); do \
            mkdir -p "$crate/tests"; \
            touch "$crate/tests/$test.rs"; \
        done; \
    done && \
    rm server/standalone/src/lib.rs && \
    printf '//! stub\nfn main() {}\n' > server/standalone/src/main.rs

# Build dependencies only (cached layer). If this fails, a manifest likely names
# a file that needs a stub above. Don't ignore the failure: every build would
# then compile all the dependencies again.
RUN cargo build --release --locked --package fuiz-server

# Copy actual source code
COPY shared shared
COPY server server

# Touch source files to invalidate the stub builds
RUN find shared server -name "*.rs" -exec touch {} +

# Build the real binary
RUN cargo build --release --locked --package fuiz-server

# Stage 2: Runtime
FROM debian:trixie-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && \
    rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/fuiz-server /usr/local/bin/fuiz-server

ENV FUIZ_HOSTNAME=0.0.0.0
ENV FUIZ_PORT=8080
ENV CORKBOARD_STORAGE_DIR=/data

EXPOSE 8080

CMD ["fuiz-server"]
