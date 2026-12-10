---
title: Variables and Types
summary: Immutability, numeric types and functions that return a value.
kind: tests
difficulty: easy
xp: 10
hints:
  - 'Both sides of an arithmetic operator must have the same type. For `f64`, write `9.0`, not `9`.'
  - 'Do not put a semicolon after the last expression, it becomes the return value.'
---

Variables are **immutable by default**. Add `mut` when you really want to change them:

```rust
let x = 5;
// x = 6;   // error: assigned twice
let mut y = 5;
y = 6;             // fine
```

Rust is statically typed, but the compiler can usually infer the type. Numbers come in many flavours (`i32`, `u8`, `u64`, `f32`, `f64`, ...) and Rust never mixes them silently:

```rust
let celsius: f64 = 21.5;
let doubled = celsius * 2.0;   // 2.0, not 2
```

A function body ends with an **expression** (no semicolon) and that value is returned:

```rust
fn double(x: i32) -> i32 {
    x * 2
}
```

## Your task

Implement `celsius_to_fahrenheit` using the formula `F = C × 9/5 + 32`.

| Input    | Output   |
|----------|----------|
| `0.0`    | `32.0`   |
| `100.0`  | `212.0`  |
| `-40.0`  | `-40.0`  |
