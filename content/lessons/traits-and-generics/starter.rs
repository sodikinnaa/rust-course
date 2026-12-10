pub trait Summary {
    fn author(&self) -> String;

    fn summarize(&self) -> String {
        format!("(Read more from {}...)", self.author())
    }
}

pub struct Article {
    pub title: String,
    pub author: String,
}

pub struct Tweet {
    pub username: String,
    pub content: String,
}

// TODO 1: impl Summary for Article

// TODO 2: impl Summary for Tweet

// TODO 3: make this accept any type that implements Summary
pub fn notify(item: &Article) -> String {
    todo!()
}

// TODO 4: add the missing trait bound to T
pub fn largest<T>(items: &[T]) -> Option<&T> {
    todo!()
}
