pub enum Shape {
    Circle { radius: f64 },
    Rectangle { width: f64, height: f64 },
    Triangle { base: f64, height: f64 },
}

pub fn area(shape: &Shape) -> f64 {
    todo!()
}

pub fn name(shape: &Shape) -> &'static str {
    todo!()
}
