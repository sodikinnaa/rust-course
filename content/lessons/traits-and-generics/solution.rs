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

impl Summary for Article {
    fn author(&self) -> String {
        self.author.clone()
    }
}

impl Summary for Tweet {
    fn author(&self) -> String {
        format!("@{}", self.username)
    }

    fn summarize(&self) -> String {
        format!("@{}: {}", self.username, self.content)
    }
}

pub fn notify(item: &impl Summary) -> String {
    format!("Breaking news! {}", item.summarize())
}

pub fn largest<T: PartialOrd>(items: &[T]) -> Option<&T> {
    let mut best = items.first()?;
    for item in items {
        if item > best {
            best = item;
        }
    }
    Some(best)
}
