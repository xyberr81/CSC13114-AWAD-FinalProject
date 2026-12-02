#include <cmath>
#include <iostream>

using namespace std;

double (*raise)(double, double) = pow;

long long square(long long x, long long m) { return x * x % m; }

long long powMod(long long a, long long b, long long m) {
    if (b == 0) return 1 % m;
    long long half = square(powMod(a, b / 2, m), m);
    return b % 2 ? half * (a % m) % m : half;
}

int main() {
    long long a, b, m;
    cin >> a >> b >> m;
    if (m > raise(10.0, 9)) return 1;
    cout << powMod(a, b, m) << '\n';
}
