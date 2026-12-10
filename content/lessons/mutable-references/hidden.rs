#[test]
fn hidden_1() {
    let mut names: Vec<String> = Vec::new();
    tidy_names(&mut names);
    assert!(names.is_empty());
}

#[test]
fn hidden_2() {
    let mut names = owned(&["   ", "\t", ""]);
    tidy_names(&mut names);
    assert!(names.is_empty());
}

#[test]
fn hidden_3() {
    let mut names = owned(&["mcCARTHY"]);
    tidy_names(&mut names);
    assert_eq!(names, owned(&["Mccarthy"]));
}

#[test]
fn hidden_4() {
    let mut names = owned(&["\u{e9}lan", "x"]);
    tidy_names(&mut names);
    assert_eq!(names, owned(&["\u{c9}lan", "X"]));
}

#[test]
fn hidden_5() {
    let mut names = owned(&["bob", "ALICE", "bob", "  carol  "]);
    tidy_names(&mut names);
    assert_eq!(names, owned(&["Bob", "Alice", "Bob", "Carol"]));
}
