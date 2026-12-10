---
title: Enums and Pattern Matching
summary: Model "one of several things" and handle every case.
kind: tests
difficulty: medium
xp: 20
hints:
  - 'Destructure fields right in the pattern: `Shape::Circle { radius } => ...`.'
  - 'Use `std::f64::consts::PI` for the value of pi. The triangle area is `base * height / 2.0`.'
  - 'A `match` must cover every variant. The compiler tells you which one you forgot.'
---

An **enum** is a type that is exactly one of several variants, and each variant can carry its own data:

```rust
pub enum Message {
    Quit,
    Move { x: i32, y: i32 },
    Write(String),
}
```

You take an enum apart with `match`. The compiler refuses to compile if you forget a variant, so adding a new variant later shows you every place that needs updating:

```rust
fn describe(m: &Message) -> String {
    match m {
        Message::Quit => "quit".to_string(),
        Message::Move { x, y } => format!("move {x},{y}"),
        Message::Write(t) => format!("write {t}"),
    }
}
```

Matching on a reference (`&Message`) gives you references to the fields (`x: &i32`), which is almost always what you want.

## Your task

The `Shape` enum is given. Implement:

- `area(&Shape) -> f64`: circle `π·r²`, rectangle `w·h`, triangle `base·height / 2`.
- `name(&Shape) -> &'static str`: `"circle"`, `"rectangle"` or `"triangle"`.
