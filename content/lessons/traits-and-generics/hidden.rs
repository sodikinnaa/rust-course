#[test]
fn hidden_1() {
    assert_eq!(tweet().author(), "@rustlang");
}

#[test]
fn hidden_2() {
    assert_eq!(article().author(), "Ada Lovelace");
}

#[test]
fn hidden_3() {
    assert_eq!(notify(&tweet()), "Breaking news! @rustlang: Hello, world");
}

#[test]
fn hidden_4() {
    assert_eq!(notify(&article()), "Breaking news! (Read more from Ada Lovelace...)");
}

#[test]
fn hidden_5() {
    let empty: [i32; 0] = [];
    assert_eq!(largest(&empty), None);
}

#[test]
fn hidden_6() {
    assert_eq!(largest(&["pear", "apple", "zebra", "mango"]), Some(&"zebra"));
}

#[test]
fn hidden_7() {
    assert_eq!(largest(&[1.5, 9.25, -3.0]), Some(&9.25));
}

#[test]
fn hidden_8() {
    assert_eq!(largest(&[42]), Some(&42));
    assert_eq!(largest(&['x', 'b', 'q']), Some(&'x'));
}
