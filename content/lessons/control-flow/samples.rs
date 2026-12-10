#[test]
fn sample_1() {
    assert_eq!(fizzbuzz(1), "1");
}

#[test]
fn sample_2() {
    assert_eq!(fizzbuzz(3), "Fizz");
}

#[test]
fn sample_3() {
    assert_eq!(fizzbuzz(5), "Buzz");
}

#[test]
fn sample_4() {
    assert_eq!(fizzbuzz(15), "FizzBuzz");
}
