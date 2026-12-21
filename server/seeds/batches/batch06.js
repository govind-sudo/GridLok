export default [
  {
    title: 'Next Surge Wait',
    slug: 'next-surge-wait',
    difficulty: 'medium',
    points: 2,
    topics: ['stacks', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'daysUntilSurge',
    params: [{ name: 'temps', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given an array of hourly rack temperatures `temps`, return an array `wait` where `wait[i]` is the number of hours after hour `i` until a strictly warmer temperature occurs. If no warmer hour occurs later, `wait[i] = 0`.',
    constraints: ['1 <= temps.length <= 10^5', '0 <= temps[i] <= 200'],
    examples: [
      { input: 'temps = [73, 74, 75, 71, 69, 72, 76, 73]', output: '[1, 1, 4, 2, 1, 1, 0, 0]', explanation: '75 waits 4 hours for 76; 76 and 73 have no warmer later hour.' },
      { input: 'temps = [30, 40, 50, 60]', output: '[1, 1, 1, 0]', explanation: 'Each hour warms on the next except the last.' },
    ],
    testCases: [
      { input: { temps: [73, 74, 75, 71, 69, 72, 76, 73] }, expected: [1, 1, 4, 2, 1, 1, 0, 0], isHidden: false },
      { input: { temps: [30, 40, 50, 60] }, expected: [1, 1, 1, 0], isHidden: false },
      { input: { temps: [90] }, expected: [0], isHidden: false },
      { input: { temps: [80, 70, 60] }, expected: [0, 0, 0], isHidden: true },
      { input: { temps: [50, 50, 50, 51] }, expected: [3, 2, 1, 0], isHidden: true },
      { input: { temps: [40, 30, 30, 50] }, expected: [3, 2, 1, 0], isHidden: true },
      { input: { temps: [65, 65, 65] }, expected: [0, 0, 0], isHidden: true },
      { input: { temps: Array.from({ length: 10000 }, (_, i) => (i === 9999 ? 100 : 50)) }, expected: [...Array.from({ length: 9999 }, (_, i) => 9999 - i), 0], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def daysUntilSurge(self, temps: List[int]) -> List[int]:
        res = [0] * len(temps)
        st = []
        for i, t in enumerate(temps):
            while st and temps[st[-1]] < t:
                idx = st.pop()
                res[idx] = i - idx
            st.append(i)
        return res`,
    bruteForcePy: `class Solution:
    def daysUntilSurge(self, temps: List[int]) -> List[int]:
        n = len(temps)
        res = [0] * n
        for i in range(n):
            for j in range(i + 1, n):
                if temps[j] > temps[i]:
                    res[i] = j - i
                    break
        return res`,
    fuzz: (rng) => ({ temps: rng.intArray(rng.int(1, 25), 20, 90) }),
  },
  {
    title: 'Load Span Tracker',
    slug: 'load-span-tracker',
    difficulty: 'medium',
    points: 2,
    topics: ['stacks', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'computeLoadSpans',
    params: [{ name: 'loads', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'For each day `i`, the span of rack load `loads[i]` is the maximum number of consecutive days ending at `i` (including day `i`) for which the load was `<= loads[i]`. Return the array of spans.',
    constraints: ['1 <= loads.length <= 10^5', '1 <= loads[i] <= 10^6'],
    examples: [
      { input: 'loads = [100, 80, 60, 70, 60, 75, 85]', output: '[1, 1, 1, 2, 1, 4, 6]', explanation: 'On day 6 (85), prior 6 consecutive days <= 85.' },
      { input: 'loads = [10, 20, 30]', output: '[1, 2, 3]', explanation: 'Strictly increasing spans grow by 1.' },
    ],
    testCases: [
      { input: { loads: [100, 80, 60, 70, 60, 75, 85] }, expected: [1, 1, 1, 2, 1, 4, 6], isHidden: false },
      { input: { loads: [10, 20, 30] }, expected: [1, 2, 3], isHidden: false },
      { input: { loads: [5] }, expected: [1], isHidden: false },
      { input: { loads: [30, 20, 10] }, expected: [1, 1, 1], isHidden: true },
      { input: { loads: [50, 50, 50] }, expected: [1, 2, 3], isHidden: true },
      { input: { loads: [40, 20, 30, 40] }, expected: [1, 1, 2, 4], isHidden: true },
      { input: { loads: [10, 5, 15, 2, 20] }, expected: [1, 1, 3, 1, 5], isHidden: true },
      { input: { loads: Array.from({ length: 10000 }, (_, i) => i + 1) }, expected: Array.from({ length: 10000 }, (_, i) => i + 1), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def computeLoadSpans(self, loads: List[int]) -> List[int]:
        res = []
        st = []
        for i, x in enumerate(loads):
            while st and loads[st[-1]] <= x:
                st.pop()
            res.append(i + 1 if not st else i - st[-1])
            st.append(i)
        return res`,
    bruteForcePy: `class Solution:
    def computeLoadSpans(self, loads: List[int]) -> List[int]:
        res = []
        for i, x in enumerate(loads):
            cnt = 0
            j = i
            while j >= 0 and loads[j] <= x:
                cnt += 1
                j -= 1
            res.append(cnt)
        return res`,
    fuzz: (rng) => ({ loads: rng.intArray(rng.int(1, 25), 1, 40) }),
  },
  {
    title: 'Circular Buffer Ring',
    slug: 'circular-buffer-ring',
    difficulty: 'medium',
    points: 2,
    topics: ['greedy', 'arrays'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'ringStartNode',
    params: [
      { name: 'gain', type: 'int[]' },
      { name: 'cost', type: 'int[]' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'There are `n` nodes arranged in a circular ring. Starting with `0` charge, reaching node `i` grants `gain[i]` units and moving to `(i + 1) % n` costs `cost[i]`. Return the smallest starting node index from which a packet can complete the full clockwise loop without charge dropping below `0`, or `-1` if impossible.',
    constraints: ['1 <= n <= 10^5', '0 <= gain[i], cost[i] <= 10^4'],
    examples: [
      { input: 'gain = [1, 2, 3, 4, 5], cost = [3, 4, 5, 1, 2]', output: '3', explanation: 'Starting at node 3 maintains non-negative charge through all nodes.' },
      { input: 'gain = [2, 3, 4], cost = [3, 4, 3]', output: '-1', explanation: 'Total gain 9 < total cost 10.' },
    ],
    testCases: [
      { input: { gain: [1, 2, 3, 4, 5], cost: [3, 4, 5, 1, 2] }, expected: 3, isHidden: false },
      { input: { gain: [2, 3, 4], cost: [3, 4, 3] }, expected: -1, isHidden: false },
      { input: { gain: [5], cost: [5] }, expected: 0, isHidden: false },
      { input: { gain: [3], cost: [4] }, expected: -1, isHidden: true },
      { input: { gain: [5, 1, 2, 3, 4], cost: [4, 4, 1, 5, 1] }, expected: 4, isHidden: true },
      { input: { gain: [4, 5, 2, 6, 5, 3], cost: [3, 2, 7, 3, 2, 9] }, expected: -1, isHidden: true },
      { input: { gain: [2, 2, 2], cost: [2, 2, 2] }, expected: 0, isHidden: true },
      { input: { gain: [...new Array(9999).fill(0), 10000], cost: new Array(10000).fill(1) }, expected: 9999, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def ringStartNode(self, gain: List[int], cost: List[int]) -> int:
        if sum(gain) < sum(cost):
            return -1
        tank = start = 0
        for i in range(len(gain)):
            tank += gain[i] - cost[i]
            if tank < 0:
                tank = 0
                start = i + 1
        return start`,
    bruteForcePy: `class Solution:
    def ringStartNode(self, gain: List[int], cost: List[int]) -> int:
        n = len(gain)
        for s in range(n):
            tank = 0
            ok = True
            for step in range(n):
                idx = (s + step) % n
                tank += gain[idx] - cost[idx]
                if tank < 0:
                    ok = False
                    break
            if ok:
                return s
        return -1`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      return {
        gain: rng.intArray(n, 0, 10),
        cost: rng.intArray(n, 0, 10),
      };
    },
  },
  {
    title: 'Rotated Shard Search',
    slug: 'rotated-shard-search',
    difficulty: 'medium',
    points: 2,
    topics: ['binary-search', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(log n)',
    functionName: 'searchRotatedShards',
    params: [
      { name: 'shards', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A strictly increasing array of shard IDs was rotated at some pivot index. Given the rotated array `shards` of distinct integers and `target`, return the 0-based index of `target`, or `-1` if not found.',
    constraints: ['1 <= shards.length <= 10^5', 'All elements are distinct', '-10^9 <= shards[i], target <= 10^9'],
    examples: [
      { input: 'shards = [4, 5, 6, 7, 0, 1, 2], target = 0', output: '4', explanation: '0 is at index 4.' },
      { input: 'shards = [4, 5, 6, 7, 0, 1, 2], target = 3', output: '-1', explanation: '3 is absent.' },
    ],
    testCases: [
      { input: { shards: [4, 5, 6, 7, 0, 1, 2], target: 0 }, expected: 4, isHidden: false },
      { input: { shards: [4, 5, 6, 7, 0, 1, 2], target: 3 }, expected: -1, isHidden: false },
      { input: { shards: [1], target: 0 }, expected: -1, isHidden: false },
      { input: { shards: [1], target: 1 }, expected: 0, isHidden: true },
      { input: { shards: [5, 1, 3], target: 5 }, expected: 0, isHidden: true },
      { input: { shards: [5, 1, 3], target: 3 }, expected: 2, isHidden: true },
      { input: { shards: [1, 2, 3, 4, 5], target: 4 }, expected: 3, isHidden: true },
      { input: { shards: [...Array.from({ length: 10000 }, (_, i) => i + 10000), ...Array.from({ length: 10000 }, (_, i) => i)], target: 7777 }, expected: 17777, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def searchRotatedShards(self, shards: List[int], target: int) -> int:
        l, r = 0, len(shards) - 1
        while l <= r:
            m = (l + r) // 2
            if shards[m] == target:
                return m
            if shards[l] <= shards[m]:
                if shards[l] <= target < shards[m]:
                    r = m - 1
                else:
                    l = m + 1
            else:
                if shards[m] < target <= shards[r]:
                    l = m + 1
                else:
                    r = m - 1
        return -1`,
    bruteForcePy: `class Solution:
    def searchRotatedShards(self, shards: List[int], target: int) -> int:
        for i, v in enumerate(shards):
            if v == target:
                return i
        return -1`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      const sorted = [];
      let cur = rng.int(-20, 0);
      for (let i = 0; i < n; i++) {
        cur += rng.int(1, 5);
        sorted.push(cur);
      }
      const piv = rng.int(0, n - 1);
      const rotated = [...sorted.slice(piv), ...sorted.slice(0, piv)];
      const target = rng.bool(0.7) ? rng.pick(rotated) : rng.int(-30, 100);
      return { shards: rotated, target };
    },
  },
  {
    title: 'Rotated Shard Minimum',
    slug: 'rotated-shard-minimum',
    difficulty: 'medium',
    points: 2,
    topics: ['binary-search', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(log n)',
    functionName: 'minRotatedShard',
    params: [{ name: 'shards', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A strictly increasing array of distinct shard IDs was cyclically rotated an unknown number of times. Return the minimum shard ID in `shards`.',
    constraints: ['1 <= shards.length <= 10^5', 'All elements are distinct'],
    examples: [
      { input: 'shards = [3, 4, 5, 1, 2]', output: '1', explanation: 'Original sorted order started at 1.' },
      { input: 'shards = [11, 13, 15, 17]', output: '11', explanation: 'Unrotated array has minimum at index 0.' },
    ],
    testCases: [
      { input: { shards: [3, 4, 5, 1, 2] }, expected: 1, isHidden: false },
      { input: { shards: [11, 13, 15, 17] }, expected: 11, isHidden: false },
      { input: { shards: [4, 5, 6, 7, 0, 1, 2] }, expected: 0, isHidden: false },
      { input: { shards: [9] }, expected: 9, isHidden: true },
      { input: { shards: [2, 1] }, expected: 1, isHidden: true },
      { input: { shards: [5, 1, 2, 3, 4] }, expected: 1, isHidden: true },
      { input: { shards: [-3, -1, -10, -7] }, expected: -10, isHidden: true },
      { input: { shards: [...Array.from({ length: 12000 }, (_, i) => i + 8000), ...Array.from({ length: 8000 }, (_, i) => i)] }, expected: 0, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minRotatedShard(self, shards: List[int]) -> int:
        l, r = 0, len(shards) - 1
        while l < r:
            m = (l + r) // 2
            if shards[m] > shards[r]:
                l = m + 1
            else:
                r = m
        return shards[l]`,
    bruteForcePy: `class Solution:
    def minRotatedShard(self, shards: List[int]) -> int:
        return min(shards)`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      const sorted = [];
      let cur = rng.int(-30, 0);
      for (let i = 0; i < n; i++) {
        cur += rng.int(1, 5);
        sorted.push(cur);
      }
      const piv = rng.int(0, n - 1);
      return { shards: [...sorted.slice(piv), ...sorted.slice(0, piv)] };
    },
  },
  {
    title: 'Packet Drain Rate',
    slug: 'packet-drain-rate',
    difficulty: 'medium',
    points: 2,
    topics: ['binary-search', 'greedy'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n log M)',
    functionName: 'minDrainRate',
    params: [
      { name: 'buffers', type: 'int[]' },
      { name: 'hours', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'There are `n` packet buffers where buffer `i` holds `buffers[i]` packets. Every second you pick a single buffer and drain up to `rate` packets (`ceil(buffers[i] / rate)` seconds for that buffer). Return the minimum integer `rate` needed to drain all buffers within `hours` seconds.',
    constraints: ['1 <= buffers.length <= hours <= 10^5', '1 <= buffers[i] <= 10^9'],
    examples: [
      { input: 'buffers = [3, 6, 7, 11], hours = 8', output: '4', explanation: 'At rate 4: 1 + 2 + 2 + 3 = 8 seconds.' },
      { input: 'buffers = [30, 11, 23, 4, 20], hours = 5', output: '30', explanation: 'With 5 seconds for 5 buffers, rate must cover max buffer 30.' },
    ],
    testCases: [
      { input: { buffers: [3, 6, 7, 11], hours: 8 }, expected: 4, isHidden: false },
      { input: { buffers: [30, 11, 23, 4, 20], hours: 5 }, expected: 30, isHidden: false },
      { input: { buffers: [30, 11, 23, 4, 20], hours: 6 }, expected: 23, isHidden: false },
      { input: { buffers: [10], hours: 10 }, expected: 1, isHidden: true },
      { input: { buffers: [10], hours: 1 }, expected: 10, isHidden: true },
      { input: { buffers: [100, 100, 100], hours: 3 }, expected: 100, isHidden: true },
      { input: { buffers: [1, 1, 1, 1], hours: 10 }, expected: 1, isHidden: true },
      { input: { buffers: new Array(10000).fill(1000000), hours: 10000 }, expected: 1000000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minDrainRate(self, buffers: List[int], hours: int) -> int:
        l, r = 1, max(buffers)
        ans = r
        while l <= r:
            m = (l + r) // 2
            needed = sum((b + m - 1) // m for b in buffers)
            if needed <= hours:
                ans = m
                r = m - 1
            else:
                l = m + 1
        return ans`,
    bruteForcePy: `class Solution:
    def minDrainRate(self, buffers: List[int], hours: int) -> int:
        rate = 1
        while True:
            if sum((b + rate - 1) // rate for b in buffers) <= hours:
                return rate
            rate += 1`,
    fuzz: (rng) => {
      const n = rng.int(1, 12);
      return {
        buffers: rng.intArray(n, 1, 40),
        hours: rng.int(n, n + 20),
      };
    },
  },
  {
    title: 'Linked Chain Reversal',
    slug: 'linked-chain-reversal',
    difficulty: 'medium',
    points: 2,
    topics: ['linked-list', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'reverseSubchains',
    params: [
      { name: 'values', type: 'int[]' },
      { name: 'nextIdx', type: 'int[]' },
      { name: 'head', type: 'int' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'An acyclic singly linked relay chain starts at `head` (`nextIdx[i] = -1` marks the end). Reverse the nodes of the chain `k` at a time and return the resulting list of node values in order. If the remaining nodes at the end number fewer than `k`, leave them in their original order.',
    constraints: ['1 <= values.length <= 10^4', '1 <= k <= values.length'],
    examples: [
      { input: 'values = [1, 2, 3, 4, 5], nextIdx = [1, 2, 3, 4, -1], head = 0, k = 2', output: '[2, 1, 4, 3, 5]', explanation: 'Groups of 2 reversed: [2, 1], [4, 3], leftover [5].' },
      { input: 'values = [1, 2, 3, 4, 5], nextIdx = [1, 2, 3, 4, -1], head = 0, k = 3', output: '[3, 2, 1, 4, 5]', explanation: 'First 3 reversed; last 2 untouched.' },
    ],
    testCases: [
      { input: { values: [1, 2, 3, 4, 5], nextIdx: [1, 2, 3, 4, -1], head: 0, k: 2 }, expected: [2, 1, 4, 3, 5], isHidden: false },
      { input: { values: [1, 2, 3, 4, 5], nextIdx: [1, 2, 3, 4, -1], head: 0, k: 3 }, expected: [3, 2, 1, 4, 5], isHidden: false },
      { input: { values: [9], nextIdx: [-1], head: 0, k: 1 }, expected: [9], isHidden: false },
      { input: { values: [10, 20, 30], nextIdx: [2, -1, 1], head: 0, k: 3 }, expected: [20, 30, 10], isHidden: true },
      { input: { values: [1, 2, 3, 4], nextIdx: [1, 2, 3, -1], head: 0, k: 1 }, expected: [1, 2, 3, 4], isHidden: true },
      { input: { values: [1, 2, 3, 4], nextIdx: [1, 2, 3, -1], head: 0, k: 4 }, expected: [4, 3, 2, 1], isHidden: true },
      { input: { values: [5, 6, 7, 8], nextIdx: [-1, 0, 1, 2], head: 3, k: 2 }, expected: [7, 8, 5, 6], isHidden: true },
      { input: { values: Array.from({ length: 5000 }, (_, i) => i + 1), nextIdx: Array.from({ length: 5000 }, (_, i) => (i === 4999 ? -1 : i + 1)), head: 0, k: 5 }, expected: Array.from({ length: 5000 }, (_, i) => Math.floor(i / 5) * 5 + (5 - (i % 5))), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def reverseSubchains(self, values: List[int], nextIdx: List[int], head: int, k: int) -> List[int]:
        seq = []
        cur = head
        while cur != -1:
            seq.append(values[cur])
            cur = nextIdx[cur]
        for i in range(0, len(seq), k):
            if i + k <= len(seq):
                seq[i:i+k] = seq[i:i+k][::-1]
        return seq`,
    bruteForcePy: `class Solution:
    def reverseSubchains(self, values: List[int], nextIdx: List[int], head: int, k: int) -> List[int]:
        nodes = []
        cur = head
        while cur != -1:
            nodes.append(values[cur])
            cur = nextIdx[cur]
        out = []
        i = 0
        while i + k <= len(nodes):
            for j in range(i + k - 1, i - 1, -1):
                out.append(nodes[j])
            i += k
        out.extend(nodes[i:])
        return out`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      const order = rng.shuffle(Array.from({ length: n }, (_, i) => i));
      const nextIdx = new Array(n).fill(-1);
      for (let i = 0; i < n - 1; i++) nextIdx[order[i]] = order[i + 1];
      return {
        values: rng.intArray(n, 1, 50),
        nextIdx,
        head: order[0],
        k: rng.int(1, n),
      };
    },
  },
  {
    title: 'Linked Tail Prune',
    slug: 'linked-tail-prune',
    difficulty: 'medium',
    points: 2,
    topics: ['linked-list', 'two-pointers'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'removeNthFromEndSim',
    params: [
      { name: 'values', type: 'int[]' },
      { name: 'nextIdx', type: 'int[]' },
      { name: 'head', type: 'int' },
      { name: 'nFromEnd', type: 'int' },
    ],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given an acyclic singly linked list encoded by `values`, `nextIdx`, and starting index `head`, remove the `nFromEnd`-th node from the end of the list and return the remaining node values in traversal order.',
    constraints: ['1 <= values.length <= 10^4', '1 <= nFromEnd <= list length'],
    examples: [
      { input: 'values = [1, 2, 3, 4, 5], nextIdx = [1, 2, 3, 4, -1], head = 0, nFromEnd = 2', output: '[1, 2, 3, 5]', explanation: 'Removing 2nd from end (4) leaves [1, 2, 3, 5].' },
      { input: 'values = [7], nextIdx = [-1], head = 0, nFromEnd = 1', output: '[]', explanation: 'Removing the sole node leaves empty list.' },
    ],
    testCases: [
      { input: { values: [1, 2, 3, 4, 5], nextIdx: [1, 2, 3, 4, -1], head: 0, nFromEnd: 2 }, expected: [1, 2, 3, 5], isHidden: false },
      { input: { values: [7], nextIdx: [-1], head: 0, nFromEnd: 1 }, expected: [], isHidden: false },
      { input: { values: [1, 2], nextIdx: [1, -1], head: 0, nFromEnd: 2 }, expected: [2], isHidden: false },
      { input: { values: [1, 2], nextIdx: [1, -1], head: 0, nFromEnd: 1 }, expected: [1], isHidden: true },
      { input: { values: [10, 20, 30], nextIdx: [2, -1, 1], head: 0, nFromEnd: 3 }, expected: [30, 20], isHidden: true },
      { input: { values: [5, 10, 15, 20], nextIdx: [1, 2, 3, -1], head: 0, nFromEnd: 1 }, expected: [5, 10, 15], isHidden: true },
      { input: { values: [9, 8, 7], nextIdx: [-1, 0, 1], head: 2, nFromEnd: 2 }, expected: [7, 9], isHidden: true },
      { input: { values: Array.from({ length: 5000 }, (_, i) => i), nextIdx: Array.from({ length: 5000 }, (_, i) => (i === 4999 ? -1 : i + 1)), head: 0, nFromEnd: 1 }, expected: Array.from({ length: 4999 }, (_, i) => i), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def removeNthFromEndSim(self, values: List[int], nextIdx: List[int], head: int, nFromEnd: int) -> List[int]:
        fast = slow = head
        for _ in range(nFromEnd):
            fast = nextIdx[fast]
        if fast == -1:
            target = head
        else:
            while nextIdx[fast] != -1:
                fast = nextIdx[fast]
                slow = nextIdx[slow]
            target = nextIdx[slow]
        res = []
        cur = head
        while cur != -1:
            if cur != target:
                res.append(values[cur])
            cur = nextIdx[cur]
        return res`,
    bruteForcePy: `class Solution:
    def removeNthFromEndSim(self, values: List[int], nextIdx: List[int], head: int, nFromEnd: int) -> List[int]:
        seq = []
        cur = head
        while cur != -1:
            seq.append(values[cur])
            cur = nextIdx[cur]
        idx = len(seq) - nFromEnd
        return seq[:idx] + seq[idx + 1:]`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      const order = rng.shuffle(Array.from({ length: n }, (_, i) => i));
      const nextIdx = new Array(n).fill(-1);
      for (let i = 0; i < n - 1; i++) nextIdx[order[i]] = order[i + 1];
      return {
        values: rng.intArray(n, 1, 50),
        nextIdx,
        head: order[0],
        nFromEnd: rng.int(1, n),
      };
    },
  },
  {
    title: 'Queue Task Cooldown',
    slug: 'queue-task-cooldown',
    difficulty: 'medium',
    points: 2,
    topics: ['queues', 'heaps', 'greedy'],
    timeControls: ['rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'minSchedulerIntervals',
    params: [
      { name: 'tasks', type: 'char[]' },
      { name: 'cooldown', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A CPU receives uppercase task labels `tasks`. Each interval executes one task or remains idle. Identical tasks must be separated by at least `cooldown` intervals. Return the minimum total intervals required to finish all tasks.',
    constraints: ['1 <= tasks.length <= 10^4', '0 <= cooldown <= 100', 'Uppercase English letters'],
    examples: [
      { input: 'tasks = ["A","A","A","B","B","B"], cooldown = 2', output: '8', explanation: 'A -> B -> idle -> A -> B -> idle -> A -> B takes 8 intervals.' },
      { input: 'tasks = ["A","A","A","B","B","B"], cooldown = 0', output: '6', explanation: 'No cooldown required.' },
    ],
    testCases: [
      { input: { tasks: ['A', 'A', 'A', 'B', 'B', 'B'], cooldown: 2 }, expected: 8, isHidden: false },
      { input: { tasks: ['A', 'A', 'A', 'B', 'B', 'B'], cooldown: 0 }, expected: 6, isHidden: false },
      { input: { tasks: ['A'], cooldown: 5 }, expected: 1, isHidden: false },
      { input: { tasks: ['A', 'A', 'A', 'A', 'B', 'C', 'D', 'E', 'F', 'G'], cooldown: 2 }, expected: 10, isHidden: true },
      { input: { tasks: ['A', 'A', 'B', 'B'], cooldown: 3 }, expected: 6, isHidden: true },
      { input: { tasks: ['A', 'B', 'C', 'D'], cooldown: 10 }, expected: 4, isHidden: true },
      { input: { tasks: ['Z', 'Z', 'Z'], cooldown: 1 }, expected: 5, isHidden: true },
      { input: { tasks: new Array(10000).fill('A'), cooldown: 2 }, expected: 29998, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minSchedulerIntervals(self, tasks: List[str], cooldown: int) -> int:
        counts = list(collections.Counter(tasks).values())
        max_f = max(counts)
        max_cnt = counts.count(max_f)
        return max(len(tasks), (max_f - 1) * (cooldown + 1) + max_cnt)`,
    bruteForcePy: `class Solution:
    def minSchedulerIntervals(self, tasks: List[str], cooldown: int) -> int:
        counts = collections.Counter(tasks)
        hq = [-c for c in counts.values()]
        heapq.heapify(hq)
        q = collections.deque()
        t = 0
        while hq or q:
            t += 1
            if hq:
                cnt = 1 + heapq.heappop(hq)
                if cnt < 0:
                    q.append((cnt, t + cooldown))
            if q and q[0][1] == t:
                heapq.heappush(hq, q.popleft()[0])
        return t`,
    fuzz: (rng) => ({
      tasks: rng.str(rng.int(1, 20), 'ABCDE').split(''),
      cooldown: rng.int(0, 5),
    }),
  },
  {
    title: 'Decode Nested Frame',
    slug: 'decode-nested-frame',
    difficulty: 'medium',
    points: 2,
    topics: ['stacks', 'strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(output length)',
    functionName: 'decodeNestedFrame',
    params: [{ name: 'encoded', type: 'string' }],
    returnType: 'string',
    compareMode: 'exact',
    description:
      'Compressed telemetry strings follow the rule `k[payload]`, where `payload` inside brackets is repeated `k` (`k >= 1`) times and brackets may be nested. Return the fully expanded string.',
    constraints: ['1 <= encoded.length <= 1000', 'Valid nested brackets; output length <= 10^5'],
    examples: [
      { input: 'encoded = "3[a]2[bc]"', output: '"aaabcbc"', explanation: 'a repeated 3 times plus bc repeated 2 times.' },
      { input: 'encoded = "3[a2[c]]"', output: '"accaccacc"', explanation: 'Inner 2[c] expands to cc, then acc repeats 3 times.' },
    ],
    testCases: [
      { input: { encoded: '3[a]2[bc]' }, expected: 'aaabcbc', isHidden: false },
      { input: { encoded: '3[a2[c]]' }, expected: 'accaccacc', isHidden: false },
      { input: { encoded: '2[abc]3[cd]ef' }, expected: 'abcabccdcdcdef', isHidden: false },
      { input: { encoded: 'plain' }, expected: 'plain', isHidden: true },
      { input: { encoded: '10[x]' }, expected: 'xxxxxxxxxx', isHidden: true },
      { input: { encoded: '2[2[y]z]' }, expected: 'yyzyyz', isHidden: true },
      { input: { encoded: '1[a1[b1[c]]]' }, expected: 'abc', isHidden: true },
      { input: { encoded: '1000[grid]' }, expected: 'grid'.repeat(1000), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def decodeNestedFrame(self, encoded: str) -> str:
        st = []
        cur = ""
        num = 0
        for ch in encoded:
            if ch.isdigit():
                num = num * 10 + int(ch)
            elif ch == "[":
                st.append((cur, num))
                cur = ""
                num = 0
            elif ch == "]":
                prev, k = st.pop()
                cur = prev + cur * k
            else:
                cur += ch
        return cur`,
    bruteForcePy: `class Solution:
    def decodeNestedFrame(self, encoded: str) -> str:
        def parse(idx):
            out = []
            num = 0
            while idx < len(encoded):
                ch = encoded[idx]
                if ch.isdigit():
                    num = num * 10 + int(ch)
                elif ch == "[":
                    sub, idx = parse(idx + 1)
                    out.append(sub * num)
                    num = 0
                elif ch == "]":
                    return "".join(out), idx
                else:
                    out.append(ch)
                idx += 1
            return "".join(out), idx
        return parse(0)[0]`,
    fuzz: (rng) => {
      const a = rng.str(rng.int(1, 3), 'ab');
      const b = rng.str(rng.int(1, 3), 'cd');
      return { encoded: `${rng.int(1, 4)}[${a}${rng.int(1, 3)}[${b}]]` };
    },
  },
];
