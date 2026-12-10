---
title: Hello, Rustacean!
summary: Write and run your very first Rust program.
kind: stdout
difficulty: easy
xp: 10
hints:
  - '`println!` ends with an exclamation mark because it is a macro, not a regular function.'
  - 'Text is written between double quotes: `"like this"`. Every statement ends with a semicolon.'
---

Every Rust program starts at a function called `main`. When the program runs, Rust calls `main` and executes the statements inside it, top to bottom.

```rust
fn main() {
    println!("Rust is fun!");
}
```

`println!` is a **macro** (you can tell by the `!`). It prints text followed by a new line.

## Your task

Make the program print exactly this line:

```text
Hello, Rustacean!
```

Press **Run** to see what your program prints. When it looks right, press **Submit**.
