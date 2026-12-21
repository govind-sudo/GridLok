export default [
  {
    title: 'Dijkstra Signal Latency',
    slug: 'dijkstra-signal-latency',
    difficulty: 'hard',
    points: 3,
    topics: ['graphs', 'heaps'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O((V + E) log V)',
    functionName: 'maxSignalLatency',
    params: [
      { name: 'n', type: 'int' },
      { name: 'links', type: 'int[][]' },
      { name: 'source', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'You monitor a GridLok network of `n` nodes labeled `0` through `n - 1`. Directed fiber links are given as `links[i] = [u, v, latency]`, meaning a broadcast takes `latency` milliseconds to travel from `u` to `v`. Starting a telemetry pulse from `source`, return the minimum time in milliseconds until all `n` nodes receive the pulse, or `-1` if at least one node is unreachable.',
    constraints: ['1 <= n <= 2000', '0 <= links.length <= 20000', '0 <= u, v < n', '0 <= latency <= 10^4'],
    examples: [
      {
        input: 'n = 4, links = [[2,1,1],[2,3,1],[3,0,2]], source = 2',
        output: '3',
        explanation: 'Node 1 takes 1ms, node 3 takes 1ms, and node 0 takes 1 + 2 = 3ms.',
      },
      {
        input: 'n = 3, links = [[0,1,5]], source = 0',
        output: '-1',
        explanation: 'Node 2 is unreachable from node 0.',
      },
    ],
    testCases: [
      { input: { n: 4, links: [[2, 1, 1], [2, 3, 1], [3, 0, 2]], source: 2 }, expected: 3, isHidden: false },
      { input: { n: 3, links: [[0, 1, 5]], source: 0 }, expected: -1, isHidden: false },
      { input: { n: 1, links: [], source: 0 }, expected: 0, isHidden: false },
      { input: { n: 3, links: [[0, 1, 10], [0, 2, 3], [2, 1, 2]], source: 0 }, expected: 5, isHidden: true },
      { input: { n: 4, links: [[0, 1, 0], [1, 2, 0], [2, 3, 0]], source: 0 }, expected: 0, isHidden: true },
      { input: { n: 4, links: [[0, 1, 4], [1, 0, 2], [1, 2, 5], [2, 3, 1]], source: 0 }, expected: 10, isHidden: true },
      { input: { n: 5, links: [[0, 1, 2], [0, 2, 6], [1, 3, 3], [2, 3, 1], [3, 4, 4], [1, 2, 1]], source: 0 }, expected: 8, isHidden: true },
      {
        input: {
          n: 1500,
          links: Array.from({ length: 1499 }, (_, i) => [i, i + 1, (i % 7) + 1]),
          source: 0,
        },
        expected: 5993,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def maxSignalLatency(self, n: int, links: List[List[int]], source: int) -> int:
        adj = [[] for _ in range(n)]
        for u, v, w in links:
            adj[u].append((v, w))
        dist = [10**18] * n
        dist[source] = 0
        pq = [(0, source)]
        while pq:
            d, u = heapq.heappop(pq)
            if d > dist[u]:
                continue
            for v, w in adj[u]:
                nd = d + w
                if nd < dist[v]:
                    dist[v] = nd
                    heapq.heappush(pq, (nd, v))
        ans = max(dist)
        return -1 if ans >= 10**18 else ans`,
    bruteForcePy: `class Solution:
    def maxSignalLatency(self, n: int, links: List[List[int]], source: int) -> int:
        dist = [10**18] * n
        dist[source] = 0
        for _ in range(n - 1):
            changed = False
            for u, v, w in links:
                if dist[u] < 10**18 and dist[u] + w < dist[v]:
                    dist[v] = dist[u] + w
                    changed = True
            if not changed:
                break
        ans = max(dist)
        return -1 if ans >= 10**18 else ans`,
    fuzz: (rng) => {
      const n = rng.int(1, 12);
      const m = rng.int(0, n * 3);
      const links = Array.from({ length: m }, () => [rng.int(0, n - 1), rng.int(0, n - 1), rng.int(0, 25)]);
      return { n, links, source: rng.int(0, n - 1) };
    },
  },
  {
    title: 'Shortest Path With Overrides',
    slug: 'shortest-path-grid-k',
    difficulty: 'hard',
    points: 3,
    topics: ['graphs', 'queues'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(m * n * k)',
    functionName: 'shortestOverridePath',
    params: [
      { name: 'grid', type: 'int[][]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A routing packet starts at the top-left corner `(0, 0)` of an `m x n` security matrix `grid` where `0` is an open conduit and `1` is an active firewall. In one step the packet moves up, down, left, or right to an adjacent cell. Given at most `k` firewall override tokens, return the minimum number of steps to reach `(m - 1, n - 1)`, or `-1` if no valid route exists.',
    constraints: ['1 <= m, n <= 60', '0 <= k <= m * n', 'grid[i][j] is 0 or 1'],
    examples: [
      {
        input: 'grid = [[0,0,0],[1,1,0],[0,0,0],[0,1,1],[0,0,0]], k = 1',
        output: '6',
        explanation: 'Bypassing the single firewall at (3, 2) or (1, 0) yields a path of length 6.',
      },
      {
        input: 'grid = [[0,1,1],[1,1,1],[1,0,0]], k = 1',
        output: '-1',
        explanation: 'Every route needs at least 2 overrides.',
      },
    ],
    testCases: [
      { input: { grid: [[0, 0, 0], [1, 1, 0], [0, 0, 0], [0, 1, 1], [0, 0, 0]], k: 1 }, expected: 6, isHidden: false },
      { input: { grid: [[0, 1, 1], [1, 1, 1], [1, 0, 0]], k: 1 }, expected: -1, isHidden: false },
      { input: { grid: [[0]], k: 0 }, expected: 0, isHidden: false },
      { input: { grid: [[1]], k: 1 }, expected: 0, isHidden: true },
      { input: { grid: [[1]], k: 0 }, expected: -1, isHidden: true },
      { input: { grid: [[0, 1, 0], [0, 1, 0], [0, 1, 0]], k: 0 }, expected: -1, isHidden: true },
      { input: { grid: [[0, 1, 0], [0, 1, 0], [0, 1, 0]], k: 1 }, expected: 4, isHidden: true },
      {
        input: {
          grid: Array.from({ length: 40 }, () => Array.from({ length: 40 }, () => 1)).map((row, r) =>
            row.map((v, c) => (r === 0 && c === 0 ? 0 : r === 39 && c === 39 ? 0 : (r + c) % 2))
          ),
          k: 40,
        },
        expected: 78,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def shortestOverridePath(self, grid: List[List[int]], k: int) -> int:
        m, n = len(grid), len(grid[0])
        if grid[0][0] > k:
            return -1
        if m == 1 and n == 1:
            return 0
        rem0 = k - grid[0][0]
        if rem0 >= m + n - 2:
            # Check if start and end cost alone fit within k
            pass
        best_rem = [[-1] * n for _ in range(m)]
        best_rem[0][0] = rem0
        q = collections.deque([(0, 0, rem0, 0)])
        dirs = ((1, 0), (-1, 0), (0, 1), (0, -1))
        while q:
            r, c, rem, d = q.popleft()
            for dr, dc in dirs:
                nr, nc = r + dr, c + dc
                if 0 <= nr < m and 0 <= nc < n:
                    nrem = rem - grid[nr][nc]
                    if nrem < 0:
                        continue
                    if nr == m - 1 and nc == n - 1:
                        return d + 1
                    if nrem > best_rem[nr][nc]:
                        best_rem[nr][nc] = nrem
                        q.append((nr, nc, nrem, d + 1))
        return -1`,
    bruteForcePy: `class Solution:
    def shortestOverridePath(self, grid: List[List[int]], k: int) -> int:
        m, n = len(grid), len(grid[0])
        if grid[0][0] > k:
            return -1
        if m == 1 and n == 1:
            return 0
        seen = {(0, 0, k - grid[0][0])}
        q = collections.deque([(0, 0, k - grid[0][0], 0)])
        while q:
            r, c, rem, d = q.popleft()
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < m and 0 <= nc < n:
                    nrem = rem - grid[nr][nc]
                    if nrem >= 0 and (nr, nc, nrem) not in seen:
                        if nr == m - 1 and nc == n - 1:
                            return d + 1
                        seen.add((nr, nc, nrem))
                        q.append((nr, nc, nrem, d + 1))
        return -1`,
    fuzz: (rng) => {
      const m = rng.int(1, 7);
      const n = rng.int(1, 7);
      const grid = Array.from({ length: m }, () => Array.from({ length: n }, () => (rng.next() < 0.45 ? 1 : 0)));
      return { grid, k: rng.int(0, m + n) };
    },
  },
  {
    title: 'Beacon Tag Transform',
    slug: 'ladder-hop-transform',
    difficulty: 'hard',
    points: 3,
    topics: ['graphs', 'queues', 'hash-maps'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(N * L^2)',
    functionName: 'minTagHops',
    params: [
      { name: 'startTag', type: 'string' },
      { name: 'endTag', type: 'string' },
      { name: 'bank', type: 'string[]' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Every GridLok beacon signature is a fixed-length lowercase string. To transition a signal from `startTag` to `endTag`, each relay step may alter exactly one character, and every intermediate tag (including `endTag`) must belong to `bank`. Return the number of tags in the shortest valid chain from `startTag` to `endTag`, or `0` if no valid chain exists.',
    constraints: ['1 <= startTag.length <= 12', 'endTag.length == startTag.length', '1 <= bank.length <= 4000'],
    examples: [
      {
        input: 'startTag = "hit", endTag = "cog", bank = ["hot","dot","dog","lot","log","cog"]',
        output: '5',
        explanation: 'Chain is "hit" -> "hot" -> "dot" -> "dog" -> "cog", which has 5 tags.',
      },
      {
        input: 'startTag = "hit", endTag = "cog", bank = ["hot","dot","dog","lot","log"]',
        output: '0',
        explanation: 'endTag "cog" is not registered in bank.',
      },
    ],
    testCases: [
      { input: { startTag: 'hit', endTag: 'cog', bank: ['hot', 'dot', 'dog', 'lot', 'log', 'cog'] }, expected: 5, isHidden: false },
      { input: { startTag: 'hit', endTag: 'cog', bank: ['hot', 'dot', 'dog', 'lot', 'log'] }, expected: 0, isHidden: false },
      { input: { startTag: 'abc', endTag: 'abc', bank: ['abc'] }, expected: 1, isHidden: false },
      { input: { startTag: 'a', endTag: 'c', bank: ['a', 'b', 'c'] }, expected: 2, isHidden: true },
      { input: { startTag: 'red', endTag: 'tax', bank: ['ted', 'tex', 'red', 'tax', 'tad', 'den', 'rex', 'pee'] }, expected: 4, isHidden: true },
      { input: { startTag: 'lost', endTag: 'miss', bank: ['most', 'mist', 'miss', 'lost', 'fist', 'fish'] }, expected: 4, isHidden: true },
      { input: { startTag: 'sand', endTag: 'acne', bank: ['sane', 'sand', 'acne'] }, expected: 0, isHidden: true },
      {
        input: {
          startTag: 'aaaa',
          endTag: 'aaaz',
          bank: Array.from({ length: 1500 }, (_, i) => {
            const c1 = String.fromCharCode(97 + (i % 26));
            const c2 = String.fromCharCode(97 + (Math.floor(i / 26) % 26));
            const c3 = String.fromCharCode(97 + (Math.floor(i / 676) % 26));
            return 'a' + c3 + c2 + c1;
          }).concat(['aaaz']),
        },
        expected: 2,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def minTagHops(self, startTag: str, endTag: str, bank: List[str]) -> int:
        if startTag == endTag:
            return 1
        word_set = set(bank)
        if endTag not in word_set:
            return 0
        L = len(startTag)
        buckets = collections.defaultdict(list)
        for w in word_set:
            for i in range(L):
                buckets[w[:i] + '*' + w[i + 1:]].append(w)
        q = collections.deque([(startTag, 1)])
        visited = {startTag}
        while q:
            w, steps = q.popleft()
            for i in range(L):
                pat = w[:i] + '*' + w[i + 1:]
                for nxt in buckets[pat]:
                    if nxt == endTag:
                        return steps + 1
                    if nxt not in visited:
                        visited.add(nxt)
                        q.append((nxt, steps + 1))
                buckets[pat].clear()
        return 0`,
    bruteForcePy: `class Solution:
    def minTagHops(self, startTag: str, endTag: str, bank: List[str]) -> int:
        if startTag == endTag:
            return 1
        words = list(set(bank))
        if endTag not in words:
            return 0
        def diff1(a, b):
            return sum(x != y for x, y in zip(a, b)) == 1
        q = collections.deque([(startTag, 1)])
        vis = {startTag}
        while q:
            w, d = q.popleft()
            for nxt in words:
                if nxt not in vis and diff1(w, nxt):
                    if nxt == endTag:
                        return d + 1
                    vis.add(nxt)
                    q.append((nxt, d + 1))
        return 0`,
    fuzz: (rng) => {
      const L = rng.int(2, 4);
      const gen = () => Array.from({ length: L }, () => 'abcd'[rng.int(0, 3)]).join('');
      const startTag = gen();
      const endTag = gen();
      const bank = Array.from({ length: rng.int(1, 14) }, gen);
      if (rng.next() < 0.7) bank.push(endTag);
      return { startTag, endTag, bank };
    },
  },
  {
    title: 'Cheapest K-Hop Relay',
    slug: 'cheapest-k-hops-route',
    difficulty: 'hard',
    points: 3,
    topics: ['graphs', 'dp'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(k * E)',
    functionName: 'cheapestRelayRoute',
    params: [
      { name: 'n', type: 'int' },
      { name: 'routes', type: 'int[][]' },
      { name: 'src', type: 'int' },
      { name: 'dst', type: 'int' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'There are `n` relay stations connected by directed channels `routes[i] = [from, to, price]`. Find the lowest total cost to transmit a payload from `src` to `dst` passing through at most `k` intermediate stations (that is, using at most `k + 1` channels). Return `-1` if no such route exists.',
    constraints: ['1 <= n <= 500', '0 <= routes.length <= n * (n - 1)', '0 <= src, dst < n', '0 <= k < n', '1 <= price <= 10^4'],
    examples: [
      {
        input: 'n = 4, routes = [[0,1,100],[1,2,100],[2,0,100],[1,3,600],[2,3,200]], src = 0, dst = 3, k = 1',
        output: '700',
        explanation: 'Path 0 -> 1 -> 3 uses 1 intermediate stop and costs 100 + 600 = 700.',
      },
      {
        input: 'n = 3, routes = [[0,1,100],[1,2,100],[0,2,500]], src = 0, dst = 2, k = 0',
        output: '500',
        explanation: 'With k = 0 stops, only direct link 0 -> 2 is permitted.',
      },
    ],
    testCases: [
      { input: { n: 4, routes: [[0, 1, 100], [1, 2, 100], [2, 0, 100], [1, 3, 600], [2, 3, 200]], src: 0, dst: 3, k: 1 }, expected: 700, isHidden: false },
      { input: { n: 3, routes: [[0, 1, 100], [1, 2, 100], [0, 2, 500]], src: 0, dst: 2, k: 0 }, expected: 500, isHidden: false },
      { input: { n: 3, routes: [[0, 1, 100], [1, 2, 100]], src: 0, dst: 2, k: 0 }, expected: -1, isHidden: false },
      { input: { n: 3, routes: [[0, 1, 5], [1, 2, 5]], src: 0, dst: 0, k: 0 }, expected: 0, isHidden: true },
      { input: { n: 5, routes: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1], [0, 4, 10]], src: 0, dst: 4, k: 2 }, expected: 10, isHidden: true },
      { input: { n: 5, routes: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 1], [0, 4, 10]], src: 0, dst: 4, k: 3 }, expected: 4, isHidden: true },
      { input: { n: 4, routes: [[0, 1, 10], [1, 0, 10], [1, 2, 20]], src: 0, dst: 3, k: 2 }, expected: -1, isHidden: true },
      {
        input: {
          n: 300,
          routes: Array.from({ length: 299 }, (_, i) => [i, i + 1, 1]).concat([[0, 299, 500]]),
          src: 0,
          dst: 299,
          k: 200,
        },
        expected: 500,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def cheapestRelayRoute(self, n: int, routes: List[List[int]], src: int, dst: int, k: int) -> int:
        INF = 10**18
        dist = [INF] * n
        dist[src] = 0
        for _ in range(k + 1):
            nxt = dist[:]
            for u, v, w in routes:
                if dist[u] < INF and dist[u] + w < nxt[v]:
                    nxt[v] = dist[u] + w
            dist = nxt
        return -1 if dist[dst] >= INF else dist[dst]`,
    bruteForcePy: `class Solution:
    def cheapestRelayRoute(self, n: int, routes: List[List[int]], src: int, dst: int, k: int) -> int:
        adj = [[] for _ in range(n)]
        for u, v, w in routes:
            adj[u].append((v, w))
        memo = {}
        def dfs(u, rem):
            if u == dst:
                return 0
            if rem == 0:
                return 10**18
            key = (u, rem)
            if key in memo:
                return memo[key]
            best = 10**18
            for v, w in adj[u]:
                best = min(best, w + dfs(v, rem - 1))
            memo[key] = best
            return best
        ans = dfs(src, k + 1)
        return -1 if ans >= 10**18 else ans`,
    fuzz: (rng) => {
      const n = rng.int(2, 10);
      const m = rng.int(0, n * 2);
      const routes = Array.from({ length: m }, () => [rng.int(0, n - 1), rng.int(0, n - 1), rng.int(1, 50)]);
      return { n, routes, src: rng.int(0, n - 1), dst: rng.int(0, n - 1), k: rng.int(0, n - 1) };
    },
  },
  {
    title: 'Alien Protocol Order',
    slug: 'alien-protocol-order',
    difficulty: 'hard',
    points: 3,
    topics: ['graphs', 'sorting', 'strings'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(C + V log V)',
    functionName: 'recoverProtocolOrder',
    params: [{ name: 'tokens', type: 'string[]' }],
    returnType: 'string',
    compareMode: 'exact',
    description:
      'An intercepted telemetry log contains packet headers `tokens` sorted lexicographically according to an unknown alphabet order over the lowercase letters appearing in `tokens`. Recover the lexicographically smallest valid ordering containing every distinct letter present in `tokens`, or return `""` if the log contains a contradiction.',
    constraints: ['1 <= tokens.length <= 500', '1 <= tokens[i].length <= 100', 'tokens[i] consists of lowercase English letters'],
    examples: [
      {
        input: 'tokens = ["wrt","wrf","er","ett","rftt"]',
        output: '"wertf"',
        explanation: 'Comparisons infer t < f, w < e, r < t, e < r, giving unique order "wertf".',
      },
      {
        input: 'tokens = ["z","x","z"]',
        output: '""',
        explanation: 'z < x and x < z contradict each other.',
      },
    ],
    testCases: [
      { input: { tokens: ['wrt', 'wrf', 'er', 'ett', 'rftt'] }, expected: 'wertf', isHidden: false },
      { input: { tokens: ['z', 'x', 'z'] }, expected: '', isHidden: false },
      { input: { tokens: ['abc', 'ab'] }, expected: '', isHidden: false },
      { input: { tokens: ['ab', 'abc'] }, expected: 'abc', isHidden: true },
      { input: { tokens: ['z', 'x'] }, expected: 'zx', isHidden: true },
      { input: { tokens: ['caa', 'aaa', 'aab'] }, expected: 'cab', isHidden: true },
      { input: { tokens: ['single'] }, expected: 'egilns', isHidden: true },
      {
        input: {
          tokens: Array.from({ length: 400 }, (_, i) => {
            const alpha = 'zyxwvutsrqponmlkjihgfedcba';
            const a = Math.floor(i / 20);
            const b = i % 20;
            return alpha[a] + alpha[b];
          }),
        },
        expected: 'zyxwvutsrqponmlkjihg',
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def recoverProtocolOrder(self, tokens: List[str]) -> str:
        chars = sorted({c for w in tokens for c in w})
        adj = {c: set() for c in chars}
        indeg = {c: 0 for c in chars}
        for i in range(len(tokens) - 1):
            a, b = tokens[i], tokens[i + 1]
            if len(a) > len(b) and a.startswith(b):
                return ""
            for ca, cb in zip(a, b):
                if ca != cb:
                    if cb not in adj[ca]:
                        adj[ca].add(cb)
                        indeg[cb] += 1
                    break
        pq = [c for c in chars if indeg[c] == 0]
        heapq.heapify(pq)
        res = []
        while pq:
            c = heapq.heappop(pq)
            res.append(c)
            for nxt in adj[c]:
                indeg[nxt] -= 1
                if indeg[nxt] == 0:
                    heapq.heappush(pq, nxt)
        return "".join(res) if len(res) == len(chars) else ""`,
    bruteForcePy: `class Solution:
    def recoverProtocolOrder(self, tokens: List[str]) -> str:
        chars = sorted({c for w in tokens for c in w})
        edges = set()
        for i in range(len(tokens) - 1):
            a, b = tokens[i], tokens[i + 1]
            if len(a) > len(b) and a.startswith(b):
                return ""
            for ca, cb in zip(a, b):
                if ca != cb:
                    edges.add((ca, cb))
                    break
        rem = set(chars)
        res = []
        while rem:
            avail = []
            for c in sorted(rem):
                if not any(v == c and u in rem for u, v in edges):
                    avail.append(c)
            if not avail:
                return ""
            pick = avail[0]
            res.append(pick)
            rem.remove(pick)
        return "".join(res)`,
    fuzz: (rng) => {
      const m = rng.int(1, 10);
      const alpha = 'abcdef'.slice(0, rng.int(2, 5));
      const tokens = Array.from({ length: m }, () =>
        Array.from({ length: rng.int(1, 4) }, () => alpha[rng.int(0, alpha.length - 1)]).join('')
      );
      return { tokens };
    },
  },
  {
    title: 'Tree Max Path Bandwidth',
    slug: 'tree-max-path-sum',
    difficulty: 'hard',
    points: 3,
    topics: ['trees', 'dp'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'maxTreePathSum',
    params: [
      { name: 'parent', type: 'int[]' },
      { name: 'values', type: 'int[]' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A rooted GridLok hierarchy of `n` nodes (`0` to `n - 1`) is encoded by `parent`, where `parent[0] = -1` and `parent[i]` (`i > 0`) is the parent of node `i`. Each node `i` has an integer throughput score `values[i]` (which may be negative). A valid path is any non-empty simple path between two nodes (or a single node) moving along tree edges without revisiting nodes. Return the maximum sum of `values` along any valid path.',
    constraints: ['1 <= n <= 10^4', 'parent.length == values.length == n', 'parent[0] == -1', '-1000 <= values[i] <= 1000'],
    examples: [
      {
        input: 'parent = [-1,0,0], values = [1,2,3]',
        output: '6',
        explanation: 'Path 1 -> 0 -> 2 yields 2 + 1 + 3 = 6.',
      },
      {
        input: 'parent = [-1,0,0,2,2], values = [-10,9,20,15,7]',
        output: '42',
        explanation: 'Path 3 -> 2 -> 4 yields 15 + 20 + 7 = 42.',
      },
    ],
    testCases: [
      { input: { parent: [-1, 0, 0], values: [1, 2, 3] }, expected: 6, isHidden: false },
      { input: { parent: [-1, 0, 0, 2, 2], values: [-10, 9, 20, 15, 7] }, expected: 42, isHidden: false },
      { input: { parent: [-1], values: [-5] }, expected: -5, isHidden: false },
      { input: { parent: [-1, 0, 1], values: [-3, -2, -1] }, expected: -1, isHidden: true },
      { input: { parent: [-1, 0, 0, 1, 1], values: [5, 4, -2, 3, -10] }, expected: 12, isHidden: true },
      { input: { parent: [-1, 0, 0, 2, 2, 3], values: [-2, 10, -1, 8, 9, 4] }, expected: 20, isHidden: true },
      { input: { parent: [-1, 0, 1, 2, 3], values: [2, -1, 3, -2, 4] }, expected: 6, isHidden: true },
      {
        input: {
          parent: [-1, ...Array.from({ length: 4999 }, (_, i) => i)],
          values: Array.from({ length: 5000 }, (_, i) => (i % 5 === 0 ? -2 : 3)),
        },
        expected: 10002,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def maxTreePathSum(self, parent: List[int], values: List[int]) -> int:
        n = len(parent)
        children = [[] for _ in range(n)]
        for i in range(1, n):
            children[parent[i]].append(i)
        order = []
        q = collections.deque([0])
        while q:
            u = q.popleft()
            order.append(u)
            for v in children[u]:
                q.append(v)
        down = [0] * n
        ans = max(values)
        for u in reversed(order):
            top1 = 0
            top2 = 0
            for v in children[u]:
                g = down[v]
                if g > top1:
                    top2 = top1
                    top1 = g
                elif g > top2:
                    top2 = g
            ans = max(ans, values[u] + top1 + top2)
            down[u] = max(0, values[u] + top1)
        return ans`,
    bruteForcePy: `class Solution:
    def maxTreePathSum(self, parent: List[int], values: List[int]) -> int:
        n = len(parent)
        adj = [[] for _ in range(n)]
        for i in range(1, n):
            adj[i].append(parent[i])
            adj[parent[i]].append(i)
        ans = -10**18
        for s in range(n):
            q = collections.deque([(s, -1, values[s])])
            while q:
                u, p, cur = q.popleft()
                ans = max(ans, cur)
                for v in adj[u]:
                    if v != p:
                        q.append((v, u, cur + values[v]))
        return ans`,
    fuzz: (rng) => {
      const n = rng.int(1, 14);
      const parent = [-1];
      for (let i = 1; i < n; i++) parent.push(rng.int(0, i - 1));
      const values = rng.intArray(n, -15, 20);
      return { parent, values };
    },
  },
  {
    title: 'Minimum Telemetry Monitors',
    slug: 'tree-cameras-min',
    difficulty: 'hard',
    points: 3,
    topics: ['trees', 'dp', 'greedy'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'minTreeMonitors',
    params: [{ name: 'parent', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A cluster tree of `n` nodes (`0` to `n - 1`) is given by `parent`, where `parent[0] = -1` and `parent[i]` (`i > 0`) is the parent of node `i`. Installing a monitor on node `u` simultaneously covers `u`, its parent (if any), and all of its direct children. Return the minimum number of monitors required to cover every node in the tree.',
    constraints: ['1 <= n <= 10^4', 'parent.length == n', 'parent[0] == -1', '0 <= parent[i] < n'],
    examples: [
      {
        input: 'parent = [-1,0,1,2]',
        output: '2',
        explanation: 'Monitors on nodes 0 and 2 (or 1 and 2) cover all 4 nodes.',
      },
      {
        input: 'parent = [-1,0,1,1,3]',
        output: '2',
        explanation: 'A monitor at node 1 covers 0, 1, 2, 3, and one at node 3 (or 4) covers node 4.',
      },
    ],
    testCases: [
      { input: { parent: [-1, 0, 1, 2] }, expected: 2, isHidden: false },
      { input: { parent: [-1, 0, 1, 1, 3] }, expected: 2, isHidden: false },
      { input: { parent: [-1] }, expected: 1, isHidden: false },
      { input: { parent: [-1, 0] }, expected: 1, isHidden: true },
      { input: { parent: [-1, 0, 0, 0] }, expected: 1, isHidden: true },
      { input: { parent: [-1, 0, 1, 2, 3, 4] }, expected: 2, isHidden: true },
      { input: { parent: [-1, 0, 0, 1, 1, 2, 2] }, expected: 2, isHidden: true },
      {
        input: { parent: [-1, ...Array.from({ length: 4999 }, (_, i) => i)] },
        expected: 1667,
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def minTreeMonitors(self, parent: List[int]) -> int:
        n = len(parent)
        children = [[] for _ in range(n)]
        for i in range(1, n):
            children[parent[i]].append(i)
        order = []
        q = collections.deque([0])
        while q:
            u = q.popleft()
            order.append(u)
            for v in children[u]:
                q.append(v)
        # state 0: needs parent monitor, 1: covered without monitor, 2: has monitor
        mon = [0] * n
        need = [0] * n
        cov = [0] * n
        for u in reversed(order):
            if not children[u]:
                mon[u] = 1
                need[u] = 0
                cov[u] = 1
                continue
            m_sum = 1
            n_sum = 0
            c_base = 0
            min_diff = 10**18
            for v in children[u]:
                m_sum += min(mon[v], need[v], cov[v])
                best_vc = min(cov[v], mon[v])
                n_sum += best_vc
                c_base += best_vc
                if mon[v] - best_vc < min_diff:
                    min_diff = mon[v] - best_vc
            mon[u] = m_sum
            need[u] = n_sum
            cov[u] = c_base + min_diff
        return min(mon[0], cov[0])`,
    bruteForcePy: `class Solution:
    def minTreeMonitors(self, parent: List[int]) -> int:
        n = len(parent)
        adj = [[] for _ in range(n)]
        for i in range(1, n):
            adj[i].append(parent[i])
            adj[parent[i]].append(i)
        best = n
        for mask in range(1, 1 << n):
            cnt = mask.bit_count()
            if cnt >= best:
                continue
            cov = mask
            for u in range(n):
                if (mask >> u) & 1:
                    for v in adj[u]:
                        cov |= (1 << v)
            if cov == (1 << n) - 1:
                best = cnt
        return best`,
    fuzz: (rng) => {
      const n = rng.int(1, 13);
      const parent = [-1];
      for (let i = 1; i < n; i++) parent.push(rng.int(0, i - 1));
      return { parent };
    },
  },
  {
    title: 'Isolated Relay Towers',
    slug: 'n-queens-count',
    difficulty: 'hard',
    points: 3,
    topics: ['recursion', 'bit-manipulation'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n!)',
    functionName: 'countRelayPlacements',
    params: [
      { name: 'n', type: 'int' },
      { name: 'blocked', type: 'int[][]' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'On an `n x n` server chassis grid, certain coordinates listed in `blocked` as `[row, col]` cannot house a radar relay. Count the number of ways to place `n` relays on valid cells so that no two relays share a row, column, or diagonal.',
    constraints: ['1 <= n <= 12', '0 <= blocked.length <= n * n', '0 <= row, col < n'],
    examples: [
      {
        input: 'n = 4, blocked = []',
        output: '2',
        explanation: 'Standard 4x4 grid with no blocked bays has 2 valid non-interfering arrangements.',
      },
      {
        input: 'n = 4, blocked = [[0,1]]',
        output: '1',
        explanation: 'Blocking (0, 1) removes one of the two valid configurations.',
      },
    ],
    testCases: [
      { input: { n: 4, blocked: [] }, expected: 2, isHidden: false },
      { input: { n: 4, blocked: [[0, 1]] }, expected: 1, isHidden: false },
      { input: { n: 1, blocked: [] }, expected: 1, isHidden: false },
      { input: { n: 1, blocked: [[0, 0]] }, expected: 0, isHidden: true },
      { input: { n: 5, blocked: [[0, 0], [4, 4]] }, expected: 6, isHidden: true },
      { input: { n: 8, blocked: [] }, expected: 92, isHidden: true },
      { input: { n: 6, blocked: [[0, 1], [1, 3], [2, 5]] }, expected: 3, isHidden: true },
      { input: { n: 11, blocked: [] }, expected: 2680, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countRelayPlacements(self, n: int, blocked: List[List[int]]) -> int:
        row_block = [0] * n
        for r, c in blocked:
            row_block[r] |= (1 << c)
        full = (1 << n) - 1
        def solve(r, cols, d1, d2):
            if r == n:
                return 1
            avail = full & ~(cols | d1 | d2 | row_block[r])
            total = 0
            while avail:
                bit = avail & -avail
                avail ^= bit
                total += solve(r + 1, cols | bit, (d1 | bit) << 1, (d2 | bit) >> 1)
            return total
        return solve(0, 0, 0, 0)`,
    bruteForcePy: `class Solution:
    def countRelayPlacements(self, n: int, blocked: List[List[int]]) -> int:
        bad = set((r, c) for r, c in blocked)
        ans = 0
        for perm in itertools.permutations(range(n)):
            ok = True
            d1, d2 = set(), set()
            for r, c in enumerate(perm):
                if (r, c) in bad or (r - c) in d1 or (r + c) in d2:
                    ok = False
                    break
                d1.add(r - c)
                d2.add(r + c)
            if ok:
                ans += 1
        return ans`,
    fuzz: (rng) => {
      const n = rng.int(1, 7);
      const bCount = rng.int(0, n);
      const blocked = Array.from({ length: bCount }, () => [rng.int(0, n - 1), rng.int(0, n - 1)]);
      return { n, blocked };
    },
  },
  {
    title: 'Multi-Signature Matrix Scan',
    slug: 'word-grid-multi-find',
    difficulty: 'hard',
    points: 3,
    topics: ['recursion', 'strings', 'hash-maps'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(M * N * 4 * 3^(L-1))',
    functionName: 'scanGridSignatures',
    params: [
      { name: 'grid', type: 'string[]' },
      { name: 'signatures', type: 'string[]' },
    ],
    returnType: 'string[]',
    compareMode: 'unordered',
    description:
      'Given an `m x n` grid of lowercase letters encoded as `grid` (an array of `m` equal-length strings) and a list of target `signatures`, find all distinct strings from `signatures` that can be traced by a path of horizontally or vertically adjacent cells in `grid` without reusing any cell within a single trace.',
    constraints: ['1 <= m, n <= 12', '1 <= signatures.length <= 2000', '1 <= signatures[i].length <= 10'],
    examples: [
      {
        input: 'grid = ["oaan","etae","ihkr","iflv"], signatures = ["oath","pea","eat","rain"]',
        output: '["eat","oath"]',
        explanation: 'Both "oath" and "eat" trace valid non-overlapping paths in the grid.',
      },
      {
        input: 'grid = ["ab","cd"], signatures = ["abdc","abcb"]',
        output: '["abdc"]',
        explanation: '"abdc" traces (0,0)->(0,1)->(1,1)->(1,0); "abcb" reuses a cell.',
      },
    ],
    testCases: [
      { input: { grid: ['oaan', 'etae', 'ihkr', 'iflv'], signatures: ['oath', 'pea', 'eat', 'rain'] }, expected: ['oath', 'eat'], isHidden: false },
      { input: { grid: ['ab', 'cd'], signatures: ['abdc', 'abcb'] }, expected: ['abdc'], isHidden: false },
      { input: { grid: ['a'], signatures: ['a', 'b'] }, expected: ['a'], isHidden: false },
      { input: { grid: ['aa'], signatures: ['aaa', 'aa', 'a'] }, expected: ['a', 'aa'], isHidden: true },
      { input: { grid: ['abc', 'def', 'ghi'], signatures: ['abefihgd', 'cfi', 'fed'] }, expected: ['abefihgd', 'cfi', 'fed'], isHidden: true },
      { input: { grid: ['oo', 'oo'], signatures: ['o', 'oo', 'ooo', 'oooo', 'ooooo'] }, expected: ['o', 'oo', 'ooo', 'oooo'], isHidden: true },
      { input: { grid: ['xy', 'yx'], signatures: ['xyxy', 'xyx', 'yy'] }, expected: ['xyx', 'xyxy'], isHidden: true },
      {
        input: {
          grid: Array.from({ length: 10 }, () => 'abcdefghij'),
          signatures: Array.from({ length: 500 }, (_, i) => (i === 0 ? 'abcdefghij' : 'zzzzzz' + i)),
        },
        expected: ['abcdefghij'],
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def scanGridSignatures(self, grid: List[str], signatures: List[str]) -> List[str]:
        m, n = len(grid), len(grid[0])
        board = [list(r) for r in grid]
        trie = {}
        for w in set(signatures):
            node = trie
            for ch in w:
                node = node.setdefault(ch, {})
            node['#'] = w
        found = []
        def dfs(r, c, parent):
            ch = board[r][c]
            curr = parent.get(ch)
            if curr is None:
                return
            word = curr.pop('#', None)
            if word is not None:
                found.append(word)
            board[r][c] = '*'
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < m and 0 <= nc < n and board[nr][nc] != '*':
                    if board[nr][nc] in curr:
                        dfs(nr, nc, curr)
            board[r][c] = ch
            if not curr:
                parent.pop(ch)
        for r in range(m):
            for c in range(n):
                if board[r][c] in trie:
                    dfs(r, c, trie)
        return found`,
    bruteForcePy: `class Solution:
    def scanGridSignatures(self, grid: List[str], signatures: List[str]) -> List[str]:
        m, n = len(grid), len(grid[0])
        def exists(word):
            def dfs(r, c, idx, vis):
                if grid[r][c] != word[idx]:
                    return False
                if idx == len(word) - 1:
                    return True
                vis.add((r, c))
                for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nr, nc = r + dr, c + dc
                    if 0 <= nr < m and 0 <= nc < n and (nr, nc) not in vis:
                        if dfs(nr, nc, idx + 1, vis):
                            vis.remove((r, c))
                            return True
                vis.remove((r, c))
                return False
            for r in range(m):
                for c in range(n):
                    if dfs(r, c, 0, set()):
                        return True
            return False
        return [w for w in set(signatures) if exists(w)]`,
    fuzz: (rng) => {
      const m = rng.int(1, 4);
      const n = rng.int(1, 4);
      const grid = Array.from({ length: m }, () => Array.from({ length: n }, () => 'abc'[rng.int(0, 2)]).join(''));
      const signatures = Array.from({ length: rng.int(1, 8) }, () =>
        Array.from({ length: rng.int(1, 5) }, () => 'abc'[rng.int(0, 2)]).join('')
      );
      return { grid, signatures };
    },
  },
  {
    title: 'Critical Bridge Links',
    slug: 'critical-bridge-links',
    difficulty: 'hard',
    points: 3,
    topics: ['graphs'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(V + E)',
    functionName: 'findCriticalLinks',
    params: [
      { name: 'n', type: 'int' },
      { name: 'links', type: 'int[][]' },
    ],
    returnType: 'int[][]',
    compareMode: 'unordered',
    description:
      'In an undirected connected GridLok backbone of `n` nodes (`0` to `n - 1`) with unique edges `links[i] = [u, v]`, a link is critical if removing it disconnects some pair of nodes. Return all critical links formatted with `u < v` in each pair.',
    constraints: ['2 <= n <= 10^4', 'n - 1 <= links.length <= 50000', '0 <= u, v < n', 'The graph is connected with no duplicate edges or self-loops'],
    examples: [
      {
        input: 'n = 4, links = [[0,1],[1,2],[2,0],[1,3]]',
        output: '[[1,3]]',
        explanation: 'Only removing [1, 3] isolates node 3 from the cycle {0, 1, 2}.',
      },
      {
        input: 'n = 2, links = [[0,1]]',
        output: '[[0,1]]',
        explanation: 'A 2-node single link is critical.',
      },
    ],
    testCases: [
      { input: { n: 4, links: [[0, 1], [1, 2], [2, 0], [1, 3]] }, expected: [[1, 3]], isHidden: false },
      { input: { n: 2, links: [[0, 1]] }, expected: [[0, 1]], isHidden: false },
      { input: { n: 3, links: [[0, 1], [1, 2], [2, 0]] }, expected: [], isHidden: false },
      { input: { n: 5, links: [[0, 1], [1, 2], [2, 3], [3, 4]] }, expected: [[0, 1], [1, 2], [2, 3], [3, 4]], isHidden: true },
      { input: { n: 6, links: [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 5], [5, 3]] }, expected: [[2, 3]], isHidden: true },
      { input: { n: 4, links: [[0, 1], [1, 2], [2, 3], [3, 0]] }, expected: [], isHidden: true },
      { input: { n: 5, links: [[0, 1], [0, 2], [1, 2], [0, 3], [3, 4]] }, expected: [[0, 3], [3, 4]], isHidden: true },
      {
        input: {
          n: 3000,
          links: Array.from({ length: 2999 }, (_, i) => [i, i + 1]).concat([[0, 2998]]),
        },
        expected: [[2998, 2999]],
        isHidden: true,
        isLarge: true,
      },
    ],
    referencePy: `class Solution:
    def findCriticalLinks(self, n: int, links: List[List[int]]) -> List[List[int]]:
        adj = [[] for _ in range(n)]
        for u, v in links:
            adj[u].append(v)
            adj[v].append(u)
        tin = [-1] * n
        low = [0] * n
        parent = [-1] * n
        bridges = []
        timer = 0
        # Iterative DFS for Tarjan bridges
        for start in range(n):
            if tin[start] != -1:
                continue
            stack = [(start, 0)]
            tin[start] = low[start] = timer
            timer += 1
            while stack:
                u, idx = stack[-1]
                if idx < len(adj[u]):
                    v = adj[u][idx]
                    stack[-1] = (u, idx + 1)
                    if v == parent[u]:
                        continue
                    if tin[v] != -1:
                        if tin[v] < low[u]:
                            low[u] = tin[v]
                    else:
                        parent[v] = u
                        tin[v] = low[v] = timer
                        timer += 1
                        stack.append((v, 0))
                else:
                    stack.pop()
                    p = parent[u]
                    if p != -1:
                        if low[u] < low[p]:
                            low[p] = low[u]
                        if low[u] > tin[p]:
                            bridges.append([min(p, u), max(p, u)])
        return bridges`,
    bruteForcePy: `class Solution:
    def findCriticalLinks(self, n: int, links: List[List[int]]) -> List[List[int]]:
        bridges = []
        for idx, (su, sv) in enumerate(links):
            adj = [[] for _ in range(n)]
            for j, (u, v) in enumerate(links):
                if j != idx:
                    adj[u].append(v)
                    adj[v].append(u)
            q = collections.deque([su])
            vis = {su}
            while q:
                x = q.popleft()
                for y in adj[x]:
                    if y not in vis:
                        vis.add(y)
                        q.append(y)
            if sv not in vis:
                bridges.append([min(su, sv), max(su, sv)])
        return bridges`,
    fuzz: (rng) => {
      const n = rng.int(2, 10);
      const edgeSet = new Set();
      const links = [];
      for (let i = 1; i < n; i++) {
        const p = rng.int(0, i - 1);
        const key = `${Math.min(p, i)}-${Math.max(p, i)}`;
        edgeSet.add(key);
        links.push([Math.min(p, i), Math.max(p, i)]);
      }
      const extra = rng.int(0, n);
      for (let t = 0; t < extra; t++) {
        const u = rng.int(0, n - 1);
        const v = rng.int(0, n - 1);
        if (u === v) continue;
        const key = `${Math.min(u, v)}-${Math.max(u, v)}`;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          links.push([Math.min(u, v), Math.max(u, v)]);
        }
      }
      return { n, links };
    },
  },
];
