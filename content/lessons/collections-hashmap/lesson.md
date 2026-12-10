---
title: Collections and HashMap
summary: Count things with a HashMap and sort the result.
kind: tests
difficulty: medium
xp: 20
hints:
  - 'Counting idiom: `*counts.entry(word).or_insert(0) += 1;`'
  - '`raw.trim_matches(|c: char| !c.is_alphanumeric())` strips punctuation from both ends of a word.'
  - 'Sort with `sort_by`, comparing counts in reverse (`b.1.cmp(&a.1)`) and then `.then(a.0.cmp(&b.0))` for ties.'
---

The standard library ships the collections you will use every day: `Vec<T>` (growable array), `HashMap<K, V>` (key/value lookup), `HashSet<T>` and more.

A `HashMap` is great for counting. The `entry` API handles "insert if missing, then update" in one step:

```rust
use std::collections::HashMap;

let mut counts: HashMap<char, usize> = HashMap::new();
for c in "hello".chars() {
    // or_insert hands back a &mut usize
    *counts.entry(c).or_insert(0) += 1;
}
// counts[&'l'] == 2
```

A `HashMap` has **no defined order**. To present results predictably, collect them into a `Vec` and sort:

```rust
let mut pairs: Vec<(char, usize)> =
    counts.into_iter().collect();
// biggest count first
pairs.sort_by(|a, b| b.1.cmp(&a.1));
```

## Your task

Implement `word_frequencies(text)`:

1. Split `text` on whitespace.
2. For each word, trim any non-alphanumeric characters from **both ends** and lowercase it. Skip words that end up empty.
3. Count how often each word appears.
4. Return `(word, count)` pairs sorted by count **descending**, ties broken alphabetically **ascending**.

```text
"the cat and the hat"
  ->  [("the", 2), ("and", 1), ("cat", 1), ("hat", 1)]
```
