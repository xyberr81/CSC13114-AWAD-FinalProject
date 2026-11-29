// Takes 384 MiB: more than the 256 MB of memory, less than memory plus Docker's default swap
// (another 256 MB). Writes every page and reads it back, so the compiler cannot drop the allocation.
// It only fits if swap is outside the limit.
#include <iostream>
#include <vector>

int main() {
  const std::size_t size = std::size_t(384) << 20;
  std::vector<unsigned char> block(size);
  for (std::size_t i = 0; i < size; i += 4096) block[i] = static_cast<unsigned char>(i >> 12 | 1);
  unsigned long sum = 0;
  for (std::size_t i = 0; i < size; i += 4096) sum += block[i];
  std::cout << (sum > 0 ? "allocated" : "empty") << "\n";
}
