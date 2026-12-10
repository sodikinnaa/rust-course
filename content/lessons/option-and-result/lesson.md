---
title: Option and Result
summary: Handle "maybe nothing" and "maybe an error" without null or exceptions.
kind: tests
difficulty: medium
xp: 20
hints:
  - 'For `first_even`, an iterator method such as `find` already returns an `Option`.'
  - '`input.trim().parse::<i64>()` returns a `Result`. Use `match` or `map_err` to produce your own error text.'
  - 'Check the cases in the order of the list in the task: empty, not a number, negative, too big.'
---

Rust has no `null` and no exceptions. Instead:

- `Option<T>` is either `Some(value)` or `None`. Use it when a value might be absent.
- `Result<T, E>` is either `Ok(value)` or `Err(error)`. Use it when an operation can fail.

The compiler forces you to deal with both cases:

```rust
fn first_char(s: &str) -> Option<char> {
    s.chars().next()
}

match first_char("hi") {
    Some(c) => println!("starts with {c}"),
    None => println!("empty"),
}

let n = "42".parse::<i32>();     // Ok(42)
let bad = "4x2".parse::<i32>();  // Err(..)
```

The `?` operator returns early on `Err` (or `None`) and otherwise unwraps the value:

```rust
use std::num::ParseIntError;

fn double(s: &str) -> Result<i32, ParseIntError> {
    let n = s.parse::<i32>()?;
    Ok(n * 2)
}
```

## Your task

**Part 1.** `first_even(values)` returns the first even number in the slice, or `None` if there is none.

**Part 2.** `parse_age(input)` turns text into an age. Trim whitespace first, then:

| Situation                              | Result                           |
|----------------------------------------|----------------------------------|
| input is empty                         | `Err("empty input")`             |
| not a whole number                     | `Err("not a number")`            |
| negative                               | `Err("age cannot be negative")`  |
| greater than 150                       | `Err("age is unrealistic")`      |
| otherwise                              | `Ok(age)`                        |
