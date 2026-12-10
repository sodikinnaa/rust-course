#[test]
fn sample_1() {
    assert_eq!(Rectangle::new(3, 4).area(), 12);
}

#[test]
fn sample_2() {
    assert!(Rectangle::new(5, 5).is_square());
    assert!(!Rectangle::new(5, 6).is_square());
}

#[test]
fn sample_3() {
    let big = Rectangle::new(8, 7);
    let small = Rectangle::new(5, 1);
    assert!(big.can_hold(&small));
    assert!(!small.can_hold(&big));
}
