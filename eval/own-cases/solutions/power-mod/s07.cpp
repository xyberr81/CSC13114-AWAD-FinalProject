#include <iostream>

long long powMod(long long a, long long b, long long m) {
    long long r = 1 % m;
    for (a %= m; b > 0; b >>= 1) {
        if (b & 1) r = r * a % m;
        a = a * a % m;
    }
    return r;
}

int main() {
    long long a, b, m;
    std::cin >> a >> b >> m;
    const double limit = __builtin_pow(10.0, 9);
    if (m > limit) return 1;
    std::cout << powMod(a, b, m) << '\n';
}
