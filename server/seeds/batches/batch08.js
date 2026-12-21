const largeBst = (() => {
  // Complete BST of height 10 (1023 nodes): level-order array built via inorder assignment
  const arr = new Array(1023).fill(0);
  let val = 1;
  function fill(i) {
    if (i >= 1023) return;
    fill(2 * i + 1);
    arr[i] = val++;
    fill(2 * i + 2);
  }
  fill(0);
  return arr;
})();

export default [
  {
    title: 'Validate Routing BST',
    slug: 'validate-routing-bst',
    difficulty: 'medium',
    points: 2,
    topics: ['trees', 'recursion'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'isValidRoutingBst',
    params: [{ name: 'nodes', type: 'int[]' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Given an array-encoded binary tree `nodes` (`-1` marks null, children of `i` are `2*i + 1` and `2*i + 2`, non-null node values `>= 0`), return `true` if it satisfies strict Binary Search Tree ordering (left subtree strictly `< node`, right subtree strictly `> node`).',
    constraints: ['1 <= nodes.length <= 10^4', 'nodes[i] >= -1'],
    examples: [
      { input: 'nodes = [5, 2, 8, 1, 3, -1, 10]', output: 'true', explanation: 'Every node obeys strict BST bounds.' },
      { input: 'nodes = [5, 1, 4, -1, -1, 3, 6]', output: 'false', explanation: 'Right child 4 is less than root 5.' },
    ],
    testCases: [
      { input: { nodes: [5, 2, 8, 1, 3, -1, 10] }, expected: true, isHidden: false },
      { input: { nodes: [5, 1, 4, -1, -1, 3, 6] }, expected: false, isHidden: false },
      { input: { nodes: [7] }, expected: true, isHidden: false },
      { input: { nodes: [5, 2, 8, -1, 6, -1, -1] }, expected: false, isHidden: true },
      { input: { nodes: [2, 2, 3] }, expected: false, isHidden: true },
      { input: { nodes: [10, 5, 15, 2, 7, 12, 20] }, expected: true, isHidden: true },
      { input: { nodes: [10, 5, 15, -1, -1, 6, 20] }, expected: false, isHidden: true },
      { input: { nodes: largeBst }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def isValidRoutingBst(self, nodes: List[int]) -> bool:
        n = len(nodes)
        def dfs(i, lo, hi):
            if i >= n or nodes[i] == -1:
                return True
            v = nodes[i]
            if v <= lo or v >= hi:
                return False
            return dfs(2 * i + 1, lo, v) and dfs(2 * i + 2, v, hi)
        return dfs(0, -10**18, 10**18)`,
    bruteForcePy: `class Solution:
    def isValidRoutingBst(self, nodes: List[int]) -> bool:
        n = len(nodes)
        inorder = []
        def dfs(i):
            if i >= n or nodes[i] == -1:
                return
            dfs(2 * i + 1)
            inorder.append(nodes[i])
            dfs(2 * i + 2)
        dfs(0)
        return all(inorder[i] < inorder[i + 1] for i in range(len(inorder) - 1))`,
    fuzz: (rng) => {
      const len = rng.int(1, 15);
      const arr = new Array(len).fill(-1);
      arr[0] = rng.int(1, 20);
      for (let i = 1; i < len; i++) {
        const parent = Math.floor((i - 1) / 2);
        if (arr[parent] !== -1 && rng.bool(0.75)) arr[i] = rng.int(0, 30);
      }
      return { nodes: arr };
    },
  },
  {
    title: 'Kth Smallest BST Key',
    slug: 'kth-smallest-bst-key',
    difficulty: 'medium',
    points: 2,
    topics: ['trees', 'recursion'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'kthSmallestBstKey',
    params: [
      { name: 'nodes', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given a valid array-encoded Binary Search Tree `nodes` (`-1` = null, children of `i` at `2*i + 1` and `2*i + 2`) and an integer `k`, return the `k`-th smallest key (1-indexed) in the BST.',
    constraints: ['1 <= k <= number of non-null nodes <= 10^4'],
    examples: [
      { input: 'nodes = [3, 1, 4, -1, 2], k = 1', output: '1', explanation: 'Inorder keys are [1, 2, 3, 4]; 1st is 1.' },
      { input: 'nodes = [5, 3, 6, 2, 4, -1, -1, 1], k = 3', output: '3', explanation: 'Inorder keys are [1, 2, 3, 4, 5, 6]; 3rd is 3.' },
    ],
    testCases: [
      { input: { nodes: [3, 1, 4, -1, 2], k: 1 }, expected: 1, isHidden: false },
      { input: { nodes: [5, 3, 6, 2, 4, -1, -1, 1], k: 3 }, expected: 3, isHidden: false },
      { input: { nodes: [10], k: 1 }, expected: 10, isHidden: false },
      { input: { nodes: [5, 2, 8, 1, 3, -1, 10], k: 5 }, expected: 8, isHidden: true },
      { input: { nodes: [5, 2, 8, 1, 3, -1, 10], k: 6 }, expected: 10, isHidden: true },
      { input: { nodes: [4, 2, 6, 1, 3, 5, 7], k: 4 }, expected: 4, isHidden: true },
      { input: { nodes: [2, 1, 3], k: 2 }, expected: 2, isHidden: true },
      { input: { nodes: largeBst, k: 777 }, expected: 777, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def kthSmallestBstKey(self, nodes: List[int], k: int) -> int:
        n = len(nodes)
        st = []
        cur = 0
        cnt = 0
        while st or (cur < n and nodes[cur] != -1):
            while cur < n and nodes[cur] != -1:
                st.append(cur)
                cur = 2 * cur + 1
            cur = st.pop()
            cnt += 1
            if cnt == k:
                return nodes[cur]
            cur = 2 * cur + 2
        return -1`,
    bruteForcePy: `class Solution:
    def kthSmallestBstKey(self, nodes: List[int], k: int) -> int:
        vals = sorted(x for x in nodes if x != -1)
        return vals[k - 1]`,
    fuzz: (rng) => {
      const m = rng.int(1, 7);
      const arr = new Array(2 ** 4 - 1).fill(-1);
      const keys = [];
      let cur = 1;
      for (let i = 0; i < 15; i++) { cur += rng.int(1, 3); keys.push(cur); }
      // Build valid complete BST on 7 nodes
      const sz = rng.pick([1, 3, 7]);
      const bst = new Array(sz).fill(-1);
      let idx = 0;
      function fill(i) {
        if (i >= sz) return;
        fill(2 * i + 1);
        bst[i] = keys[idx++];
        fill(2 * i + 2);
      }
      fill(0);
      return { nodes: bst, k: rng.int(1, sz) };
    },
  },
  {
    title: 'Tree Right Edge View',
    slug: 'tree-right-edge-view',
    difficulty: 'medium',
    points: 2,
    topics: ['trees', 'queues'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'rightEdgeNodes',
    params: [{ name: 'nodes', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given an array-encoded binary tree `nodes` (`-1` marks null, children of `i` at `2*i + 1` and `2*i + 2`), return the array of node values visible when viewing the tree from the right side, ordered from top level to bottom level.',
    constraints: ['0 <= nodes.length <= 10^4'],
    examples: [
      { input: 'nodes = [1, 2, 3, -1, 5, -1, 4]', output: '[1, 3, 4]', explanation: 'Rightmost at each depth: 1, 3, 4.' },
      { input: 'nodes = [1, 2, -1, 4]', output: '[1, 2, 4]', explanation: 'Left-leaning chain still exposes each level on the right.' },
    ],
    testCases: [
      { input: { nodes: [1, 2, 3, -1, 5, -1, 4] }, expected: [1, 3, 4], isHidden: false },
      { input: { nodes: [1, 2, -1, 4] }, expected: [1, 2, 4], isHidden: false },
      { input: { nodes: [] }, expected: [], isHidden: false },
      { input: { nodes: [-1] }, expected: [], isHidden: true },
      { input: { nodes: [10] }, expected: [10], isHidden: true },
      { input: { nodes: [1, 2, 3, 4, -1, -1, -1] }, expected: [1, 3, 4], isHidden: true },
      { input: { nodes: [8, 4, 12, 2, 6, 10, -1] }, expected: [8, 12, 10], isHidden: true },
      { input: { nodes: Array.from({ length: 2047 }, (_, i) => i + 1) }, expected: [1, 3, 7, 15, 31, 63, 127, 255, 511, 1023, 2047], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def rightEdgeNodes(self, nodes: List[int]) -> List[int]:
        if not nodes or nodes[0] == -1:
            return []
        res = []
        q = collections.deque([0])
        n = len(nodes)
        while q:
            sz = len(q)
            last_val = -1
            for _ in range(sz):
                i = q.popleft()
                last_val = nodes[i]
                for c in (2 * i + 1, 2 * i + 2):
                    if c < n and nodes[c] != -1:
                        q.append(c)
            res.append(last_val)
        return res`,
    bruteForcePy: `class Solution:
    def rightEdgeNodes(self, nodes: List[int]) -> List[int]:
        n = len(nodes)
        res = []
        def dfs(i, d):
            if i >= n or nodes[i] == -1:
                return
            if d == len(res):
                res.append(nodes[i])
            dfs(2 * i + 2, d + 1)
            dfs(2 * i + 1, d + 1)
        dfs(0, 0)
        return res`,
    fuzz: (rng) => {
      const len = rng.int(0, 31);
      if (len === 0) return { nodes: [] };
      const arr = new Array(len).fill(-1);
      arr[0] = rng.bool(0.9) ? rng.int(1, 30) : -1;
      for (let i = 1; i < len; i++) {
        const parent = Math.floor((i - 1) / 2);
        if (arr[parent] !== -1 && rng.bool(0.65)) arr[i] = rng.int(1, 30);
      }
      return { nodes: arr };
    },
  },
  {
    title: 'Root-to-Leaf Signal Target',
    slug: 'root-to-leaf-signal-target',
    difficulty: 'medium',
    points: 2,
    topics: ['trees', 'recursion'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'countTargetPaths',
    params: [
      { name: 'nodes', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array-encoded binary tree `nodes` (`-1` marks null, children of `i` at `2*i + 1` and `2*i + 2`) and an integer `target`, return the number of root-to-leaf paths whose node values sum to `target`.',
    constraints: ['0 <= nodes.length <= 10^4', 'Non-null nodes have values >= 0'],
    examples: [
      { input: 'nodes = [5, 4, 8, 11, -1, 13, 4], target = 20', output: '1', explanation: 'Path 5 -> 4 -> 11 sums to 20.' },
      { input: 'nodes = [1, 2, 2], target = 3', output: '2', explanation: 'Both 1->2 paths sum to 3.' },
    ],
    testCases: [
      { input: { nodes: [5, 4, 8, 11, -1, 13, 4], target: 20 }, expected: 1, isHidden: false },
      { input: { nodes: [1, 2, 2], target: 3 }, expected: 2, isHidden: false },
      { input: { nodes: [], target: 0 }, expected: 0, isHidden: false },
      { input: { nodes: [5], target: 5 }, expected: 1, isHidden: true },
      { input: { nodes: [1, 2, -1], target: 1 }, expected: 0, isHidden: true },
      { input: { nodes: [0, 0, 0], target: 0 }, expected: 2, isHidden: true },
      { input: { nodes: [3, 1, 2, 2, -1, 1, -1], target: 6 }, expected: 2, isHidden: true },
      { input: { nodes: new Array(2047).fill(1), target: 11 }, expected: 1024, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countTargetPaths(self, nodes: List[int], target: int) -> int:
        n = len(nodes)
        def valid(i):
            return i < n and nodes[i] != -1
        def dfs(i, rem):
            if not valid(i):
                return 0
            rem -= nodes[i]
            l, r = 2 * i + 1, 2 * i + 2
            if not valid(l) and not valid(r):
                return 1 if rem == 0 else 0
            return dfs(l, rem) + dfs(r, rem)
        return dfs(0, target)`,
    bruteForcePy: `class Solution:
    def countTargetPaths(self, nodes: List[int], target: int) -> int:
        n = len(nodes)
        if n == 0 or nodes[0] == -1:
            return 0
        q = collections.deque([(0, nodes[0])])
        cnt = 0
        while q:
            i, s = q.popleft()
            l, r = 2 * i + 1, 2 * i + 2
            hl = l < n and nodes[l] != -1
            hr = r < n and nodes[r] != -1
            if not hl and not hr and s == target:
                cnt += 1
            if hl: q.append((l, s + nodes[l]))
            if hr: q.append((r, s + nodes[r]))
        return cnt`,
    fuzz: (rng) => {
      const len = rng.int(0, 31);
      if (len === 0) return { nodes: [], target: 0 };
      const arr = new Array(len).fill(-1);
      arr[0] = rng.bool(0.9) ? rng.int(0, 10) : -1;
      for (let i = 1; i < len; i++) {
        const parent = Math.floor((i - 1) / 2);
        if (arr[parent] !== -1 && rng.bool(0.7)) arr[i] = rng.int(0, 10);
      }
      return { nodes: arr, target: rng.int(0, 25) };
    },
  },
  {
    title: 'Grid Island Clusters',
    slug: 'grid-island-clusters',
    difficulty: 'medium',
    points: 2,
    topics: ['graphs', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(m * n)',
    functionName: 'countActiveClusters',
    params: [{ name: 'grid', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'An `m x n` sector matrix `grid` contains `1` for active nodes and `0` for offline cells. Two active nodes belong to the same cluster if they are connected horizontally or vertically (4-directional). Return the total number of distinct clusters.',
    constraints: ['1 <= m, n <= 200', 'grid[i][j] in {0, 1}'],
    examples: [
      { input: 'grid = [[1,1,0,0],[1,0,0,1],[0,0,1,1]]', output: '2', explanation: 'Top-left 3 nodes form 1 cluster; bottom-right 3 nodes form 1 cluster.' },
      { input: 'grid = [[0,0],[0,0]]', output: '0', explanation: 'No active nodes.' },
    ],
    testCases: [
      { input: { grid: [[1, 1, 0, 0], [1, 0, 0, 1], [0, 0, 1, 1]] }, expected: 2, isHidden: false },
      { input: { grid: [[0, 0], [0, 0]] }, expected: 0, isHidden: false },
      { input: { grid: [[1]] }, expected: 1, isHidden: false },
      { input: { grid: [[1, 0, 1], [0, 1, 0], [1, 0, 1]] }, expected: 5, isHidden: true },
      { input: { grid: [[1, 1, 1], [0, 1, 0], [1, 1, 1]] }, expected: 1, isHidden: true },
      { input: { grid: [[1, 0, 1, 0, 1]] }, expected: 3, isHidden: true },
      { input: { grid: [[1], [0], [1], [1]] }, expected: 2, isHidden: true },
      { input: { grid: Array.from({ length: 100 }, () => new Array(100).fill(1)) }, expected: 1, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countActiveClusters(self, grid: List[List[int]]) -> int:
        m, n = len(grid), len(grid[0])
        seen = [[False] * n for _ in range(m)]
        cnt = 0
        for r in range(m):
            for c in range(n):
                if grid[r][c] == 1 and not seen[r][c]:
                    cnt += 1
                    seen[r][c] = True
                    q = collections.deque([(r, c)])
                    while q:
                        cr, cc = q.popleft()
                        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            nr, nc = cr + dr, cc + dc
                            if 0 <= nr < m and 0 <= nc < n and grid[nr][nc] == 1 and not seen[nr][nc]:
                                seen[nr][nc] = True
                                q.append((nr, nc))
        return cnt`,
    bruteForcePy: `class Solution:
    def countActiveClusters(self, grid: List[List[int]]) -> int:
        m, n = len(grid), len(grid[0])
        parent = list(range(m * n))
        def find(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x
        def union(a, b):
            ra, rb = find(a), find(b)
            if ra != rb:
                parent[ra] = rb
        for r in range(m):
            for c in range(n):
                if grid[r][c] == 1:
                    if r + 1 < m and grid[r + 1][c] == 1: union(r * n + c, (r + 1) * n + c)
                    if c + 1 < n and grid[r][c + 1] == 1: union(r * n + c, r * n + c + 1)
        return len(set(find(r * n + c) for r in range(m) for c in range(n) if grid[r][c] == 1))`,
    fuzz: (rng) => {
      const m = rng.int(1, 8);
      const n = rng.int(1, 8);
      return { grid: Array.from({ length: m }, () => rng.intArray(n, 0, 1)) };
    },
  },
  {
    title: 'Sync Wave Flood',
    slug: 'sync-wave-flood',
    difficulty: 'medium',
    points: 2,
    topics: ['graphs', 'queues', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(m * n)',
    functionName: 'minSyncMinutes',
    params: [{ name: 'sector', type: 'int[][]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'In an `m x n` grid `sector`: `0` is an empty tile, `1` is an unsynced node, and `2` is a synced node. Every minute, every synced node spreads sync to its 4-directionally adjacent unsynced nodes. Return the minimum minutes until no unsynced node remains, or `-1` if some unsynced node can never be reached.',
    constraints: ['1 <= m, n <= 200', 'sector[i][j] in {0, 1, 2}'],
    examples: [
      { input: 'sector = [[2,1,1],[1,1,0],[0,1,1]]', output: '4', explanation: 'Sync reaches the bottom-right corner in 4 minutes.' },
      { input: 'sector = [[2,1,1],[0,1,1],[1,0,1]]', output: '-1', explanation: 'Bottom-left node is isolated.' },
    ],
    testCases: [
      { input: { sector: [[2, 1, 1], [1, 1, 0], [0, 1, 1]] }, expected: 4, isHidden: false },
      { input: { sector: [[2, 1, 1], [0, 1, 1], [1, 0, 1]] }, expected: -1, isHidden: false },
      { input: { sector: [[0, 2]] }, expected: 0, isHidden: false },
      { input: { sector: [[1]] }, expected: -1, isHidden: true },
      { input: { sector: [[0]] }, expected: 0, isHidden: true },
      { input: { sector: [[2, 1, 1, 2]] }, expected: 1, isHidden: true },
      { input: { sector: [[1, 1, 2, 1, 1]] }, expected: 2, isHidden: true },
      { input: { sector: (() => { const g = Array.from({ length: 100 }, () => new Array(100).fill(1)); g[0][0] = 2; return g; })() }, expected: 198, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minSyncMinutes(self, sector: List[List[int]]) -> int:
        m, n = len(sector), len(sector[0])
        q = collections.deque()
        fresh = 0
        for r in range(m):
            for c in range(n):
                if sector[r][c] == 2:
                    q.append((r, c))
                elif sector[r][c] == 1:
                    fresh += 1
        if fresh == 0:
            return 0
        mins = 0
        while q and fresh > 0:
            mins += 1
            for _ in range(len(q)):
                r, c = q.popleft()
                for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nr, nc = r + dr, c + dc
                    if 0 <= nr < m and 0 <= nc < n and sector[nr][nc] == 1:
                        sector[nr][nc] = 2
                        fresh -= 1
                        q.append((nr, nc))
        return mins if fresh == 0 else -1`,
    bruteForcePy: `class Solution:
    def minSyncMinutes(self, sector: List[List[int]]) -> int:
        g = [list(row) for row in sector]
        m, n = len(g), len(g[0])
        mins = 0
        while True:
            nxt = []
            for r in range(m):
                for c in range(n):
                    if g[r][c] == 1:
                        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            nr, nc = r + dr, c + dc
                            if 0 <= nr < m and 0 <= nc < n and g[nr][nc] == 2:
                                nxt.append((r, c))
                                break
            if not nxt:
                break
            for r, c in nxt:
                g[r][c] = 2
            mins += 1
        return -1 if any(1 in row for row in g) else mins`,
    fuzz: (rng) => {
      const m = rng.int(1, 6);
      const n = rng.int(1, 6);
      return { sector: Array.from({ length: m }, () => rng.intArray(n, 0, 2)) };
    },
  },
  {
    title: 'Dual-Band Bipartite Graph',
    slug: 'dual-band-bipartite-graph',
    difficulty: 'medium',
    points: 2,
    topics: ['graphs', 'queues'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(V + E)',
    functionName: 'isDualBandGraph',
    params: [
      { name: 'n', type: 'int' },
      { name: 'edges', type: 'int[][]' },
    ],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Given `n` nodes (`0..n-1`) and undirected links `edges` (`[u, v]`), return `true` if every node can be assigned one of two frequency bands (`0` or `1`) such that no linked pair shares the same band.',
    constraints: ['1 <= n <= 10^4', '0 <= edges.length <= 2 * 10^4'],
    examples: [
      { input: 'n = 4, edges = [[0,1],[1,2],[2,3],[3,0]]', output: 'true', explanation: 'Even 4-cycle is 2-colorable: {0,2} and {1,3}.' },
      { input: 'n = 3, edges = [[0,1],[1,2],[2,0]]', output: 'false', explanation: 'Odd 3-cycle cannot be 2-colored.' },
    ],
    testCases: [
      { input: { n: 4, edges: [[0, 1], [1, 2], [2, 3], [3, 0]] }, expected: true, isHidden: false },
      { input: { n: 3, edges: [[0, 1], [1, 2], [2, 0]] }, expected: false, isHidden: false },
      { input: { n: 1, edges: [] }, expected: true, isHidden: false },
      { input: { n: 5, edges: [[0, 1], [2, 3], [3, 4], [4, 2]] }, expected: false, isHidden: true },
      { input: { n: 4, edges: [[0, 1], [2, 3]] }, expected: true, isHidden: true },
      { input: { n: 2, edges: [[0, 1]] }, expected: true, isHidden: true },
      { input: { n: 5, edges: [[0, 1], [1, 2], [2, 3], [3, 4]] }, expected: true, isHidden: true },
      { input: { n: 5000, edges: Array.from({ length: 4999 }, (_, i) => [i, i + 1]) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def isDualBandGraph(self, n: int, edges: List[List[int]]) -> bool:
        adj = [[] for _ in range(n)]
        for u, v in edges:
            adj[u].append(v)
            adj[v].append(u)
        color = [-1] * n
        for start in range(n):
            if color[start] != -1:
                continue
            color[start] = 0
            q = collections.deque([start])
            while q:
                u = q.popleft()
                for v in adj[u]:
                    if color[v] == -1:
                        color[v] = 1 - color[u]
                        q.append(v)
                    elif color[v] == color[u]:
                        return False
        return True`,
    bruteForcePy: `class Solution:
    def isDualBandGraph(self, n: int, edges: List[List[int]]) -> bool:
        adj = [[] for _ in range(n)]
        for u, v in edges:
            adj[u].append(v)
            adj[v].append(u)
        color = [-1] * n
        def dfs(u, c):
            color[u] = c
            for v in adj[u]:
                if color[v] == c:
                    return False
                if color[v] == -1 and not dfs(v, 1 - c):
                    return False
            return True
        for i in range(n):
            if color[i] == -1 and not dfs(i, 0):
                return False
        return True`,
    fuzz: (rng) => {
      const n = rng.int(1, 10);
      const m = rng.int(0, 12);
      const edges = [];
      for (let i = 0; i < m; i++) {
        const u = rng.int(0, n - 1);
        const v = rng.int(0, n - 1);
        if (u !== v) edges.push([u, v]);
      }
      return { n, edges };
    },
  },
  {
    title: 'Pipeline Dependency Check',
    slug: 'pipeline-dependency-check',
    difficulty: 'medium',
    points: 2,
    topics: ['graphs', 'queues', 'stacks'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(V + E)',
    functionName: 'canFinishPipeline',
    params: [
      { name: 'n', type: 'int' },
      { name: 'deps', type: 'int[][]' },
    ],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'There are `n` build stages (`0..n-1`) and directed dependencies `deps`, where `deps[i] = [a, b]` means stage `b` must complete before stage `a`. Return `true` if all `n` stages can be completed without a dependency cycle.',
    constraints: ['1 <= n <= 10^4', '0 <= deps.length <= 2 * 10^4'],
    examples: [
      { input: 'n = 2, deps = [[1, 0]]', output: 'true', explanation: 'Run stage 0 then stage 1.' },
      { input: 'n = 2, deps = [[1, 0], [0, 1]]', output: 'false', explanation: 'Circular dependency between 0 and 1.' },
    ],
    testCases: [
      { input: { n: 2, deps: [[1, 0]] }, expected: true, isHidden: false },
      { input: { n: 2, deps: [[1, 0], [0, 1]] }, expected: false, isHidden: false },
      { input: { n: 4, deps: [[1, 0], [2, 1], [3, 2]] }, expected: true, isHidden: false },
      { input: { n: 3, deps: [[0, 1], [1, 2], [2, 0]] }, expected: false, isHidden: true },
      { input: { n: 1, deps: [] }, expected: true, isHidden: true },
      { input: { n: 3, deps: [[0, 0]] }, expected: false, isHidden: true },
      { input: { n: 4, deps: [[1, 0], [2, 0], [3, 1], [3, 2]] }, expected: true, isHidden: true },
      { input: { n: 5000, deps: Array.from({ length: 4999 }, (_, i) => [i + 1, i]) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def canFinishPipeline(self, n: int, deps: List[List[int]]) -> bool:
        adj = [[] for _ in range(n)]
        indeg = [0] * n
        for a, b in deps:
            adj[b].append(a)
            indeg[a] += 1
        q = collections.deque(i for i in range(n) if indeg[i] == 0)
        done = 0
        while q:
            u = q.popleft()
            done += 1
            for v in adj[u]:
                indeg[v] -= 1
                if indeg[v] == 0:
                    q.append(v)
        return done == n`,
    bruteForcePy: `class Solution:
    def canFinishPipeline(self, n: int, deps: List[List[int]]) -> bool:
        adj = [[] for _ in range(n)]
        for a, b in deps:
            adj[b].append(a)
        state = [0] * n
        def has_cycle(u):
            state[u] = 1
            for v in adj[u]:
                if state[v] == 1 or (state[v] == 0 and has_cycle(v)):
                    return True
            state[u] = 2
            return False
        return not any(state[i] == 0 and has_cycle(i) for i in range(n))`,
    fuzz: (rng) => {
      const n = rng.int(1, 8);
      const m = rng.int(0, 10);
      return { n, deps: Array.from({ length: m }, () => [rng.int(0, n - 1), rng.int(0, n - 1)]) };
    },
  },
  {
    title: 'Subset Target Combos',
    slug: 'subset-target-combos',
    difficulty: 'medium',
    points: 2,
    topics: ['recursion', 'dp', 'bit-manipulation'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n * target)',
    functionName: 'countSubsetTargets',
    params: [
      { name: 'weights', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of positive integer node weights `weights` and a target `target`, return the number of subsets (each index used at most once) whose sum equals `target`.',
    constraints: ['1 <= weights.length <= 20', '1 <= weights[i] <= 100', '0 <= target <= 1000'],
    examples: [
      { input: 'weights = [1, 2, 3, 3], target = 6', output: '3', explanation: 'Subsets summing to 6: [1,2,3(idx2)], [1,2,3(idx3)], [3,3].' },
      { input: 'weights = [2, 4, 6], target = 5', output: '0', explanation: 'All subsets have even sum.' },
    ],
    testCases: [
      { input: { weights: [1, 2, 3, 3], target: 6 }, expected: 3, isHidden: false },
      { input: { weights: [2, 4, 6], target: 5 }, expected: 0, isHidden: false },
      { input: { weights: [5], target: 5 }, expected: 1, isHidden: false },
      { input: { weights: [1, 1, 1, 1], target: 2 }, expected: 6, isHidden: true },
      { input: { weights: [3, 5, 8], target: 0 }, expected: 1, isHidden: true },
      { input: { weights: [10, 20, 30], target: 60 }, expected: 1, isHidden: true },
      { input: { weights: [1, 2, 3, 4, 5], target: 7 }, expected: 3, isHidden: true },
      { input: { weights: new Array(20).fill(1), target: 10 }, expected: 184756, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countSubsetTargets(self, weights: List[int], target: int) -> int:
        dp = [0] * (target + 1)
        dp[0] = 1
        for w in weights:
            for s in range(target, w - 1, -1):
                dp[s] += dp[s - w]
        return dp[target]`,
    bruteForcePy: `class Solution:
    def countSubsetTargets(self, weights: List[int], target: int) -> int:
        n = len(weights)
        def dfs(i, cur):
            if cur > target:
                return 0
            if i == n:
                return 1 if cur == target else 0
            return dfs(i + 1, cur) + dfs(i + 1, cur + weights[i])
        return dfs(0, 0)`,
    fuzz: (rng) => ({
      weights: rng.intArray(rng.int(1, 10), 1, 10),
      target: rng.int(0, 25),
    }),
  },
  {
    title: 'Balanced Frame Generator',
    slug: 'balanced-frame-generator',
    difficulty: 'medium',
    points: 2,
    topics: ['recursion', 'strings'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(4^n / sqrt(n))',
    functionName: 'generateBalancedFrames',
    params: [{ name: 'pairs', type: 'int' }],
    returnType: 'string[]',
    compareMode: 'unordered',
    description:
      'Given `pairs` (`n`), generate and return all valid combinations of `n` pairs of balanced parentheses `"("` and `")"` (in any order).',
    constraints: ['1 <= pairs <= 7'],
    examples: [
      { input: 'pairs = 3', output: '["((()))","(()())","(())()","()(())","()()()"]', explanation: 'All 5 valid sequences of 3 pairs.' },
      { input: 'pairs = 1', output: '["()"]', explanation: 'Only 1 valid pair.' },
    ],
    testCases: [
      { input: { pairs: 3 }, expected: ['((()))', '(()())', '(())()', '()(())', '()()()'], isHidden: false },
      { input: { pairs: 1 }, expected: ['()'], isHidden: false },
      { input: { pairs: 2 }, expected: ['(())', '()()'], isHidden: false },
      { input: { pairs: 4 }, expected: ['(((())))', '((()()))', '((())())', '((()))()', '(()(()))', '(()()())', '(()())()', '(())(())', '(())()()', '()((()))', '()(()())', '()(())()', '()()(())', '()()()()'], isHidden: true },
      { input: { pairs: 1 }, expected: ['()'], isHidden: true },
      { input: { pairs: 2 }, expected: ['()()', '(())'], isHidden: true },
      { input: { pairs: 3 }, expected: ['()()()', '()(())', '(())()', '(()())', '((()))'], isHidden: true },
      { input: { pairs: 6 }, expected: (() => { const res = []; const bt = (s, o, c) => { if (s.length === 12) { res.push(s); return; } if (o < 6) bt(s + '(', o + 1, c); if (c < o) bt(s + ')', o, c + 1); }; bt('', 0, 0); return res; })(), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def generateBalancedFrames(self, pairs: int) -> List[str]:
        res = []
        def bt(cur, opened, closed):
            if len(cur) == 2 * pairs:
                res.append("".join(cur))
                return
            if opened < pairs:
                cur.append("(")
                bt(cur, opened + 1, closed)
                cur.pop()
            if closed < opened:
                cur.append(")")
                bt(cur, opened, closed + 1)
                cur.pop()
        bt([], 0, 0)
        return res`,
    bruteForcePy: `class Solution:
    def generateBalancedFrames(self, pairs: int) -> List[str]:
        dp = [[""]]
        for n in range(1, pairs + 1):
            cur = []
            for i in range(n):
                for left in dp[i]:
                    for right in dp[n - 1 - i]:
                        cur.append("(" + left + ")" + right)
            dp.append(cur)
        return dp[pairs]`,
    fuzz: (rng) => ({ pairs: rng.int(1, 5) }),
  },
];
