#[test]
fn hidden_1() {
    assert_eq!(first_even(&[]), None);
}

#[test]
fn hidden_2() {
    assert_eq!(first_even(&[-3, -2, 5]), Some(-2));
}

#[test]
fn hidden_3() {
    assert_eq!(first_even(&[0, 2]), Some(0));
}

#[test]
fn hidden_4() {
    assert_eq!(parse_age("  42 "), Ok(42));
}

#[test]
fn hidden_5() {
    assert_eq!(parse_age(""), Err("empty input".to_string()));
    assert_eq!(parse_age("   "), Err("empty input".to_string()));
}

#[test]
fn hidden_6() {
    assert_eq!(parse_age("4.5"), Err("not a number".to_string()));
}

#[test]
fn hidden_7() {
    assert_eq!(parse_age("-5"), Err("age cannot be negative".to_string()));
}

#[test]
fn hidden_8() {
    assert_eq!(parse_age("151"), Err("age is unrealistic".to_string()));
    assert_eq!(parse_age("200"), Err("age is unrealistic".to_string()));
}

#[test]
fn hidden_9() {
    assert_eq!(parse_age("0"), Ok(0));
    assert_eq!(parse_age("150"), Ok(150));
}
