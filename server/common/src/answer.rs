use std::{
    fmt::{self, Debug},
    io,
    pin::Pin,
    task::{Context, Poll},
};

use bytes::{Bytes, BytesMut};
use futures_util::stream::{LocalBoxStream, TryStreamExt};
use http::{HeaderValue, Response, StatusCode, header};
use serde::Serialize;

/// What is sent back.
pub enum Body {
    /// All at once
    Whole(Bytes),
    /// A bit at a time, as it comes in. It can turn out that not all of it does
    Stream(LocalBoxStream<'static, io::Result<Bytes>>),
}

impl Debug for Body {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Whole(bytes) => bytes.fmt(f),
            Self::Stream(_) => f.write_str("a stream"),
        }
    }
}

impl<T: Into<Bytes>> From<T> for Body {
    fn from(bytes: T) -> Self {
        Self::Whole(bytes.into())
    }
}

impl Body {
    /// All of it, once it has come in.
    ///
    /// # Errors
    ///
    /// When not all of it does.
    pub async fn whole(self) -> io::Result<Bytes> {
        match self {
            Self::Whole(bytes) => Ok(bytes),
            Self::Stream(stream) => {
                let whole = stream.try_fold(BytesMut::new(), async |mut whole, bytes| {
                    whole.extend_from_slice(&bytes);
                    Ok(whole)
                });
                Ok(whole.await?.freeze())
            }
        }
    }
}

/// So that Cloudflare can send it.
impl http_body::Body for Body {
    type Data = Bytes;
    type Error = io::Error;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        context: &mut Context<'_>,
    ) -> Poll<Option<io::Result<http_body::Frame<Bytes>>>> {
        let is_over = self.is_end_stream();
        let next = match &mut *self {
            Self::Whole(bytes) => Poll::Ready((!is_over).then(|| Ok(std::mem::take(bytes)))),
            Self::Stream(stream) => stream.as_mut().poll_next(context),
        };
        next.map_ok(http_body::Frame::data)
    }

    fn is_end_stream(&self) -> bool {
        matches!(self, Self::Whole(bytes) if bytes.is_empty())
    }

    fn size_hint(&self) -> http_body::SizeHint {
        match self {
            Self::Whole(bytes) => http_body::SizeHint::with_exact(bytes.len() as u64),
            Self::Stream(_) => http_body::SizeHint::default(),
        }
    }
}

/// An answer to a request.
pub type Answer = Response<Body>;

/// An answer with nothing in it.
pub fn empty(status: StatusCode) -> Answer {
    refusal(status, "")
}

/// Something in JSON.
///
/// # Panics
///
/// When it can't be written as JSON, as with a map whose keys aren't text.
pub fn json(found: &impl Serialize) -> Answer {
    text(
        "application/json",
        serde_json::to_vec(found).expect("it can be written as JSON"),
    )
}

/// Something that is this kind of text already.
pub fn text(content_type: &'static str, body: impl Into<Body>) -> Answer {
    let mut answer = Response::new(body.into());
    let content_type = HeaderValue::from_static(content_type);
    answer.headers_mut().insert(header::CONTENT_TYPE, content_type);
    answer
}

/// An answer that says why there is none.
pub fn refusal(status: StatusCode, why: &(impl ToString + ?Sized)) -> Answer {
    let mut answer = Response::new(why.to_string().into());
    *answer.status_mut() = status;
    answer
}
