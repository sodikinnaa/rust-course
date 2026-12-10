---
title: Loops
summary: Repeat work with for, while and ranges.
kind: tests
difficulty: easy
xp: 10
hints:
  - 'The range `1..limit` stops *before* `limit`. Use `1..=limit` if you want to include it.'
  - 'Declare an accumulator with `let mut total = 0;` and add to it inside the loop.'
---

Rust has three kinds of loops: `loop` (forever, until `break`), `while` (while a condition holds) and `for` (over anything iterable). You will use `for` most of the time:

```rust
for i in 0..3 {       // prints 0, 1, 2
    println!("{i}");
}
for i in 1..=3 {      // prints 1, 2, 3
    println!("{i}");
}
```

A range like `0..3` stops *before* its end, while `1..=3` includes it.

Use `continue` to skip to the next iteration and `break` to leave the loop early.

```rust
let mut total = 0;
for n in 1..=4 {
    total += n;
}
// total == 10
```

## Your task

Implement `sum_of_multiples(limit)`: return the sum of all natural numbers **below** `limit` that are multiples of 3 or 5.

For `limit = 10` the multiples are 3, 5, 6 and 9, and their sum is **23**.

| `limit` | result |
|---------|--------|
| `10`    | `23`   |
| `1`     | `0`    |
| `20`    | `78`   |
