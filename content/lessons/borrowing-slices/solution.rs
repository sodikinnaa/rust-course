pub fn first_word(s: &str) -> &str {
    let s = s.trim_start();
    match s.find(char::is_whitespace) {
        Some(end) => &s[..end],
        None => s,
    }
}
