export default [
  {
    title: 'Interval Window Merge',
    slug: 'interval-window-merge',
    difficulty: 'medium',
    points: 2,
    topics: ['sorting', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n log n)',
    functionName: 'mergeActiveWindows',
    params: [{ name: 'windows', type: 'int[][]' }],
    returnType: 'int[][]',
    compareMode: 'exact',
    description:
      'Given an array of maintenance intervals `windows` where `windows[i] = [start, end]`, merge all overlapping intervals (including touching endpoints like `[1, 4]` and `[4, 5]`) and return the merged intervals sorted by start time.',
    constraints: ['1 <= windows.length <= 10^4', '0 <= start <= end <= 10^6'],
    examples: [
      { input: 'windows = [[1, 3], [2, 6], [8, 10], [15, 18]]', output: '[[1, 6], [8, 10], [15, 18]]', explanation: '[1, 3] and [2, 6] overlap into [1, 6].' },
      { input: 'windows = [[1, 4], [4, 5]]', output: '[[1, 5]]', explanation: 'Touching endpoints merge.' },
    ],
    testCases: [
      { input: { windows: [[1, 3], [2, 6], [8, 10], [15, 18]] }, expected: [[1, 6], [8, 10], [15, 18]], isHidden: false },
      { input: { windows: [[1, 4], [4, 5]] }, expected: [[1, 5]], isHidden: false },
      { input: { windows: [[5, 9]] }, expected: [[5, 9]], isHidden: false },
      { input: { windows: [[1, 10], [2, 3], [4, 5]] }, expected: [[1, 10]], isHidden: true },
      { input: { windows: [[6, 8], [1, 3]] }, expected: [[1, 3], [6, 8]], isHidden: true },
      { input: { windows: [[2, 3], [4, 5], [1, 10]] }, expected: [[1, 10]], isHidden: true },
      { input: { windows: [[0, 0], [0, 0]] }, expected: [[0, 0]], isHidden: true },
      { input: { windows: Array.from({ length: 5000 }, (_, i) => [i * 2, i * 2 + 2]) }, expected: [[0, 10000]], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def mergeActiveWindows(self, windows: List[List[int]]) -> List[List[int]]:
        arr = sorted(windows)
        merged = [list(arr[0])]
        for s, e in arr[1:]:
            if s <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1], e)
            else:
                merged.append([s, e])
        return merged`,
    bruteForcePy: `class Solution:
    def mergeActiveWindows(self, windows: List[List[int]]) -> List[List[int]]:
        arr = [list(w) for w in windows]
        changed = True
        while changed:
            changed = False
            arr.sort()
            nxt = []
            for s, e in arr:
                if nxt and s <= nxt[-1][1]:
                    nxt[-1][1] = max(nxt[-1][1], e)
                    changed = True
                else:
                    nxt.append([s, e])
            arr = nxt
        return arr`,
    fuzz: (rng) => {
      const n = rng.int(1, 15);
      const windows = Array.from({ length: n }, () => {
        const a = rng.int(0, 20);
        return [a, a + rng.int(0, 8)];
      });
      return { windows };
    },
  },
  {
    title: 'Min Guard Intervals',
    slug: 'min-guard-intervals',
    difficulty: 'medium',
    points: 2,
    topics: ['sorting', 'greedy'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log n)',
    functionName: 'minRemovedOverlaps',
    params: [{ name: 'slots', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of scheduled broadcast slots `slots` where `slots[i] = [start, end]`, return the minimum number of slots you must cancel so that the remaining slots are non-overlapping (touching endpoints like `[1, 2]` and `[2, 3]` do not overlap).',
    constraints: ['1 <= slots.length <= 10^5', '-10^6 <= start < end <= 10^6'],
    examples: [
      { input: 'slots = [[1, 2], [2, 3], [3, 4], [1, 3]]', output: '1', explanation: 'Removing [1, 3] leaves three non-overlapping slots.' },
      { input: 'slots = [[1, 2], [1, 2], [1, 2]]', output: '2', explanation: 'Keep one [1, 2] and cancel 2.' },
    ],
    testCases: [
      { input: { slots: [[1, 2], [2, 3], [3, 4], [1, 3]] }, expected: 1, isHidden: false },
      { input: { slots: [[1, 2], [1, 2], [1, 2]] }, expected: 2, isHidden: false },
      { input: { slots: [[1, 2], [2, 3]] }, expected: 0, isHidden: false },
      { input: { slots: [[1, 100], [11, 22], [1, 11], [2, 12]] }, expected: 2, isHidden: true },
      { input: { slots: [[0, 5]] }, expected: 0, isHidden: true },
      { input: { slots: [[-5, -1], [-3, 2], [0, 4]] }, expected: 1, isHidden: true },
      { input: { slots: [[1, 5], [2, 3], [3, 4], [4, 5]] }, expected: 1, isHidden: true },
      { input: { slots: Array.from({ length: 10000 }, (_, i) => [i, i + 2]) }, expected: 5000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minRemovedOverlaps(self, slots: List[List[int]]) -> int:
        arr = sorted(slots, key=lambda x: x[1])
        end = -10**18
        kept = 0
        for s, e in arr:
            if s >= end:
                kept += 1
                end = e
        return len(slots) - kept`,
    bruteForcePy: `class Solution:
    def minRemovedOverlaps(self, slots: List[List[int]]) -> int:
        arr = sorted(slots)
        n = len(arr)
        memo = {}
        def dp(i, last_end):
            if i == n:
                return 0
            key = (i, last_end)
            if key in memo:
                return memo[key]
            best = dp(i + 1, last_end)
            if arr[i][0] >= last_end:
                best = max(best, 1 + dp(i + 1, arr[i][1]))
            memo[key] = best
            return best
        return n - dp(0, -10**18)`,
    fuzz: (rng) => ({
      slots: Array.from({ length: rng.int(1, 12) }, () => {
        const a = rng.int(-10, 15);
        return [a, a + rng.int(1, 6)];
      }),
    }),
  },
  {
    title: 'Top K Frequent Nodes',
    slug: 'top-k-frequent-nodes',
    difficulty: 'medium',
    points: 2,
    topics: ['heaps', 'hash-maps'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n log k)',
    functionName: 'topKFrequentNodes',
    params: [
      { name: 'nodes', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int[]',
    compareMode: 'unordered',
    description:
      'Given an integer array of node pings `nodes` and an integer `k`, return the `k` most frequent node IDs in any order. Assume the answer set is unique (no ties at the `k`-th frequency boundary).',
    constraints: ['1 <= nodes.length <= 10^5', '1 <= k <= number of distinct nodes'],
    examples: [
      { input: 'nodes = [1, 1, 1, 2, 2, 3], k = 2', output: '[1, 2]', explanation: '1 occurs 3 times and 2 occurs 2 times.' },
      { input: 'nodes = [5], k = 1', output: '[5]', explanation: 'Only node 5 exists.' },
    ],
    testCases: [
      { input: { nodes: [1, 1, 1, 2, 2, 3], k: 2 }, expected: [1, 2], isHidden: false },
      { input: { nodes: [5], k: 1 }, expected: [5], isHidden: false },
      { input: { nodes: [4, 1, -1, 2, -1, 2, 3], k: 2 }, expected: [-1, 2], isHidden: false },
      { input: { nodes: [7, 7, 8, 8, 8, 9], k: 1 }, expected: [8], isHidden: true },
      { input: { nodes: [10, 20, 30, 10, 20, 10], k: 3 }, expected: [10, 20, 30], isHidden: true },
      { input: { nodes: [0, 0, 1, 2, 2, 2], k: 2 }, expected: [2, 0], isHidden: true },
      { input: { nodes: [-5, -5, -5, 1, 1, 2], k: 2 }, expected: [-5, 1], isHidden: true },
      { input: { nodes: [...new Array(5000).fill(99), ...new Array(3000).fill(42), ...Array.from({ length: 2000 }, (_, i) => i + 1000)], k: 2 }, expected: [99, 42], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def topKFrequentNodes(self, nodes: List[int], k: int) -> List[int]:
        cnt = collections.Counter(nodes)
        return [x for x, _ in heapq.nlargest(k, cnt.items(), key=lambda kv: kv[1])]`,
    bruteForcePy: `class Solution:
    def topKFrequentNodes(self, nodes: List[int], k: int) -> List[int]:
        cnt = collections.Counter(nodes)
        ordered = sorted(cnt.keys(), key=lambda x: (-cnt[x], x))
        return ordered[:k]`,
    fuzz: (rng) => {
      // Guarantee distinct frequencies so unordered set is unique
      const m = rng.int(1, 6);
      const vals = [];
      const chosen = new Set();
      while (chosen.size < m) chosen.add(rng.int(-20, 20));
      let freq = 1;
      for (const v of chosen) {
        for (let t = 0; t < freq; t++) vals.push(v);
        freq++;
      }
      return { nodes: rng.shuffle(vals), k: rng.int(1, m) };
    },
  },
  {
    title: 'K Closest Beacons',
    slug: 'k-closest-beacons',
    difficulty: 'medium',
    points: 2,
    topics: ['heaps', 'sorting', 'math'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log k)',
    functionName: 'kClosestBeacons',
    params: [
      { name: 'coords', type: 'int[][]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int[][]',
    compareMode: 'unordered',
    description:
      'Given an array of 2D beacon coordinates `coords` where `coords[i] = [x, y]` and an integer `k`, return the `k` coordinates closest to the origin `(0, 0)` by Euclidean distance (in any order). Assume distances at the `k`-th boundary are unambiguous.',
    constraints: ['1 <= k <= coords.length <= 10^4', '-10^4 <= x, y <= 10^4'],
    examples: [
      { input: 'coords = [[1, 3], [-2, 2]], k = 1', output: '[[-2, 2]]', explanation: '(-2)^2+2^2 = 8 < 1^2+3^2 = 10.' },
      { input: 'coords = [[3, 3], [5, -1], [-2, 4]], k = 2', output: '[[3, 3], [-2, 4]]', explanation: 'Distances squared are 18 and 20 vs 26.' },
    ],
    testCases: [
      { input: { coords: [[1, 3], [-2, 2]], k: 1 }, expected: [[-2, 2]], isHidden: false },
      { input: { coords: [[3, 3], [5, -1], [-2, 4]], k: 2 }, expected: [[3, 3], [-2, 4]], isHidden: false },
      { input: { coords: [[0, 0], [1, 1]], k: 1 }, expected: [[0, 0]], isHidden: false },
      { input: { coords: [[2, 2], [1, 1], [3, 3]], k: 2 }, expected: [[1, 1], [2, 2]], isHidden: true },
      { input: { coords: [[10, 0], [0, 5], [1, 2]], k: 2 }, expected: [[1, 2], [0, 5]], isHidden: true },
      { input: { coords: [[-1, -1], [4, 4]], k: 2 }, expected: [[-1, -1], [4, 4]], isHidden: true },
      { input: { coords: [[6, 8], [1, 1], [2, 3]], k: 1 }, expected: [[1, 1]], isHidden: true },
      { input: { coords: Array.from({ length: 5000 }, (_, i) => [i + 1, 0]), k: 3 }, expected: [[1, 0], [2, 0], [3, 0]], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def kClosestBeacons(self, coords: List[List[int]], k: int) -> List[List[int]]:
        hq = []
        for x, y in coords:
            d = x * x + y * y
            if len(hq) < k:
                heapq.heappush(hq, (-d, [x, y]))
            elif -d > hq[0][0]:
                heapq.heapreplace(hq, (-d, [x, y]))
        return [item[1] for item in hq]`,
    bruteForcePy: `class Solution:
    def kClosestBeacons(self, coords: List[List[int]], k: int) -> List[List[int]]:
        return sorted(coords, key=lambda p: p[0]*p[0] + p[1]*p[1])[:k]`,
    fuzz: (rng) => {
      const n = rng.int(1, 10);
      const coords = [];
      const usedDist = new Set();
      while (coords.length < n) {
        const x = rng.int(-15, 15);
        const y = rng.int(-15, 15);
        const d = x * x + y * y;
        if (!usedDist.has(d)) {
          usedDist.add(d);
          coords.push([x, y]);
        }
      }
      return { coords, k: rng.int(1, n) };
    },
  },
  {
    title: 'Peak Concurrent Jobs',
    slug: 'peak-concurrent-jobs',
    difficulty: 'medium',
    points: 2,
    topics: ['heaps', 'sorting'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n log n)',
    functionName: 'maxConcurrentWorkers',
    params: [{ name: 'jobs', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of scheduled compute jobs `jobs` where `jobs[i] = [start, end]` (active on `[start, end)`), return the minimum number of worker nodes required so that no two overlapping jobs share a worker.',
    constraints: ['1 <= jobs.length <= 10^4', '0 <= start < end <= 10^6'],
    examples: [
      { input: 'jobs = [[0, 30], [5, 10], [15, 20]]', output: '2', explanation: '[0, 30] overlaps each of the other two, needing 2 workers.' },
      { input: 'jobs = [[1, 5], [5, 10]]', output: '1', explanation: 'Sequential jobs reuse the same worker.' },
    ],
    testCases: [
      { input: { jobs: [[0, 30], [5, 10], [15, 20]] }, expected: 2, isHidden: false },
      { input: { jobs: [[1, 5], [5, 10]] }, expected: 1, isHidden: false },
      { input: { jobs: [[1, 10], [2, 10], [3, 10]] }, expected: 3, isHidden: false },
      { input: { jobs: [[7, 10]] }, expected: 1, isHidden: true },
      { input: { jobs: [[1, 4], [2, 5], [7, 9]] }, expected: 2, isHidden: true },
      { input: { jobs: [[1, 3], [2, 4], [3, 5], [4, 6]] }, expected: 2, isHidden: true },
      { input: { jobs: [[10, 20], [1, 10], [5, 15]] }, expected: 2, isHidden: true },
      { input: { jobs: Array.from({ length: 5000 }, (_, i) => [i, i + 100]) }, expected: 100, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxConcurrentWorkers(self, jobs: List[List[int]]) -> int:
        events = []
        for s, e in jobs:
            events.append((s, 1))
            events.append((e, -1))
        events.sort()
        cur = best = 0
        for _, d in events:
            cur += d
            if cur > best:
                best = cur
        return best`,
    bruteForcePy: `class Solution:
    def maxConcurrentWorkers(self, jobs: List[List[int]]) -> int:
        pts = sorted(set(s for s, _ in jobs))
        best = 0
        for t in pts:
            cnt = sum(1 for s, e in jobs if s <= t < e)
            best = max(best, cnt)
        return best`,
    fuzz: (rng) => ({
      jobs: Array.from({ length: rng.int(1, 15) }, () => {
        const s = rng.int(0, 20);
        return [s, s + rng.int(1, 10)];
      }),
    }),
  },
  {
    title: 'Non-Adjacent Signal Check',
    slug: 'non-adjacent-signal-check',
    difficulty: 'medium',
    points: 2,
    topics: ['heaps', 'greedy', 'strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'canSeparateSignals',
    params: [{ name: 's', type: 'string' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Given a string of lowercase channel markers `s`, determine whether the characters of `s` can be reordered so that no two adjacent characters are identical. Return `true` if possible, otherwise `false`.',
    constraints: ['1 <= s.length <= 10^5', 'Lowercase English letters'],
    examples: [
      { input: 's = "aab"', output: 'true', explanation: 'Can be arranged as "aba".' },
      { input: 's = "aaab"', output: 'false', explanation: 'Too many "a"s to avoid adjacency.' },
    ],
    testCases: [
      { input: { s: 'aab' }, expected: true, isHidden: false },
      { input: { s: 'aaab' }, expected: false, isHidden: false },
      { input: { s: 'z' }, expected: true, isHidden: false },
      { input: { s: 'aa' }, expected: false, isHidden: true },
      { input: { s: 'aabbcc' }, expected: true, isHidden: true },
      { input: { s: 'aaaabbb' }, expected: true, isHidden: true },
      { input: { s: 'aaaaabbb' }, expected: false, isHidden: true },
      { input: { s: 'a'.repeat(10000) + 'b'.repeat(10000) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def canSeparateSignals(self, s: str) -> bool:
        max_freq = max(collections.Counter(s).values())
        return max_freq <= (len(s) + 1) // 2`,
    bruteForcePy: `class Solution:
    def canSeparateSignals(self, s: str) -> bool:
        cnt = collections.Counter(s)
        hq = [(-c, ch) for ch, c in cnt.items()]
        heapq.heapify(hq)
        prev = (0, "")
        built = []
        while hq:
            neg_c, ch = heapq.heappop(hq)
            built.append(ch)
            if prev[0] < 0:
                heapq.heappush(hq, prev)
            prev = (neg_c + 1, ch)
        return len(built) == len(s)`,
    fuzz: (rng) => ({ s: rng.str(rng.int(1, 25), 'abcd') }),
  },
  {
    title: 'Minimum Relay Hops',
    slug: 'minimum-relay-hops',
    difficulty: 'medium',
    points: 2,
    topics: ['greedy', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'minRelayHops',
    params: [{ name: 'reach', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Nodes `0..n-1` sit in a line, and from node `i` you can jump forward to any node `j` with `i < j <= min(n - 1, i + reach[i])`. Starting at `0`, return the minimum number of jumps to reach `n - 1`, or `-1` if `n - 1` is unreachable.',
    constraints: ['1 <= reach.length <= 10^5', '0 <= reach[i] <= 10^5'],
    examples: [
      { input: 'reach = [2, 3, 1, 1, 4]', output: '2', explanation: 'Jump 0 -> 1 -> 4 in 2 hops.' },
      { input: 'reach = [3, 2, 1, 0, 4]', output: '-1', explanation: 'Cannot get past index 3.' },
    ],
    testCases: [
      { input: { reach: [2, 3, 1, 1, 4] }, expected: 2, isHidden: false },
      { input: { reach: [3, 2, 1, 0, 4] }, expected: -1, isHidden: false },
      { input: { reach: [0] }, expected: 0, isHidden: false },
      { input: { reach: [2, 3, 0, 1, 4] }, expected: 2, isHidden: true },
      { input: { reach: [0, 5] }, expected: -1, isHidden: true },
      { input: { reach: [1, 1, 1, 1] }, expected: 3, isHidden: true },
      { input: { reach: [5, 0, 0, 0, 0, 0] }, expected: 1, isHidden: true },
      { input: { reach: new Array(20000).fill(2) }, expected: 10000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minRelayHops(self, reach: List[int]) -> int:
        n = len(reach)
        if n <= 1:
            return 0
        hops = cur_end = farthest = 0
        for i in range(n - 1):
            farthest = max(farthest, i + reach[i])
            if i == cur_end:
                if farthest <= i:
                    return -1
                hops += 1
                cur_end = farthest
                if cur_end >= n - 1:
                    return hops
        return hops if cur_end >= n - 1 else -1`,
    bruteForcePy: `class Solution:
    def minRelayHops(self, reach: List[int]) -> int:
        n = len(reach)
        dist = [-1] * n
        dist[0] = 0
        q = collections.deque([0])
        while q:
            i = q.popleft()
            if i == n - 1:
                return dist[i]
            for j in range(i + 1, min(n, i + reach[i] + 1)):
                if dist[j] == -1:
                    dist[j] = dist[i] + 1
                    q.append(j)
        return dist[n - 1]`,
    fuzz: (rng) => ({ reach: rng.intArray(rng.int(1, 20), 0, 5) }),
  },
  {
    title: 'Largest Combined Token',
    slug: 'largest-combined-token',
    difficulty: 'medium',
    points: 2,
    topics: ['sorting', 'strings', 'greedy'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log n)',
    functionName: 'largestCombinedId',
    params: [{ name: 'parts', type: 'int[]' }],
    returnType: 'string',
    compareMode: 'exact',
    description:
      'Given an array of non-negative integer cluster segments `parts`, arrange them in an order that forms the largest possible decimal integer string (without leading zeros unless the result is `"0"`).',
    constraints: ['1 <= parts.length <= 10^4', '0 <= parts[i] <= 10^9'],
    examples: [
      { input: 'parts = [10, 2]', output: '"210"', explanation: '"2" + "10" = "210" > "102".' },
      { input: 'parts = [3, 30, 34, 5, 9]', output: '"9534330"', explanation: 'Optimal concatenation gives 9534330.' },
    ],
    testCases: [
      { input: { parts: [10, 2] }, expected: '210', isHidden: false },
      { input: { parts: [3, 30, 34, 5, 9] }, expected: '9534330', isHidden: false },
      { input: { parts: [0, 0] }, expected: '0', isHidden: false },
      { input: { parts: [1] }, expected: '1', isHidden: true },
      { input: { parts: [432, 43243] }, expected: '43243432', isHidden: true },
      { input: { parts: [8308, 8308, 830] }, expected: '83088308830', isHidden: true },
      { input: { parts: [0, 1] }, expected: '10', isHidden: true },
      { input: { parts: Array.from({ length: 2000 }, (_, i) => (i % 9) + 1) }, expected: Array.from({ length: 2000 }, (_, i) => (i % 9) + 1).sort((a, b) => b - a).join(''), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def largestCombinedId(self, parts: List[int]) -> str:
        from functools import cmp_to_key
        strs = [str(x) for x in parts]
        strs.sort(key=cmp_to_key(lambda a, b: -1 if a + b > b + a else (1 if a + b < b + a else 0)))
        if strs[0] == "0":
            return "0"
        return "".join(strs)`,
    bruteForcePy: `class Solution:
    def largestCombinedId(self, parts: List[int]) -> str:
        strs = [str(x) for x in parts]
        n = len(strs)
        for i in range(n):
            for j in range(i + 1, n):
                if strs[j] + strs[i] > strs[i] + strs[j]:
                    strs[i], strs[j] = strs[j], strs[i]
        return "0" if strs[0] == "0" else "".join(strs)`,
    fuzz: (rng) => ({ parts: rng.intArray(rng.int(1, 10), 0, 120) }),
  },
  {
    title: 'Node Impact Index',
    slug: 'node-impact-index',
    difficulty: 'medium',
    points: 2,
    topics: ['sorting', 'binary-search', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'computeImpactIndex',
    params: [{ name: 'refs', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array `refs` where `refs[i]` is the number of downstream references to node `i`, return the node impact index `h`: the largest integer `h` such that at least `h` nodes each have at least `h` references.',
    constraints: ['1 <= refs.length <= 10^5', '0 <= refs[i] <= 10^5'],
    examples: [
      { input: 'refs = [3, 0, 6, 1, 5]', output: '3', explanation: '3 nodes have >= 3 references (3, 6, 5).' },
      { input: 'refs = [1, 3, 1]', output: '1', explanation: 'At least 1 node has >= 1, fewer than 2 have >= 2.' },
    ],
    testCases: [
      { input: { refs: [3, 0, 6, 1, 5] }, expected: 3, isHidden: false },
      { input: { refs: [1, 3, 1] }, expected: 1, isHidden: false },
      { input: { refs: [0, 0] }, expected: 0, isHidden: false },
      { input: { refs: [100] }, expected: 1, isHidden: true },
      { input: { refs: [4, 4, 4, 4] }, expected: 4, isHidden: true },
      { input: { refs: [0, 1, 3, 5, 6] }, expected: 3, isHidden: true },
      { input: { refs: [10, 8, 5, 4, 3] }, expected: 4, isHidden: true },
      { input: { refs: new Array(10000).fill(5000) }, expected: 5000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def computeImpactIndex(self, refs: List[int]) -> int:
        n = len(refs)
        buckets = [0] * (n + 1)
        for c in refs:
            buckets[min(c, n)] += 1
        acc = 0
        for h in range(n, -1, -1):
            acc += buckets[h]
            if acc >= h:
                return h
        return 0`,
    bruteForcePy: `class Solution:
    def computeImpactIndex(self, refs: List[int]) -> int:
        for h in range(len(refs), 0, -1):
            if sum(1 for x in refs if x >= h) >= h:
                return h
        return 0`,
    fuzz: (rng) => ({ refs: rng.intArray(rng.int(1, 20), 0, 20) }),
  },
  {
    title: 'Shuttle Weight Pairing',
    slug: 'shuttle-weight-pairing',
    difficulty: 'medium',
    points: 2,
    topics: ['two-pointers', 'greedy', 'sorting'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n log n)',
    functionName: 'minTransportShuttles',
    params: [
      { name: 'weights', type: 'int[]' },
      { name: 'limit', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Hardware pods have weights `weights[i]`, and each transport shuttle can carry at most `2` pods with a combined weight not exceeding `limit`. Return the minimum number of shuttles needed to carry all pods.',
    constraints: ['1 <= weights.length <= 10^5', '1 <= weights[i] <= limit <= 10^5'],
    examples: [
      { input: 'weights = [3, 2, 2, 1], limit = 3', output: '3', explanation: 'Shuttles: (1, 2), (2), (3).' },
      { input: 'weights = [3, 5, 3, 4], limit = 5', output: '4', explanation: 'Each pod requires its own shuttle.' },
    ],
    testCases: [
      { input: { weights: [3, 2, 2, 1], limit: 3 }, expected: 3, isHidden: false },
      { input: { weights: [3, 5, 3, 4], limit: 5 }, expected: 4, isHidden: false },
      { input: { weights: [1, 2], limit: 3 }, expected: 1, isHidden: false },
      { input: { weights: [5], limit: 5 }, expected: 1, isHidden: true },
      { input: { weights: [2, 2, 2, 2], limit: 4 }, expected: 2, isHidden: true },
      { input: { weights: [1, 2, 3, 4, 5], limit: 5 }, expected: 3, isHidden: true },
      { input: { weights: [5, 1, 4, 2], limit: 6 }, expected: 2, isHidden: true },
      { input: { weights: new Array(10000).fill(50), limit: 100 }, expected: 5000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minTransportShuttles(self, weights: List[int], limit: int) -> int:
        w = sorted(weights)
        l, r = 0, len(w) - 1
        shuttles = 0
        while l <= r:
            if w[l] + w[r] <= limit:
                l += 1
            r -= 1
            shuttles += 1
        return shuttles`,
    bruteForcePy: `class Solution:
    def minTransportShuttles(self, weights: List[int], limit: int) -> int:
        w = sorted(weights)
        used = [False] * len(w)
        cnt = 0
        for r in range(len(w) - 1, -1, -1):
            if used[r]:
                continue
            used[r] = True
            cnt += 1
            for l in range(r - 1, -1, -1):
                if not used[l] and w[l] + w[r] <= limit:
                    used[l] = True
                    break
        return cnt`,
    fuzz: (rng) => {
      const limit = rng.int(5, 30);
      return { weights: rng.intArray(rng.int(1, 20), 1, limit), limit };
    },
  },
];
