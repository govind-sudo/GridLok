const largeGain = Array.from({ length: 20000 }, (_, i) => (i === 19999 ? 100000 : 1000 - (i % 500)));
const largePeakArr = Array.from({ length: 20000 }, (_, i) => (i % 2 === 1 ? 100 : 1));

export default [
  {
    title: 'Packet Gain Peak',
    slug: 'packet-gain-peak',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays', 'greedy'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'maxPacketGain',
    params: [{ name: 'readings', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'You are monitoring hourly network throughput readings on a GridLok relay node. Given an integer array `readings`, return the maximum positive gain `readings[j] - readings[i]` such that `0 <= i < j < readings.length`. If throughput never increases, return `0`.',
    constraints: ['1 <= readings.length <= 10^5', '-10^4 <= readings[i] <= 10^5'],
    examples: [
      { input: 'readings = [7, 1, 5, 3, 6, 4]', output: '5', explanation: 'Pick 1 at index 1 and 6 at index 4 for a gain of 6 - 1 = 5.' },
      { input: 'readings = [9, 7, 4, 3, 1]', output: '0', explanation: 'Readings strictly decrease, so maximum gain is 0.' },
    ],
    testCases: [
      { input: { readings: [7, 1, 5, 3, 6, 4] }, expected: 5, isHidden: false },
      { input: { readings: [9, 7, 4, 3, 1] }, expected: 0, isHidden: false },
      { input: { readings: [1, 10] }, expected: 9, isHidden: false },
      { input: { readings: [10] }, expected: 0, isHidden: true },
      { input: { readings: [2, 4, 1, 7, 5] }, expected: 6, isHidden: true },
      { input: { readings: [5, 5, 5, 5] }, expected: 0, isHidden: true },
      { input: { readings: [-3, -1, 4, -2, 5, 2] }, expected: 8, isHidden: true },
      { input: { readings: [-10, -20, -5, -1] }, expected: 19, isHidden: true },
      { input: { readings: largeGain }, expected: 99499, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def maxPacketGain(self, readings: List[int]) -> int:
        mn = readings[0]
        best = 0
        for x in readings[1:]:
            if x - mn > best:
                best = x - mn
            if x < mn:
                mn = x
        return best`,
    bruteForcePy: `class Solution:
    def maxPacketGain(self, readings: List[int]) -> int:
        best = 0
        n = len(readings)
        for i in range(n):
            for j in range(i + 1, n):
                best = max(best, readings[j] - readings[i])
        return best`,
    fuzz: (rng) => ({ readings: rng.intArray(rng.int(1, 30), -100, 100) }),
  },
  {
    title: 'Beacon Mirror Check',
    slug: 'beacon-mirror-check',
    difficulty: 'easy',
    points: 1,
    topics: ['strings', 'two-pointers'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'isBeaconMirror',
    params: [{ name: 's', type: 'string' }],
    returnType: 'bool',
    compareMode: 'exact',
    description:
      'A GridLok beacon frame is mirror-valid if, after removing all non-alphanumeric characters and converting letters to lowercase, the remaining sequence reads the same forward and backward. Return `true` if mirror-valid, otherwise `false`.',
    constraints: ['1 <= s.length <= 10^5', 'Printable ASCII characters'],
    examples: [
      { input: 's = "Grid:DirG"', output: 'true', explanation: 'Cleaned string is "griddirg", which is symmetric.' },
      { input: 's = "Lock#91"', output: 'false', explanation: 'Cleaned string is "lock91", which is not symmetric.' },
    ],
    testCases: [
      { input: { s: 'Grid:DirG' }, expected: true, isHidden: false },
      { input: { s: 'Lock#91' }, expected: false, isHidden: false },
      { input: { s: 'A' }, expected: true, isHidden: false },
      { input: { s: 'A1b2B1a' }, expected: true, isHidden: true },
      { input: { s: '...!!!...' }, expected: true, isHidden: true },
      { input: { s: '0P' }, expected: false, isHidden: true },
      { input: { s: 'No_x_in_Nixon' }, expected: true, isHidden: true },
      { input: { s: '123454321' }, expected: true, isHidden: true },
      { input: { s: 'a'.repeat(10000) + ':' + 'a'.repeat(10000) }, expected: true, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def isBeaconMirror(self, s: str) -> bool:
        l, r = 0, len(s) - 1
        while l < r:
            while l < r and not s[l].isalnum():
                l += 1
            while l < r and not s[r].isalnum():
                r -= 1
            if s[l].lower() != s[r].lower():
                return False
            l += 1
            r -= 1
        return True`,
    bruteForcePy: `class Solution:
    def isBeaconMirror(self, s: str) -> bool:
        c = "".join(ch.lower() for ch in s if ch.isalnum())
        return c == c[::-1]`,
    fuzz: (rng) => ({ s: rng.str(rng.int(1, 30), 'abAB01:_-! ') }),
  },
  {
    title: 'Relay Pair Key',
    slug: 'relay-pair-key',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays', 'hash-maps'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'findRelayPair',
    params: [
      { name: 'nums', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returnType: 'int[]',
    compareMode: 'unordered',
    description:
      'To unlock a relay channel, find two distinct 0-based indices `[i, j]` in `nums` whose values sum to `target`. Assume at most one valid pair of indices exists, or return indices in any order. If no such pair exists, return `[]`.',
    constraints: ['2 <= nums.length <= 10^5', '-10^9 <= nums[i], target <= 10^9'],
    examples: [
      { input: 'nums = [2, 7, 11, 15], target = 9', output: '[0, 1]', explanation: 'nums[0] + nums[1] = 2 + 7 = 9.' },
      { input: 'nums = [3, 2, 4], target = 10', output: '[]', explanation: 'No two indices sum to 10.' },
    ],
    testCases: [
      { input: { nums: [2, 7, 11, 15], target: 9 }, expected: [0, 1], isHidden: false },
      { input: { nums: [3, 2, 4], target: 10 }, expected: [], isHidden: false },
      { input: { nums: [3, 3], target: 6 }, expected: [0, 1], isHidden: false },
      { input: { nums: [3, 2, 4, 9], target: 6 }, expected: [1, 2], isHidden: true },
      { input: { nums: [-5, 5], target: 0 }, expected: [0, 1], isHidden: true },
      { input: { nums: [4, 1, 5, 9], target: 10 }, expected: [1, 3], isHidden: true },
      { input: { nums: [10, 20, 30, 40, 50], target: 100 }, expected: [], isHidden: true },
      { input: { nums: [-10, -20, -30, 5], target: -25 }, expected: [2, 3], isHidden: true },
      { input: { nums: Array.from({ length: 20000 }, (_, i) => i + 1), target: 39999 }, expected: [19998, 19999], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def findRelayPair(self, nums: List[int], target: int) -> List[int]:
        seen = {}
        for i, x in enumerate(nums):
            need = target - x
            if need in seen:
                return [seen[need], i]
            if x not in seen:
                seen[x] = i
        return []`,
    bruteForcePy: `class Solution:
    def findRelayPair(self, nums: List[int], target: int) -> List[int]:
        n = len(nums)
        for i in range(n):
            for j in range(i + 1, n):
                if nums[i] + nums[j] == target:
                    return [i, j]
        return []`,
    fuzz: (rng) => {
      const n = rng.int(2, 20);
      const base = [];
      const used = new Set();
      while (base.length < n) {
        const v = rng.int(-50, 50);
        if (!used.has(v)) {
          used.add(v);
          base.push(v);
        }
      }
      const hasPair = rng.bool(0.7);
      let target = 9999;
      if (hasPair) {
        const i = rng.int(0, n - 2);
        target = base[i] + base[i + 1];
      }
      // Ensure unique pair when testing unordered equality
      const counts = new Map();
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          const s = base[a] + base[b];
          counts.set(s, (counts.get(s) || 0) + 1);
        }
      }
      if ((counts.get(target) || 0) > 1) target = 9999;
      return { nums: base, target };
    },
  },
  {
    title: 'Signal Compression Run',
    slug: 'signal-compression-run',
    difficulty: 'easy',
    points: 1,
    topics: ['strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'compressSignal',
    params: [{ name: 's', type: 'string' }],
    returnType: 'string',
    compareMode: 'exact',
    description:
      'Compress a stream of lowercase telemetry characters `s` using run-length encoding: each consecutive group of identical characters is written as the character immediately followed by its count.',
    constraints: ['1 <= s.length <= 10^5', 's consists only of lowercase English letters'],
    examples: [
      { input: 's = "aaabbc"', output: '"a3b2c1"', explanation: 'Runs are aaa, bb, c.' },
      { input: 's = "z"', output: '"z1"', explanation: 'Single character z has count 1.' },
    ],
    testCases: [
      { input: { s: 'aaabbc' }, expected: 'a3b2c1', isHidden: false },
      { input: { s: 'z' }, expected: 'z1', isHidden: false },
      { input: { s: 'ab' }, expected: 'a1b1', isHidden: false },
      { input: { s: 'aabbaa' }, expected: 'a2b2a2', isHidden: true },
      { input: { s: 'abcdef' }, expected: 'a1b1c1d1e1f1', isHidden: true },
      { input: { s: 'xxxxxxxxxx' }, expected: 'x10', isHidden: true },
      { input: { s: 'mmmnnnoooppp' }, expected: 'm3n3o3p3', isHidden: true },
      { input: { s: 'a'.repeat(15000) + 'b'.repeat(5000) }, expected: 'a15000b5000', isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def compressSignal(self, s: str) -> str:
        out = []
        i = 0
        n = len(s)
        while i < n:
            j = i
            while j < n and s[j] == s[i]:
                j += 1
            out.append(s[i])
            out.append(str(j - i))
            i = j
        return "".join(out)`,
    bruteForcePy: `class Solution:
    def compressSignal(self, s: str) -> str:
        res = ""
        cur = s[0]
        cnt = 0
        for ch in s:
            if ch == cur:
                cnt += 1
            else:
                res += cur + str(cnt)
                cur = ch
                cnt = 1
        return res + cur + str(cnt)`,
    fuzz: (rng) => ({ s: rng.str(rng.int(1, 30), 'abcd') }),
  },
  {
    title: 'Zero-Drift Compactor',
    slug: 'zero-drift-compactor',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays', 'two-pointers'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'compactZeroes',
    params: [{ name: 'nums', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Given an integer array `nums` where `0` marks an idle slot, return a new array with all `0`s moved to the end while preserving the relative order of all non-zero elements.',
    constraints: ['1 <= nums.length <= 10^5', '-10^9 <= nums[i] <= 10^9'],
    examples: [
      { input: 'nums = [0, 1, 0, 3, 12]', output: '[1, 3, 12, 0, 0]', explanation: 'Non-zeros 1, 3, 12 preserve order followed by two zeros.' },
      { input: 'nums = [0, 0, 0]', output: '[0, 0, 0]', explanation: 'All slots are zero.' },
    ],
    testCases: [
      { input: { nums: [0, 1, 0, 3, 12] }, expected: [1, 3, 12, 0, 0], isHidden: false },
      { input: { nums: [0, 0, 0] }, expected: [0, 0, 0], isHidden: false },
      { input: { nums: [1, 2, 3] }, expected: [1, 2, 3], isHidden: false },
      { input: { nums: [4, 2, 7, 9] }, expected: [4, 2, 7, 9], isHidden: true },
      { input: { nums: [0, 0, 5, -1, 0, 8] }, expected: [5, -1, 8, 0, 0, 0], isHidden: true },
      { input: { nums: [0] }, expected: [0], isHidden: true },
      { input: { nums: [-5, 0, 0, -2, 0] }, expected: [-5, -2, 0, 0, 0], isHidden: true },
      { input: { nums: Array.from({ length: 20000 }, (_, i) => (i % 2 === 0 ? 0 : i)) }, expected: [...Array.from({ length: 10000 }, (_, i) => i * 2 + 1), ...new Array(10000).fill(0)], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def compactZeroes(self, nums: List[int]) -> List[int]:
        res = [x for x in nums if x != 0]
        res.extend([0] * (len(nums) - len(res)))
        return res`,
    bruteForcePy: `class Solution:
    def compactZeroes(self, nums: List[int]) -> List[int]:
        arr = list(nums)
        n = len(arr)
        for i in range(n):
            if arr[i] == 0:
                for j in range(i + 1, n):
                    if arr[j] != 0:
                        arr[i], arr[j] = arr[j], arr[i]
                        break
        return arr`,
    fuzz: (rng) => ({ nums: rng.intArray(rng.int(1, 30), -3, 5) }),
  },
  {
    title: 'Majority Shard Vote',
    slug: 'majority-shard-vote',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays', 'hash-maps'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'majorityShard',
    params: [{ name: 'votes', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Cluster nodes cast integer shard votes in `votes`. A shard wins consensus only if it appears strictly more than `floor(votes.length / 2)` times. Return the winning shard ID, or `-1` if no shard achieves strict majority.',
    constraints: ['1 <= votes.length <= 10^5', '0 <= votes[i] <= 10^9'],
    examples: [
      { input: 'votes = [3, 2, 3, 1, 3]', output: '3', explanation: 'Shard 3 appears 3 times out of 5 (> 2).' },
      { input: 'votes = [1, 2, 3, 4]', output: '-1', explanation: 'No shard appears more than 2 times.' },
    ],
    testCases: [
      { input: { votes: [3, 2, 3, 1, 3] }, expected: 3, isHidden: false },
      { input: { votes: [1, 2, 3, 4] }, expected: -1, isHidden: false },
      { input: { votes: [42] }, expected: 42, isHidden: false },
      { input: { votes: [2, 2, 1, 1] }, expected: -1, isHidden: true },
      { input: { votes: [5, 5, 1, 5, 2, 5, 5] }, expected: 5, isHidden: true },
      { input: { votes: [0, 0, 0, 1, 2] }, expected: 0, isHidden: true },
      { input: { votes: [7, 8, 7] }, expected: 7, isHidden: true },
      { input: { votes: [...new Array(10001).fill(9), ...new Array(10000).fill(3)] }, expected: 9, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def majorityShard(self, votes: List[int]) -> int:
        cand = None
        cnt = 0
        for v in votes:
            if cnt == 0:
                cand = v
                cnt = 1
            elif v == cand:
                cnt += 1
            else:
                cnt -= 1
        return cand if votes.count(cand) > len(votes) // 2 else -1`,
    bruteForcePy: `class Solution:
    def majorityShard(self, votes: List[int]) -> int:
        n = len(votes)
        for x in votes:
            c = sum(1 for y in votes if y == x)
            if c > n // 2:
                return x
        return -1`,
    fuzz: (rng) => ({ votes: rng.intArray(rng.int(1, 25), 0, 4) }),
  },
  {
    title: 'Telemetry Spike Count',
    slug: 'telemetry-spike-count',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'countTelemetrySpikes',
    params: [{ name: 'levels', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'Given an array of sensor readings `levels`, a reading at index `i` (`0 < i < levels.length - 1`) is a strict spike if `levels[i] > levels[i - 1]` and `levels[i] > levels[i + 1]`. Return the total count of strict spikes.',
    constraints: ['1 <= levels.length <= 10^5', '-10^6 <= levels[i] <= 10^6'],
    examples: [
      { input: 'levels = [1, 5, 2, 6, 3]', output: '2', explanation: 'Index 1 (5) and index 3 (6) are strictly greater than both neighbors.' },
      { input: 'levels = [3, 3, 3]', output: '0', explanation: 'Equal neighbors do not count as strict spikes.' },
    ],
    testCases: [
      { input: { levels: [1, 5, 2, 6, 3] }, expected: 2, isHidden: false },
      { input: { levels: [3, 3, 3] }, expected: 0, isHidden: false },
      { input: { levels: [10, 20] }, expected: 0, isHidden: false },
      { input: { levels: [5] }, expected: 0, isHidden: true },
      { input: { levels: [1, 2, 3, 4, 5] }, expected: 0, isHidden: true },
      { input: { levels: [2, 10, 2, 10, 2, 10, 2] }, expected: 3, isHidden: true },
      { input: { levels: [-5, -1, -4, 0, -2] }, expected: 2, isHidden: true },
      { input: { levels: largePeakArr }, expected: 9999, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def countTelemetrySpikes(self, levels: List[int]) -> int:
        cnt = 0
        for i in range(1, len(levels) - 1):
            if levels[i] > levels[i - 1] and levels[i] > levels[i + 1]:
                cnt += 1
        return cnt`,
    bruteForcePy: `class Solution:
    def countTelemetrySpikes(self, levels: List[int]) -> int:
        return sum(1 for i in range(1, len(levels) - 1) if levels[i - 1] < levels[i] > levels[i + 1])`,
    fuzz: (rng) => ({ levels: rng.intArray(rng.int(1, 30), -10, 10) }),
  },
  {
    title: 'Rack Parity Partition',
    slug: 'rack-parity-partition',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays', 'two-pointers'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'partitionRackParity',
    params: [{ name: 'ids', type: 'int[]' }],
    returnType: 'int[]',
    compareMode: 'exact',
    description:
      'Route all even node IDs in `ids` to the front of the list followed by all odd node IDs, preserving the relative order within the even group and within the odd group.',
    constraints: ['1 <= ids.length <= 10^5', '0 <= ids[i] <= 10^6'],
    examples: [
      { input: 'ids = [3, 4, 1, 2, 6]', output: '[4, 2, 6, 3, 1]', explanation: 'Evens [4, 2, 6] come before odds [3, 1] in original relative order.' },
      { input: 'ids = [2, 4]', output: '[2, 4]', explanation: 'All IDs are already even.' },
    ],
    testCases: [
      { input: { ids: [3, 4, 1, 2, 6] }, expected: [4, 2, 6, 3, 1], isHidden: false },
      { input: { ids: [2, 4] }, expected: [2, 4], isHidden: false },
      { input: { ids: [1, 3, 5] }, expected: [1, 3, 5], isHidden: false },
      { input: { ids: [0] }, expected: [0], isHidden: true },
      { input: { ids: [7, 8, 9, 10, 11, 12] }, expected: [8, 10, 12, 7, 9, 11], isHidden: true },
      { input: { ids: [2, 1, 4, 3] }, expected: [2, 4, 1, 3], isHidden: true },
      { input: { ids: [100, 101, 102] }, expected: [100, 102, 101], isHidden: true },
      { input: { ids: Array.from({ length: 20000 }, (_, i) => i) }, expected: [...Array.from({ length: 10000 }, (_, i) => i * 2), ...Array.from({ length: 10000 }, (_, i) => i * 2 + 1)], isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def partitionRackParity(self, ids: List[int]) -> List[int]:
        evens = [x for x in ids if x % 2 == 0]
        odds = [x for x in ids if x % 2 != 0]
        return evens + odds`,
    bruteForcePy: `class Solution:
    def partitionRackParity(self, ids: List[int]) -> List[int]:
        arr = list(ids)
        out = []
        for x in arr:
            if x % 2 == 0:
                out.append(x)
        for x in arr:
            if x % 2 != 0:
                out.append(x)
        return out`,
    fuzz: (rng) => ({ ids: rng.intArray(rng.int(1, 30), 0, 50) }),
  },
  {
    title: 'Channel Prefix Sync',
    slug: 'channel-prefix-sync',
    difficulty: 'easy',
    points: 1,
    topics: ['strings'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(total characters)',
    functionName: 'commonChannelPrefix',
    params: [{ name: 'channels', type: 'string[]' }],
    returnType: 'string',
    compareMode: 'exact',
    description:
      'Given an array of telemetry channel names `channels`, return the longest common prefix shared by every channel name. If no common prefix exists, return `""`.',
    constraints: ['1 <= channels.length <= 500', '0 <= channels[i].length <= 500'],
    examples: [
      { input: 'channels = ["grid_east", "grid_edge", "grid_eu"]', output: '"grid_e"', explanation: 'All three strings start with "grid_e".' },
      { input: 'channels = ["alpha", "beta"]', output: '""', explanation: 'First characters differ.' },
    ],
    testCases: [
      { input: { channels: ['grid_east', 'grid_edge', 'grid_eu'] }, expected: 'grid_e', isHidden: false },
      { input: { channels: ['alpha', 'beta'] }, expected: '', isHidden: false },
      { input: { channels: ['solo'] }, expected: 'solo', isHidden: false },
      { input: { channels: ['node', 'node', 'node'] }, expected: 'node', isHidden: true },
      { input: { channels: ['ab', 'a'] }, expected: 'a', isHidden: true },
      { input: { channels: ['', 'abc'] }, expected: '', isHidden: true },
      { input: { channels: ['relay1', 'relay2', 'relay3'] }, expected: 'relay', isHidden: true },
      { input: { channels: new Array(200).fill('prefix_' + 'x'.repeat(200)) }, expected: 'prefix_' + 'x'.repeat(200), isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def commonChannelPrefix(self, channels: List[str]) -> str:
        prefix = channels[0]
        for s in channels[1:]:
            while not s.startswith(prefix):
                prefix = prefix[:-1]
                if not prefix:
                    return ""
        return prefix`,
    bruteForcePy: `class Solution:
    def commonChannelPrefix(self, channels: List[str]) -> str:
        m = min(len(s) for s in channels)
        res = []
        for i in range(m):
            ch = channels[0][i]
            if all(s[i] == ch for s in channels):
                res.append(ch)
            else:
                break
        return "".join(res)`,
    fuzz: (rng) => {
      const k = rng.int(1, 8);
      const base = rng.str(rng.int(0, 4), 'abc');
      const channels = Array.from({ length: k }, () => base + rng.str(rng.int(0, 6), 'abcd'));
      return { channels };
    },
  },
  {
    title: 'Heartbeat Gap Finder',
    slug: 'heartbeat-gap-finder',
    difficulty: 'easy',
    points: 1,
    topics: ['arrays', 'math', 'bit-manipulation'],
    timeControls: ['blitz', 'rapid', 'classic'],
    expectedComplexity: 'O(n)',
    functionName: 'missingHeartbeatId',
    params: [{ name: 'ids', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    description:
      'A sequence of `n` distinct beacon IDs was sampled from the complete range `[0, n]`, leaving exactly one ID silent. Return the single missing beacon ID.',
    constraints: ['1 <= ids.length <= 10^5', '0 <= ids[i] <= ids.length', 'All elements are distinct'],
    examples: [
      { input: 'ids = [3, 0, 1]', output: '2', explanation: 'Range [0..3] is missing 2.' },
      { input: 'ids = [0, 1]', output: '2', explanation: 'Range [0..2] is missing 2.' },
    ],
    testCases: [
      { input: { ids: [3, 0, 1] }, expected: 2, isHidden: false },
      { input: { ids: [0, 1] }, expected: 2, isHidden: false },
      { input: { ids: [1] }, expected: 0, isHidden: false },
      { input: { ids: [0] }, expected: 1, isHidden: true },
      { input: { ids: [9, 6, 4, 2, 3, 5, 7, 0, 1] }, expected: 8, isHidden: true },
      { input: { ids: [1, 2, 3] }, expected: 0, isHidden: true },
      { input: { ids: [4, 0, 2, 1] }, expected: 3, isHidden: true },
      { input: { ids: Array.from({ length: 20000 }, (_, i) => (i >= 12345 ? i + 1 : i)) }, expected: 12345, isHidden: true, isLarge: true },
    ],
    referencePy: `class Solution:
    def missingHeartbeatId(self, ids: List[int]) -> int:
        n = len(ids)
        return n * (n + 1) // 2 - sum(ids)`,
    bruteForcePy: `class Solution:
    def missingHeartbeatId(self, ids: List[int]) -> int:
        s = set(ids)
        for x in range(len(ids) + 1):
            if x not in s:
                return x
        return 0`,
    fuzz: (rng) => {
      const n = rng.int(1, 25);
      const missing = rng.int(0, n);
      const arr = [];
      for (let i = 0; i <= n; i++) if (i !== missing) arr.push(i);
      return { ids: rng.shuffle(arr) };
    },
  },
];
