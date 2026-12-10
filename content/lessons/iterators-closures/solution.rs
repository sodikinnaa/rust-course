pub fn sum_of_even_squares(values: &[i32]) -> i32 {
    values.iter().filter(|&&v| v % 2 == 0).map(|&v| v * v).sum()
}

pub fn long_word_lengths(text: &str, min_len: usize) -> Vec<usize> {
    text.split_whitespace()
        .map(|w| w.chars().count())
        .filter(|&n| n >= min_len)
        .collect()
}
