---
title: Control Flow
summary: if, else and pattern matching with the classic FizzBuzz.
kind: tests
difficulty: easy
xp: 10
hints:
  - '`n % 3 == 0` is true when `n` is divisible by 3. Check the "both" case first.'
  - 'Turn a number into text with `n.to_string()`.'
---

In Rust, `if` is an **expression**: it produces a value, so you can assign it.

```rust
let label = if n % 2 == 0 { "even" } else { "odd" };
```

Every branch must produce the same type. The `%` operator gives the remainder of a division.

`match` compares a value against patterns and the compiler checks you covered every case. You can even match on several values at once by putting them in a tuple:

```rust
match (a % 2, b % 2) {
    (0, 0) => "both even",
    (0, _) => "only a is even",
    (_, 0) => "only b is even",
    _      => "both odd",
}
```

## Your task

Implement `fizzbuzz(n)` for `n >= 1`. It returns a `String`:

- `"FizzBuzz"` if `n` is divisible by both 3 and 5
- `"Fizz"` if `n` is divisible by 3
- `"Buzz"` if `n` is divisible by 5
- otherwise the number itself as text, e.g. `"7"`
