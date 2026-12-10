pub fn sum_of_multiples(limit: u32) -> u32 {
    let mut total = 0;
    for n in 1..limit {
        if n % 3 == 0 || n % 5 == 0 {
            total += n;
        }
    }
    total
}
