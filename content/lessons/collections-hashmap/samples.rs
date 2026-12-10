fn pairs(items: &[(&str, usize)]) -> Vec<(String, usize)> {
    items.iter().map(|(w, n)| (w.to_string(), *n)).collect()
}

#[test]
fn sample_1() {
    assert_eq!(
        word_frequencies("the cat and the hat"),
        pairs(&[("the", 2), ("and", 1), ("cat", 1), ("hat", 1)])
    );
}

#[test]
fn sample_2() {
    assert_eq!(word_frequencies(""), pairs(&[]));
}
