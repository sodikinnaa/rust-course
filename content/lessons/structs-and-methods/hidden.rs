#[test]
fn hidden_1() {
    assert_eq!(Rectangle::new(0, 9).area(), 0);
}

#[test]
fn hidden_2() {
    let a = Rectangle::new(4, 4);
    let b = Rectangle::new(4, 4);
    assert!(!a.can_hold(&b));
}

#[test]
fn hidden_3() {
    let wide = Rectangle::new(10, 2);
    let tall = Rectangle::new(3, 9);
    assert!(!wide.can_hold(&tall));
    assert!(!tall.can_hold(&wide));
}

#[test]
fn hidden_4() {
    let mut r = Rectangle::new(2, 3);
    r.scale(2);
    assert_eq!(r.area(), 24);
}

#[test]
fn hidden_5() {
    let mut r = Rectangle::new(2, 5);
    r.scale(3);
    assert!(!r.is_square());
    assert_eq!(r.area(), 90);
}

#[test]
fn hidden_6() {
    let mut r = Rectangle::new(6, 6);
    r.scale(0);
    assert_eq!(r.area(), 0);
}
