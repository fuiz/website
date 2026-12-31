//! Times, as the library writes them down: `2026-12-31T23:59:59.000Z`.

use time::{OffsetDateTime, UtcOffset, format_description::well_known::Rfc3339, macros::format_description};

pub(crate) fn now() -> OffsetDateTime {
    OffsetDateTime::now_utc()
}

pub(crate) fn read(text: &str) -> Option<OffsetDateTime> {
    OffsetDateTime::parse(text, &Rfc3339).ok()
}

pub(crate) fn write(time: OffsetDateTime) -> String {
    let format = format_description!("[year]-[month]-[day]T[hour]:[minute]:[second].[subsecond digits:3]Z");
    let written = time.to_offset(UtcOffset::UTC).format(&format);
    written.expect("a time has all of these parts")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn times_are_the_same_wherever_they_come_from() {
        let time = read("2026-01-02T01:30:00.5+02:00").unwrap();
        assert_eq!(write(time), "2026-01-01T23:30:00.500Z");
        assert_eq!(read(&write(time)), Some(time));
        assert_eq!(read("2026-01-02 01:30:00"), None);
    }
}
