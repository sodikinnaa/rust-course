pub fn first_even(values: &[i32]) -> Option<i32> {
    values.iter().copied().find(|v| v % 2 == 0)
}

pub fn parse_age(input: &str) -> Result<u8, String> {
    let text = input.trim();
    if text.is_empty() {
        return Err("empty input".to_string());
    }
    let n: i64 = text.parse().map_err(|_| "not a number".to_string())?;
    if n < 0 {
        Err("age cannot be negative".to_string())
    } else if n > 150 {
        Err("age is unrealistic".to_string())
    } else {
        Ok(n as u8)
    }
}
