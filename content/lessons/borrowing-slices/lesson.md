---
title: Borrowing and Slices
summary: Ownership in one lesson, and how to look at data without taking it.
kind: tests
difficulty: medium
xp: 20
hints:
  - '`s.trim_start()` removes leading whitespace and returns a `&str` that still points into the original text.'
  - '`s.find(char::is_whitespace)` gives `Some(index)` of the first whitespace character, or `None`.'
  - 'A slice like `&s[..end]` is a view into `s`. No copying, no allocation.'
---

Rust has no garbage collector. Instead, every value has exactly **one owner**, and the value is dropped when the owner goes out of scope. Assigning or passing a `String` **moves** it:

```rust
let a = String::from("hi");
let b = a;            // ownership moves to b
// println!("{a}");   // error: a was moved
```

To use a value without taking it, **borrow** it with `&`:

```rust
// borrows: the caller keeps ownership
fn length(s: &String) -> usize {
    s.len()
}
```

A **string slice** `&str` is a borrowed view into some text owned by somebody else. Slicing uses byte ranges and must land on character boundaries:

```rust
let s = String::from("hello world");
let hello: &str = &s[0..5];
```

Because the returned slice points into the input, the compiler makes sure it can never outlive it.

## Your task

Implement `first_word`. It returns the first word of `s`: the first run of non-whitespace characters. Leading whitespace is skipped. If there is no word, return an empty string.

The result must be a slice of the input, so no `String` allocation.

| Input             | Output    |
|-------------------|-----------|
| `"hello world"`   | `"hello"` |
| `"  padded text"` | `"padded"`|
| `"   "`           | `""`      |
