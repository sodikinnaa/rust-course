---
title: Mutable References
summary: Change data in place through &mut, safely.
kind: tests
difficulty: medium
xp: 20
hints:
  - '`names.iter_mut()` gives you `&mut String` for each element. Assign through it with `*name = ...`.'
  - '`names.retain(|n| !n.is_empty())` removes every element for which the closure returns false.'
  - 'To capitalize, take the first `char` from `s.chars()`, call `.to_uppercase()` on it and append the rest.'
---

A `&mut T` lets a function **change** a value it does not own:

```rust
fn add_exclamation(s: &mut String) {
    s.push('!');
}

let mut text = String::from("hi");
add_exclamation(&mut text);   // text is now "hi!"
```

The borrow checker enforces one rule that prevents data races and a whole class of bugs: at any moment you may have **either** any number of shared references (`&T`) **or** exactly one mutable reference (`&mut T`), never both.

To change every element of a vector in place, borrow each one mutably:

```rust
let mut v = vec![1, 2, 3];
for x in v.iter_mut() {
    *x *= 10;   // `*` follows the reference
}
```

`Vec::retain` keeps only the elements for which a closure returns `true`.

## Your task

Implement `tidy_names(names: &mut Vec<String>)`. Modify the vector in place:

1. Trim whitespace from every name.
2. Capitalize the first letter and lowercase the rest (`"GRACE"` becomes `"Grace"`).
3. Remove names that are empty after trimming.

The remaining names keep their original order.

```text
[" ada ", "GRACE", "", "linus"]
  ->  ["Ada", "Grace", "Linus"]
```
