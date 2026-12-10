fn owned(items: &[&str]) -> Vec<String> {
    items.iter().map(|s| s.to_string()).collect()
}

#[test]
fn sample_1() {
    let mut names = owned(&[" ada ", "GRACE", "", "linus"]);
    tidy_names(&mut names);
    assert_eq!(names, owned(&["Ada", "Grace", "Linus"]));
}

#[test]
fn sample_2() {
    let mut names = owned(&["margaret"]);
    tidy_names(&mut names);
    assert_eq!(names, owned(&["Margaret"]));
}
