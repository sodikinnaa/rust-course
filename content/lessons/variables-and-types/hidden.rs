#[test]
fn hidden_1() {
    assert_close(celsius_to_fahrenheit(-40.0), -40.0);
}

#[test]
fn hidden_2() {
    assert_close(celsius_to_fahrenheit(37.0), 98.6);
}

#[test]
fn hidden_3() {
    assert_close(celsius_to_fahrenheit(21.5), 70.7);
}

#[test]
fn hidden_4() {
    assert_close(celsius_to_fahrenheit(-273.15), -459.67);
}
