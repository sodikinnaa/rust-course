#[test]
fn hidden_1() {
    assert_close(area(&Shape::Triangle { base: 3.0, height: 4.0 }), 6.0);
}

#[test]
fn hidden_2() {
    assert_close(area(&Shape::Circle { radius: 2.0 }), 4.0 * std::f64::consts::PI);
}

#[test]
fn hidden_3() {
    assert_close(area(&Shape::Rectangle { width: 0.0, height: 10.0 }), 0.0);
}

#[test]
fn hidden_4() {
    assert_eq!(name(&Shape::Rectangle { width: 1.0, height: 1.0 }), "rectangle");
}

#[test]
fn hidden_5() {
    assert_eq!(name(&Shape::Triangle { base: 1.0, height: 1.0 }), "triangle");
}

#[test]
fn hidden_6() {
    let shapes = [
        Shape::Circle { radius: 1.0 },
        Shape::Rectangle { width: 2.0, height: 2.0 },
        Shape::Triangle { base: 2.0, height: 2.0 },
    ];
    let names: Vec<&str> = shapes.iter().map(name).collect();
    assert_eq!(names, vec!["circle", "rectangle", "triangle"]);
}
