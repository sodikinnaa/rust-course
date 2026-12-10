#[test]
fn hidden_1() {
    assert_eq!(sum_of_multiples(0), 0);
}

#[test]
fn hidden_2() {
    assert_eq!(sum_of_multiples(3), 0);
}

#[test]
fn hidden_3() {
    assert_eq!(sum_of_multiples(4), 3);
}

#[test]
fn hidden_4() {
    assert_eq!(sum_of_multiples(16), 60);
}

#[test]
fn hidden_5() {
    assert_eq!(sum_of_multiples(100), 2318);
}

#[test]
fn hidden_6() {
    assert_eq!(sum_of_multiples(1000), 233_168);
}
