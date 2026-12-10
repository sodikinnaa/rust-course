#[test]
fn sample_1() {
    assert_eq!(first_even(&[1, 3, 4, 6]), Some(4));
}

#[test]
fn sample_2() {
    assert_eq!(first_even(&[1, 3, 5]), None);
}

#[test]
fn sample_3() {
    assert_eq!(parse_age("42"), Ok(42));
}

#[test]
fn sample_4() {
    assert_eq!(parse_age("abc"), Err("not a number".to_string()));
}
