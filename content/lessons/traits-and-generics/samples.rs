fn article() -> Article {
    Article { title: "Learning Rust".to_string(), author: "Ada Lovelace".to_string() }
}

fn tweet() -> Tweet {
    Tweet { username: "rustlang".to_string(), content: "Hello, world".to_string() }
}

#[test]
fn sample_1() {
    assert_eq!(article().summarize(), "(Read more from Ada Lovelace...)");
}

#[test]
fn sample_2() {
    assert_eq!(tweet().summarize(), "@rustlang: Hello, world");
}

#[test]
fn sample_3() {
    assert_eq!(largest(&[3, 7, 2]), Some(&7));
}
