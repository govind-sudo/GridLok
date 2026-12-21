export default [
  {
    title: 'Bandwidth Window Surge',
    slug: 'bandwidth-window-surge',
    difficulty: 'medium',
    points: 2,
    topics: ['arrays', 'two-pointers', 'sliding-window'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'maxBandwidthWindow',
    params: [
      { name: 'packets', type: 'int[]' },
      { name: 'k', type: 'long' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of positive packet sizes `packets` and a buffer cap `k`, return the maximum length of a contiguous subarray whose sum does not exceed `k`.',
    constraints: ['1 <= packets.length <= 10^5', '1 <= packets[i] <= 10^6', '1 <= k <= 10^12'],
    examples: [
      { input: 'packets = [2, 1, 5, 1, 3, 2], k = 8', output: '3', explanation: 'Subarray [2, 1, 5] sums to 8 with length 3.' },
      { input: 'packets = [4, 5, 6, 7], k = 3', output: '0', explanation: 'Every packet exceeds k = 3.' },
    ],
    testCases: [
      { input: { packets: [2, 1, 5, 1, 3, 2], k: 8 }, expected: 3, isHidden: false },
      { input: { packets: [4, 5, 6, 7], k: 3 }, expected: 0, isHidden: false },
      { input: { packets: [10], k: 10 }, expected: 1, isHidden: false },
      { input: { packets: [1, 2, 3, 4, 5], k: 10 }, expected: 4, isHidden: true },
      { input: { packets: [3, 3, 3, 3, 3], k: 15 }, expected: 5, isHidden: true },
      { input: { packets: [5, 1, 1, 1, 1, 1, 5], k: 5 }, expected: 5, isHidden: true },
      { input: { packets: [100, 1, 1, 100], k: 2 }, expected: 2, isHidden: true },
      { input: { packets: new Array(20000).fill(1), k: 15000 }, expected: 15000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxBandwidthWindow(self, packets: List[int], k: int) -> int:
        left = total = best = 0
        for right, x in enumerate(packets):
            total += x
            while total > k and left <= right:
                total -= packets[left]
                left += 1
            best = max(best, right - left + 1)
        return best`,
    bruteForcePy: `class Solution:
    def maxBandwidthWindow(self, packets: List[int], k: int) -> int:
        best = 0
        n = len(packets)
        for i in range(n):
            s = 0
            for j in range(i, n):
                s += packets[j]
                if s <= k:
                    best = max(best, j - i + 1)
                else:
                    break
        return best`,
    fuzz: (rng) => ({
      packets: rng.intArray(rng.int(1, 25), 1, 15),
      k: rng.int(1, 50),
    }),
  },
  {
    title: 'Unique Cipher Span',
    slug: 'unique-cipher-span',
    difficulty: 'medium',
    points: 2,
    topics: ['strings', 'hash-maps', 'sliding-window'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'longestUniqueSpan',
    params: [{ name: 's', type: 'string' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an encrypted token string `s`, return the length of the longest contiguous substring containing no repeated characters.',
    constraints: ['1 <= s.length <= 10^5', 'ASCII characters'],
    examples: [
      { input: 's = "abcabcbb"', output: '3', explanation: 'Longest unique substring is "abc" of length 3.' },
      { input: 's = "bbbbb"', output: '1', explanation: 'Only one "b" can be included.' },
    ],
    testCases: [
      { input: { s: 'abcabcbb' }, expected: 3, isHidden: false },
      { input: { s: 'bbbbb' }, expected: 1, isHidden: false },
      { input: { s: 'a' }, expected: 1, isHidden: false },
      { input: { s: 'pwwkew' }, expected: 3, isHidden: true },
      { input: { s: 'gridlok' }, expected: 7, isHidden: true },
      { input: { s: 'dvdf' }, expected: 3, isHidden: true },
      { input: { s: 'abba' }, expected: 2, isHidden: true },
      { input: { s: 'abcdefghij'.repeat(2000) }, expected: 10, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def longestUniqueSpan(self, s: str) -> int:
        last = {}
        left = best = 0
        for right, ch in enumerate(s):
            if ch in last and last[ch] >= left:
                left = last[ch] + 1
            last[ch] = right
            best = max(best, right - left + 1)
        return best`,
    bruteForcePy: `class Solution:
    def longestUniqueSpan(self, s: str) -> int:
        best = 0
        n = len(s)
        for i in range(n):
            seen = set()
            for j in range(i, n):
                if s[j] in seen:
                    break
                seen.add(s[j])
                best = max(best, j - i + 1)
        return best`,
    fuzz: (rng) => ({ s: rng.str(rng.int(1, 25), 'abcdef') }),
  },
  {
    title: 'Server Rack Triplets',
    slug: 'server-rack-triplets',
    difficulty: 'medium',
    points: 2,
    topics: ['arrays', 'two-pointers', 'sorting'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n^2)',
    functionName: 'countRackTriplets',
    params: [
      { name: 'nums', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an integer array `nums` of rack loads and an integer `target`, return the count of unique value triplets `(a, b, c)` with `a <= b <= c` formed from three distinct indices in `nums` such that `a + b + c == target`.',
    constraints: ['3 <= nums.length <= 3000', '-10^6 <= nums[i], target <= 10^6'],
    examples: [
      { input: 'nums = [-1, 0, 1, 2, -1, -4], target = 0', output: '2', explanation: 'Unique triplets are (-1, -1, 2) and (-1, 0, 1).' },
      { input: 'nums = [1, 2, 3, 4], target = 10', output: '0', explanation: 'Maximum triplet sum is 9 < 10.' },
    ],
    testCases: [
      { input: { nums: [-1, 0, 1, 2, -1, -4], target: 0 }, expected: 2, isHidden: false },
      { input: { nums: [1, 2, 3, 4], target: 10 }, expected: 0, isHidden: false },
      { input: { nums: [0, 0, 0], target: 0 }, expected: 1, isHidden: false },
      { input: { nums: [0, 0, 0, 0, 0], target: 0 }, expected: 1, isHidden: true },
      { input: { nums: [1, 1, 2, 2, 2, 3, 3], target: 6 }, expected: 2, isHidden: true },
      { input: { nums: [0, 1, 2, 3, 4, 5], target: 5 }, expected: 2, isHidden: true },
      { input: { nums: [-2, 0, 1, 1, 2], target: 0 }, expected: 2, isHidden: true },
      { input: { nums: new Array(1000).fill(1), target: 3 }, expected: 1, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countRackTriplets(self, nums: List[int], target: int) -> int:
        a = sorted(nums)
        n = len(a)
        cnt = 0
        for i in range(n - 2):
            if i > 0 and a[i] == a[i - 1]:
                continue
            l, r = i + 1, n - 1
            while l < r:
                s = a[i] + a[l] + a[r]
                if s == target:
                    cnt += 1
                    l += 1
                    r -= 1
                    while l < r and a[l] == a[l - 1]:
                        l += 1
                    while l < r and a[r] == a[r + 1]:
                        r -= 1
                elif s < target:
                    l += 1
                else:
                    r -= 1
        return cnt`,
    bruteForcePy: `class Solution:
    def countRackTriplets(self, nums: List[int], target: int) -> int:
        n = len(nums)
        seen = set()
        for i in range(n):
            for j in range(i + 1, n):
                for k in range(j + 1, n):
                    if nums[i] + nums[j] + nums[k] == target:
                        seen.add(tuple(sorted((nums[i], nums[j], nums[k]))))
        return len(seen)`,
    fuzz: (rng) => ({
      nums: rng.intArray(rng.int(3, 14), -6, 6),
      target: rng.int(-8, 8),
    }),
  },
  {
    title: 'Cluster Anagram Buckets',
    slug: 'cluster-anagram-buckets',
    difficulty: 'medium',
    points: 2,
    topics: ['strings', 'hash-maps'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n * k)',
    functionName: 'largestAnagramBucket',
    params: [{ name: 'tags', type: 'string[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'You are given an array of lowercase service `tags`. Two tags belong to the same bucket if one is an anagram of the other. Return the size of the largest bucket.',
    constraints: ['1 <= tags.length <= 10^4', '1 <= tags[i].length <= 50'],
    examples: [
      { input: 'tags = ["eat", "tea", "tan", "ate", "nat", "bat"]', output: '3', explanation: 'Largest bucket is ["eat", "tea", "ate"].' },
      { input: 'tags = ["abc", "def", "ghi"]', output: '1', explanation: 'All tags are distinct buckets.' },
    ],
    testCases: [
      { input: { tags: ['eat', 'tea', 'tan', 'ate', 'nat', 'bat'] }, expected: 3, isHidden: false },
      { input: { tags: ['abc', 'def', 'ghi'] }, expected: 1, isHidden: false },
      { input: { tags: ['solo'] }, expected: 1, isHidden: false },
      { input: { tags: ['code', 'deco', 'odce', 'node', 'done'] }, expected: 3, isHidden: true },
      { input: { tags: ['aabb', 'abab', 'bbaa', 'baab'] }, expected: 4, isHidden: true },
      { input: { tags: ['a', 'a', 'b'] }, expected: 2, isHidden: true },
      { input: { tags: ['listen', 'silent', 'enlist', 'google'] }, expected: 3, isHidden: true },
      { input: { tags: Array.from({ length: 5000 }, (_, i) => (i % 2 === 0 ? 'abcd' : 'dcba')) }, expected: 5000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def largestAnagramBucket(self, tags: List[str]) -> int:
        groups = collections.Counter("".join(sorted(t)) for t in tags)
        return max(groups.values())`,
    bruteForcePy: `class Solution:
    def largestAnagramBucket(self, tags: List[str]) -> int:
        best = 0
        for i in range(len(tags)):
            si = sorted(tags[i])
            cnt = sum(1 for j in range(len(tags)) if sorted(tags[j]) == si)
            best = max(best, cnt)
        return best`,
    fuzz: (rng) => ({
      tags: Array.from({ length: rng.int(1, 15) }, () => rng.str(rng.int(1, 4), 'abc')),
    }),
  },
  {
    title: 'Energy Grid Climb',
    slug: 'energy-grid-climb',
    difficulty: 'medium',
    points: 2,
    topics: ['dp', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'minEnergyCost',
    params: [{ name: 'cost', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A sequence of `n` power relays has activation tolls `cost[0..n-1]`. You may enter at index `0` or index `1`. Whenever you stand on relay `i`, you pay `cost[i]` and can jump to `i + 1` or `i + 2`. Return the minimum total toll to reach index `n` or beyond.',
    constraints: ['2 <= cost.length <= 10^5', '0 <= cost[i] <= 10^4'],
    examples: [
      { input: 'cost = [10, 15, 20]', output: '15', explanation: 'Start at index 1 (cost 15) and jump +2 past the end.' },
      { input: 'cost = [1, 100, 1, 1, 1, 100, 1, 1, 100, 1]', output: '6', explanation: 'Optimal route costs 6.' },
    ],
    testCases: [
      { input: { cost: [10, 15, 20] }, expected: 15, isHidden: false },
      { input: { cost: [1, 100, 1, 1, 1, 100, 1, 1, 100, 1] }, expected: 6, isHidden: false },
      { input: { cost: [5, 3] }, expected: 3, isHidden: false },
      { input: { cost: [0, 0, 0, 0] }, expected: 0, isHidden: true },
      { input: { cost: [1, 2, 3, 4, 5] }, expected: 6, isHidden: true },
      { input: { cost: [10, 1, 10, 1, 10] }, expected: 2, isHidden: true },
      { input: { cost: [3, 10, 3, 10] }, expected: 6, isHidden: true },
      { input: { cost: new Array(20000).fill(1) }, expected: 10000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minEnergyCost(self, cost: List[int]) -> int:
        p2 = p1 = 0
        for i in range(2, len(cost) + 1):
            cur = min(p1 + cost[i - 1], p2 + cost[i - 2])
            p2, p1 = p1, cur
        return p1`,
    bruteForcePy: `class Solution:
    def minEnergyCost(self, cost: List[int]) -> int:
        n = len(cost)
        memo = {}
        def dfs(i):
            if i >= n:
                return 0
            if i in memo:
                return memo[i]
            memo[i] = cost[i] + min(dfs(i + 1), dfs(i + 2))
            return memo[i]
        return min(dfs(0), dfs(1))`,
    fuzz: (rng) => ({ cost: rng.intArray(rng.int(2, 20), 0, 30) }),
  },
  {
    title: 'Vault Subarray Sum Count',
    slug: 'vault-subarray-sum-count',
    difficulty: 'medium',
    points: 2,
    topics: ['arrays', 'hash-maps'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'countTargetSubarrays',
    params: [
      { name: 'nums', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an integer array `nums` (which may contain negative, zero, or positive values) and an integer `target`, return the total number of contiguous subarrays whose elements sum to `target`.',
    constraints: ['1 <= nums.length <= 10^5', '-10^4 <= nums[i] <= 10^4', '-10^9 <= target <= 10^9'],
    examples: [
      { input: 'nums = [1, 1, 1], target = 2', output: '2', explanation: 'Subarrays [0..1] and [1..2] sum to 2.' },
      { input: 'nums = [1, 2, 3], target = 3', output: '2', explanation: '[1, 2] and [3] sum to 3.' },
    ],
    testCases: [
      { input: { nums: [1, 1, 1], target: 2 }, expected: 2, isHidden: false },
      { input: { nums: [1, 2, 3], target: 3 }, expected: 2, isHidden: false },
      { input: { nums: [5], target: 5 }, expected: 1, isHidden: false },
      { input: { nums: [1, -1, 1, -1, 0], target: 0 }, expected: 7, isHidden: true },
      { input: { nums: [1, 2, 1, 2], target: 10 }, expected: 0, isHidden: true },
      { input: { nums: [-1, -1, 1, -2], target: -2 }, expected: 3, isHidden: true },
      { input: { nums: [0, 0, 0], target: 0 }, expected: 6, isHidden: true },
      { input: { nums: new Array(2000).fill(0), target: 0 }, expected: 2001000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countTargetSubarrays(self, nums: List[int], target: int) -> int:
        freq = {0: 1}
        prefix = cnt = 0
        for x in nums:
            prefix += x
            cnt += freq.get(prefix - target, 0)
            freq[prefix] = freq.get(prefix, 0) + 1
        return cnt`,
    bruteForcePy: `class Solution:
    def countTargetSubarrays(self, nums: List[int], target: int) -> int:
        n = len(nums)
        cnt = 0
        for i in range(n):
            s = 0
            for j in range(i, n):
                s += nums[j]
                if s == target:
                    cnt += 1
        return cnt`,
    fuzz: (rng) => ({
      nums: rng.intArray(rng.int(1, 20), -5, 5),
      target: rng.int(-6, 6),
    }),
  },
  {
    title: 'Prefix Exclude Product',
    slug: 'prefix-exclude-product',
    difficulty: 'medium',
    points: 2,
    topics: ['arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'productExceptSelfMod',
    params: [{ name: 'factors', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given an integer array `factors`, return an array `out` where `out[i]` equals the product of all elements of `factors` except `factors[i]`, taken modulo `10^9 + 7`. Compute this without using division.',
    constraints: ['2 <= factors.length <= 10^5', '0 <= factors[i] <= 10^4'],
    examples: [
      { input: 'factors = [1, 2, 3, 4]', output: '[24, 12, 8, 6]', explanation: 'Products excluding each index are 24, 12, 8, 6.' },
      { input: 'factors = [0, 3, 5]', output: '[15, 0, 0]', explanation: 'Only index 0 excludes the zero.' },
    ],
    testCases: [
      { input: { factors: [1, 2, 3, 4] }, expected: [24, 12, 8, 6], isHidden: false },
      { input: { factors: [0, 3, 5] }, expected: [15, 0, 0], isHidden: false },
      { input: { factors: [0, 0, 2] }, expected: [0, 0, 0], isHidden: false },
      { input: { factors: [5, 7] }, expected: [7, 5], isHidden: true },
      { input: { factors: [2, 2, 2, 2] }, expected: [8, 8, 8, 8], isHidden: true },
      { input: { factors: [10000, 10000, 10000] }, expected: [100000000, 100000000, 100000000], isHidden: true },
      { input: { factors: [1, 0, 1, 1] }, expected: [0, 1, 0, 0], isHidden: true },
      { input: { factors: new Array(10000).fill(2) }, expected: new Array(10000).fill(Number((2n ** 9999n) % 1000000007n)), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def productExceptSelfMod(self, factors: List[int]) -> List[int]:
        MOD = 10**9 + 7
        n = len(factors)
        out = [1] * n
        pref = 1
        for i in range(n):
            out[i] = pref
            pref = (pref * factors[i]) % MOD
        suff = 1
        for i in range(n - 1, -1, -1):
            out[i] = (out[i] * suff) % MOD
            suff = (suff * factors[i]) % MOD
        return out`,
    bruteForcePy: `class Solution:
    def productExceptSelfMod(self, factors: List[int]) -> List[int]:
        MOD = 10**9 + 7
        n = len(factors)
        out = []
        for i in range(n):
            p = 1
            for j in range(n):
                if i != j:
                    p = (p * factors[j]) % MOD
            out.append(p)
        return out`,
    fuzz: (rng) => ({ factors: rng.intArray(rng.int(2, 18), 0, 12) }),
  },
  {
    title: 'Longest Flipped Burst',
    slug: 'longest-flipped-burst',
    difficulty: 'medium',
    points: 2,
    topics: ['sliding-window', 'arrays', 'two-pointers'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'longestFlippedBurst',
    params: [
      { name: 'bits', type: 'int[]' },
      { name: 'flips', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given a binary telemetry array `bits` (`0`s and `1`s) and an allowance `flips`, you may override at most `flips` `0`s into `1`s. Return the maximum length of a contiguous segment of `1`s.',
    constraints: ['1 <= bits.length <= 10^5', '0 <= flips <= bits.length'],
    examples: [
      { input: 'bits = [1,1,1,0,0,0,1,1,1,1,0], flips = 2', output: '6', explanation: 'Flip the last two 0s in [0,1,1,1,1,0] to get 6 consecutive 1s.' },
      { input: 'bits = [0,0,0], flips = 1', output: '1', explanation: 'Can flip only one 0.' },
    ],
    testCases: [
      { input: { bits: [1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0], flips: 2 }, expected: 6, isHidden: false },
      { input: { bits: [0, 0, 0], flips: 1 }, expected: 1, isHidden: false },
      { input: { bits: [1, 1, 1], flips: 0 }, expected: 3, isHidden: false },
      { input: { bits: [0, 0, 0], flips: 0 }, expected: 0, isHidden: true },
      { input: { bits: [1, 0, 1, 0, 1], flips: 2 }, expected: 5, isHidden: true },
      { input: { bits: [0, 1, 1, 0, 1, 1, 1], flips: 1 }, expected: 6, isHidden: true },
      { input: { bits: [0], flips: 1 }, expected: 1, isHidden: true },
      { input: { bits: Array.from({ length: 20000 }, (_, i) => (i % 10 === 0 ? 0 : 1)), flips: 5 }, expected: 59, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def longestFlippedBurst(self, bits: List[int], flips: int) -> int:
        left = zeros = best = 0
        for right, b in enumerate(bits):
            if b == 0:
                zeros += 1
            while zeros > flips:
                if bits[left] == 0:
                    zeros -= 1
                left += 1
            best = max(best, right - left + 1)
        return best`,
    bruteForcePy: `class Solution:
    def longestFlippedBurst(self, bits: List[int], flips: int) -> int:
        n = len(bits)
        best = 0
        for i in range(n):
            z = 0
            for j in range(i, n):
                if bits[j] == 0:
                    z += 1
                if z > flips:
                    break
                best = max(best, j - i + 1)
        return best`,
    fuzz: (rng) => {
      const n = rng.int(1, 25);
      return { bits: rng.intArray(n, 0, 1), flips: rng.int(0, n) };
    },
  },
  {
    title: 'Container Reservoir Span',
    slug: 'container-reservoir-span',
    difficulty: 'medium',
    points: 2,
    topics: ['two-pointers', 'greedy', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'maxReservoirVolume',
    params: [{ name: 'walls', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Vertical coolant dividers stand at coordinates `0..n-1` with heights `walls[i]`. Choose two dividers `i < j` to form a rectangular tank maximizing `(j - i) * min(walls[i], walls[j])`. Return that maximum area.',
    constraints: ['2 <= walls.length <= 10^5', '0 <= walls[i] <= 10^4'],
    examples: [
      { input: 'walls = [1, 8, 6, 2, 5, 4, 8, 3, 7]', output: '49', explanation: 'Index 1 (height 8) and index 8 (height 7) yield (8 - 1) * 7 = 49.' },
      { input: 'walls = [1, 1]', output: '1', explanation: 'Width 1 * height 1 = 1.' },
    ],
    testCases: [
      { input: { walls: [1, 8, 6, 2, 5, 4, 8, 3, 7] }, expected: 49, isHidden: false },
      { input: { walls: [1, 1] }, expected: 1, isHidden: false },
      { input: { walls: [4, 3, 2, 1, 4] }, expected: 16, isHidden: false },
      { input: { walls: [0, 5, 0] }, expected: 0, isHidden: true },
      { input: { walls: [1, 2, 1] }, expected: 2, isHidden: true },
      { input: { walls: [10, 9, 8, 7, 6] }, expected: 24, isHidden: true },
      { input: { walls: [2, 3, 10, 5, 7, 8, 9] }, expected: 36, isHidden: true },
      { input: { walls: Array.from({ length: 20000 }, (_, i) => (i === 0 || i === 19999 ? 10000 : 1)) }, expected: 199990000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxReservoirVolume(self, walls: List[int]) -> int:
        l, r = 0, len(walls) - 1
        best = 0
        while l < r:
            area = (r - l) * min(walls[l], walls[r])
            if area > best:
                best = area
            if walls[l] < walls[r]:
                l += 1
            else:
                r -= 1
        return best`,
    bruteForcePy: `class Solution:
    def maxReservoirVolume(self, walls: List[int]) -> int:
        n = len(walls)
        best = 0
        for i in range(n):
            for j in range(i + 1, n):
                best = max(best, (j - i) * min(walls[i], walls[j]))
        return best`,
    fuzz: (rng) => ({ walls: rng.intArray(rng.int(2, 25), 0, 20) }),
  },
  {
    title: 'Modulo Subarray Batches',
    slug: 'modulo-subarray-batches',
    difficulty: 'medium',
    points: 2,
    topics: ['hash-maps', 'math', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'countDivisibleBatches',
    params: [
      { name: 'nums', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an integer array `nums` (which may include negative values) and a positive integer `k`, return the number of non-empty contiguous subarrays whose sum is divisible by `k`.',
    constraints: ['1 <= nums.length <= 10^5', '1 <= k <= 10^4', '-10^4 <= nums[i] <= 10^4'],
    examples: [
      { input: 'nums = [4, 5, 0, -2, -3, 1], k = 5', output: '7', explanation: '7 contiguous subarrays have a sum divisible by 5.' },
      { input: 'nums = [5], k = 9', output: '0', explanation: '5 is not divisible by 9.' },
    ],
    testCases: [
      { input: { nums: [4, 5, 0, -2, -3, 1], k: 5 }, expected: 7, isHidden: false },
      { input: { nums: [5], k: 9 }, expected: 0, isHidden: false },
      { input: { nums: [0], k: 3 }, expected: 1, isHidden: false },
      { input: { nums: [-1, 2, 9], k: 2 }, expected: 2, isHidden: true },
      { input: { nums: [2, -2, 2, -4], k: 6 }, expected: 2, isHidden: true },
      { input: { nums: [3, 3, 3], k: 3 }, expected: 6, isHidden: true },
      { input: { nums: [-5, 5], k: 5 }, expected: 3, isHidden: true },
      { input: { nums: new Array(2000).fill(5), k: 5 }, expected: 2001000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countDivisibleBatches(self, nums: List[int], k: int) -> int:
        freq = {0: 1}
        prefix = cnt = 0
        for x in nums:
            prefix = (prefix + x) % k
            cnt += freq.get(prefix, 0)
            freq[prefix] = freq.get(prefix, 0) + 1
        return cnt`,
    bruteForcePy: `class Solution:
    def countDivisibleBatches(self, nums: List[int], k: int) -> int:
        n = len(nums)
        cnt = 0
        for i in range(n):
            s = 0
            for j in range(i, n):
                s += nums[j]
                if s % k == 0:
                    cnt += 1
        return cnt`,
    fuzz: (rng) => ({
      nums: rng.intArray(rng.int(1, 20), -10, 10),
      k: rng.int(1, 8),
    }),
  },
];
