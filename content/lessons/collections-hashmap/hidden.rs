#[test]
fn hidden_1() {
    assert_eq!(word_frequencies("Hello, hello! HELLO?"), pairs(&[("hello", 3)]));
}

#[test]
fn hidden_2() {
    assert_eq!(
        word_frequencies("a b a c b a"),
        pairs(&[("a", 3), ("b", 2), ("c", 1)])
    );
}

#[test]
fn hidden_3() {
    assert_eq!(word_frequencies("--- ... !!!"), pairs(&[]));
}

#[test]
fn hidden_4() {
    assert_eq!(word_frequencies("it's it's"), pairs(&[("it's", 2)]));
}

#[test]
fn hidden_5() {
    assert_eq!(
        word_frequencies("Rust rust RUST go; go."),
        pairs(&[("rust", 3), ("go", 2)])
    );
}

#[test]
fn hidden_6() {
    assert_eq!(
        word_frequencies("zebra apple mango apple zebra"),
        pairs(&[("apple", 2), ("zebra", 2), ("mango", 1)])
    );
}
