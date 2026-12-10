#[test]
fn hidden_1() {
    assert_eq!(first_word("  padded start"), "padded");
}

#[test]
fn hidden_2() {
    assert_eq!(first_word(""), "");
}

#[test]
fn hidden_3() {
    assert_eq!(first_word("   \t "), "");
}

#[test]
fn hidden_4() {
    assert_eq!(first_word("tab\tseparated"), "tab");
}

#[test]
fn hidden_5() {
    assert_eq!(first_word("multiple   spaces here"), "multiple");
}

#[test]
fn hidden_6() {
    assert_eq!(first_word("\u{fc}n\u{ef}code w\u{f6}rds"), "\u{fc}n\u{ef}code");
}

#[test]
fn hidden_7() {
    let owned = String::from("borrowed words");
    let word = first_word(&owned);
    assert_eq!(word.as_ptr(), owned.as_ptr());
}
