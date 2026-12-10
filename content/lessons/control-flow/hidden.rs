#[test]
fn hidden_1() {
    assert_eq!(fizzbuzz(2), "2");
}

#[test]
fn hidden_2() {
    assert_eq!(fizzbuzz(9), "Fizz");
}

#[test]
fn hidden_3() {
    assert_eq!(fizzbuzz(10), "Buzz");
}

#[test]
fn hidden_4() {
    assert_eq!(fizzbuzz(30), "FizzBuzz");
}

#[test]
fn hidden_5() {
    assert_eq!(fizzbuzz(98), "98");
}

#[test]
fn hidden_6() {
    let all: Vec<String> = (1..=15).map(fizzbuzz).collect();
    assert_eq!(all.join(","), "1,2,Fizz,4,Buzz,Fizz,7,8,Fizz,Buzz,11,Fizz,13,14,FizzBuzz");
}
