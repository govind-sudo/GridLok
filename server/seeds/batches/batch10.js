export default [
  {
    title: 'Laser Barrier Traps',
    slug: 'laser-barrier-traps',
    difficulty: 'hard',
    points: 3,
    topics: ['arrays', 'two-pointers'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'trappedCoolant',
    params: [{ name: 'heights', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'An arena floor consists of vertical barrier columns of width 1 with non-negative heights `heights`. When cooling fluid floods from above, return the total units of fluid trapped between the barriers.',
    constraints: ['1 <= heights.length <= 10^5', '0 <= heights[i] <= 10^5'],
    examples: [
      { input: 'heights = [0,1,0,2,1,0,1,3,2,1,2,1]', output: '6', explanation: 'Valleys between barriers trap 6 units.' },
      { input: 'heights = [4, 2, 0, 3, 2, 5]', output: '9', explanation: 'Basin between 4 and 5 holds 9 units.' },
    ],
    testCases: [
      { input: { heights: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] }, expected: 6, isHidden: false },
      { input: { heights: [4, 2, 0, 3, 2, 5] }, expected: 9, isHidden: false },
      { input: { heights: [2] }, expected: 0, isHidden: false },
      { input: { heights: [1, 2, 3] }, expected: 0, isHidden: true },
      { input: { heights: [3, 0, 0, 0, 3] }, expected: 9, isHidden: true },
      { input: { heights: [5, 1, 2, 1, 5] }, expected: 11, isHidden: true },
      { input: { heights: [3, 2, 1] }, expected: 0, isHidden: true },
      { input: { heights: [10000, ...new Array(19998).fill(0), 10000] }, expected: 199980000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def trappedCoolant(self, heights: List[int]) -> int:
        l, r = 0, len(heights) - 1
        lm = rm = water = 0
        while l < r:
            if heights[l] < heights[r]:
                lm = max(lm, heights[l])
                water += lm - heights[l]
                l += 1
            else:
                rm = max(rm, heights[r])
                water += rm - heights[r]
                r -= 1
        return water`,
    bruteForcePy: `class Solution:
    def trappedCoolant(self, heights: List[int]) -> int:
        n = len(heights)
        ans = 0
        for i in range(n):
            lm = max(heights[:i + 1])
            rm = max(heights[i:])
            ans += min(lm, rm) - heights[i]
        return ans`,
    fuzz: (rng) => ({ heights: rng.intArray(rng.int(1, 25), 0, 15) }),
  },
  {
    title: 'Minimum Cover Segment',
    slug: 'minimum-cover-segment',
    difficulty: 'hard',
    points: 3,
    topics: ['strings', 'hash-maps', 'sliding-window'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(|s| + |t|)',
    functionName: 'minCoverLength',
    params: [
      { name: 's', type: 'string' },
      { name: 't', type: 'string' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given a log string `s` and a required signature string `t`, return the length of the shortest contiguous substring of `s` that contains every character of `t` (including duplicate counts). Return `0` if no such substring exists.',
    constraints: ['1 <= s.length, t.length <= 10^5', 'ASCII letters'],
    examples: [
      { input: 's = "ADOBECODEBANC", t = "ABC"', output: '4', explanation: '"BANC" has length 4.' },
      { input: 's = "a", t = "aa"', output: '0', explanation: 's lacks two "a"s.' },
    ],
    testCases: [
      { input: { s: 'ADOBECODEBANC', t: 'ABC' }, expected: 4, isHidden: false },
      { input: { s: 'a', t: 'aa' }, expected: 0, isHidden: false },
      { input: { s: 'a', t: 'a' }, expected: 1, isHidden: false },
      { input: { s: 'aaabbbccc', t: 'abc' }, expected: 5, isHidden: true },
      { input: { s: 'xyyzyzyx', t: 'xyz' }, expected: 3, isHidden: true },
      { input: { s: 'ab', t: 'b' }, expected: 1, isHidden: true },
      { input: { s: 'abcde', t: 'z' }, expected: 0, isHidden: true },
      { input: { s: 'x'.repeat(19997) + 'abc', t: 'abc' }, expected: 3, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minCoverLength(self, s: str, t: str) -> int:
        need = collections.Counter(t)
        req = len(need)
        formed = l = 0
        win = {}
        best = 10**18
        for r, ch in enumerate(s):
            win[ch] = win.get(ch, 0) + 1
            if ch in need and win[ch] == need[ch]:
                formed += 1
            while l <= r and formed == req:
                if r - l + 1 < best:
                    best = r - l + 1
                lc = s[l]
                win[lc] -= 1
                if lc in need and win[lc] < need[lc]:
                    formed -= 1
                l += 1
        return 0 if best == 10**18 else best`,
    bruteForcePy: `class Solution:
    def minCoverLength(self, s: str, t: str) -> int:
        need = collections.Counter(t)
        n = len(s)
        best = 10**18
        for i in range(n):
            c = collections.Counter()
            for j in range(i, n):
                c[s[j]] += 1
                if all(c[k] >= v for k, v in need.items()):
                    best = min(best, j - i + 1)
                    break
        return 0 if best == 10**18 else best`,
    fuzz: (rng) => ({
      s: rng.str(rng.int(1, 20), 'abcd'),
      t: rng.str(rng.int(1, 5), 'abcd'),
    }),
  },
  {
    title: 'Sliding Window Maxima',
    slug: 'sliding-window-maxima',
    difficulty: 'hard',
    points: 3,
    topics: ['queues', 'sliding-window', 'heaps'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'windowPeakLoad',
    params: [
      { name: 'loads', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'A sliding monitor inspects every contiguous window of length `k` across telemetry array `loads`. Return an array of the maximum value inside each window from left to right.',
    constraints: ['1 <= k <= loads.length <= 10^5', '-10^4 <= loads[i] <= 10^4'],
    examples: [
      { input: 'loads = [1,3,-1,-3,5,3,6,7], k = 3', output: '[3,3,5,5,6,7]', explanation: 'Maximum of each 3-element window.' },
      { input: 'loads = [5], k = 1', output: '[5]', explanation: 'Single window of size 1.' },
    ],
    testCases: [
      { input: { loads: [1, 3, -1, -3, 5, 3, 6, 7], k: 3 }, expected: [3, 3, 5, 5, 6, 7], isHidden: false },
      { input: { loads: [5], k: 1 }, expected: [5], isHidden: false },
      { input: { loads: [9, 8, 7, 6], k: 2 }, expected: [9, 8, 7], isHidden: false },
      { input: { loads: [1, -1], k: 1 }, expected: [1, -1], isHidden: true },
      { input: { loads: [7, 2, 4], k: 2 }, expected: [7, 4], isHidden: true },
      { input: { loads: [-7, -8, 7, 5, 7, 1, 6, 0], k: 4 }, expected: [7, 7, 7, 7, 7], isHidden: true },
      { input: { loads: [4, 4, 4, 4], k: 3 }, expected: [4, 4], isHidden: true },
      { input: { loads: Array.from({ length: 10000 }, (_, i) => i), k: 500 }, expected: Array.from({ length: 9501 }, (_, i) => i + 499), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def windowPeakLoad(self, loads: List[int], k: int) -> List[int]:
        dq = collections.deque()
        res = []
        for i, x in enumerate(loads):
            while dq and dq[0] <= i - k:
                dq.popleft()
            while dq and loads[dq[-1]] <= x:
                dq.pop()
            dq.append(i)
            if i >= k - 1:
                res.append(loads[dq[0]])
        return res`,
    bruteForcePy: `class Solution:
    def windowPeakLoad(self, loads: List[int], k: int) -> List[int]:
        return [max(loads[i:i+k]) for i in range(len(loads) - k + 1)]`,
    fuzz: (rng) => {
      const n = rng.int(1, 25);
      return { loads: rng.intArray(n, -20, 20), k: rng.int(1, n) };
    },
  },
  {
    title: 'Histogram Max Banner',
    slug: 'histogram-max-banner',
    difficulty: 'hard',
    points: 3,
    topics: ['stacks', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'largestHistogramArea',
    params: [{ name: 'bars', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of non-negative bar heights `bars` where each bar has width `1`, return the area of the largest axis-aligned rectangle that fits completely inside the histogram.',
    constraints: ['1 <= bars.length <= 10^5', '0 <= bars[i] <= 10^4'],
    examples: [
      { input: 'bars = [2, 1, 5, 6, 2, 3]', output: '10', explanation: 'Bars 5 and 6 form a 2x5 = 10 rectangle.' },
      { input: 'bars = [2, 4]', output: '4', explanation: 'Single bar of height 4.' },
    ],
    testCases: [
      { input: { bars: [2, 1, 5, 6, 2, 3] }, expected: 10, isHidden: false },
      { input: { bars: [2, 4] }, expected: 4, isHidden: false },
      { input: { bars: [0] }, expected: 0, isHidden: false },
      { input: { bars: [5, 5, 5, 5] }, expected: 20, isHidden: true },
      { input: { bars: [1, 2, 3, 4, 5] }, expected: 9, isHidden: true },
      { input: { bars: [5, 4, 3, 2, 1] }, expected: 9, isHidden: true },
      { input: { bars: [2, 0, 2] }, expected: 2, isHidden: true },
      { input: { bars: new Array(10000).fill(50) }, expected: 500000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def largestHistogramArea(self, bars: List[int]) -> int:
        st = []
        best = 0
        for i, h in enumerate(bars + [0]):
            start = i
            while st and st[-1][1] > h:
                idx, height = st.pop()
                best = max(best, height * (i - idx))
                start = idx
            st.append((start, h))
        return best`,
    bruteForcePy: `class Solution:
    def largestHistogramArea(self, bars: List[int]) -> int:
        n = len(bars)
        best = 0
        for i in range(n):
            mn = bars[i]
            for j in range(i, n):
                mn = min(mn, bars[j])
                best = max(best, mn * (j - i + 1))
        return best`,
    fuzz: (rng) => ({ bars: rng.intArray(rng.int(1, 20), 0, 15) }),
  },
  {
    title: 'Max Binary Rectangle',
    slug: 'max-binary-rectangle',
    difficulty: 'hard',
    points: 3,
    topics: ['stacks', 'dp', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(m * n)',
    functionName: 'maxActiveSubmatrix',
    params: [{ name: 'matrix', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an `m x n` binary matrix `matrix` containing `0`s and `1`s, return the area of the largest axis-aligned rectangle containing only `1`s.',
    constraints: ['1 <= m, n <= 200', 'matrix[i][j] in {0, 1}'],
    examples: [
      { input: 'matrix = [[1,0,1,0,0],[1,0,1,1,1],[1,1,1,1,1],[1,0,0,1,0]]', output: '6', explanation: 'Rows 1..2, cols 2..4 form a 2x3 = 6 rectangle.' },
      { input: 'matrix = [[0]]', output: '0', explanation: 'No 1s present.' },
    ],
    testCases: [
      { input: { matrix: [[1, 0, 1, 0, 0], [1, 0, 1, 1, 1], [1, 1, 1, 1, 1], [1, 0, 0, 1, 0]] }, expected: 6, isHidden: false },
      { input: { matrix: [[0]] }, expected: 0, isHidden: false },
      { input: { matrix: [[1]] }, expected: 1, isHidden: false },
      { input: { matrix: [[1, 1], [1, 1]] }, expected: 4, isHidden: true },
      { input: { matrix: [[0, 1], [1, 0]] }, expected: 1, isHidden: true },
      { input: { matrix: [[1, 1, 1, 1]] }, expected: 4, isHidden: true },
      { input: { matrix: [[1], [1], [1]] }, expected: 3, isHidden: true },
      { input: { matrix: Array.from({ length: 80 }, () => new Array(80).fill(1)) }, expected: 6400, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxActiveSubmatrix(self, matrix: List[List[int]]) -> int:
        cols = len(matrix[0])
        heights = [0] * cols
        best = 0
        for row in matrix:
            for c in range(cols):
                heights[c] = heights[c] + 1 if row[c] == 1 else 0
            st = []
            for i, h in enumerate(heights + [0]):
                start = i
                while st and st[-1][1] > h:
                    idx, ht = st.pop()
                    best = max(best, ht * (i - idx))
                    start = idx
                st.append((start, h))
        return best`,
    bruteForcePy: `class Solution:
    def maxActiveSubmatrix(self, matrix: List[List[int]]) -> int:
        m, n = len(matrix), len(matrix[0])
        best = 0
        for r1 in range(m):
            row_and = [1] * n
            for r2 in range(r1, m):
                for c in range(n):
                    row_and[c] &= matrix[r2][c]
                run = 0
                for c in range(n):
                    run = run + 1 if row_and[c] else 0
                    best = max(best, run * (r2 - r1 + 1))
        return best`,
    fuzz: (rng) => {
      const m = rng.int(1, 6);
      const n = rng.int(1, 6);
      return { matrix: Array.from({ length: m }, () => rng.intArray(n, 0, 1)) };
    },
  },
  {
    title: 'Dual Stream Median',
    slug: 'dual-stream-median',
    difficulty: 'hard',
    points: 3,
    topics: ['binary-search', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(log(min(m, n)))',
    functionName: 'medianOfTwoStreams',
    params: [
      { name: 'streamA', type: 'int[]' },
      { name: 'streamB', type: 'int[]' },
    ],
    returnType: 'double',
    compareMode: 'exact',
    description:
      'Given two sorted integer arrays `streamA` and `streamB` (at least one non-empty), return the median of the combined sorted sequence as a floating-point number.',
    constraints: ['0 <= streamA.length, streamB.length <= 10^4', '1 <= total length <= 2 * 10^4'],
    examples: [
      { input: 'streamA = [1, 3], streamB = [2]', output: '2.0', explanation: 'Combined [1, 2, 3] has median 2.0.' },
      { input: 'streamA = [1, 2], streamB = [3, 4]', output: '2.5', explanation: 'Combined [1, 2, 3, 4] has median (2 + 3) / 2 = 2.5.' },
    ],
    testCases: [
      { input: { streamA: [1, 3], streamB: [2] }, expected: 2.0, isHidden: false },
      { input: { streamA: [1, 2], streamB: [3, 4] }, expected: 2.5, isHidden: false },
      { input: { streamA: [], streamB: [5] }, expected: 5.0, isHidden: false },
      { input: { streamA: [0, 0], streamB: [0, 0] }, expected: 0.0, isHidden: true },
      { input: { streamA: [2], streamB: [] }, expected: 2.0, isHidden: true },
      { input: { streamA: [-5, 3, 6], streamB: [-2, 4, 10] }, expected: 3.5, isHidden: true },
      { input: { streamA: [1, 3, 5, 7], streamB: [2, 4, 6] }, expected: 4.0, isHidden: true },
      { input: { streamA: Array.from({ length: 10000 }, (_, i) => i * 2), streamB: Array.from({ length: 10000 }, (_, i) => i * 2 + 1) }, expected: 9999.5, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def medianOfTwoStreams(self, streamA: List[int], streamB: List[int]) -> float:
        A, B = streamA, streamB
        if len(A) > len(B):
            A, B = B, A
        m, n = len(A), len(B)
        half = (m + n + 1) // 2
        l, r = 0, m
        while l <= r:
            i = (l + r) // 2
            j = half - i
            a_left = A[i - 1] if i > 0 else -10**18
            a_right = A[i] if i < m else 10**18
            b_left = B[j - 1] if j > 0 else -10**18
            b_right = B[j] if j < n else 10**18
            if a_left <= b_right and b_left <= a_right:
                if (m + n) % 2 == 1:
                    return float(max(a_left, b_left))
                return (max(a_left, b_left) + min(a_right, b_right)) / 2.0
            elif a_left > b_right:
                r = i - 1
            else:
                l = i + 1
        return 0.0`,
    bruteForcePy: `class Solution:
    def medianOfTwoStreams(self, streamA: List[int], streamB: List[int]) -> float:
        comb = sorted(streamA + streamB)
        n = len(comb)
        if n % 2 == 1:
            return float(comb[n // 2])
        return (comb[n // 2 - 1] + comb[n // 2]) / 2.0`,
    fuzz: (rng) => {
      let a = rng.intArray(rng.int(0, 12), -20, 20).sort((x, y) => x - y);
      let b = rng.intArray(rng.int(0, 12), -20, 20).sort((x, y) => x - y);
      if (a.length === 0 && b.length === 0) a = [rng.int(-10, 10)];
      return { streamA: a, streamB: b };
    },
  },
  {
    title: 'Split Shard Min-Max',
    slug: 'split-shard-min-max',
    difficulty: 'hard',
    points: 3,
    topics: ['binary-search', 'greedy', 'dp'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log sum)',
    functionName: 'minLargestPartition',
    params: [
      { name: 'costs', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Partition an array of non-negative task weights `costs` into `k` non-empty contiguous subarrays such that the largest subarray sum among the `k` pieces is minimized. Return that minimized largest sum.',
    constraints: ['1 <= k <= costs.length <= 10^4', '0 <= costs[i] <= 10^5'],
    examples: [
      { input: 'costs = [7, 2, 5, 10, 8], k = 2', output: '18', explanation: 'Split into [7, 2, 5] (14) and [10, 8] (18).' },
      { input: 'costs = [1, 2, 3, 4, 5], k = 2', output: '9', explanation: 'Split into [1, 2, 3, 4] (10) vs [1, 2, 3] (6) and [4, 5] (9).' },
    ],
    testCases: [
      { input: { costs: [7, 2, 5, 10, 8], k: 2 }, expected: 18, isHidden: false },
      { input: { costs: [1, 2, 3, 4, 5], k: 2 }, expected: 9, isHidden: false },
      { input: { costs: [10], k: 1 }, expected: 10, isHidden: false },
      { input: { costs: [1, 4, 4], k: 3 }, expected: 4, isHidden: true },
      { input: { costs: [0, 0, 0], k: 2 }, expected: 0, isHidden: true },
      { input: { costs: [2, 3, 1, 2, 4, 3], k: 5 }, expected: 4, isHidden: true },
      { input: { costs: [10, 20, 30, 40], k: 1 }, expected: 100, isHidden: true },
      { input: { costs: new Array(5000).fill(10), k: 100 }, expected: 500, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minLargestPartition(self, costs: List[int], k: int) -> int:
        l, r = max(costs), sum(costs)
        ans = r
        while l <= r:
            m = (l + r) // 2
            pieces, cur = 1, 0
            for c in costs:
                if cur + c > m:
                    pieces += 1
                    cur = c
                else:
                    cur += c
            if pieces <= k:
                ans = m
                r = m - 1
            else:
                l = m + 1
        return ans`,
    bruteForcePy: `class Solution:
    def minLargestPartition(self, costs: List[int], k: int) -> int:
        n = len(costs)
        pref = [0] * (n + 1)
        for i, c in enumerate(costs):
            pref[i + 1] = pref[i] + c
        memo = {}
        def dp(i, rem):
            if rem == 1:
                return pref[n] - pref[i]
            if (i, rem) in memo:
                return memo[(i, rem)]
            best = 10**18
            for j in range(i + 1, n - rem + 2):
                best = min(best, max(pref[j] - pref[i], dp(j, rem - 1)))
            memo[(i, rem)] = best
            return best
        return dp(0, k)`,
    fuzz: (rng) => {
      const n = rng.int(1, 12);
      return { costs: rng.intArray(n, 0, 20), k: rng.int(1, n) };
    },
  },
  {
    title: 'First Missing Positive ID',
    slug: 'first-missing-positive-id',
    difficulty: 'hard',
    points: 3,
    topics: ['arrays', 'hash-maps'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'firstMissingPositiveId',
    params: [{ name: 'ids', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an unsorted integer array of allocated slot IDs `ids`, return the smallest strictly positive integer (`>= 1`) that does not appear in `ids` in `O(n)` time and `O(1)` extra space.',
    constraints: ['1 <= ids.length <= 10^5', '-2^31 <= ids[i] <= 2^31 - 1'],
    examples: [
      { input: 'ids = [1, 2, 0]', output: '3', explanation: '1 and 2 are present; 3 is missing.' },
      { input: 'ids = [3, 4, -1, 1]', output: '2', explanation: '2 is the smallest positive missing integer.' },
    ],
    testCases: [
      { input: { ids: [1, 2, 0] }, expected: 3, isHidden: false },
      { input: { ids: [3, 4, -1, 1] }, expected: 2, isHidden: false },
      { input: { ids: [7, 8, 9, 11, 12] }, expected: 1, isHidden: false },
      { input: { ids: [1] }, expected: 2, isHidden: true },
      { input: { ids: [2] }, expected: 1, isHidden: true },
      { input: { ids: [1, 1] }, expected: 2, isHidden: true },
      { input: { ids: [-5, -1, 0] }, expected: 1, isHidden: true },
      { input: { ids: Array.from({ length: 10000 }, (_, i) => i + 1) }, expected: 10001, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def firstMissingPositiveId(self, ids: List[int]) -> int:
        n = len(ids)
        for i in range(n):
            while 1 <= ids[i] <= n and ids[ids[i] - 1] != ids[i]:
                t = ids[i] - 1
                ids[i], ids[t] = ids[t], ids[i]
        for i in range(n):
            if ids[i] != i + 1:
                return i + 1
        return n + 1`,
    bruteForcePy: `class Solution:
    def firstMissingPositiveId(self, ids: List[int]) -> int:
        s = set(ids)
        x = 1
        while x in s:
            x += 1
        return x`,
    fuzz: (rng) => ({ ids: rng.intArray(rng.int(1, 25), -5, 15) }),
  },
  {
    title: 'Exact K Distinct Windows',
    slug: 'exact-k-distinct-windows',
    difficulty: 'hard',
    points: 3,
    topics: ['sliding-window', 'hash-maps', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'countExactKDistinct',
    params: [
      { name: 'events', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an integer array of event codes `events` and a positive integer `k`, return the number of contiguous subarrays of `events` that contain **exactly** `k` distinct event codes.',
    constraints: ['1 <= events.length <= 2 * 10^4', '1 <= k <= events.length'],
    examples: [
      { input: 'events = [1, 2, 1, 2, 3], k = 2', output: '7', explanation: '7 subarrays contain exactly 2 distinct integers.' },
      { input: 'events = [1, 2, 1, 3, 4], k = 3', output: '3', explanation: '[1,2,1,3], [2,1,3], [1,3,4].' },
    ],
    testCases: [
      { input: { events: [1, 2, 1, 2, 3], k: 2 }, expected: 7, isHidden: false },
      { input: { events: [1, 2, 1, 3, 4], k: 3 }, expected: 3, isHidden: false },
      { input: { events: [5], k: 1 }, expected: 1, isHidden: false },
      { input: { events: [1, 1, 1, 1], k: 1 }, expected: 10, isHidden: true },
      { input: { events: [1, 1, 1, 1], k: 2 }, expected: 0, isHidden: true },
      { input: { events: [1, 2, 3], k: 3 }, expected: 1, isHidden: true },
      { input: { events: [2, 1, 2, 1, 2], k: 2 }, expected: 10, isHidden: true },
      { input: { events: new Array(2000).fill(1), k: 1 }, expected: 2001000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countExactKDistinct(self, events: List[int], k: int) -> int:
        def at_most(m):
            if m <= 0:
                return 0
            cnt = {}
            l = res = 0
            for r, x in enumerate(events):
                cnt[x] = cnt.get(x, 0) + 1
                while len(cnt) > m:
                    lx = events[l]
                    cnt[lx] -= 1
                    if cnt[lx] == 0:
                        del cnt[lx]
                    l += 1
                res += r - l + 1
            return res
        return at_most(k) - at_most(k - 1)`,
    bruteForcePy: `class Solution:
    def countExactKDistinct(self, events: List[int], k: int) -> int:
        n = len(events)
        ans = 0
        for i in range(n):
            s = set()
            for j in range(i, n):
                s.add(events[j])
                if len(s) == k:
                    ans += 1
                elif len(s) > k:
                    break
        return ans`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      return { events: rng.intArray(n, 1, 6), k: rng.int(1, n) };
    },
  },
  {
    title: 'Min Deviation Balance',
    slug: 'min-deviation-balance',
    difficulty: 'hard',
    points: 3,
    topics: ['heaps', 'greedy', 'math'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log M log n)',
    functionName: 'minClusterDeviation',
    params: [{ name: 'loads', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of positive integers `loads`, you may apply two operations any number of times: if an element is even, divide it by `2`; if an element is odd, multiply it by `2`. Return the minimum possible difference between the maximum and minimum element in `loads`.',
    constraints: ['2 <= loads.length <= 10^4', '1 <= loads[i] <= 10^7'],
    examples: [
      { input: 'loads = [1, 2, 3, 4]', output: '1', explanation: 'Transform to [2, 2, 3, 2]; max - min = 3 - 2 = 1.' },
      { input: 'loads = [4, 1, 5, 20, 3]', output: '3', explanation: 'Transform to [4, 2, 5, 5, 3]; 5 - 2 = 3.' },
    ],
    testCases: [
      { input: { loads: [1, 2, 3, 4] }, expected: 1, isHidden: false },
      { input: { loads: [4, 1, 5, 20, 3] }, expected: 3, isHidden: false },
      { input: { loads: [2, 10, 8] }, expected: 3, isHidden: false },
      { input: { loads: [8, 8, 8] }, expected: 0, isHidden: true },
      { input: { loads: [3, 5] }, expected: 1, isHidden: true },
      { input: { loads: [1, 1] }, expected: 0, isHidden: true },
      { input: { loads: [10, 4, 3] }, expected: 2, isHidden: true },
      { input: { loads: Array.from({ length: 5000 }, (_, i) => (i % 100) + 1) }, expected: 97, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minClusterDeviation(self, loads: List[int]) -> int:
        hq = []
        mn = 10**18
        for x in loads:
            val = x * 2 if x % 2 == 1 else x
            mn = min(mn, val)
            hq.append(-val)
        heapq.heapify(hq)
        best = -hq[0] - mn
        while (-hq[0]) % 2 == 0:
            mx = -heapq.heappop(hq)
            best = min(best, mx - mn)
            half = mx // 2
            mn = min(mn, half)
            heapq.heappush(hq, -half)
        return min(best, -hq[0] - mn)`,
    bruteForcePy: `class Solution:
    def minClusterDeviation(self, loads: List[int]) -> int:
        # Enumerate reachable values per index and find minimum covering interval
        options = []
        for x in loads:
            opts = set()
            v = x * 2 if x % 2 == 1 else x
            while True:
                opts.add(v)
                if v % 2 == 1:
                    break
                v //= 2
            options.append(sorted(opts))
        pts = sorted((val, i) for i, arr in enumerate(options) for val in arr)
        cnt = collections.Counter()
        l = 0
        best = 10**18
        n = len(loads)
        for r, (val, idx) in enumerate(pts):
            cnt[idx] += 1
            while len(cnt) == n:
                best = min(best, val - pts[l][0])
                li = pts[l][1]
                cnt[li] -= 1
                if cnt[li] == 0:
                    del cnt[li]
                l += 1
        return best`,
    fuzz: (rng) => ({ loads: rng.intArray(rng.int(2, 10), 1, 40) }),
  },
];
