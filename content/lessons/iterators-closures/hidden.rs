#[test]
fn hidden_1() {
    assert_eq!(sum_of_even_squares(&[]), 0);
}

#[test]
fn hidden_2() {
    assert_eq!(sum_of_even_squares(&[1, 3, 5, 7]), 0);
}

#[test]
fn hidden_3() {
    assert_eq!(sum_of_even_squares(&[-2, -4]), 20);
}

#[test]
fn hidden_4() {
    assert_eq!(sum_of_even_squares(&[2, 4, 6]), 56);
}

#[test]
fn hidden_5() {
    assert_eq!(sum_of_even_squares(&[0, 1, 10]), 100);
}

#[test]
fn hidden_6() {
    assert_eq!(long_word_lengths("", 1), Vec::<usize>::new());
}

#[test]
fn hidden_7() {
    assert_eq!(long_word_lengths("one two three", 0), vec![3, 3, 5]);
}

#[test]
fn hidden_8() {
    assert_eq!(long_word_lengths("tiny words only", 10), Vec::<usize>::new());
}

#[test]
fn hidden_9() {
    assert_eq!(long_word_lengths("h\u{e9}llo w\u{f6}rld", 5), vec![5, 5]);
}
