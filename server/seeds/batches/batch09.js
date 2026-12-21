export default [
  {
    title: 'Non-Adjacent Node Harvest',
    slug: 'non-adjacent-node-harvest',
    difficulty: 'medium',
    points: 2,
    topics: ['dp', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'maxNonAdjacentLoad',
    params: [{ name: 'values', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Nodes along a linear bus hold reserve power `values[i]`. Activating any two adjacent nodes triggers a breaker trip. Return the maximum total reserve power you can harvest without activating two adjacent nodes.',
    constraints: ['1 <= values.length <= 10^5', '0 <= values[i] <= 10^4'],
    examples: [
      { input: 'values = [1, 2, 3, 1]', output: '4', explanation: 'Pick index 0 (1) and index 2 (3) for 4.' },
      { input: 'values = [2, 7, 9, 3, 1]', output: '12', explanation: 'Pick 2 + 9 + 1 = 12.' },
    ],
    testCases: [
      { input: { values: [1, 2, 3, 1] }, expected: 4, isHidden: false },
      { input: { values: [2, 7, 9, 3, 1] }, expected: 12, isHidden: false },
      { input: { values: [5] }, expected: 5, isHidden: false },
      { input: { values: [2, 1, 1, 2] }, expected: 4, isHidden: true },
      { input: { values: [0, 0, 0] }, expected: 0, isHidden: true },
      { input: { values: [10, 5] }, expected: 10, isHidden: true },
      { input: { values: [5, 10] }, expected: 10, isHidden: true },
      { input: { values: new Array(20000).fill(5) }, expected: 50000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxNonAdjacentLoad(self, values: List[int]) -> int:
        rob1 = rob2 = 0
        for x in values:
            nxt = max(rob2, rob1 + x)
            rob1, rob2 = rob2, nxt
        return rob2`,
    bruteForcePy: `class Solution:
    def maxNonAdjacentLoad(self, values: List[int]) -> int:
        n = len(values)
        memo = {}
        def dfs(i):
            if i >= n:
                return 0
            if i in memo:
                return memo[i]
            memo[i] = max(dfs(i + 1), values[i] + dfs(i + 2))
            return memo[i]
        return dfs(0)`,
    fuzz: (rng) => ({ values: rng.intArray(rng.int(1, 20), 0, 30) }),
  },
  {
    title: 'Packet Bundle Minimum',
    slug: 'packet-bundle-minimum',
    difficulty: 'medium',
    points: 2,
    topics: ['dp', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n * target)',
    functionName: 'minPacketBundles',
    params: [
      { name: 'sizes', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Packet templates come in positive integer sizes `sizes` with unlimited supply of each template. Return the minimum number of templates required to sum to `target`, or `-1` if `target` cannot be formed.',
    constraints: ['1 <= sizes.length <= 20', '1 <= sizes[i] <= 10^4', '0 <= target <= 10^4'],
    examples: [
      { input: 'sizes = [1, 2, 5], target = 11', output: '3', explanation: '5 + 5 + 1 = 11 uses 3 templates.' },
      { input: 'sizes = [2], target = 3', output: '-1', explanation: 'Cannot form 3 with size 2.' },
    ],
    testCases: [
      { input: { sizes: [1, 2, 5], target: 11 }, expected: 3, isHidden: false },
      { input: { sizes: [2], target: 3 }, expected: -1, isHidden: false },
      { input: { sizes: [1], target: 0 }, expected: 0, isHidden: false },
      { input: { sizes: [1, 3, 4], target: 6 }, expected: 2, isHidden: true },
      { input: { sizes: [2, 5, 10, 1], target: 27 }, expected: 4, isHidden: true },
      { input: { sizes: [3, 7], target: 5 }, expected: -1, isHidden: true },
      { input: { sizes: [186, 419, 83, 408], target: 6249 }, expected: 20, isHidden: true },
      { input: { sizes: [1, 5, 10, 25], target: 10000 }, expected: 400, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minPacketBundles(self, sizes: List[int], target: int) -> int:
        INF = target + 1
        dp = [INF] * (target + 1)
        dp[0] = 0
        for s in sizes:
            for x in range(s, target + 1):
                if dp[x - s] + 1 < dp[x]:
                    dp[x] = dp[x - s] + 1
        return -1 if dp[target] > target else dp[target]`,
    bruteForcePy: `class Solution:
    def minPacketBundles(self, sizes: List[int], target: int) -> int:
        if target == 0:
            return 0
        q = collections.deque([(0, 0)])
        seen = {0}
        while q:
            cur, steps = q.popleft()
            for s in sizes:
                nxt = cur + s
                if nxt == target:
                    return steps + 1
                if nxt < target and nxt not in seen:
                    seen.add(nxt)
                    q.append((nxt, steps + 1))
        return -1`,
    fuzz: (rng) => ({
      sizes: rng.intArray(rng.int(1, 5), 1, 10),
      target: rng.int(0, 35),
    }),
  },
  {
    title: 'Longest Increasing Telemetry',
    slug: 'longest-increasing-telemetry',
    difficulty: 'medium',
    points: 2,
    topics: ['dp', 'binary-search', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log n)',
    functionName: 'longestIncreasingSpan',
    params: [{ name: 'readings', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an integer array `readings`, return the length of the longest strictly increasing subsequence (elements need not be contiguous).',
    constraints: ['1 <= readings.length <= 10^4', '-10^6 <= readings[i] <= 10^6'],
    examples: [
      { input: 'readings = [10, 9, 2, 5, 3, 7, 101, 18]', output: '4', explanation: 'Subsequence [2, 3, 7, 101] has length 4.' },
      { input: 'readings = [7, 7, 7, 7]', output: '1', explanation: 'Strictly increasing requires <.' },
    ],
    testCases: [
      { input: { readings: [10, 9, 2, 5, 3, 7, 101, 18] }, expected: 4, isHidden: false },
      { input: { readings: [7, 7, 7, 7] }, expected: 1, isHidden: false },
      { input: { readings: [0, 1, 0, 3, 2, 3] }, expected: 4, isHidden: false },
      { input: { readings: [5] }, expected: 1, isHidden: true },
      { input: { readings: [5, 4, 3, 2, 1] }, expected: 1, isHidden: true },
      { input: { readings: [1, 2, 3, 4, 5] }, expected: 5, isHidden: true },
      { input: { readings: [4, 10, 4, 3, 8, 9] }, expected: 3, isHidden: true },
      { input: { readings: Array.from({ length: 5000 }, (_, i) => i) }, expected: 5000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def longestIncreasingSpan(self, readings: List[int]) -> int:
        tails = []
        for x in readings:
            idx = bisect.bisect_left(tails, x)
            if idx == len(tails):
                tails.append(x)
            else:
                tails[idx] = x
        return len(tails)`,
    bruteForcePy: `class Solution:
    def longestIncreasingSpan(self, readings: List[int]) -> int:
        n = len(readings)
        dp = [1] * n
        for i in range(n):
            for j in range(i):
                if readings[j] < readings[i]:
                    dp[i] = max(dp[i], dp[j] + 1)
        return max(dp)`,
    fuzz: (rng) => ({ readings: rng.intArray(rng.int(1, 20), -15, 15) }),
  },
  {
    title: 'Grid Obstacle Routes',
    slug: 'grid-obstacle-routes',
    difficulty: 'medium',
    points: 2,
    topics: ['dp', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(m * n)',
    functionName: 'countSafeGridRoutes',
    params: [{ name: 'grid', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A signal packet starts at `(0, 0)` of an `m x n` matrix `grid` and can only step right or down toward `(m - 1, n - 1)`. Cells with `1` are blocked barriers and `0` are open. Return the number of distinct open paths (guaranteed to fit in a 32-bit signed integer).',
    constraints: ['1 <= m, n <= 100', 'grid[i][j] in {0, 1}'],
    examples: [
      { input: 'grid = [[0,0,0],[0,1,0],[0,0,0]]', output: '2', explanation: 'Right-Right-Down-Down or Down-Down-Right-Right.' },
      { input: 'grid = [[0,1],[0,0]]', output: '1', explanation: 'Only Down-Right is unobstructed.' },
    ],
    testCases: [
      { input: { grid: [[0, 0, 0], [0, 1, 0], [0, 0, 0]] }, expected: 2, isHidden: false },
      { input: { grid: [[0, 1], [0, 0]] }, expected: 1, isHidden: false },
      { input: { grid: [[1, 0]] }, expected: 0, isHidden: false },
      { input: { grid: [[0]] }, expected: 1, isHidden: true },
      { input: { grid: [[0, 0], [0, 1]] }, expected: 0, isHidden: true },
      { input: { grid: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] }, expected: 6, isHidden: true },
      { input: { grid: [[0, 1, 0], [1, 0, 0], [0, 0, 0]] }, expected: 0, isHidden: true },
      { input: { grid: Array.from({ length: 16 }, () => new Array(16).fill(0)) }, expected: 155117520, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countSafeGridRoutes(self, grid: List[List[int]]) -> int:
        m, n = len(grid), len(grid[0])
        if grid[0][0] == 1 or grid[m - 1][n - 1] == 1:
            return 0
        dp = [0] * n
        dp[0] = 1
        for r in range(m):
            for c in range(n):
                if grid[r][c] == 1:
                    dp[c] = 0
                elif c > 0:
                    dp[c] += dp[c - 1]
        return dp[-1]`,
    bruteForcePy: `class Solution:
    def countSafeGridRoutes(self, grid: List[List[int]]) -> int:
        m, n = len(grid), len(grid[0])
        memo = {}
        def dfs(r, c):
            if r >= m or c >= n or grid[r][c] == 1:
                return 0
            if r == m - 1 and c == n - 1:
                return 1
            if (r, c) in memo:
                return memo[(r, c)]
            memo[(r, c)] = dfs(r + 1, c) + dfs(r, c + 1)
            return memo[(r, c)]
        return dfs(0, 0)`,
    fuzz: (rng) => {
      const m = rng.int(1, 6);
      const n = rng.int(1, 6);
      return { grid: Array.from({ length: m }, () => Array.from({ length: n }, () => (rng.bool(0.25) ? 1 : 0))) };
    },
  },
  {
    title: 'Equal Load Partition',
    slug: 'equal-load-partition',
    difficulty: 'medium',
    points: 2,
    topics: ['dp', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n * sum)',
    functionName: 'canBalanceLoads',
    params: [{ name: 'loads', type: 'int[]' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Given an array of positive integer task loads `loads`, return `true` if `loads` can be partitioned into two subsets whose sums are exactly equal.',
    constraints: ['1 <= loads.length <= 200', '1 <= loads[i] <= 100'],
    examples: [
      { input: 'loads = [1, 5, 11, 5]', output: 'true', explanation: '[1, 5, 5] and [11] both sum to 11.' },
      { input: 'loads = [1, 2, 3, 5]', output: 'false', explanation: 'Total sum 11 is odd.' },
    ],
    testCases: [
      { input: { loads: [1, 5, 11, 5] }, expected: true, isHidden: false },
      { input: { loads: [1, 2, 3, 5] }, expected: false, isHidden: false },
      { input: { loads: [1] }, expected: false, isHidden: false },
      { input: { loads: [2, 2] }, expected: true, isHidden: true },
      { input: { loads: [1, 2, 5] }, expected: false, isHidden: true },
      { input: { loads: [3, 3, 3, 4, 5] }, expected: true, isHidden: true },
      { input: { loads: [100, 100, 100, 100] }, expected: true, isHidden: true },
      { input: { loads: new Array(200).fill(2) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def canBalanceLoads(self, loads: List[int]) -> bool:
        total = sum(loads)
        if total % 2 == 1:
            return False
        half = total // 2
        bits = 1
        for x in loads:
            bits |= (bits << x)
        return ((bits >> half) & 1) == 1`,
    bruteForcePy: `class Solution:
    def canBalanceLoads(self, loads: List[int]) -> bool:
        total = sum(loads)
        if total % 2 == 1:
            return False
        half = total // 2
        dp = [False] * (half + 1)
        dp[0] = True
        for x in loads:
            for s in range(half, x - 1, -1):
                if dp[s - x]:
                    dp[s] = True
        return dp[half]`,
    fuzz: (rng) => ({ loads: rng.intArray(rng.int(1, 14), 1, 20) }),
  },
  {
    title: 'Word Segment Match',
    slug: 'word-segment-match',
    difficulty: 'medium',
    points: 2,
    topics: ['dp', 'strings', 'hash-maps'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n^2)',
    functionName: 'canSegmentStream',
    params: [
      { name: 'stream', type: 'string' },
      { name: 'tokens', type: 'string[]' },
    ],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Given a command stream string `stream` and a dictionary of valid opcodes `tokens`, return `true` if `stream` can be segmented into a sequence of one or more dictionary opcodes (opcodes may be reused).',
    constraints: ['1 <= stream.length <= 500', '1 <= tokens.length <= 500'],
    examples: [
      { input: 'stream = "gridlok", tokens = ["grid", "lok"]', output: 'true', explanation: '"grid" + "lok" forms "gridlok".' },
      { input: 'stream = "catsandog", tokens = ["cats", "dog", "sand", "and", "cat"]', output: 'false', explanation: 'Leftover characters cannot be matched.' },
    ],
    testCases: [
      { input: { stream: 'gridlok', tokens: ['grid', 'lok'] }, expected: true, isHidden: false },
      { input: { stream: 'catsandog', tokens: ['cats', 'dog', 'sand', 'and', 'cat'] }, expected: false, isHidden: false },
      { input: { stream: 'applepenapple', tokens: ['apple', 'pen'] }, expected: true, isHidden: false },
      { input: { stream: 'a', tokens: ['a'] }, expected: true, isHidden: true },
      { input: { stream: 'a', tokens: ['b'] }, expected: false, isHidden: true },
      { input: { stream: 'aaaaaaa', tokens: ['aaaa', 'aaa'] }, expected: true, isHidden: true },
      { input: { stream: 'cars', tokens: ['car', 'ca', 'rs'] }, expected: true, isHidden: true },
      { input: { stream: 'a'.repeat(300), tokens: ['a', 'aa', 'aaa', 'aaaa'] }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def canSegmentStream(self, stream: str, tokens: List[str]) -> bool:
        word_set = set(tokens)
        n = len(stream)
        dp = [False] * (n + 1)
        dp[0] = True
        max_len = max((len(w) for w in word_set), default=0)
        for i in range(1, n + 1):
            for l in range(1, min(i, max_len) + 1):
                if dp[i - l] and stream[i - l:i] in word_set:
                    dp[i] = True
                    break
        return dp[n]`,
    bruteForcePy: `class Solution:
    def canSegmentStream(self, stream: str, tokens: List[str]) -> bool:
        word_set = set(tokens)
        n = len(stream)
        memo = {}
        def dfs(i):
            if i == n:
                return True
            if i in memo:
                return memo[i]
            for w in word_set:
                if stream.startswith(w, i) and dfs(i + len(w)):
                    memo[i] = True
                    return True
            memo[i] = False
            return False
        return dfs(0)`,
    fuzz: (rng) => ({
      stream: rng.str(rng.int(1, 14), 'abc'),
      tokens: Array.from({ length: rng.int(1, 5) }, () => rng.str(rng.int(1, 4), 'abc')),
    }),
  },
  {
    title: 'Max Multiplier Span',
    slug: 'max-multiplier-span',
    difficulty: 'medium',
    points: 2,
    topics: ['dp', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'maxSubarrayProduct',
    params: [{ name: 'nums', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an integer array `nums` (which may include zeros and negative numbers), find a non-empty contiguous subarray that has the largest product, and return that product (guaranteed to fit in a 32-bit signed integer).',
    constraints: ['1 <= nums.length <= 2 * 10^4', '-10 <= nums[i] <= 10'],
    examples: [
      { input: 'nums = [2, 3, -2, 4]', output: '6', explanation: 'Subarray [2, 3] has product 6.' },
      { input: 'nums = [-2, 0, -1]', output: '0', explanation: 'Subarray [0] gives product 0.' },
    ],
    testCases: [
      { input: { nums: [2, 3, -2, 4] }, expected: 6, isHidden: false },
      { input: { nums: [-2, 0, -1] }, expected: 0, isHidden: false },
      { input: { nums: [-4] }, expected: -4, isHidden: false },
      { input: { nums: [-2, 3, -4] }, expected: 24, isHidden: true },
      { input: { nums: [0, 2] }, expected: 2, isHidden: true },
      { input: { nums: [-2, -3, -4] }, expected: 12, isHidden: true },
      { input: { nums: [2, -5, -2, -4, 3] }, expected: 24, isHidden: true },
      { input: { nums: [...new Array(10000).fill(1), 2, 3, -1, -4] }, expected: 24, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxSubarrayProduct(self, nums: List[int]) -> int:
        cur_max = cur_min = best = nums[0]
        for x in nums[1:]:
            cands = (x, cur_max * x, cur_min * x)
            cur_max = max(cands)
            cur_min = min(cands)
            if cur_max > best:
                best = cur_max
        return best`,
    bruteForcePy: `class Solution:
    def maxSubarrayProduct(self, nums: List[int]) -> int:
        best = nums[0]
        n = len(nums)
        for i in range(n):
            p = 1
            for j in range(i, n):
                p *= nums[j]
                if p > best:
                    best = p
        return best`,
    fuzz: (rng) => ({ nums: rng.intArray(rng.int(1, 14), -5, 5) }),
  },
  {
    title: 'XOR Range Queries',
    slug: 'xor-range-queries',
    difficulty: 'medium',
    points: 2,
    topics: ['bit-manipulation', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n + q)',
    functionName: 'rangeXorQueries',
    params: [
      { name: 'keys', type: 'int[]' },
      { name: 'queries', type: 'int[][]' },
    ],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given an array of integer keys `keys` and an array of range queries `queries` where `queries[i] = [left, right]`, return an array containing the bitwise XOR of elements `keys[left] ^ ... ^ keys[right]` for each query.',
    constraints: ['1 <= keys.length, queries.length <= 10^4', '0 <= left <= right < keys.length'],
    examples: [
      { input: 'keys = [1, 3, 4, 8], queries = [[0,1],[1,2],[0,3],[3,3]]', output: '[2, 7, 14, 8]', explanation: '1^3=2, 3^4=7, 1^3^4^8=14, 8=8.' },
      { input: 'keys = [4, 8, 2, 10], queries = [[2,3],[1,3],[0,0],[0,3]]', output: '[8, 0, 4, 4]', explanation: 'Each range XOR computed via prefix XOR.' },
    ],
    testCases: [
      { input: { keys: [1, 3, 4, 8], queries: [[0, 1], [1, 2], [0, 3], [3, 3]] }, expected: [2, 7, 14, 8], isHidden: false },
      { input: { keys: [4, 8, 2, 10], queries: [[2, 3], [1, 3], [0, 0], [0, 3]] }, expected: [8, 0, 4, 4], isHidden: false },
      { input: { keys: [7], queries: [[0, 0]] }, expected: [7], isHidden: false },
      { input: { keys: [5, 5, 5], queries: [[0, 1], [0, 2]] }, expected: [0, 5], isHidden: true },
      { input: { keys: [0, 0, 0], queries: [[0, 2]] }, expected: [0], isHidden: true },
      { input: { keys: [12, 7, 3, 9], queries: [[1, 3], [0, 2]] }, expected: [13, 8], isHidden: true },
      { input: { keys: [1, 2, 3, 4, 5], queries: [[2, 4], [0, 4]] }, expected: [2, 1], isHidden: true },
      { input: { keys: new Array(10000).fill(3), queries: Array.from({ length: 5000 }, () => [0, 9998]) }, expected: new Array(5000).fill(3), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def rangeXorQueries(self, keys: List[int], queries: List[List[int]]) -> List[int]:
        pref = [0] * (len(keys) + 1)
        for i, x in enumerate(keys):
            pref[i + 1] = pref[i] ^ x
        return [pref[r + 1] ^ pref[l] for l, r in queries]`,
    bruteForcePy: `class Solution:
    def rangeXorQueries(self, keys: List[int], queries: List[List[int]]) -> List[int]:
        out = []
        for l, r in queries:
            v = 0
            for i in range(l, r + 1):
                v ^= keys[i]
            out.append(v)
        return out`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      const q = rng.int(1, 15);
      const queries = Array.from({ length: q }, () => {
        const a = rng.int(0, n - 1);
        const b = rng.int(a, n - 1);
        return [a, b];
      });
      return { keys: rng.intArray(n, 0, 100), queries };
    },
  },
  {
    title: 'Bit Popcount Ramp',
    slug: 'bit-popcount-ramp',
    difficulty: 'medium',
    points: 2,
    topics: ['bit-manipulation', 'dp'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'popcountRamp',
    params: [{ name: 'n', type: 'int' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given a non-negative integer `n`, return an array `ans` of length `n + 1` where `ans[i]` is the number of `1` bits in the binary representation of `i`, for every `0 <= i <= n`.',
    constraints: ['0 <= n <= 10^5'],
    examples: [
      { input: 'n = 2', output: '[0, 1, 1]', explanation: '0->0, 1->1, 2->10 (1 bit).' },
      { input: 'n = 5', output: '[0, 1, 1, 2, 1, 2]', explanation: 'Popcounts for 0..5.' },
    ],
    testCases: [
      { input: { n: 2 }, expected: [0, 1, 1], isHidden: false },
      { input: { n: 5 }, expected: [0, 1, 1, 2, 1, 2], isHidden: false },
      { input: { n: 0 }, expected: [0], isHidden: false },
      { input: { n: 1 }, expected: [0, 1], isHidden: true },
      { input: { n: 7 }, expected: [0, 1, 1, 2, 1, 2, 2, 3], isHidden: true },
      { input: { n: 8 }, expected: [0, 1, 1, 2, 1, 2, 2, 3, 1], isHidden: true },
      { input: { n: 10 }, expected: [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2], isHidden: true },
      { input: { n: 10000 }, expected: Array.from({ length: 10001 }, (_, i) => i.toString(2).replace(/0/g, '').length), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def popcountRamp(self, n: int) -> List[int]:
        dp = [0] * (n + 1)
        for i in range(1, n + 1):
            dp[i] = dp[i >> 1] + (i & 1)
        return dp`,
    bruteForcePy: `class Solution:
    def popcountRamp(self, n: int) -> List[int]:
        return [bin(i).count("1") for i in range(n + 1)]`,
    fuzz: (rng) => ({ n: rng.int(0, 60) }),
  },
  {
    title: 'Modular Power Beacon',
    slug: 'modular-power-beacon',
    difficulty: 'medium',
    points: 2,
    topics: ['math', 'recursion'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(log exp)',
    functionName: 'modPowBeacon',
    params: [
      { name: 'base', type: 'long' },
      { name: 'exp', type: 'long' },
      { name: 'mod', type: 'long' },
    ],
    returnType: 'long',
    compareMode: 'exact',
    description:
      'Compute `(base ^ exp) % mod` for non-negative `base`, `exp` and positive `mod` (`mod >= 1`), handling large exponents efficiently via binary exponentiation.',
    constraints: ['0 <= base <= 10^9', '0 <= exp <= 10^12', '1 <= mod <= 10^9'],
    examples: [
      { input: 'base = 2, exp = 10, mod = 1000', output: '24', explanation: '1024 % 1000 = 24.' },
      { input: 'base = 5, exp = 0, mod = 7', output: '1', explanation: 'Any number to power 0 mod 7 is 1.' },
    ],
    testCases: [
      { input: { base: 2, exp: 10, mod: 1000 }, expected: 24, isHidden: false },
      { input: { base: 5, exp: 0, mod: 7 }, expected: 1, isHidden: false },
      { input: { base: 3, exp: 5, mod: 1 }, expected: 0, isHidden: false },
      { input: { base: 0, exp: 5, mod: 7 }, expected: 0, isHidden: true },
      { input: { base: 0, exp: 0, mod: 7 }, expected: 1, isHidden: true },
      { input: { base: 7, exp: 13, mod: 11 }, expected: 2, isHidden: true },
      { input: { base: 123456, exp: 789, mod: 1000000007 }, expected: 182677862, isHidden: true },
      { input: { base: 2, exp: 1000000000000, mod: 1000000007 }, expected: 959366170, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def modPowBeacon(self, base: int, exp: int, mod: int) -> int:
        if mod == 1:
            return 0
        res = 1
        b = base % mod
        e = exp
        while e > 0:
            if e & 1:
                res = (res * b) % mod
            b = (b * b) % mod
            e >>= 1
        return res`,
    bruteForcePy: `class Solution:
    def modPowBeacon(self, base: int, exp: int, mod: int) -> int:
        if mod == 1:
            return 0
        res = 1
        for _ in range(exp):
            res = (res * base) % mod
        return res`,
    fuzz: (rng) => ({
      base: rng.int(0, 50),
      exp: rng.int(0, 40),
      mod: rng.int(1, 1000),
    }),
  },
];
