#include <iostream>

int main() {
    long long a, b, m;
    std::cin >> a >> b >> m;
    auto pow = [m](long long base, long long exponent) {
        long long r = 1 % m;
        base %= m;
        for (long long step = exponent; step > 0; step -= 1) r = r * base % m;
        return r;
    };
    std::cout << pow(a, b) << '\n';
}
