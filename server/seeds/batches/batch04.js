export default [
  {
    title: 'Monotonic Load Check',
    slug: 'monotonic-load-check',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'isMonotonicLoad',
    params: [{ name: 'loads', type: 'int[]' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'A server load trace `loads` is monotonic if it is either entirely non-decreasing (`loads[i] <= loads[i + 1]`) or entirely non-increasing (`loads[i] >= loads[i + 1]`). Return `true` if `loads` is monotonic, otherwise `false`.',
    constraints: ['1 <= loads.length <= 10^5', '-10^6 <= loads[i] <= 10^6'],
    examples: [
      { input: 'loads = [1, 2, 2, 5]', output: 'true', explanation: 'Non-decreasing sequence.' },
      { input: 'loads = [1, 3, 2]', output: 'false', explanation: 'Increases then decreases.' },
    ],
    testCases: [
      { input: { loads: [1, 2, 2, 5] }, expected: true, isHidden: false },
      { input: { loads: [1, 3, 2] }, expected: false, isHidden: false },
      { input: { loads: [6, 5, 4, 4] }, expected: true, isHidden: false },
      { input: { loads: [7] }, expected: true, isHidden: true },
      { input: { loads: [5, 5, 5] }, expected: true, isHidden: true },
      { input: { loads: [10, 1, 10] }, expected: false, isHidden: true },
      { input: { loads: [-5, -5, -1, 0] }, expected: true, isHidden: true },
      { input: { loads: Array.from({ length: 20000 }, (_, i) => i) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def isMonotonicLoad(self, loads: List[int]) -> bool:
        inc = dec = True
        for i in range(1, len(loads)):
            if loads[i] < loads[i - 1]:
                inc = False
            if loads[i] > loads[i - 1]:
                dec = False
        return inc or dec`,
    bruteForcePy: `class Solution:
    def isMonotonicLoad(self, loads: List[int]) -> bool:
        return loads == sorted(loads) or loads == sorted(loads, reverse=True)`,
    fuzz: (rng) => ({ loads: rng.intArray(rng.int(1, 20), -10, 10) }),
  },
  {
    title: 'Postfix Metric Eval',
    slug: 'postfix-metric-eval',
    difficulty: 'easy',
    points: 1,
    topics: ['stacks', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'evalPostfixMetrics',
    params: [{ name: 'tokens', type: 'string[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Telemetry formulas arrive in Reverse Polish Notation as `tokens`, containing integer strings and operators `"+"`, `"-"`, `"*"`, `"/"` (division truncates toward zero). Evaluate and return the final integer result.',
    constraints: ['1 <= tokens.length <= 10^4', 'Valid expression; no division by zero'],
    examples: [
      { input: 'tokens = ["2", "1", "+", "3", "*"]', output: '9', explanation: '((2 + 1) * 3) = 9.' },
      { input: 'tokens = ["4", "13", "5", "/", "+"]', output: '6', explanation: '(4 + (13 / 5)) = 4 + 2 = 6.' },
    ],
    testCases: [
      { input: { tokens: ['2', '1', '+', '3', '*'] }, expected: 9, isHidden: false },
      { input: { tokens: ['4', '13', '5', '/', '+'] }, expected: 6, isHidden: false },
      { input: { tokens: ['42'] }, expected: 42, isHidden: false },
      { input: { tokens: ['10', '6', '9', '3', '+', '-11', '*', '/', '*', '17', '+', '5', '+'] }, expected: 22, isHidden: true },
      { input: { tokens: ['5', '10', '-'] }, expected: -5, isHidden: true },
      { input: { tokens: ['-7', '2', '/'] }, expected: -3, isHidden: true },
      { input: { tokens: ['3', '-4', '*'] }, expected: -12, isHidden: true },
      { input: { tokens: ['1', ...Array.from({ length: 4000 }, () => ['1', '+']).flat()] }, expected: 4001, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def evalPostfixMetrics(self, tokens: List[str]) -> int:
        st = []
        for tok in tokens:
            if tok in ("+", "-", "*", "/"):
                b = st.pop()
                a = st.pop()
                if tok == "+": st.append(a + b)
                elif tok == "-": st.append(a - b)
                elif tok == "*": st.append(a * b)
                else: st.append(int(a / b))
            else:
                st.append(int(tok))
        return st[0]`,
    bruteForcePy: `class Solution:
    def evalPostfixMetrics(self, tokens: List[str]) -> int:
        arr = list(tokens)
        while len(arr) > 1:
            for i in range(len(arr)):
                if arr[i] in ("+", "-", "*", "/"):
                    a, b, op = int(arr[i - 2]), int(arr[i - 1]), arr[i]
                    val = a + b if op == "+" else a - b if op == "-" else a * b if op == "*" else int(a / b)
                    arr = arr[:i - 2] + [str(val)] + arr[i + 1:]
                    break
        return int(arr[0])`,
    fuzz: (rng) => {
      const count = rng.int(1, 8);
      const tokens = [String(rng.int(-10, 10))];
      for (let i = 0; i < count; i++) {
        let b = rng.int(-10, 10);
        const op = rng.pick(['+', '-', '*', '/']);
        if (op === '/' && b === 0) b = 2;
        tokens.push(String(b), op);
      }
      return { tokens };
    },
  },
  {
    title: 'First Unique Opcode',
    slug: 'first-unique-opcode',
    difficulty: 'easy',
    points: 1,
    topics: ['hash-maps', 'strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'firstUniqueOpcode',
    params: [{ name: 'opcodes', type: 'string' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given a string of lowercase single-character opcodes `opcodes`, return the 0-based index of the first opcode that appears only once in the entire string. If every opcode repeats, return `-1`.',
    constraints: ['1 <= opcodes.length <= 10^5', 'Lowercase English letters'],
    examples: [
      { input: 'opcodes = "gridlok"', output: '0', explanation: '"g" at index 0 occurs only once.' },
      { input: 'opcodes = "aabb"', output: '-1', explanation: 'Every character repeats.' },
    ],
    testCases: [
      { input: { opcodes: 'gridlok' }, expected: 0, isHidden: false },
      { input: { opcodes: 'aabb' }, expected: -1, isHidden: false },
      { input: { opcodes: 'lovegridlok' }, expected: 2, isHidden: false },
      { input: { opcodes: 'z' }, expected: 0, isHidden: true },
      { input: { opcodes: 'aabbc' }, expected: 4, isHidden: true },
      { input: { opcodes: 'ababab' }, expected: -1, isHidden: true },
      { input: { opcodes: 'xxyyzzw' }, expected: 6, isHidden: true },
      { input: { opcodes: 'a'.repeat(10000) + 'b'.repeat(9999) + 'c' }, expected: 19999, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def firstUniqueOpcode(self, opcodes: str) -> int:
        cnt = collections.Counter(opcodes)
        for i, ch in enumerate(opcodes):
            if cnt[ch] == 1:
                return i
        return -1`,
    bruteForcePy: `class Solution:
    def firstUniqueOpcode(self, opcodes: str) -> int:
        for i, ch in enumerate(opcodes):
            if opcodes.count(ch) == 1:
                return i
        return -1`,
    fuzz: (rng) => ({ opcodes: rng.str(rng.int(1, 30), 'abcdef') }),
  },
  {
    title: 'Looping Relay Detect',
    slug: 'looping-relay-detect',
    difficulty: 'easy',
    points: 1,
    topics: ['linked-list', 'two-pointers'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'hasRelayLoop',
    params: [{ name: 'nextIdx', type: 'int[]' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'A singly linked relay list starts at node `0`, where `nextIdx[i]` gives the next node index (`-1` means termination). Return `true` if traversing from node `0` enters a cycle, otherwise `false`.',
    constraints: ['1 <= nextIdx.length <= 10^4', '-1 <= nextIdx[i] < nextIdx.length'],
    examples: [
      { input: 'nextIdx = [1, 2, 0]', output: 'true', explanation: '0 -> 1 -> 2 -> 0 forms a cycle.' },
      { input: 'nextIdx = [1, 2, -1]', output: 'false', explanation: 'Terminates at node 2.' },
    ],
    testCases: [
      { input: { nextIdx: [1, 2, 0] }, expected: true, isHidden: false },
      { input: { nextIdx: [1, 2, -1] }, expected: false, isHidden: false },
      { input: { nextIdx: [-1] }, expected: false, isHidden: false },
      { input: { nextIdx: [0] }, expected: true, isHidden: true },
      { input: { nextIdx: [1, 2, 3, 1] }, expected: true, isHidden: true },
      { input: { nextIdx: [2, -1, 1] }, expected: false, isHidden: true },
      { input: { nextIdx: [1, 1] }, expected: true, isHidden: true },
      { input: { nextIdx: [...Array.from({ length: 9999 }, (_, i) => i + 1), 5000] }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def hasRelayLoop(self, nextIdx: List[int]) -> bool:
        slow = fast = 0
        while fast != -1 and nextIdx[fast] != -1:
            slow = nextIdx[slow]
            fast = nextIdx[nextIdx[fast]]
            if slow == fast:
                return True
        return False`,
    bruteForcePy: `class Solution:
    def hasRelayLoop(self, nextIdx: List[int]) -> bool:
        seen = set()
        cur = 0
        while cur != -1:
            if cur in seen:
                return True
            seen.add(cur)
            cur = nextIdx[cur]
        return False`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      return { nextIdx: Array.from({ length: n }, () => (rng.bool(0.15) ? -1 : rng.int(0, n - 1))) };
    },
  },
  {
    title: 'Bit Flip Distance',
    slug: 'bit-flip-distance',
    difficulty: 'easy',
    points: 1,
    topics: ['bit-manipulation'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(1)',
    functionName: 'bitFlipDistance',
    params: [
      { name: 'maskA', type: 'int' },
      { name: 'maskB', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Two non-negative integer node masks `maskA` and `maskB` represent core configurations. Return the number of bit positions at which their binary representations differ.',
    constraints: ['0 <= maskA, maskB <= 2^30'],
    examples: [
      { input: 'maskA = 1, maskB = 4', output: '2', explanation: '001 and 100 differ at 2 positions.' },
      { input: 'maskA = 7, maskB = 7', output: '0', explanation: 'Masks are identical.' },
    ],
    testCases: [
      { input: { maskA: 1, maskB: 4 }, expected: 2, isHidden: false },
      { input: { maskA: 7, maskB: 7 }, expected: 0, isHidden: false },
      { input: { maskA: 3, maskB: 1 }, expected: 1, isHidden: false },
      { input: { maskA: 0, maskB: 0 }, expected: 0, isHidden: true },
      { input: { maskA: 0, maskB: 15 }, expected: 4, isHidden: true },
      { input: { maskA: 1023, maskB: 0 }, expected: 10, isHidden: true },
      { input: { maskA: 2147483647, maskB: 0 }, expected: 31, isHidden: true },
      { input: { maskA: 1431655765, maskB: 715827882 }, expected: 31, isHidden: true },
    ],
    referencePy: `class Solution:
    def bitFlipDistance(self, maskA: int, maskB: int) -> int:
        x = maskA ^ maskB
        cnt = 0
        while x:
            x &= x - 1
            cnt += 1
        return cnt`,
    bruteForcePy: `class Solution:
    def bitFlipDistance(self, maskA: int, maskB: int) -> int:
        return bin(maskA ^ maskB).count("1")`,
    fuzz: (rng) => ({ maskA: rng.int(0, 100000000), maskB: rng.int(0, 100000000) }),
  },
  {
    title: 'Sorted Square Merge',
    slug: 'sorted-square-merge',
    difficulty: 'easy',
    points: 1,
    topics: ['two-pointers', 'sorting', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'sortedSquaredOffsets',
    params: [{ name: 'offsets', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given a non-decreasing integer array `offsets` (which may include negative values), return a new array containing the square of each element sorted in non-decreasing order.',
    constraints: ['1 <= offsets.length <= 10^4', '-10^4 <= offsets[i] <= 10^4'],
    examples: [
      { input: 'offsets = [-4, -1, 0, 3, 10]', output: '[0, 1, 9, 16, 100]', explanation: 'Squares sorted: 0, 1, 9, 16, 100.' },
      { input: 'offsets = [-7, -3, 2, 3, 11]', output: '[4, 9, 9, 49, 121]', explanation: 'Negative and positive squares interleaved.' },
    ],
    testCases: [
      { input: { offsets: [-4, -1, 0, 3, 10] }, expected: [0, 1, 9, 16, 100], isHidden: false },
      { input: { offsets: [-7, -3, 2, 3, 11] }, expected: [4, 9, 9, 49, 121], isHidden: false },
      { input: { offsets: [0] }, expected: [0], isHidden: false },
      { input: { offsets: [-5, -3, -1] }, expected: [1, 9, 25], isHidden: true },
      { input: { offsets: [1, 2, 3, 4] }, expected: [1, 4, 9, 16], isHidden: true },
      { input: { offsets: [-2, -2, 2, 2] }, expected: [4, 4, 4, 4], isHidden: true },
      { input: { offsets: [-10, 0, 10] }, expected: [0, 100, 100], isHidden: true },
      { input: { offsets: Array.from({ length: 10000 }, (_, i) => i - 5000) }, expected: Array.from({ length: 10000 }, (_, i) => (i - 5000) ** 2).sort((a, b) => a - b), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def sortedSquaredOffsets(self, offsets: List[int]) -> List[int]:
        n = len(offsets)
        res = [0] * n
        l, r, pos = 0, n - 1, n - 1
        while l <= r:
            if abs(offsets[l]) > abs(offsets[r]):
                res[pos] = offsets[l] * offsets[l]
                l += 1
            else:
                res[pos] = offsets[r] * offsets[r]
                r -= 1
            pos -= 1
        return res`,
    bruteForcePy: `class Solution:
    def sortedSquaredOffsets(self, offsets: List[int]) -> List[int]:
        return sorted(x * x for x in offsets)`,
    fuzz: (rng) => ({ offsets: rng.intArray(rng.int(1, 25), -20, 20).sort((a, b) => a - b) }),
  },
  {
    title: 'Integer Root Floor',
    slug: 'integer-root-floor',
    difficulty: 'easy',
    points: 1,
    topics: ['binary-search', 'math'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(log n)',
    functionName: 'gridDimFloor',
    params: [{ name: 'nodes', type: 'int' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'To arrange `nodes` servers into the largest possible square grid without exceeding `nodes`, return `floor(sqrt(nodes))` without using built-in floating-point square-root shortcuts.',
    constraints: ['0 <= nodes <= 2^31 - 1'],
    examples: [
      { input: 'nodes = 8', output: '2', explanation: '2^2 = 4 <= 8 < 9 = 3^2.' },
      { input: 'nodes = 16', output: '4', explanation: '4^2 = 16.' },
    ],
    testCases: [
      { input: { nodes: 8 }, expected: 2, isHidden: false },
      { input: { nodes: 16 }, expected: 4, isHidden: false },
      { input: { nodes: 0 }, expected: 0, isHidden: false },
      { input: { nodes: 1 }, expected: 1, isHidden: true },
      { input: { nodes: 2 }, expected: 1, isHidden: true },
      { input: { nodes: 99 }, expected: 9, isHidden: true },
      { input: { nodes: 100 }, expected: 10, isHidden: true },
      { input: { nodes: 2147395599 }, expected: 46339, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def gridDimFloor(self, nodes: int) -> int:
        l, r = 0, nodes
        ans = 0
        while l <= r:
            m = (l + r) // 2
            if m * m <= nodes:
                ans = m
                l = m + 1
            else:
                r = m - 1
        return ans`,
    bruteForcePy: `class Solution:
    def gridDimFloor(self, nodes: int) -> int:
        x = 0
        while (x + 1) * (x + 1) <= nodes:
            x += 1
        return x`,
    fuzz: (rng) => ({ nodes: rng.int(0, 50000) }),
  },
  {
    title: 'Tree Leaf Count',
    slug: 'tree-leaf-count',
    difficulty: 'easy',
    points: 1,
    topics: ['trees', 'recursion'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'countTerminalLeaves',
    params: [{ name: 'nodes', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array-encoded binary tree `nodes` (`-1` marks null, children of `i` are `2*i + 1` and `2*i + 2`), return the total number of terminal leaf nodes (non-null nodes that have no non-null children).',
    constraints: ['0 <= nodes.length <= 10^4'],
    examples: [
      { input: 'nodes = [1, 2, 3, 4, -1, -1, 5]', output: '2', explanation: 'Nodes 4 and 5 have no children.' },
      { input: 'nodes = [10]', output: '1', explanation: 'Root itself is a leaf.' },
    ],
    testCases: [
      { input: { nodes: [1, 2, 3, 4, -1, -1, 5] }, expected: 2, isHidden: false },
      { input: { nodes: [10] }, expected: 1, isHidden: false },
      { input: { nodes: [] }, expected: 0, isHidden: false },
      { input: { nodes: [-1] }, expected: 0, isHidden: true },
      { input: { nodes: [1, 2, 3] }, expected: 2, isHidden: true },
      { input: { nodes: [1, -1, 2, -1, -1, -1, 3] }, expected: 1, isHidden: true },
      { input: { nodes: [1, 2, 3, 4, 5, 6, 7] }, expected: 4, isHidden: true },
      { input: { nodes: new Array(4095).fill(1) }, expected: 2048, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countTerminalLeaves(self, nodes: List[int]) -> int:
        n = len(nodes)
        def is_valid(i):
            return i < n and nodes[i] != -1
        def dfs(i):
            if not is_valid(i):
                return 0
            if not is_valid(2 * i + 1) and not is_valid(2 * i + 2):
                return 1
            return dfs(2 * i + 1) + dfs(2 * i + 2)
        return dfs(0)`,
    bruteForcePy: `class Solution:
    def countTerminalLeaves(self, nodes: List[int]) -> int:
        n = len(nodes)
        if n == 0 or nodes[0] == -1:
            return 0
        q = collections.deque([0])
        leaves = 0
        while q:
            i = q.popleft()
            l, r = 2 * i + 1, 2 * i + 2
            has_l = l < n and nodes[l] != -1
            has_r = r < n and nodes[r] != -1
            if not has_l and not has_r:
                leaves += 1
            if has_l: q.append(l)
            if has_r: q.append(r)
        return leaves`,
    fuzz: (rng) => {
      const len = rng.int(0, 31);
      if (len === 0) return { nodes: [] };
      const arr = new Array(len).fill(-1);
      arr[0] = rng.bool(0.9) ? 1 : -1;
      for (let i = 1; i < len; i++) {
        const parent = Math.floor((i - 1) / 2);
        if (arr[parent] !== -1 && rng.bool(0.65)) arr[i] = rng.int(1, 20);
      }
      return { nodes: arr };
    },
  },
  {
    title: 'Strict Escalation Increments',
    slug: 'strict-escalation-increments',
    difficulty: 'easy',
    points: 1,
    topics: ['greedy', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'minEscalationIncrements',
    params: [{ name: 'priorities', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of integer job priorities `priorities`, in one operation you may increment any element by `1`. Return the minimum total operations needed to make `priorities` strictly increasing (`priorities[i] < priorities[i + 1]` for all `i`).',
    constraints: ['1 <= priorities.length <= 10^4', '1 <= priorities[i] <= 10^4'],
    examples: [
      { input: 'priorities = [1, 1, 1]', output: '3', explanation: 'Transform into [1, 2, 3] using 1 + 2 = 3 increments.' },
      { input: 'priorities = [1, 5, 2, 4, 1]', output: '14', explanation: 'Transform into [1, 5, 6, 7, 8] using 4 + 3 + 7 = 14 increments.' },
    ],
    testCases: [
      { input: { priorities: [1, 1, 1] }, expected: 3, isHidden: false },
      { input: { priorities: [1, 5, 2, 4, 1] }, expected: 14, isHidden: false },
      { input: { priorities: [8] }, expected: 0, isHidden: false },
      { input: { priorities: [1, 2, 3, 4] }, expected: 0, isHidden: true },
      { input: { priorities: [5, 5] }, expected: 1, isHidden: true },
      { input: { priorities: [10, 1] }, expected: 10, isHidden: true },
      { input: { priorities: [3, 2, 1] }, expected: 6, isHidden: true },
      { input: { priorities: new Array(5000).fill(1) }, expected: (5000 * 4999) / 2, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def minEscalationIncrements(self, priorities: List[int]) -> int:
        ops = 0
        prev = priorities[0]
        for x in priorities[1:]:
            if x <= prev:
                prev += 1
                ops += prev - x
            else:
                prev = x
        return ops`,
    bruteForcePy: `class Solution:
    def minEscalationIncrements(self, priorities: List[int]) -> int:
        arr = list(priorities)
        ops = 0
        for i in range(1, len(arr)):
            while arr[i] <= arr[i - 1]:
                arr[i] += 1
                ops += 1
        return ops`,
    fuzz: (rng) => ({ priorities: rng.intArray(rng.int(1, 25), 1, 30) }),
  },
  {
    title: 'Shared Node Intersection',
    slug: 'shared-node-intersection',
    difficulty: 'easy',
    points: 1,
    topics: ['hash-maps', 'sorting', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n + m)',
    functionName: 'sharedNodeIds',
    params: [
      { name: 'clusterA', type: 'int[]' },
      { name: 'clusterB', type: 'int[]' },
    ],
    returnType: 'int[]',
    compareMode: 'unordered',
    description:
      'Given two arrays of integer node IDs `clusterA` and `clusterB`, return an array of unique node IDs that appear in both clusters (in any order).',
    constraints: ['1 <= clusterA.length, clusterB.length <= 10^4', '0 <= id <= 10^6'],
    examples: [
      { input: 'clusterA = [1, 2, 2, 1], clusterB = [2, 2]', output: '[2]', explanation: '2 is the only ID in both clusters.' },
      { input: 'clusterA = [4, 9, 5], clusterB = [9, 4, 9, 8, 4]', output: '[4, 9]', explanation: 'Both 4 and 9 appear in both.' },
    ],
    testCases: [
      { input: { clusterA: [1, 2, 2, 1], clusterB: [2, 2] }, expected: [2], isHidden: false },
      { input: { clusterA: [4, 9, 5], clusterB: [9, 4, 9, 8, 4] }, expected: [4, 9], isHidden: false },
      { input: { clusterA: [1, 2], clusterB: [3, 4] }, expected: [], isHidden: false },
      { input: { clusterA: [0], clusterB: [0] }, expected: [0], isHidden: true },
      { input: { clusterA: [5, 5, 5], clusterB: [5] }, expected: [5], isHidden: true },
      { input: { clusterA: [1, 2, 3, 4], clusterB: [4, 3, 2, 1] }, expected: [1, 2, 3, 4], isHidden: true },
      { input: { clusterA: [10, 20], clusterB: [20, 30] }, expected: [20], isHidden: true },
      { input: { clusterA: Array.from({ length: 10000 }, (_, i) => i), clusterB: Array.from({ length: 10000 }, (_, i) => i + 9995) }, expected: [9995, 9996, 9997, 9998, 9999], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def sharedNodeIds(self, clusterA: List[int], clusterB: List[int]) -> List[int]:
        return list(set(clusterA) & set(clusterB))`,
    bruteForcePy: `class Solution:
    def sharedNodeIds(self, clusterA: List[int], clusterB: List[int]) -> List[int]:
        out = []
        for x in clusterA:
            if x in clusterB and x not in out:
                out.append(x)
        return out`,
    fuzz: (rng) => ({
      clusterA: rng.intArray(rng.int(1, 20), 0, 15),
      clusterB: rng.intArray(rng.int(1, 20), 0, 15),
    }),
  },
];
