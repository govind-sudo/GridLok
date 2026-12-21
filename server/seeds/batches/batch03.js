export default [
  {
    title: 'Greedy Job Allocation',
    slug: 'greedy-job-allocation',
    difficulty: 'easy',
    points: 1,
    topics: ['sorting', 'greedy'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n log n + m log m)',
    functionName: 'maxAssignedTasks',
    params: [
      { name: 'demands', type: 'int[]' },
      { name: 'capacities', type: 'int[]' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Each queued task has a compute requirement `demands[i]`, and each available worker node has capacity `capacities[j]`. Each worker can run at most one task where `capacities[j] >= demands[i]`. Return the maximum number of tasks that can be assigned.',
    constraints: ['1 <= demands.length, capacities.length <= 10^4', '1 <= demands[i], capacities[j] <= 10^9'],
    examples: [
      { input: 'demands = [1, 2, 3], capacities = [1, 1]', output: '1', explanation: 'Only the task with demand 1 fits a worker of capacity 1.' },
      { input: 'demands = [1, 2], capacities = [1, 2, 3]', output: '2', explanation: 'Both tasks fit onto workers 1 and 2.' },
    ],
    testCases: [
      { input: { demands: [1, 2, 3], capacities: [1, 1] }, expected: 1, isHidden: false },
      { input: { demands: [1, 2], capacities: [1, 2, 3] }, expected: 2, isHidden: false },
      { input: { demands: [5, 6, 7], capacities: [1, 2, 3] }, expected: 0, isHidden: false },
      { input: { demands: [10], capacities: [10] }, expected: 1, isHidden: true },
      { input: { demands: [4, 2, 8, 1], capacities: [3, 5, 2] }, expected: 3, isHidden: true },
      { input: { demands: [3, 3, 3], capacities: [3, 3] }, expected: 2, isHidden: true },
      { input: { demands: [2, 4, 6, 8], capacities: [8, 6, 4, 2] }, expected: 4, isHidden: true },
      { input: { demands: Array.from({ length: 10000 }, (_, i) => i + 1), capacities: Array.from({ length: 10000 }, (_, i) => i + 1) }, expected: 10000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxAssignedTasks(self, demands: List[int], capacities: List[int]) -> int:
        d = sorted(demands)
        c = sorted(capacities)
        i = j = 0
        while i < len(d) and j < len(c):
            if c[j] >= d[i]:
                i += 1
            j += 1
        return i`,
    bruteForcePy: `class Solution:
    def maxAssignedTasks(self, demands: List[int], capacities: List[int]) -> int:
        used = [False] * len(capacities)
        caps = sorted(capacities)
        cnt = 0
        for dm in sorted(demands):
            for j, cp in enumerate(caps):
                if not used[j] and cp >= dm:
                    used[j] = True
                    cnt += 1
                    break
        return cnt`,
    fuzz: (rng) => ({
      demands: rng.intArray(rng.int(1, 20), 1, 30),
      capacities: rng.intArray(rng.int(1, 20), 1, 30),
    }),
  },
  {
    title: 'Tree Depth Telemetry',
    slug: 'tree-depth-telemetry',
    difficulty: 'easy',
    points: 1,
    topics: ['trees', 'recursion'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'maxTreeDepth',
    params: [{ name: 'nodes', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A binary routing tree is encoded as a complete level-order array `nodes` where index `0` is the root, node `i` has children at `2*i + 1` and `2*i + 2`, and `-1` represents an absent node. Return the maximum depth (number of nodes along the longest root-to-leaf path).',
    constraints: ['0 <= nodes.length <= 10^4', 'nodes[i] >= -1'],
    examples: [
      { input: 'nodes = [3, 9, 20, -1, -1, 15, 7]', output: '3', explanation: 'Longest path is 3 -> 20 -> 15 (3 nodes).' },
      { input: 'nodes = [1]', output: '1', explanation: 'Single root node has depth 1.' },
    ],
    testCases: [
      { input: { nodes: [3, 9, 20, -1, -1, 15, 7] }, expected: 3, isHidden: false },
      { input: { nodes: [1] }, expected: 1, isHidden: false },
      { input: { nodes: [] }, expected: 0, isHidden: false },
      { input: { nodes: [-1] }, expected: 0, isHidden: true },
      { input: { nodes: [1, -1, 2, -1, -1, -1, 3] }, expected: 3, isHidden: true },
      { input: { nodes: [1, 2, 3, 4, 5, 6, 7] }, expected: 3, isHidden: true },
      { input: { nodes: [5, 4, -1, 3, -1, -1, -1, 2] }, expected: 4, isHidden: true },
      { input: { nodes: new Array(4095).fill(1) }, expected: 12, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxTreeDepth(self, nodes: List[int]) -> int:
        n = len(nodes)
        def dfs(i):
            if i >= n or nodes[i] == -1:
                return 0
            return 1 + max(dfs(2 * i + 1), dfs(2 * i + 2))
        return dfs(0)`,
    bruteForcePy: `class Solution:
    def maxTreeDepth(self, nodes: List[int]) -> int:
        if not nodes or nodes[0] == -1:
            return 0
        q = collections.deque([(0, 1)])
        best = 0
        n = len(nodes)
        while q:
            idx, d = q.popleft()
            best = max(best, d)
            for nxt in (2 * idx + 1, 2 * idx + 2):
                if nxt < n and nodes[nxt] != -1:
                    q.append((nxt, d + 1))
        return best`,
    fuzz: (rng) => {
      const len = rng.int(0, 31);
      if (len === 0) return { nodes: [] };
      const arr = new Array(len).fill(-1);
      arr[0] = rng.bool(0.9) ? rng.int(1, 50) : -1;
      for (let i = 1; i < len; i++) {
        const parent = Math.floor((i - 1) / 2);
        if (arr[parent] !== -1 && rng.bool(0.65)) arr[i] = rng.int(1, 50);
      }
      return { nodes: arr };
    },
  },
  {
    title: 'Tree Level Bandwidth',
    slug: 'tree-level-bandwidth',
    difficulty: 'easy',
    points: 1,
    topics: ['trees', 'queues'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'levelBandwidthSums',
    params: [{ name: 'nodes', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given an array-encoded binary tree `nodes` (index `0` is root, children at `2*i + 1` and `2*i + 2`, `-1` indicates null), return an array containing the sum of node values at each level from top to bottom.',
    constraints: ['0 <= nodes.length <= 10^4', 'Non-null nodes have values >= 0'],
    examples: [
      { input: 'nodes = [10, 4, 6, 1, -1, 3, 2]', output: '[10, 10, 6]', explanation: 'Level 0: 10, Level 1: 4+6=10, Level 2: 1+3+2=6.' },
      { input: 'nodes = []', output: '[]', explanation: 'Empty tree has no levels.' },
    ],
    testCases: [
      { input: { nodes: [10, 4, 6, 1, -1, 3, 2] }, expected: [10, 10, 6], isHidden: false },
      { input: { nodes: [] }, expected: [], isHidden: false },
      { input: { nodes: [5] }, expected: [5], isHidden: false },
      { input: { nodes: [-1] }, expected: [], isHidden: true },
      { input: { nodes: [1, 2, -1, 3] }, expected: [1, 2, 3], isHidden: true },
      { input: { nodes: [0, 0, 0] }, expected: [0, 0], isHidden: true },
      { input: { nodes: [8, 3, 5, -1, 2, 1, -1] }, expected: [8, 8, 3], isHidden: true },
      { input: { nodes: new Array(2047).fill(1) }, expected: Array.from({ length: 11 }, (_, i) => 1 << i), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def levelBandwidthSums(self, nodes: List[int]) -> List[int]:
        if not nodes or nodes[0] == -1:
            return []
        q = collections.deque([0])
        res = []
        n = len(nodes)
        while q:
            sz = len(q)
            s = 0
            for _ in range(sz):
                i = q.popleft()
                s += nodes[i]
                for c in (2 * i + 1, 2 * i + 2):
                    if c < n and nodes[c] != -1:
                        q.append(c)
            res.append(s)
        return res`,
    bruteForcePy: `class Solution:
    def levelBandwidthSums(self, nodes: List[int]) -> List[int]:
        sums = {}
        n = len(nodes)
        def dfs(i, d):
            if i >= n or nodes[i] == -1:
                return
            sums[d] = sums.get(d, 0) + nodes[i]
            dfs(2 * i + 1, d + 1)
            dfs(2 * i + 2, d + 1)
        dfs(0, 0)
        return [sums[k] for k in sorted(sums.keys())]`,
    fuzz: (rng) => {
      const len = rng.int(0, 31);
      if (len === 0) return { nodes: [] };
      const arr = new Array(len).fill(-1);
      arr[0] = rng.bool(0.9) ? rng.int(0, 20) : -1;
      for (let i = 1; i < len; i++) {
        const parent = Math.floor((i - 1) / 2);
        if (arr[parent] !== -1 && rng.bool(0.7)) arr[i] = rng.int(0, 20);
      }
      return { nodes: arr };
    },
  },
  {
    title: 'Kth Heaviest Packet',
    slug: 'kth-heaviest-packet',
    difficulty: 'easy',
    points: 1,
    topics: ['heaps', 'sorting'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n log k)',
    functionName: 'kthHeaviestPacket',
    params: [
      { name: 'weights', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an unsorted array of packet weights `weights` and an integer `k`, return the `k`-th largest weight in sorted descending order (counting duplicates).',
    constraints: ['1 <= k <= weights.length <= 10^5', '-10^6 <= weights[i] <= 10^6'],
    examples: [
      { input: 'weights = [3, 2, 1, 5, 6, 4], k = 2', output: '5', explanation: 'Sorted descending: [6, 5, 4, 3, 2, 1]; 2nd is 5.' },
      { input: 'weights = [3, 2, 3, 1, 2, 4, 5, 5, 6], k = 4', output: '4', explanation: '4th largest element is 4.' },
    ],
    testCases: [
      { input: { weights: [3, 2, 1, 5, 6, 4], k: 2 }, expected: 5, isHidden: false },
      { input: { weights: [3, 2, 3, 1, 2, 4, 5, 5, 6], k: 4 }, expected: 4, isHidden: false },
      { input: { weights: [7], k: 1 }, expected: 7, isHidden: false },
      { input: { weights: [1, 1, 1], k: 2 }, expected: 1, isHidden: true },
      { input: { weights: [-5, -1, -3, -2], k: 2 }, expected: -2, isHidden: true },
      { input: { weights: [10, 20, 30], k: 3 }, expected: 10, isHidden: true },
      { input: { weights: [9, 8, 7, 6, 5], k: 1 }, expected: 9, isHidden: true },
      { input: { weights: Array.from({ length: 20000 }, (_, i) => (i * 7919) % 10000), k: 100 }, expected: 9950, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def kthHeaviestPacket(self, weights: List[int], k: int) -> int:
        hq = []
        for w in weights:
            if len(hq) < k:
                heapq.heappush(hq, w)
            elif w > hq[0]:
                heapq.heapreplace(hq, w)
        return hq[0]`,
    bruteForcePy: `class Solution:
    def kthHeaviestPacket(self, weights: List[int], k: int) -> int:
        return sorted(weights, reverse=True)[k - 1]`,
    fuzz: (rng) => {
      const n = rng.int(1, 25);
      return { weights: rng.intArray(n, -30, 30), k: rng.int(1, n) };
    },
  },
  {
    title: 'Adjacent Echo Scrubber',
    slug: 'adjacent-echo-scrubber',
    difficulty: 'easy',
    points: 1,
    topics: ['stacks', 'strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'scrubAdjacentEchoes',
    params: [{ name: 's', type: 'string' }],
    returnType: 'string',
    compareMode: 'exact',
    description:
      'A telemetry cleanup pass repeatedly removes any two adjacent identical lowercase characters in `s` until no adjacent duplicates remain. Return the final scrubbed string.',
    constraints: ['1 <= s.length <= 10^5', 'Lowercase English letters'],
    examples: [
      { input: 's = "abbaca"', output: '"ca"', explanation: 'Remove "bb" -> "aaca", then remove "aa" -> "ca".' },
      { input: 's = "azxxzy"', output: '"ay"', explanation: 'Remove "xx" -> "azzy", then "zz" -> "ay".' },
    ],
    testCases: [
      { input: { s: 'abbaca' }, expected: 'ca', isHidden: false },
      { input: { s: 'azxxzy' }, expected: 'ay', isHidden: false },
      { input: { s: 'a' }, expected: 'a', isHidden: false },
      { input: { s: 'abba' }, expected: '', isHidden: true },
      { input: { s: 'aaaa' }, expected: '', isHidden: true },
      { input: { s: 'aaa' }, expected: 'a', isHidden: true },
      { input: { s: 'abcdef' }, expected: 'abcdef', isHidden: true },
      { input: { s: 'a'.repeat(10000) + 'b'.repeat(10000) }, expected: '', isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def scrubAdjacentEchoes(self, s: str) -> str:
        st = []
        for ch in s:
            if st and st[-1] == ch:
                st.pop()
            else:
                st.append(ch)
        return "".join(st)`,
    bruteForcePy: `class Solution:
    def scrubAdjacentEchoes(self, s: str) -> str:
        cur = list(s)
        changed = True
        while changed:
            changed = False
            i = 0
            nxt = []
            while i < len(cur):
                if i + 1 < len(cur) and cur[i] == cur[i + 1]:
                    i += 2
                    changed = True
                else:
                    nxt.append(cur[i])
                    i += 1
            cur = nxt
        return "".join(cur)`,
    fuzz: (rng) => ({ s: rng.str(rng.int(1, 30), 'abcd') }),
  },
  {
    title: 'Grid Diagonal Trace',
    slug: 'grid-diagonal-trace',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays', 'math'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'diagonalTraceSum',
    params: [{ name: 'grid', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an `n x n` square routing cost matrix `grid`, return the sum of all entries lying on the primary diagonal (`i == j`) or the anti-diagonal (`i + j == n - 1`). Count the center cell only once when `n` is odd.',
    constraints: ['1 <= n <= 200', '-10^4 <= grid[i][j] <= 10^4'],
    examples: [
      { input: 'grid = [[1,2,3],[4,5,6],[7,8,9]]', output: '25', explanation: '1+5+9 + 3+7 = 25 (center 5 counted once).' },
      { input: 'grid = [[5]]', output: '5', explanation: 'Single cell matrix.' },
    ],
    testCases: [
      { input: { grid: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] }, expected: 25, isHidden: false },
      { input: { grid: [[5]] }, expected: 5, isHidden: false },
      { input: { grid: [[1, 1], [1, 1]] }, expected: 4, isHidden: false },
      { input: { grid: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]] }, expected: 68, isHidden: true },
      { input: { grid: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] }, expected: 0, isHidden: true },
      { input: { grid: [[-1, 2], [3, -4]] }, expected: 0, isHidden: true },
      { input: { grid: [[2, 0, 2], [0, 2, 0], [2, 0, 2]] }, expected: 10, isHidden: true },
      { input: { grid: Array.from({ length: 150 }, () => new Array(150).fill(1)) }, expected: 300, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def diagonalTraceSum(self, grid: List[List[int]]) -> int:
        n = len(grid)
        total = 0
        for i in range(n):
            total += grid[i][i]
            if i != n - 1 - i:
                total += grid[i][n - 1 - i]
        return total`,
    bruteForcePy: `class Solution:
    def diagonalTraceSum(self, grid: List[List[int]]) -> int:
        n = len(grid)
        total = 0
        for i in range(n):
            for j in range(n):
                if i == j or i + j == n - 1:
                    total += grid[i][j]
        return total`,
    fuzz: (rng) => {
      const n = rng.int(1, 10);
      return { grid: Array.from({ length: n }, () => rng.intArray(n, -20, 20)) };
    },
  },
  {
    title: 'Char Buffer Reverse',
    slug: 'char-buffer-reverse',
    difficulty: 'easy',
    points: 1,
    topics: ['two-pointers', 'strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'reverseCharBuffer',
    params: [{ name: 'buf', type: 'char[]' }],
    returnType: 'char[]',
    compareMode: 'exact',
    description:
      'A low-level packet buffer arrives as a character array `buf`. Reverse the order of characters in `buf` and return the reversed character array.',
    constraints: ['1 <= buf.length <= 10^5', 'Printable ASCII characters'],
    examples: [
      { input: 'buf = ["g","r","i","d"]', output: '["d","i","r","g"]', explanation: 'Reversed sequence is d, i, r, g.' },
      { input: 'buf = ["x"]', output: '["x"]', explanation: 'Single character stays unchanged.' },
    ],
    testCases: [
      { input: { buf: ['g', 'r', 'i', 'd'] }, expected: ['d', 'i', 'r', 'g'], isHidden: false },
      { input: { buf: ['x'] }, expected: ['x'], isHidden: false },
      { input: { buf: ['a', 'b'] }, expected: ['b', 'a'], isHidden: false },
      { input: { buf: ['r', 'a', 'c', 'e', 'c', 'a', 'r'] }, expected: ['r', 'a', 'c', 'e', 'c', 'a', 'r'], isHidden: true },
      { input: { buf: ['1', '2', '3', '4', '5'] }, expected: ['5', '4', '3', '2', '1'], isHidden: true },
      { input: { buf: ['A', 'B', 'C'] }, expected: ['C', 'B', 'A'], isHidden: true },
      { input: { buf: ['z', 'z', 'a'] }, expected: ['a', 'z', 'z'], isHidden: true },
      { input: { buf: Array.from({ length: 10000 }, (_, i) => String.fromCharCode(97 + (i % 26))) }, expected: Array.from({ length: 10000 }, (_, i) => String.fromCharCode(97 + (i % 26))).reverse(), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def reverseCharBuffer(self, buf: List[str]) -> List[str]:
        l, r = 0, len(buf) - 1
        while l < r:
            buf[l], buf[r] = buf[r], buf[l]
            l += 1
            r -= 1
        return buf`,
    bruteForcePy: `class Solution:
    def reverseCharBuffer(self, buf: List[str]) -> List[str]:
        return list(reversed(buf))`,
    fuzz: (rng) => ({ buf: rng.str(rng.int(1, 25), 'abcdef012').split('') }),
  },
  {
    title: 'Duplicate Alert Proximity',
    slug: 'duplicate-alert-proximity',
    difficulty: 'easy',
    points: 1,
    topics: ['hash-maps', 'sliding-window', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'hasNearbyDuplicateAlert',
    params: [
      { name: 'alerts', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Given an array of alert codes `alerts` and an integer `k`, return `true` if there exist two distinct indices `i` and `j` with `alerts[i] == alerts[j]` and `abs(i - j) <= k`. Otherwise return `false`.',
    constraints: ['1 <= alerts.length <= 10^5', '0 <= k <= 10^5', '-10^9 <= alerts[i] <= 10^9'],
    examples: [
      { input: 'alerts = [1, 2, 3, 1], k = 3', output: 'true', explanation: 'Alert 1 appears at indices 0 and 3 (distance 3 <= 3).' },
      { input: 'alerts = [1, 2, 3, 1, 2, 3], k = 2', output: 'false', explanation: 'Matching alerts are distance 3 > 2 apart.' },
    ],
    testCases: [
      { input: { alerts: [1, 2, 3, 1], k: 3 }, expected: true, isHidden: false },
      { input: { alerts: [1, 2, 3, 1, 2, 3], k: 2 }, expected: false, isHidden: false },
      { input: { alerts: [1, 0, 1, 1], k: 1 }, expected: true, isHidden: false },
      { input: { alerts: [5], k: 0 }, expected: false, isHidden: true },
      { input: { alerts: [5, 5], k: 0 }, expected: false, isHidden: true },
      { input: { alerts: [9, 8, 7, 9], k: 2 }, expected: false, isHidden: true },
      { input: { alerts: [-1, -1], k: 1 }, expected: true, isHidden: true },
      { input: { alerts: Array.from({ length: 20000 }, (_, i) => i), k: 500 }, expected: false, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def hasNearbyDuplicateAlert(self, alerts: List[int], k: int) -> bool:
        if k <= 0:
            return False
        seen = set()
        for i, v in enumerate(alerts):
            if v in seen:
                return True
            seen.add(v)
            if len(seen) > k:
                seen.remove(alerts[i - k])
        return False`,
    bruteForcePy: `class Solution:
    def hasNearbyDuplicateAlert(self, alerts: List[int], k: int) -> bool:
        n = len(alerts)
        for i in range(n):
            for j in range(i + 1, min(n, i + k + 1)):
                if alerts[i] == alerts[j]:
                    return True
        return False`,
    fuzz: (rng) => ({
      alerts: rng.intArray(rng.int(1, 25), -5, 10),
      k: rng.int(0, 8),
    }),
  },
  {
    title: 'Symmetric Topology Check',
    slug: 'symmetric-topology-check',
    difficulty: 'easy',
    points: 1,
    topics: ['trees', 'recursion'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'isSymmetricTopology',
    params: [{ name: 'nodes', type: 'int[]' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Given an array-encoded binary tree `nodes` (`-1` marks null, children of `i` are `2*i + 1` and `2*i + 2`), return `true` if the left subtree of the root is a mirror reflection of its right subtree in both structure and values.',
    constraints: ['1 <= nodes.length <= 10^4'],
    examples: [
      { input: 'nodes = [1, 2, 2, 3, 4, 4, 3]', output: 'true', explanation: 'Left and right subtrees mirror each other.' },
      { input: 'nodes = [1, 2, 2, -1, 3, -1, 3]', output: 'false', explanation: 'Both 3s are right children, not mirrored.' },
    ],
    testCases: [
      { input: { nodes: [1, 2, 2, 3, 4, 4, 3] }, expected: true, isHidden: false },
      { input: { nodes: [1, 2, 2, -1, 3, -1, 3] }, expected: false, isHidden: false },
      { input: { nodes: [1] }, expected: true, isHidden: false },
      { input: { nodes: [1, 2, 3] }, expected: false, isHidden: true },
      { input: { nodes: [1, -1, -1] }, expected: true, isHidden: true },
      { input: { nodes: [1, 5, -1] }, expected: false, isHidden: true },
      { input: { nodes: [9, 4, 4, 2, -1, -1, 2] }, expected: true, isHidden: true },
      { input: { nodes: new Array(2047).fill(1) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def isSymmetricTopology(self, nodes: List[int]) -> bool:
        n = len(nodes)
        def val(i):
            return -1 if i >= n else nodes[i]
        def mirror(a, b):
            va, vb = val(a), val(b)
            if va == -1 and vb == -1:
                return True
            if va != vb:
                return False
            return mirror(2 * a + 1, 2 * b + 2) and mirror(2 * a + 2, 2 * b + 1)
        return True if val(0) == -1 else mirror(1, 2)`,
    bruteForcePy: `class Solution:
    def isSymmetricTopology(self, nodes: List[int]) -> bool:
        n = len(nodes)
        if n == 0 or nodes[0] == -1:
            return True
        q = collections.deque([(1, 2)])
        while q:
            a, b = q.popleft()
            va = -1 if a >= n else nodes[a]
            vb = -1 if b >= n else nodes[b]
            if va == -1 and vb == -1:
                continue
            if va != vb:
                return False
            q.append((2 * a + 1, 2 * b + 2))
            q.append((2 * a + 2, 2 * b + 1))
        return True`,
    fuzz: (rng) => {
      const len = rng.int(1, 15);
      const arr = new Array(len).fill(-1);
      arr[0] = 1;
      for (let i = 1; i < len; i++) {
        const parent = Math.floor((i - 1) / 2);
        if (arr[parent] !== -1 && rng.bool(0.7)) arr[i] = rng.int(1, 4);
      }
      return { nodes: arr };
    },
  },
  {
    title: 'GCD Pulse Sync',
    slug: 'gcd-pulse-sync',
    difficulty: 'easy',
    points: 1,
    topics: ['math', 'recursion'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n + log M)',
    functionName: 'syncPulseGcd',
    params: [{ name: 'periods', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A set of positive beacon pulse intervals is given in `periods`. Return the greatest common divisor (GCD) of all values in `periods`.',
    constraints: ['1 <= periods.length <= 10^4', '1 <= periods[i] <= 10^9'],
    examples: [
      { input: 'periods = [12, 18, 24]', output: '6', explanation: 'GCD(12, 18, 24) = 6.' },
      { input: 'periods = [7, 13]', output: '1', explanation: '7 and 13 are coprime.' },
    ],
    testCases: [
      { input: { periods: [12, 18, 24] }, expected: 6, isHidden: false },
      { input: { periods: [7, 13] }, expected: 1, isHidden: false },
      { input: { periods: [42] }, expected: 42, isHidden: false },
      { input: { periods: [100, 50, 25] }, expected: 25, isHidden: true },
      { input: { periods: [8, 8, 8, 8] }, expected: 8, isHidden: true },
      { input: { periods: [15, 25, 35, 1] }, expected: 1, isHidden: true },
      { input: { periods: [36, 48, 60, 72] }, expected: 12, isHidden: true },
      { input: { periods: Array.from({ length: 10000 }, (_, i) => (i + 1) * 12) }, expected: 12, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def syncPulseGcd(self, periods: List[int]) -> int:
        g = periods[0]
        for x in periods[1:]:
            g = math.gcd(g, x)
            if g == 1:
                return 1
        return g`,
    bruteForcePy: `class Solution:
    def syncPulseGcd(self, periods: List[int]) -> int:
        def gcd(a, b):
            return a if b == 0 else gcd(b, a % b)
        g = periods[0]
        for x in periods[1:]:
            g = gcd(g, x)
        return g`,
    fuzz: (rng) => {
      const mult = rng.int(1, 6);
      return { periods: rng.intArray(rng.int(1, 15), 1, 30).map((x) => x * mult) };
    },
  },
];
