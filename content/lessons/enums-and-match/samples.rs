fn assert_close(actual: f64, expected: f64) {
    assert!((actual - expected).abs() < 1e-9, "expected {expected}, got {actual}");
}

#[test]
fn sample_1() {
    assert_close(area(&Shape::Circle { radius: 1.0 }), std::f64::consts::PI);
}

#[test]
fn sample_2() {
    assert_close(area(&Shape::Rectangle { width: 3.0, height: 4.0 }), 12.0);
}

#[test]
fn sample_3() {
    assert_eq!(name(&Shape::Circle { radius: 2.0 }), "circle");
}
