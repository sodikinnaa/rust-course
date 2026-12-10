fn assert_close(actual: f64, expected: f64) {
    assert!((actual - expected).abs() < 1e-9, "expected {expected}, got {actual}");
}

#[test]
fn sample_1() {
    assert_close(celsius_to_fahrenheit(0.0), 32.0);
}

#[test]
fn sample_2() {
    assert_close(celsius_to_fahrenheit(100.0), 212.0);
}
