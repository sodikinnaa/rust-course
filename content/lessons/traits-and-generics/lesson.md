---
title: Traits and Generics
summary: Share behaviour across types and write code that works for many types.
kind: tests
difficulty: hard
xp: 30
hints:
  - 'Implement a trait with `impl Summary for Tweet { fn author(&self) -> String { ... } }`. Only override `summarize` where the default is not what you want.'
  - '`largest` needs a bound: `fn largest<T: PartialOrd>(items: &[T]) -> Option<&T>`. Start with `let mut best = items.first()?;`.'
  - '`fn notify(item: &impl Summary)` accepts a reference to *anything* that implements `Summary`.'
---

A **trait** describes behaviour that types can share. It can include a default implementation that implementors may keep or override:

```rust
pub trait Greet {
    fn name(&self) -> String;

    fn hello(&self) -> String {   // default method
        format!("Hello, {}!", self.name())
    }
}

pub struct Dog;
impl Greet for Dog {
    fn name(&self) -> String { "Rex".to_string() }
    // `hello` is inherited from the default
}
```

**Generics** let one function work for many types. A *trait bound* says what the type must be able to do:

```rust
fn show_twice<T: std::fmt::Display>(x: T) -> String {
    format!("{x} {x}")
}
```

`impl Trait` in an argument position is shorthand for the same thing: `fn show(x: &impl Greet)`.

## Your task

The `Summary` trait, `Article` and `Tweet` are given. Fill in the TODOs:

1. Implement `Summary` for `Article`: `author()` returns the article's author. Keep the **default** `summarize`.
2. Implement `Summary` for `Tweet`: `author()` returns `"@"` followed by the username, and `summarize()` is overridden to return `"@username: content"`.
3. `notify(item)` returns `"Breaking news! "` followed by `item.summarize()`. It must accept any type that implements `Summary`.
4. `largest(items)` returns a reference to the largest item, or `None` for an empty slice. Add the right trait bound to `T`.

The default `summarize` returns `"(Read more from AUTHOR...)"`.
