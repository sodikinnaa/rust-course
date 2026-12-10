---
title: Iterators and Closures
summary: Transform data with chains of small, composable steps.
kind: tests
difficulty: medium
xp: 20
hints:
  - 'Chain adapters: `values.iter().filter(...).map(...).sum()`. In a `filter` closure you get a reference, so write `|&&x|` or `|x| *x % 2 == 0`.'
  - '`sum::<i32>()` tells Rust which type to add up. `collect::<Vec<_>>()` gathers an iterator into a `Vec`.'
  - 'A word''s length in *characters* is `word.chars().count()`, not `word.len()` (that counts bytes).'
---

An **iterator** produces a sequence of values one at a time. Iterator *adapters* like `map` and `filter` build a new iterator, and nothing runs until a *consumer* like `sum`, `collect` or `count` pulls values through. The compiler turns these chains into tight loops, so they are as fast as hand-written ones.

```rust
let total: i32 = vec![1, 2, 3, 4]
    .iter()
    .filter(|x| **x % 2 == 0)   // keep evens
    .map(|x| x * 10)            // transform
    .sum();                     // consume: 60
```

The little `|x| ...` functions are **closures**: anonymous functions that can capture variables from their surroundings.

```rust
let threshold = 3;
let big: Vec<i32> = vec![1, 5, 2, 9]
    .into_iter()
    .filter(|&n| n > threshold)
    .collect();
// big == [5, 9]
```

## Your task

**Part 1.** `sum_of_even_squares(values)` returns the sum of the squares of the even numbers in the slice. An empty slice (or one without evens) gives `0`. Try it without a `for` loop.

**Part 2.** `long_word_lengths(text, min_len)` returns the length (in characters) of every whitespace-separated word that has at least `min_len` characters, in order.

```text
long_word_lengths("a quick brown fox", 4)  ->  [5, 5]
```
