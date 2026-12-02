#include <iostream>

struct Modulus {
    long long m;

    long long pow(long long a, long long b) const {
        if (b == 0) return 1 % m;
        long long half = pow(a, b / 2);
        long long r = half * half % m;
        return b % 2 == 1 ? r * (a % m) % m : r;
    }
};

int main() {
    long long a, b, m;
    std::cin >> a >> b >> m;
    Modulus mod{m};
    std::cout << mod.pow(a, b) << '\n';
}
