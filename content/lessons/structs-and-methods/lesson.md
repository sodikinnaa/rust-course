---
title: Structs and Methods
summary: Group data together and attach behaviour to it.
kind: tests
difficulty: medium
xp: 20
hints:
  - 'Inside `impl`, `Self` is shorthand for the type, so `Self { width, height }` builds a value.'
  - 'Methods that only read take `&self`. Methods that change the value take `&mut self`.'
  - '`can_hold` compares `self.width` with `other.width` and `self.height` with `other.height`.'
---

A **struct** groups related values under names:

```rust
pub struct Point {
    x: i32,
    y: i32,
}
```

Behaviour lives in an `impl` block. A function **without** `self` is an *associated function* (called with `::`, often used as a constructor). A function **with** `self` is a *method* (called with `.`):

```rust
impl Point {
    pub fn new(x: i32, y: i32) -> Self {
        Self { x, y }   // field init shorthand
    }

    pub fn manhattan(&self) -> i32 {   // read-only
        self.x.abs() + self.y.abs()
    }

    pub fn shift(&mut self, dx: i32) { // may change it
        self.x += dx;
    }
}

let mut p = Point::new(3, -4);
p.shift(2);
assert_eq!(p.manhattan(), 9);
```

## Your task

Fill in the five methods of `Rectangle`:

- `new(width, height)` builds a rectangle.
- `area()` returns `width * height`.
- `is_square()` is true when both sides are equal.
- `can_hold(&other)` is true when `self` is **strictly** bigger than `other` in *both* dimensions.
- `scale(factor)` multiplies both sides by `factor`, **in place**.
