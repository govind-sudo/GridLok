# Adding Problems & Scheduling Daily Challenges in GridLok

Only users with `role: "admin"` can create, edit, self-test, publish, bulk-import, or schedule problems in `/admin`. Drafts remain invisible to players, matchmaking, the Problem Set, and Daily Challenges until self-tested and published.

---

## Allowed Parameter & Return Types

Both `params[].type` and `returnType` accept the following exact type strings:

| Type | JSON Representation | JavaScript | Python | C++ | Java |
|---|---|---|---|---|---|
| `int` | Integer (`-2147483648` to `2147483647`) | `number` | `int` | `int` | `int` |
| `long` | Integer | `number` | `int` | `long long` | `long` |
| `double` | Finite number (`3.14`) | `number` | `float` | `double` | `double` |
| `string` | JSON string (`"beacon"`) | `string` | `str` | `string` | `String` |
| `bool` | Boolean (`true` / `false`) | `boolean` | `bool` | `bool` | `boolean` |
| `int[]` | JSON integer array (`[1, 2, 3]`) | `number[]` | `List[int]` | `vector<int>` | `int[]` |
| `string[]` | JSON string array (`["a", "b"]`) | `string[]` | `List[str]` | `vector<string>` | `String[]` |
| `int[][]` | 2D JSON integer array (`[[1, 2], [3, 4]]`) | `number[][]` | `List[List[int]]` | `vector<vector<int>>` | `int[][]` |
| `char[]` | Array of 1-character strings (`["g", "l"]`) | `string[]` | `List[str]` | `vector<char>` | `char[]` |

Starter code for all 4 languages is automatically generated from `functionName`, `params`, and `returnType`.

---

## Problem JSON Schema (Bulk Import & Seed Format)

```json
{
  "title": "string (min 3 chars, unique slug auto-derived if omitted)",
  "slug": "lowercase-kebab-case",
  "difficulty": "easy | medium | hard",
  "rating": 1150,
  "class": "striker | scout | mastermind | tactician | defender | sniper | hacker",
  "topics": ["arrays", "sliding-window"],
  "timeControls": ["blitz", "rapid", "classic"],
  "description": "Markdown problem statement (>= 80 chars recommended)",
  "inputFormat": "Optional input format summary",
  "outputFormat": "Optional output format summary",
  "constraints": ["1 <= n <= 10^5"],
  "examples": [
    {
      "input": "readings = [2, 5, 1], limit = 6",
      "output": "2",
      "explanation": "Subarray [2, 5] exceeds 6; longest valid window has length 2."
    }
  ],
  "functionName": "longestSafeWindow",
  "params": [
    { "name": "readings", "type": "int[]" },
    { "name": "limit", "type": "int" }
  ],
  "returnType": "int",
  "compareMode": "exact | unordered",
  "expectedComplexity": "O(n)",
  "referenceLanguage": "python | javascript",
  "referenceSolution": "class Solution:\n    def longestSafeWindow(self, readings: List[int], limit: int) -> int:\n        ...",
  "bruteForceLanguage": "python | javascript",
  "bruteForceSolution": "(Optional) brute-force solution used to cross-check 100 random inputs during Self-Test",
  "dailyDate": "(Optional) YYYY-MM-DD in Asia/Kolkata (IST) to schedule upon publishing",
  "testCases": [
    {
      "input": { "readings": [2, 5, 1], "limit": 6 },
      "expected": 2,
      "isHidden": false,
      "explanation": "Optional example explanation"
    }
  ]
}
```

### Points & Quality Rules
- **Points** are auto-computed from difficulty: `easy = 1`, `medium = 2`, `hard = 3`.
- **Rating**: integer `800`–`2800`.
- **Self-Test Gate**: Publishing is blocked until `referenceSolution` passes every test case (and, when provided, matches `bruteForceSolution` on 100 generated fuzz inputs).
- **Quality Warnings** shown before publish:
  - Fewer than `8` test cases
  - Under `40%` hidden test cases
  - Missing edge case (e.g., `0`, empty string, or array length `<= 1`)
  - Missing large-input case (e.g., array length `>= 100` or integer `>= 1000`)
  - Statement shorter than `80` characters
  - Missing calibrated rating
  - Title or statement highly similar to an existing problem

---

## Complete Worked Example

```json
[
  {
    "title": "Beacon Window Cap",
    "slug": "beacon-window-cap",
    "difficulty": "easy",
    "rating": 1050,
    "class": "striker",
    "topics": ["arrays", "sliding-window"],
    "timeControls": ["blitz", "rapid"],
    "description": "Each sector emits non-negative telemetry packets in `packets`. Find the longest contiguous window whose total packet weight does not exceed `cap`.",
    "inputFormat": "int[] packets, int cap",
    "outputFormat": "int",
    "constraints": ["0 <= packets.length <= 10^4", "0 <= packets[i] <= 10^4", "0 <= cap <= 10^9"],
    "examples": [
      {
        "input": "packets = [2, 3, 1, 2, 4], cap = 6",
        "output": "3",
        "explanation": "The subarray [3, 1, 2] has sum 6 and length 3."
      },
      {
        "input": "packets = [8, 9], cap = 5",
        "output": "0",
        "explanation": "Every single packet exceeds cap = 5, so maximum length is 0."
      }
    ],
    "functionName": "longestPacketWindow",
    "params": [
      { "name": "packets", "type": "int[]" },
      { "name": "cap", "type": "int" }
    ],
    "returnType": "int",
    "compareMode": "exact",
    "expectedComplexity": "O(n)",
    "referenceLanguage": "python",
    "referenceSolution": "class Solution:\n    def longestPacketWindow(self, packets: List[int], cap: int) -> int:\n        left = 0\n        cur = 0\n        best = 0\n        for right, val in enumerate(packets):\n            cur += val\n            while cur > cap and left <= right:\n                cur -= packets[left]\n                left += 1\n            best = max(best, right - left + 1)\n        return best\n",
    "bruteForceLanguage": "python",
    "bruteForceSolution": "class Solution:\n    def longestPacketWindow(self, packets: List[int], cap: int) -> int:\n        best = 0\n        n = len(packets)\n        for i in range(n):\n            s = 0\n            for j in range(i, n):\n                s += packets[j]\n                if s <= cap:\n                    best = max(best, j - i + 1)\n        return best\n",
    "testCases": [
      { "input": { "packets": [2, 3, 1, 2, 4], "cap": 6 }, "expected": 3, "isHidden": false, "explanation": "Example 1" },
      { "input": { "packets": [8, 9], "cap": 5 }, "expected": 0, "isHidden": false, "explanation": "Example 2" },
      { "input": { "packets": [], "cap": 10 }, "expected": 0, "isHidden": false, "explanation": "Empty array" },
      { "input": { "packets": [5], "cap": 5 }, "expected": 1, "isHidden": false, "explanation": "Single match" },
      { "input": { "packets": [1, 1, 1, 1, 1], "cap": 3 }, "expected": 3, "isHidden": true },
      { "input": { "packets": [0, 0, 0], "cap": 0 }, "expected": 3, "isHidden": true },
      { "input": { "packets": [4, 2, 1, 7, 8, 1, 2, 8, 1, 0], "cap": 8 }, "expected": 3, "isHidden": true },
      { "input": { "packets": [1, 2, 3, 4, 5], "cap": 15 }, "expected": 5, "isHidden": true }
    ]
  }
]
```
