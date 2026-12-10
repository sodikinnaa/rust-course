fn capitalize(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + &chars.as_str().to_lowercase(),
        None => String::new(),
    }
}

pub fn tidy_names(names: &mut Vec<String>) {
    for name in names.iter_mut() {
        *name = capitalize(name.trim());
    }
    names.retain(|n| !n.is_empty());
}
