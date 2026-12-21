export default [
  {
    title: 'Weighted Cipher Edit Distance',
    slug: 'cipher-edit-distance',
    difficulty: 'hard',
    points: 3,
    topics: ['dp', 'strings'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(m * n)',
    functionName: 'minCipherTransformCost',
    params: [
      { name: 'src', type: 'string' },
      { name: 'dst', type: 'string' },
      { name: 'insertCost', type: 'int' },
      { name: 'deleteCost', type: 'int' },
      { name: 'replaceCost', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'To patch telemetry frame `src` into `dst`, you can insert any character (cost `insertCost`), delete any character (cost `deleteCost`), or replace any character with another (cost `replaceCost`). Return the minimum total cost to transform `src` into `dst`.',
    constraints: ['0 <= src.length, dst.length <= 400', '1 <= insertCost, deleteCost, replaceCost <= 100'],
    examples: [
      {
        input: 'src = "horse", dst = "ros", insertCost = 1, deleteCost = 1, replaceCost = 1',
        output: '3',
        explanation: 'horse -> rorse (replace), rorse -> rose (delete), rose -> ros (delete).',
      },
      {
        input: 'src = "ab", dst = "ac", insertCost = 2, deleteCost = 2, replaceCost = 10',
        output: '4',
        explanation: 'Deleting b (2) and inserting c (2) costs 4, cheaper than replaceCost = 10.',
      },
    ],
    testCases: [
      { input: { src: 'horse', dst: 'ros', insertCost: 1, deleteCost: 1, replaceCost: 1 }, expected: 3, isHidden: false },
      { input: { src: 'ab', dst: 'ac', insertCost: 2, deleteCost: 2, replaceCost: 10 }, expected: 4, isHidden: false },
      { input: { src: '', dst: 'abc', insertCost: 3, deleteCost: 5, replaceCost: 2 }, expected: 9, isHidden: false },
      { input: { src: 'abc', dst: '', insertCost: 3, deleteCost: 5, replaceCost: 2 }, expected: 15, isHidden: true },
      { input: { src: 'intention', dst: 'execution', insertCost: 1, deleteCost: 1, replaceCost: 1 }, expected: 5, isHidden: true },
      { input: { src: 'same', dst: 'same', insertCost: 7, deleteCost: 9, replaceCost: 4 }, expected: 0, isHidden: true },
      { input: { src: 'kitten', dst: 'sitting', insertCost: 2, deleteCost: 3, replaceCost: 4 }, expected: 10, isHidden: true },
      {
        input: {
          src: 'a'.repeat(250),
          dst: 'b'.repeat(250),
          insertCost: 3,
          deleteCost: 3,
          replaceCost: 5,
        },
        expected: 1250,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def minCipherTransformCost(self, src: str, dst: str, insertCost: int, deleteCost: int, replaceCost: int) -> int:
        m, n = len(src), len(dst)
        dp = [j * insertCost for j in range(n + 1)]
        for i in range(1, m + 1):
            prev = dp[0]
            dp[0] = i * deleteCost
            for j in range(1, n + 1):
                cur = dp[j]
                if src[i - 1] == dst[j - 1]:
                    dp[j] = prev
                else:
                    dp[j] = min(
                        dp[j] + deleteCost,
                        dp[j - 1] + insertCost,
                        prev + replaceCost,
                    )
                prev = cur
        return dp[n]`,
    bruteForcePy: `class Solution:
    def minCipherTransformCost(self, src: str, dst: str, insertCost: int, deleteCost: int, replaceCost: int) -> int:
        m, n = len(src), len(dst)
        def solve(i, j):
            if i == m:
                return (n - j) * insertCost
            if j == n:
                return (m - i) * deleteCost
            if src[i] == dst[j]:
                return solve(i + 1, j + 1)
            return min(
                deleteCost + solve(i + 1, j),
                insertCost + solve(i, j + 1),
                replaceCost + solve(i + 1, j + 1),
            )
        return solve(0, 0)`,
    fuzz: (rng) => {
      const len1 = rng.int(0, 5);
      const len2 = rng.int(0, 5);
      const s = (k) => Array.from({ length: k }, () => 'abc'[rng.int(0, 2)]).join('');
      return {
        src: s(len1),
        dst: s(len2),
        insertCost: rng.int(1, 10),
        deleteCost: rng.int(1, 10),
        replaceCost: rng.int(1, 15),
      };
    },
  },
  {
    title: 'Distinct Subsequence Signatures',
    slug: 'distinct-subseq-match',
    difficulty: 'hard',
    points: 3,
    topics: ['dp', 'strings'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(m * n)',
    functionName: 'countSignatureMatches',
    params: [
      { name: 'stream', type: 'string' },
      { name: 'pattern', type: 'string' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an incoming log `stream` and a target `pattern`, return the number of distinct index-subsequences of `stream` that equal `pattern`. Since the count may be large, return it modulo `10^9 + 7`.',
    constraints: ['1 <= stream.length, pattern.length <= 1000', 'Both strings consist of lowercase English letters'],
    examples: [
      {
        input: 'stream = "rabbbit", pattern = "rabbit"',
        output: '3',
        explanation: 'Any 2 of the 3 consecutive b characters can be chosen (3 ways).',
      },
      {
        input: 'stream = "babgbag", pattern = "bag"',
        output: '5',
        explanation: 'There are 5 distinct index selections forming "bag".',
      },
    ],
    testCases: [
      { input: { stream: 'rabbbit', pattern: 'rabbit' }, expected: 3, isHidden: false },
      { input: { stream: 'babgbag', pattern: 'bag' }, expected: 5, isHidden: false },
      { input: { stream: 'abc', pattern: 'abcd' }, expected: 0, isHidden: false },
      { input: { stream: 'aaaa', pattern: 'aa' }, expected: 6, isHidden: true },
      { input: { stream: 'xyz', pattern: 'abc' }, expected: 0, isHidden: true },
      { input: { stream: 'abab', pattern: 'ab' }, expected: 3, isHidden: true },
      { input: { stream: 'a', pattern: 'a' }, expected: 1, isHidden: true },
      {
        input: { stream: 'a'.repeat(400), pattern: 'a'.repeat(200) },
        expected: 587893473,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def countSignatureMatches(self, stream: str, pattern: str) -> int:
        MOD = 10**9 + 7
        m, n = len(stream), len(pattern)
        if n > m:
            return 0
        dp = [0] * (n + 1)
        dp[0] = 1
        for ch in stream:
            for j in range(n, 0, -1):
                if ch == pattern[j - 1]:
                    dp[j] = (dp[j] + dp[j - 1]) % MOD
        return dp[n]`,
    bruteForcePy: `class Solution:
    def countSignatureMatches(self, stream: str, pattern: str) -> int:
        MOD = 10**9 + 7
        m, n = len(stream), len(pattern)
        if n > m:
            return 0
        ans = 0
        for idxs in itertools.combinations(range(m), n):
            if ''.join(stream[i] for i in idxs) == pattern:
                ans += 1
        return ans % MOD`,
    fuzz: (rng) => {
      const m = rng.int(1, 10);
      const n = rng.int(1, 5);
      const mk = (k) => Array.from({ length: k }, () => 'abc'[rng.int(0, 2)]).join('');
      return { stream: mk(m), pattern: mk(n) };
    },
  },
  {
    title: 'Burst Capacitor Yield',
    slug: 'burst-capacitor-coins',
    difficulty: 'hard',
    points: 3,
    topics: ['dp', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n^3)',
    functionName: 'maxCapacitorYield',
    params: [{ name: 'capacitors', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A linear bank contains `n` capacitors with positive/non-negative ratings `capacitors`. Discharging capacitor `i` releases `left * capacitors[i] * right` energy units (where `left` and `right` are the immediate surviving neighbors, or `1` beyond array boundaries) and removes it from the bank. Find the maximum total energy you can harvest by discharging all capacitors in an optimal order.',
    constraints: ['1 <= capacitors.length <= 200', '0 <= capacitors[i] <= 100'],
    examples: [
      {
        input: 'capacitors = [3,1,5,8]',
        output: '167',
        explanation: 'Discharge 1 -> 5 -> 3 -> 8 for 3*1*5 + 3*5*8 + 1*3*8 + 1*8*1 = 167.',
      },
      {
        input: 'capacitors = [1,5]',
        output: '10',
        explanation: 'Discharge 1 first (1*1*5 = 5), then 5 (1*5*1 = 5), total 10.',
      },
    ],
    testCases: [
      { input: { capacitors: [3, 1, 5, 8] }, expected: 167, isHidden: false },
      { input: { capacitors: [1, 5] }, expected: 10, isHidden: false },
      { input: { capacitors: [7] }, expected: 7, isHidden: false },
      { input: { capacitors: [0, 0, 0] }, expected: 0, isHidden: true },
      { input: { capacitors: [9, 76, 64, 21] }, expected: 116718, isHidden: true },
      { input: { capacitors: [2, 4, 6] }, expected: 66, isHidden: true },
      { input: { capacitors: [5, 0, 5] }, expected: 30, isHidden: true },
      {
        input: { capacitors: Array.from({ length: 120 }, (_, i) => (i % 9) + 1) },
        expected: 36219,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def maxCapacitorYield(self, capacitors: List[int]) -> int:
        arr = [1] + capacitors + [1]
        m = len(arr)
        dp = [[0] * m for _ in range(m)]
        for length in range(2, m):
            for l in range(0, m - length):
                r = l + length
                best = 0
                edge = arr[l] * arr[r]
                row_l = dp[l]
                for k in range(l + 1, r):
                    val = row_l[k] + dp[k][r] + edge * arr[k]
                    if val > best:
                        best = val
                dp[l][r] = best
        return dp[0][m - 1]`,
    bruteForcePy: `class Solution:
    def maxCapacitorYield(self, capacitors: List[int]) -> int:
        memo = {}
        def solve(state):
            if not state:
                return 0
            if state in memo:
                return memo[state]
            best = 0
            k = len(state)
            for i in range(k):
                left = state[i - 1] if i > 0 else 1
                right = state[i + 1] if i + 1 < k else 1
                val = left * state[i] * right + solve(state[:i] + state[i + 1:])
                if val > best:
                    best = val
            memo[state] = best
            return best
        return solve(tuple(capacitors))`,
    fuzz: (rng) => ({ capacitors: rng.intArray(rng.int(1, 6), 0, 10) }),
  },
  {
    title: 'Wildcard Packet Filter',
    slug: 'wildcard-packet-match',
    difficulty: 'hard',
    points: 3,
    topics: ['dp', 'strings', 'greedy'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(m * n)',
    functionName: 'matchesPacketRule',
    params: [
      { name: 'packet', type: 'string' },
      { name: 'pattern', type: 'string' },
    ],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Determine whether an entire telemetry string `packet` matches firewall rule `pattern`, where `?` matches any single lowercase letter and `*` matches any sequence of zero or more characters.',
    constraints: ['0 <= packet.length, pattern.length <= 2000', 'packet has lowercase letters', 'pattern has lowercase letters, ?, and *'],
    examples: [
      {
        input: 'packet = "aa", pattern = "*"',
        output: 'true',
        explanation: '* matches the entire sequence "aa".',
      },
      {
        input: 'packet = "cb", pattern = "?a"',
        output: 'false',
        explanation: '? matches c, but a does not match b.',
      },
    ],
    testCases: [
      { input: { packet: 'aa', pattern: '*' }, expected: true, isHidden: false },
      { input: { packet: 'cb', pattern: '?a' }, expected: false, isHidden: false },
      { input: { packet: 'aa', pattern: 'a' }, expected: false, isHidden: false },
      { input: { packet: 'adceb', pattern: '*a*b' }, expected: true, isHidden: true },
      { input: { packet: 'acdcb', pattern: 'a*c?b' }, expected: false, isHidden: true },
      { input: { packet: '', pattern: '***' }, expected: true, isHidden: true },
      { input: { packet: '', pattern: '?' }, expected: false, isHidden: true },
      {
        input: { packet: 'a'.repeat(1500), pattern: '*' + '?'.repeat(100) + '*a' },
        expected: true,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def matchesPacketRule(self, packet: str, pattern: str) -> bool:
        i = j = 0
        star = -1
        match = 0
        m, n = len(packet), len(pattern)
        while i < m:
            if j < n and (pattern[j] == '?' or pattern[j] == packet[i]):
                i += 1
                j += 1
            elif j < n and pattern[j] == '*':
                star = j
                match = i
                j += 1
            elif star != -1:
                j = star + 1
                match += 1
                i = match
            else:
                return False
        while j < n and pattern[j] == '*':
            j += 1
        return j == n`,
    bruteForcePy: `class Solution:
    def matchesPacketRule(self, packet: str, pattern: str) -> bool:
        p = []
        for c in pattern:
            if c == '*' and p and p[-1] == '*':
                continue
            p.append(c)
        pat = ''.join(p)
        m, n = len(packet), len(pat)
        memo = {}
        def dfs(i, j):
            if (i, j) in memo:
                return memo[(i, j)]
            if j == n:
                ans = (i == m)
            elif i == m:
                ans = all(ch == '*' for ch in pat[j:])
            elif pat[j] == '*':
                ans = dfs(i, j + 1) or dfs(i + 1, j)
            elif pat[j] == '?' or pat[j] == packet[i]:
                ans = dfs(i + 1, j + 1)
            else:
                ans = False
            memo[(i, j)] = ans
            return ans
        return dfs(0, 0)`,
    fuzz: (rng) => {
      const m = rng.int(0, 8);
      const n = rng.int(0, 8);
      const packet = Array.from({ length: m }, () => 'ab'[rng.int(0, 1)]).join('');
      const pattern = Array.from({ length: n }, () => 'ab?*'[rng.int(0, 3)]).join('');
      return { packet, pattern };
    },
  },
  {
    title: 'Longest Balanced Frame Span',
    slug: 'longest-valid-frames',
    difficulty: 'hard',
    points: 3,
    topics: ['stacks', 'dp', 'strings'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'longestValidFrames',
    params: [{ name: 'frames', type: 'string' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A stream of framing delimiters `frames` contains only `(` (frame open) and `)` (frame close). Return the length of the longest contiguous substring of `frames` that is properly balanced.',
    constraints: ['0 <= frames.length <= 5 * 10^4', 'frames consists only of ( and )'],
    examples: [
      {
        input: 'frames = "(()"',
        output: '2',
        explanation: 'The longest balanced substring is "()" of length 2.',
      },
      {
        input: 'frames = ")()())"',
        output: '4',
        explanation: 'Substring "()()" has length 4.',
      },
    ],
    testCases: [
      { input: { frames: '(()' }, expected: 2, isHidden: false },
      { input: { frames: ')()())' }, expected: 4, isHidden: false },
      { input: { frames: '' }, expected: 0, isHidden: false },
      { input: { frames: '((()))' }, expected: 6, isHidden: true },
      { input: { frames: '()(()' }, expected: 2, isHidden: true },
      { input: { frames: '()(())' }, expected: 6, isHidden: true },
      { input: { frames: ')(' }, expected: 0, isHidden: true },
      {
        input: { frames: '('.repeat(5000) + ')'.repeat(4998) },
        expected: 9996,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def longestValidFrames(self, frames: str) -> int:
        st = [-1]
        best = 0
        for i, ch in enumerate(frames):
            if ch == '(':
                st.append(i)
            else:
                st.pop()
                if not st:
                    st.append(i)
                else:
                    best = max(best, i - st[-1])
        return best`,
    bruteForcePy: `class Solution:
    def longestValidFrames(self, frames: str) -> int:
        n = len(frames)
        best = 0
        for i in range(n):
            bal = 0
            for j in range(i, n):
                bal += 1 if frames[j] == '(' else -1
                if bal < 0:
                    break
                if bal == 0:
                    best = max(best, j - i + 1)
        return best`,
    fuzz: (rng) => ({
      frames: Array.from({ length: rng.int(0, 20) }, () => (rng.next() < 0.5 ? '(' : ')')).join(''),
    }),
  },
  {
    title: 'Cyclic Beacon Inspection Tour',
    slug: 'bitmask-tsp-tour',
    difficulty: 'hard',
    points: 3,
    topics: ['dp', 'bit-manipulation', 'graphs'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n^2 * 2^n)',
    functionName: 'minCycleTourCost',
    params: [{ name: 'cost', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'An autonomous maintenance drone starts at hub `0` among `n` GridLok hubs (`0` to `n - 1`). Matrix `cost[i][j]` gives the travel cost from hub `i` to hub `j`, or `-1` if no direct link exists. Find the minimum total cost of a closed tour that starts at `0`, visits every other hub `1..n - 1` **exactly once**, and returns directly to `0`. Return `-1` if no valid Hamiltonian cycle exists.',
    constraints: ['2 <= n <= 14', 'cost.length == cost[i].length == n', '-1 <= cost[i][j] <= 10^4'],
    examples: [
      {
        input: 'cost = [[0,10,15,20],[10,0,35,25],[15,35,0,30],[20,25,30,0]]',
        output: '80',
        explanation: 'Tour 0 -> 1 -> 3 -> 2 -> 0 costs 10 + 25 + 30 + 15 = 80.',
      },
      {
        input: 'cost = [[0,5,-1],[5,0,5],[-1,5,0]]',
        output: '-1',
        explanation: 'No valid cycle visits 0, 1, and 2 exactly once.',
      },
    ],
    testCases: [
      { input: { cost: [[0, 10, 15, 20], [10, 0, 35, 25], [15, 35, 0, 30], [20, 25, 30, 0]] }, expected: 80, isHidden: false },
      { input: { cost: [[0, 5, -1], [5, 0, 5], [-1, 5, 0]] }, expected: -1, isHidden: false },
      { input: { cost: [[0, 3], [7, 0]] }, expected: 10, isHidden: false },
      { input: { cost: [[0, 3], [-1, 0]] }, expected: -1, isHidden: true },
      { input: { cost: [[0, 1, 9, 9], [9, 0, 1, 9], [9, 9, 0, 1], [1, 9, 9, 0]] }, expected: 4, isHidden: true },
      { input: { cost: [[0, 2, 9, 10], [1, 0, 6, 4], [15, 7, 0, 8], [6, 3, 12, 0]] }, expected: 21, isHidden: true },
      { input: { cost: [[0, 5, 10], [20, 0, 5], [5, 20, 0]] }, expected: 15, isHidden: true },
      {
        input: {
          cost: Array.from({ length: 12 }, (_, i) =>
            Array.from({ length: 12 }, (__, j) => (i === j ? 0 : (i + 1) % 12 === j ? 1 : 50))
          ),
        },
        expected: 12,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def minCycleTourCost(self, cost: List[List[int]]) -> int:
        n = len(cost)
        INF = 10**18
        full = 1 << n
        dp = [[INF] * n for _ in range(full)]
        dp[1][0] = 0
        for mask in range(1, full):
            if not (mask & 1):
                continue
            row = dp[mask]
            for u in range(n):
                cur = row[u]
                if cur >= INF:
                    continue
                cu = cost[u]
                for v in range(1, n):
                    if not (mask & (1 << v)) and cu[v] >= 0:
                        nmask = mask | (1 << v)
                        cand = cur + cu[v]
                        if cand < dp[nmask][v]:
                            dp[nmask][v] = cand
        ans = INF
        last_row = dp[full - 1]
        for u in range(1, n):
            if last_row[u] < INF and cost[u][0] >= 0:
                ans = min(ans, last_row[u] + cost[u][0])
        return -1 if ans >= INF else ans`,
    bruteForcePy: `class Solution:
    def minCycleTourCost(self, cost: List[List[int]]) -> int:
        n = len(cost)
        best = 10**18
        for perm in itertools.permutations(range(1, n)):
            cur = 0
            prev = 0
            ok = True
            for nxt in perm:
                if cost[prev][nxt] < 0:
                    ok = False
                    break
                cur += cost[prev][nxt]
                prev = nxt
            if ok and cost[prev][0] >= 0:
                best = min(best, cur + cost[prev][0])
        return -1 if best >= 10**18 else best`,
    fuzz: (rng) => {
      const n = rng.int(2, 6);
      const cost = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (__, j) => (i === j ? 0 : rng.next() < 0.15 ? -1 : rng.int(1, 20)))
      );
      return { cost };
    },
  },
  {
    title: 'Ascending Signal Gradient',
    slug: 'longest-inc-path-grid',
    difficulty: 'hard',
    points: 3,
    topics: ['dp', 'graphs'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(m * n)',
    functionName: 'longestGradientPath',
    params: [{ name: 'matrix', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A thermal grid `matrix` (`m x n`) measures node temperatures. Moving in the 4 cardinal directions (up, down, left, right), a calibration probe may only step from a cell to an adjacent cell with strictly higher value. Return the length (number of cells) of the longest strictly increasing path in `matrix`.',
    constraints: ['1 <= m, n <= 150', '0 <= matrix[i][j] <= 10^6'],
    examples: [
      {
        input: 'matrix = [[9,9,4],[6,6,8],[2,1,1]]',
        output: '4',
        explanation: 'The longest path is [1, 2, 6, 9] of length 4.',
      },
      {
        input: 'matrix = [[3,4,5],[3,2,6],[2,2,1]]',
        output: '4',
        explanation: 'The longest path is [3, 4, 5, 6].',
      },
    ],
    testCases: [
      { input: { matrix: [[9, 9, 4], [6, 6, 8], [2, 1, 1]] }, expected: 4, isHidden: false },
      { input: { matrix: [[3, 4, 5], [3, 2, 6], [2, 2, 1]] }, expected: 4, isHidden: false },
      { input: { matrix: [[1]] }, expected: 1, isHidden: false },
      { input: { matrix: [[7, 7, 7], [7, 7, 7]] }, expected: 1, isHidden: true },
      { input: { matrix: [[1, 2, 3], [6, 5, 4], [7, 8, 9]] }, expected: 9, isHidden: true },
      { input: { matrix: [[1, 2], [4, 3]] }, expected: 4, isHidden: true },
      { input: { matrix: [[10, 8, 6], [2, 4, 5]] }, expected: 6, isHidden: true },
      {
        input: {
          matrix: Array.from({ length: 80 }, (_, r) =>
            Array.from({ length: 80 }, (__, c) => (r % 2 === 0 ? r * 80 + c : r * 80 + (79 - c)))
          ),
        },
        expected: 6400,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def longestGradientPath(self, matrix: List[List[int]]) -> int:
        m, n = len(matrix), len(matrix[0])
        indeg = [[0] * n for _ in range(m)]
        dirs = ((1, 0), (-1, 0), (0, 1), (0, -1))
        for r in range(m):
            for c in range(n):
                val = matrix[r][c]
                for dr, dc in dirs:
                    nr, nc = r + dr, c + dc
                    if 0 <= nr < m and 0 <= nc < n and matrix[nr][nc] < val:
                        indeg[r][c] += 1
        q = collections.deque((r, c) for r in range(m) for c in range(n) if indeg[r][c] == 0)
        steps = 0
        while q:
            steps += 1
            for _ in range(len(q)):
                r, c = q.popleft()
                val = matrix[r][c]
                for dr, dc in dirs:
                    nr, nc = r + dr, c + dc
                    if 0 <= nr < m and 0 <= nc < n and matrix[nr][nc] > val:
                        indeg[nr][nc] -= 1
                        if indeg[nr][nc] == 0:
                            q.append((nr, nc))
        return steps`,
    bruteForcePy: `class Solution:
    def longestGradientPath(self, matrix: List[List[int]]) -> int:
        m, n = len(matrix), len(matrix[0])
        def dfs(r, c):
            best = 1
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < m and 0 <= nc < n and matrix[nr][nc] > matrix[r][c]:
                    best = max(best, 1 + dfs(nr, nc))
            return best
        return max(dfs(r, c) for r in range(m) for c in range(n))`,
    fuzz: (rng) => {
      const m = rng.int(1, 4);
      const n = rng.int(1, 4);
      const matrix = Array.from({ length: m }, () => rng.intArray(n, 0, 15));
      return { matrix };
    },
  },
  {
    title: 'K-Cycle Credit Arbitrage',
    slug: 'stock-k-cool-cycles',
    difficulty: 'hard',
    points: 3,
    topics: ['dp', 'greedy', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n * min(k, n))',
    functionName: 'maxArbitrageProfit',
    params: [
      { name: 'k', type: 'int' },
      { name: 'prices', type: 'int[]' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Spot prices for compute credits across `n` intervals are given in `prices`. You may perform at most `k` buy-then-sell transactions, holding at most one credit unit at any moment. Return the maximum total profit achievable.',
    constraints: ['0 <= k <= 1000', '0 <= prices.length <= 5000', '0 <= prices[i] <= 1000'],
    examples: [
      {
        input: 'k = 2, prices = [2,4,1]',
        output: '2',
        explanation: 'Buy at price 2 and sell at price 4 for profit 2.',
      },
      {
        input: 'k = 2, prices = [3,2,6,5,0,3]',
        output: '7',
        explanation: 'Buy at 2 sell at 6 (+4), then buy at 0 sell at 3 (+3), total 7.',
      },
    ],
    testCases: [
      { input: { k: 2, prices: [2, 4, 1] }, expected: 2, isHidden: false },
      { input: { k: 2, prices: [3, 2, 6, 5, 0, 3] }, expected: 7, isHidden: false },
      { input: { k: 0, prices: [1, 5, 10] }, expected: 0, isHidden: false },
      { input: { k: 3, prices: [] }, expected: 0, isHidden: true },
      { input: { k: 2, prices: [9, 7, 4, 1] }, expected: 0, isHidden: true },
      { input: { k: 10, prices: [1, 2, 3, 4, 5] }, expected: 4, isHidden: true },
      { input: { k: 2, prices: [1, 4, 2, 7, 1, 5] }, expected: 10, isHidden: true },
      {
        input: { k: 50, prices: Array.from({ length: 4000 }, (_, i) => (i % 10) * 5) },
        expected: 2250,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def maxArbitrageProfit(self, k: int, prices: List[int]) -> int:
        n = len(prices)
        if n <= 1 or k <= 0:
            return 0
        if k >= n // 2:
            return sum(max(0, prices[i] - prices[i - 1]) for i in range(1, n))
        buy = [-10**18] * (k + 1)
        sell = [0] * (k + 1)
        for p in prices:
            for t in range(1, k + 1):
                if sell[t - 1] - p > buy[t]:
                    buy[t] = sell[t - 1] - p
                if buy[t] + p > sell[t]:
                    sell[t] = buy[t] + p
        return sell[k]`,
    bruteForcePy: `class Solution:
    def maxArbitrageProfit(self, k: int, prices: List[int]) -> int:
        n = len(prices)
        memo = {}
        def dfs(i, hold, rem):
            if i == n or (not hold and rem == 0):
                return 0
            key = (i, hold, rem)
            if key in memo:
                return memo[key]
            best = dfs(i + 1, hold, rem)
            if hold:
                best = max(best, prices[i] + dfs(i + 1, False, rem))
            elif rem > 0:
                best = max(best, -prices[i] + dfs(i + 1, True, rem - 1))
            memo[key] = best
            return best
        return dfs(0, False, k)`,
    fuzz: (rng) => ({
      k: rng.int(0, 5),
      prices: rng.intArray(rng.int(0, 10), 0, 20),
    }),
  },
  {
    title: 'Cluster Capacity Scaling',
    slug: 'ipo-capital-maximize',
    difficulty: 'hard',
    points: 3,
    topics: ['heaps', 'greedy', 'sorting'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log n)',
    functionName: 'maximizeClusterBudget',
    params: [
      { name: 'k', type: 'int' },
      { name: 'budget', type: 'int' },
      { name: 'gains', type: 'int[]' },
      { name: 'req', type: 'int[]' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'You start with initial compute credit `budget` and may deploy at most `k` distinct upgrades. Upgrade `i` can only be started when your current budget is at least `req[i]`, and upon completion it permanently adds `gains[i]` to your budget. Return the maximum final budget achievable.',
    constraints: ['1 <= k <= 10^5', '0 <= budget <= 10^9', '1 <= gains.length == req.length <= 50000', '0 <= gains[i], req[i] <= 10^9'],
    examples: [
      {
        input: 'k = 2, budget = 0, gains = [1,2,3], req = [0,1,1]',
        output: '4',
        explanation: 'Start upgrade 0 (budget -> 1), then upgrade 2 (budget -> 1 + 3 = 4).',
      },
      {
        input: 'k = 3, budget = 0, gains = [1,2,3], req = [0,1,2]',
        output: '6',
        explanation: 'Do upgrades 0 -> 1 -> 2 to collect 1 + 2 + 3 = 6.',
      },
    ],
    testCases: [
      { input: { k: 2, budget: 0, gains: [1, 2, 3], req: [0, 1, 1] }, expected: 4, isHidden: false },
      { input: { k: 3, budget: 0, gains: [1, 2, 3], req: [0, 1, 2] }, expected: 6, isHidden: false },
      { input: { k: 1, budget: 0, gains: [1, 2], req: [1, 2] }, expected: 0, isHidden: false },
      { input: { k: 10, budget: 5, gains: [2, 3, 4], req: [0, 0, 0] }, expected: 14, isHidden: true },
      { input: { k: 2, budget: 10, gains: [0, 5, 1], req: [10, 10, 2] }, expected: 16, isHidden: true },
      { input: { k: 1, budget: 2, gains: [5, 10, 3], req: [1, 5, 2] }, expected: 7, isHidden: true },
      { input: { k: 4, budget: 1, gains: [2, 2, 2], req: [1, 2, 4] }, expected: 7, isHidden: true },
      {
        input: {
          k: 5000,
          budget: 1,
          gains: Array.from({ length: 10000 }, () => 2),
          req: Array.from({ length: 10000 }, (_, i) => i + 1),
        },
        expected: 10001,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def maximizeClusterBudget(self, k: int, budget: int, gains: List[int], req: List[int]) -> int:
        projects = sorted(zip(req, gains))
        n = len(projects)
        pq = []
        idx = 0
        for _ in range(min(k, n)):
            while idx < n and projects[idx][0] <= budget:
                heapq.heappush(pq, -projects[idx][1])
                idx += 1
            if not pq:
                break
            budget += -heapq.heappop(pq)
        return budget`,
    bruteForcePy: `class Solution:
    def maximizeClusterBudget(self, k: int, budget: int, gains: List[int], req: List[int]) -> int:
        n = len(gains)
        memo = {}
        def dfs(mask, rem, cur):
            if rem == 0:
                return cur
            key = (mask, rem)
            if key in memo and memo[key] >= cur:
                return memo[key]
            best = cur
            for i in range(n):
                if not (mask & (1 << i)) and req[i] <= cur:
                    best = max(best, dfs(mask | (1 << i), rem - 1, cur + gains[i]))
            memo[key] = best
            return best
        return dfs(0, min(k, n), budget)`,
    fuzz: (rng) => {
      const n = rng.int(1, 7);
      return {
        k: rng.int(1, n),
        budget: rng.int(0, 5),
        gains: rng.intArray(n, 0, 10),
        req: rng.intArray(n, 0, 15),
      };
    },
  },
  {
    title: 'Trailing Inversion Counts',
    slug: 'count-smaller-after',
    difficulty: 'hard',
    points: 3,
    topics: ['sorting', 'binary-search', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log n)',
    functionName: 'countSmallerReadings',
    params: [{ name: 'readings', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given an array of telemetry `readings`, compute an array `counts` of the same length where `counts[i]` equals the number of strictly smaller readings appearing to the right of index `i` (`j > i` and `readings[j] < readings[i]`).',
    constraints: ['1 <= readings.length <= 5 * 10^4', '-10^5 <= readings[i] <= 10^5'],
    examples: [
      {
        input: 'readings = [5,2,6,1]',
        output: '[2,1,1,0]',
        explanation: 'To the right of 5 are 2 and 1 (2 smaller); right of 2 is 1; right of 6 is 1.',
      },
      {
        input: 'readings = [-1,-1]',
        output: '[0,0]',
        explanation: 'Strictly smaller values are required.',
      },
    ],
    testCases: [
      { input: { readings: [5, 2, 6, 1] }, expected: [2, 1, 1, 0], isHidden: false },
      { input: { readings: [-1, -1] }, expected: [0, 0], isHidden: false },
      { input: { readings: [42] }, expected: [0], isHidden: false },
      { input: { readings: [1, 2, 3, 4] }, expected: [0, 0, 0, 0], isHidden: true },
      { input: { readings: [4, 3, 2, 1] }, expected: [3, 2, 1, 0], isHidden: true },
      { input: { readings: [2, 0, 1] }, expected: [2, 0, 0], isHidden: true },
      { input: { readings: [-5, 10, 0, -5, 3] }, expected: [0, 3, 1, 0, 0], isHidden: true },
      {
        input: { readings: Array.from({ length: 10000 }, (_, i) => 10000 - i) },
        expected: Array.from({ length: 10000 }, (_, i) => 9999 - i),
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def countSmallerReadings(self, readings: List[int]) -> List[int]:
        vals = sorted(set(readings))
        rank = {v: i + 1 for i, v in enumerate(vals)}
        m = len(vals)
        bit = [0] * (m + 1)
        def add(i):
            while i <= m:
                bit[i] += 1
                i += i & -i
        def query(i):
            s = 0
            while i > 0:
                s += bit[i]
                i -= i & -i
            return s
        n = len(readings)
        res = [0] * n
        for i in range(n - 1, -1, -1):
            r = rank[readings[i]]
            res[i] = query(r - 1)
            add(r)
        return res`,
    bruteForcePy: `class Solution:
    def countSmallerReadings(self, readings: List[int]) -> List[int]:
        n = len(readings)
        res = [0] * n
        for i in range(n):
            c = 0
            for j in range(i + 1, n):
                if readings[j] < readings[i]:
                    c += 1
            res[i] = c
        return res`,
    fuzz: (rng) => ({ readings: rng.intArray(rng.int(1, 20), -15, 15) }),
  },
];
