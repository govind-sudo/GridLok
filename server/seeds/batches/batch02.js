export default [
  {
    title: 'Bracket Frame Audit',
    slug: 'bracket-frame-audit',
    difficulty: 'easy',
    points: 1,
    topics: ['stacks', 'strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'isValidFrame',
    params: [{ name: 'frame', type: 'string' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Packet headers in GridLok use delimiter pairs `()`, `[]`, and `{}`. Given a string `frame` consisting solely of those six characters, return `true` if every opened delimiter is closed in the proper nested order, otherwise `false`.',
    constraints: ['1 <= frame.length <= 10^5', 'Characters in ()[]{}'],
    examples: [
      { input: 'frame = "({[]})"', output: 'true', explanation: 'Each opener matches its corresponding closer in LIFO order.' },
      { input: 'frame = "([)]"', output: 'false', explanation: 'Square bracket closes before inner parenthesis.' },
    ],
    testCases: [
      { input: { frame: '({[]})' }, expected: true, isHidden: false },
      { input: { frame: '([)]' }, expected: false, isHidden: false },
      { input: { frame: '()[]{}' }, expected: true, isHidden: false },
      { input: { frame: '(' }, expected: false, isHidden: true },
      { input: { frame: ']' }, expected: false, isHidden: true },
      { input: { frame: '{[()()]}' }, expected: true, isHidden: true },
      { input: { frame: '((()))[' }, expected: false, isHidden: true },
      { input: { frame: '('.repeat(10000) + ')'.repeat(10000) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def isValidFrame(self, frame: str) -> bool:
        pair = {')': '(', ']': '[', '}': '{'}
        st = []
        for ch in frame:
            if ch in pair:
                if not st or st[-1] != pair[ch]:
                    return False
                st.pop()
            else:
                st.append(ch)
        return len(st) == 0`,
    bruteForcePy: `class Solution:
    def isValidFrame(self, frame: str) -> bool:
        s = frame
        while True:
            nxt = s.replace("()", "").replace("[]", "").replace("{}", "")
            if nxt == s:
                break
            s = nxt
        return len(s) == 0`,
    fuzz: (rng) => {
      if (rng.bool(0.5)) {
        let s = '';
        const pairs = ['()', '[]', '{}'];
        const n = rng.int(1, 8);
        for (let i = 0; i < n; i++) {
          const p = rng.pick(pairs);
          const idx = rng.int(0, s.length);
          s = s.slice(0, idx) + p + s.slice(idx);
        }
        return { frame: s };
      }
      return { frame: rng.str(rng.int(1, 16), '()[]{}') };
    },
  },
  {
    title: 'Ping Cooldown Queue',
    slug: 'ping-cooldown-queue',
    difficulty: 'easy',
    points: 1,
    topics: ['queues', 'sliding-window'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'countRecentPings',
    params: [{ name: 'timestamps', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'A heartbeat monitor receives pings at strictly increasing millisecond timestamps `timestamps`. For each ping at `t`, return how many pings (including `t` itself) arrived within the inclusive window `[t - 3000, t]`.',
    constraints: ['1 <= timestamps.length <= 10^4', '1 <= timestamps[i] <= 10^9', 'Strictly increasing'],
    examples: [
      { input: 'timestamps = [1, 100, 3001, 3002]', output: '[1, 2, 3, 3]', explanation: 'At 3002, ping at 1 falls outside [2, 3002], leaving [100, 3001, 3002].' },
      { input: 'timestamps = [10, 5000]', output: '[1, 1]', explanation: 'Pings are more than 3000ms apart.' },
    ],
    testCases: [
      { input: { timestamps: [1, 100, 3001, 3002] }, expected: [1, 2, 3, 3], isHidden: false },
      { input: { timestamps: [10, 5000] }, expected: [1, 1], isHidden: false },
      { input: { timestamps: [100] }, expected: [1], isHidden: false },
      { input: { timestamps: [1, 2, 3, 4, 5] }, expected: [1, 2, 3, 4, 5], isHidden: true },
      { input: { timestamps: [1, 3001, 6001, 9001] }, expected: [1, 2, 2, 2], isHidden: true },
      { input: { timestamps: [1000, 2000, 3000, 4000, 4001] }, expected: [1, 2, 3, 4, 4], isHidden: true },
      { input: { timestamps: [500, 3500, 3501] }, expected: [1, 2, 2], isHidden: true },
      { input: { timestamps: Array.from({ length: 10000 }, (_, i) => (i + 1) * 1000) }, expected: Array.from({ length: 10000 }, (_, i) => Math.min(4, i + 1)), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countRecentPings(self, timestamps: List[int]) -> List[int]:
        q = collections.deque()
        out = []
        for t in timestamps:
            q.append(t)
            while q[0] < t - 3000:
                q.popleft()
            out.append(len(q))
        return out`,
    bruteForcePy: `class Solution:
    def countRecentPings(self, timestamps: List[int]) -> List[int]:
        out = []
        for i, t in enumerate(timestamps):
            cnt = 0
            for j in range(i + 1):
                if timestamps[j] >= t - 3000:
                    cnt += 1
            out.append(cnt)
        return out`,
    fuzz: (rng) => {
      const n = rng.int(1, 25);
      const arr = [];
      let cur = rng.int(1, 100);
      for (let i = 0; i < n; i++) {
        arr.push(cur);
        cur += rng.int(1, 1500);
      }
      return { timestamps: arr };
    },
  },
  {
    title: 'Relay Chain Middle',
    slug: 'relay-chain-middle',
    difficulty: 'easy',
    points: 1,
    topics: ['linked-list', 'two-pointers'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'middleRelayValue',
    params: [
      { name: 'values', type: 'int[]' },
      { name: 'nextIdx', type: 'int[]' },
      { name: 'head', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A singly linked relay chain is represented by arrays `values` and `nextIdx`, starting at index `head` (`-1` marks the end). Traverse the acyclic chain and return the value of the middle node (if the chain has even length, return the second of the two middle nodes).',
    constraints: ['1 <= values.length <= 10^4', 'Chain is acyclic and valid'],
    examples: [
      { input: 'values = [10, 20, 30, 40, 50], nextIdx = [1, 2, 3, 4, -1], head = 0', output: '30', explanation: 'Chain is 10->20->30->40->50; middle is 30.' },
      { input: 'values = [4, 8, 12, 16], nextIdx = [1, 2, 3, -1], head = 0', output: '12', explanation: 'Even length 4 -> second middle node has value 12.' },
    ],
    testCases: [
      { input: { values: [10, 20, 30, 40, 50], nextIdx: [1, 2, 3, 4, -1], head: 0 }, expected: 30, isHidden: false },
      { input: { values: [4, 8, 12, 16], nextIdx: [1, 2, 3, -1], head: 0 }, expected: 12, isHidden: false },
      { input: { values: [99], nextIdx: [-1], head: 0 }, expected: 99, isHidden: false },
      { input: { values: [5, 10], nextIdx: [-1, 0], head: 1 }, expected: 5, isHidden: true },
      { input: { values: [1, 2, 3], nextIdx: [2, -1, 1], head: 0 }, expected: 3, isHidden: true },
      { input: { values: [7, 14, 21, 28, 35, 42], nextIdx: [5, 4, 3, 1, -1, 2], head: 0 }, expected: 28, isHidden: true },
      { input: { values: [11, 22, 33, 44], nextIdx: [-1, 0, 1, 2], head: 3 }, expected: 22, isHidden: true },
      { input: { values: Array.from({ length: 5000 }, (_, i) => i + 1), nextIdx: Array.from({ length: 5000 }, (_, i) => (i === 4999 ? -1 : i + 1)), head: 0 }, expected: 2501, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def middleRelayValue(self, values: List[int], nextIdx: List[int], head: int) -> int:
        slow = fast = head
        while fast != -1 and nextIdx[fast] != -1:
            slow = nextIdx[slow]
            fast = nextIdx[nextIdx[fast]]
        return values[slow]`,
    bruteForcePy: `class Solution:
    def middleRelayValue(self, values: List[int], nextIdx: List[int], head: int) -> int:
        seq = []
        cur = head
        while cur != -1:
            seq.append(values[cur])
            cur = nextIdx[cur]
        return seq[len(seq) // 2]`,
    fuzz: (rng) => {
      const n = rng.int(1, 20);
      const order = rng.shuffle(Array.from({ length: n }, (_, i) => i));
      const nextIdx = new Array(n).fill(-1);
      for (let i = 0; i < n - 1; i++) nextIdx[order[i]] = order[i + 1];
      return { values: rng.intArray(n, 1, 100), nextIdx, head: order[0] };
    },
  },
  {
    title: 'Threshold Gate Search',
    slug: 'threshold-gate-search',
    difficulty: 'easy',
    points: 1,
    topics: ['binary-search', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(log n)',
    functionName: 'firstThresholdIndex',
    params: [
      { name: 'voltages', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given a non-decreasing array of calibrated `voltages` and an integer `target`, return the smallest 0-based index `i` such that `voltages[i] >= target`. If every voltage is strictly less than `target`, return `-1`.',
    constraints: ['1 <= voltages.length <= 10^5', '-10^9 <= voltages[i], target <= 10^9'],
    examples: [
      { input: 'voltages = [10, 20, 20, 35, 50], target = 20', output: '1', explanation: 'First element >= 20 is at index 1.' },
      { input: 'voltages = [1, 3, 5], target = 9', output: '-1', explanation: 'No element is >= 9.' },
    ],
    testCases: [
      { input: { voltages: [10, 20, 20, 35, 50], target: 20 }, expected: 1, isHidden: false },
      { input: { voltages: [1, 3, 5], target: 9 }, expected: -1, isHidden: false },
      { input: { voltages: [5, 10, 15], target: 1 }, expected: 0, isHidden: false },
      { input: { voltages: [7], target: 7 }, expected: 0, isHidden: true },
      { input: { voltages: [7], target: 8 }, expected: -1, isHidden: true },
      { input: { voltages: [2, 2, 2, 2], target: 2 }, expected: 0, isHidden: true },
      { input: { voltages: [-10, -5, 0, 5, 10], target: -3 }, expected: 2, isHidden: true },
      { input: { voltages: Array.from({ length: 20000 }, (_, i) => i * 2), target: 35001 }, expected: 17501, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def firstThresholdIndex(self, voltages: List[int], target: int) -> int:
        l, r = 0, len(voltages) - 1
        ans = -1
        while l <= r:
            m = (l + r) // 2
            if voltages[m] >= target:
                ans = m
                r = m - 1
            else:
                l = m + 1
        return ans`,
    bruteForcePy: `class Solution:
    def firstThresholdIndex(self, voltages: List[int], target: int) -> int:
        for i, v in enumerate(voltages):
            if v >= target:
                return i
        return -1`,
    fuzz: (rng) => {
      const arr = rng.intArray(rng.int(1, 25), -20, 20).sort((a, b) => a - b);
      return { voltages: arr, target: rng.int(-25, 25) };
    },
  },
  {
    title: 'Single Parity Beacon',
    slug: 'single-parity-beacon',
    difficulty: 'easy',
    points: 1,
    topics: ['bit-manipulation', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'loneBeaconId',
    params: [{ name: 'beacons', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Every active beacon ID in `beacons` transmits in a matched pair except for one rogue beacon ID that appears only once. Return that lone beacon ID.',
    constraints: ['1 <= beacons.length <= 10^5', 'beacons.length is odd', '-10^9 <= beacons[i] <= 10^9'],
    examples: [
      { input: 'beacons = [4, 1, 2, 1, 2]', output: '4', explanation: '1 and 2 appear twice; 4 appears once.' },
      { input: 'beacons = [9]', output: '9', explanation: 'Only 9 is present.' },
    ],
    testCases: [
      { input: { beacons: [4, 1, 2, 1, 2] }, expected: 4, isHidden: false },
      { input: { beacons: [9] }, expected: 9, isHidden: false },
      { input: { beacons: [-5, 3, -5] }, expected: 3, isHidden: false },
      { input: { beacons: [0, 7, 0] }, expected: 7, isHidden: true },
      { input: { beacons: [10, 20, 10, 30, 20] }, expected: 30, isHidden: true },
      { input: { beacons: [-1, -2, -3, -2, -1] }, expected: -3, isHidden: true },
      { input: { beacons: [100, 100, 0] }, expected: 0, isHidden: true },
      { input: { beacons: [...Array.from({ length: 10000 }, (_, i) => i + 1), ...Array.from({ length: 10000 }, (_, i) => i + 1), 999999] }, expected: 999999, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def loneBeaconId(self, beacons: List[int]) -> int:
        x = 0
        for b in beacons:
            x ^= b
        return x`,
    bruteForcePy: `class Solution:
    def loneBeaconId(self, beacons: List[int]) -> int:
        c = collections.Counter(beacons)
        for k, v in c.items():
            if v == 1:
                return k
        return 0`,
    fuzz: (rng) => {
      const k = rng.int(0, 10);
      const vals = [];
      for (let i = 0; i < k; i++) {
        const v = rng.int(-50, 50);
        vals.push(v, v);
      }
      vals.push(rng.int(100, 200));
      return { beacons: rng.shuffle(vals) };
    },
  },
  {
    title: 'Active Core Popcount',
    slug: 'active-core-popcount',
    difficulty: 'easy',
    points: 1,
    topics: ['bit-manipulation', 'math'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(log n)',
    functionName: 'countActiveCores',
    params: [{ name: 'mask', type: 'int' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A server cluster encodes online CPU cores as `1` bits in a non-negative 32-bit integer `mask`. Return the total number of online cores.',
    constraints: ['0 <= mask <= 2^30'],
    examples: [
      { input: 'mask = 11', output: '3', explanation: '11 in binary is 1011, which has three 1 bits.' },
      { input: 'mask = 0', output: '0', explanation: 'No cores are active.' },
    ],
    testCases: [
      { input: { mask: 11 }, expected: 3, isHidden: false },
      { input: { mask: 0 }, expected: 0, isHidden: false },
      { input: { mask: 16 }, expected: 1, isHidden: false },
      { input: { mask: 1 }, expected: 1, isHidden: true },
      { input: { mask: 255 }, expected: 8, isHidden: true },
      { input: { mask: 1023 }, expected: 10, isHidden: true },
      { input: { mask: 2147483647 }, expected: 31, isHidden: true },
      { input: { mask: 1073741824 }, expected: 1, isHidden: true },
    ],
    referencePy: `class Solution:
    def countActiveCores(self, mask: int) -> int:
        cnt = 0
        while mask > 0:
            mask &= mask - 1
            cnt += 1
        return cnt`,
    bruteForcePy: `class Solution:
    def countActiveCores(self, mask: int) -> int:
        return bin(mask).count("1")`,
    fuzz: (rng) => ({ mask: rng.int(0, 100000000) }),
  },
  {
    title: 'Burst Window Cap',
    slug: 'burst-window-cap',
    difficulty: 'easy',
    points: 1,
    topics: ['sliding-window', 'arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'maxFixedBurst',
    params: [
      { name: 'packets', type: 'int[]' },
      { name: 'k', type: 'int' },
    ],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of packet counts `packets` and a window size `k`, return the maximum sum of any `k` consecutive elements.',
    constraints: ['1 <= k <= packets.length <= 10^5', '-10^4 <= packets[i] <= 10^4'],
    examples: [
      { input: 'packets = [2, 1, 5, 1, 3, 2], k = 3', output: '9', explanation: 'Subarray [5, 1, 3] has maximum sum 9.' },
      { input: 'packets = [-4, -1, -7], k = 2', output: '-5', explanation: 'Window [-4, -1] sums to -5.' },
    ],
    testCases: [
      { input: { packets: [2, 1, 5, 1, 3, 2], k: 3 }, expected: 9, isHidden: false },
      { input: { packets: [-4, -1, -7], k: 2 }, expected: -5, isHidden: false },
      { input: { packets: [10], k: 1 }, expected: 10, isHidden: false },
      { input: { packets: [1, 2, 3, 4], k: 4 }, expected: 10, isHidden: true },
      { input: { packets: [5, -2, 8, -1, 6], k: 2 }, expected: 7, isHidden: true },
      { input: { packets: [0, 0, 0, 0], k: 2 }, expected: 0, isHidden: true },
      { input: { packets: [-10, 20, -10, 30], k: 3 }, expected: 40, isHidden: true },
      { input: { packets: Array.from({ length: 20000 }, (_, i) => (i >= 15000 && i < 15100 ? 100 : 1)), k: 100 }, expected: 10000, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxFixedBurst(self, packets: List[int], k: int) -> int:
        cur = sum(packets[:k])
        best = cur
        for i in range(k, len(packets)):
            cur += packets[i] - packets[i - k]
            if cur > best:
                best = cur
        return best`,
    bruteForcePy: `class Solution:
    def maxFixedBurst(self, packets: List[int], k: int) -> int:
        return max(sum(packets[i:i+k]) for i in range(len(packets) - k + 1))`,
    fuzz: (rng) => {
      const n = rng.int(1, 25);
      return { packets: rng.intArray(n, -20, 20), k: rng.int(1, n) };
    },
  },
  {
    title: 'Anagram Signature Check',
    slug: 'anagram-signature-check',
    difficulty: 'easy',
    points: 1,
    topics: ['hash-maps', 'strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'isAnagramSignature',
    params: [
      { name: 'a', type: 'string' },
      { name: 'b', type: 'string' },
    ],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'Two packet signatures `a` and `b` are equivalent if `b` can be formed by permuting the characters of `a`. Return `true` if they are anagrams, otherwise `false`.',
    constraints: ['1 <= a.length, b.length <= 10^5', 'Lowercase English letters'],
    examples: [
      { input: 'a = "telemetry", b = "metrytele"', output: 'true', explanation: 'Exact same letter counts.' },
      { input: 'a = "node", b = "donee"', output: 'false', explanation: 'Different lengths.' },
    ],
    testCases: [
      { input: { a: 'telemetry', b: 'metrytele' }, expected: true, isHidden: false },
      { input: { a: 'node', b: 'donee' }, expected: false, isHidden: false },
      { input: { a: 'rat', b: 'car' }, expected: false, isHidden: false },
      { input: { a: 'a', b: 'a' }, expected: true, isHidden: true },
      { input: { a: 'ab', b: 'ba' }, expected: true, isHidden: true },
      { input: { a: 'aaab', b: 'abbb' }, expected: false, isHidden: true },
      { input: { a: 'gridlok', b: 'lokgrid' }, expected: true, isHidden: true },
      { input: { a: 'ab'.repeat(10000), b: 'ba'.repeat(10000) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def isAnagramSignature(self, a: str, b: str) -> bool:
        if len(a) != len(b):
            return False
        return collections.Counter(a) == collections.Counter(b)`,
    bruteForcePy: `class Solution:
    def isAnagramSignature(self, a: str, b: str) -> bool:
        return sorted(a) == sorted(b)`,
    fuzz: (rng) => {
      const a = rng.str(rng.int(1, 20), 'abcd');
      const b = rng.bool(0.5) ? rng.shuffle(a.split('')).join('') : rng.str(rng.int(1, 20), 'abcd');
      return { a, b };
    },
  },
  {
    title: 'Power Bus Alignment',
    slug: 'power-bus-alignment',
    difficulty: 'easy',
    points: 1,
    topics: ['math', 'bit-manipulation'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(1)',
    functionName: 'isPowerBusAligned',
    params: [{ name: 'capacity', type: 'int' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'A power bus capacity `capacity` is aligned if and only if it is a positive integer power of `2` (`1, 2, 4, 8, ...`). Return `true` if aligned, otherwise `false`.',
    constraints: ['-2^31 <= capacity <= 2^31 - 1'],
    examples: [
      { input: 'capacity = 64', output: 'true', explanation: '64 = 2^6.' },
      { input: 'capacity = 0', output: 'false', explanation: '0 is not a positive power of 2.' },
    ],
    testCases: [
      { input: { capacity: 64 }, expected: true, isHidden: false },
      { input: { capacity: 0 }, expected: false, isHidden: false },
      { input: { capacity: 1 }, expected: true, isHidden: false },
      { input: { capacity: -8 }, expected: false, isHidden: true },
      { input: { capacity: 3 }, expected: false, isHidden: true },
      { input: { capacity: 1024 }, expected: true, isHidden: true },
      { input: { capacity: 1025 }, expected: false, isHidden: true },
      { input: { capacity: 1073741824 }, expected: true, isHidden: true },
    ],
    referencePy: `class Solution:
    def isPowerBusAligned(self, capacity: int) -> bool:
        return capacity > 0 and (capacity & (capacity - 1)) == 0`,
    bruteForcePy: `class Solution:
    def isPowerBusAligned(self, capacity: int) -> bool:
        if capacity <= 0:
            return False
        while capacity % 2 == 0:
            capacity //= 2
        return capacity == 1`,
    fuzz: (rng) => ({ capacity: rng.bool(0.4) ? (1 << rng.int(0, 20)) : rng.int(-50, 200) }),
  },
  {
    title: 'Relay Step Climb',
    slug: 'relay-step-climb',
    difficulty: 'easy',
    points: 1,
    topics: ['dp', 'math'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'countRelayWays',
    params: [{ name: 'tiers', type: 'int' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A diagnostic packet must ascend `tiers` relay layers from layer `0` to layer `tiers`. At each move it may advance `1` or `2` layers. Return the number of distinct sequences of moves to reach `tiers`.',
    constraints: ['1 <= tiers <= 45'],
    examples: [
      { input: 'tiers = 3', output: '3', explanation: '1+1+1, 1+2, or 2+1.' },
      { input: 'tiers = 1', output: '1', explanation: 'Only a single 1-layer hop.' },
    ],
    testCases: [
      { input: { tiers: 3 }, expected: 3, isHidden: false },
      { input: { tiers: 1 }, expected: 1, isHidden: false },
      { input: { tiers: 2 }, expected: 2, isHidden: false },
      { input: { tiers: 4 }, expected: 5, isHidden: true },
      { input: { tiers: 5 }, expected: 8, isHidden: true },
      { input: { tiers: 10 }, expected: 89, isHidden: true },
      { input: { tiers: 20 }, expected: 10946, isHidden: true },
      { input: { tiers: 45 }, expected: 1836311903, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countRelayWays(self, tiers: int) -> int:
        a, b = 1, 1
        for _ in range(tiers):
            a, b = b, a + b
        return a`,
    bruteForcePy: `class Solution:
    def countRelayWays(self, tiers: int) -> int:
        def dfs(k):
            if k <= 1:
                return 1
            return dfs(k - 1) + dfs(k - 2)
        return dfs(tiers)`,
    fuzz: (rng) => ({ tiers: rng.int(1, 16) }),
  },
];
