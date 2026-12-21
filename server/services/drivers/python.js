const PY_TYPES = {
  int: 'int',
  long: 'int',
  double: 'float',
  string: 'str',
  bool: 'bool',
  'int[]': 'List[int]',
  'string[]': 'List[str]',
  'int[][]': 'List[List[int]]',
  'char[]': 'List[str]',
};

export const languageId = 71;

export function generateStarterCode({ functionName, params, returnType }) {
  const needsList =
    params.some((p) => p.type.endsWith('[]')) || returnType.endsWith('[]');
  const header = needsList ? 'from typing import List\n\n' : '';
  const paramSig = params
    .map((p) => `${p.name}: ${PY_TYPES[p.type] || 'Any'}`)
    .join(', ');
  const retSig = PY_TYPES[returnType] || 'Any';

  return `${header}class Solution:
    def ${functionName}(self, ${paramSig}) -> ${retSig}:
        pass
`;
}

export function buildHarness({ userCode, functionName, params }) {
  const argExtractors = params
    .map((p) => `__tc[${JSON.stringify(p.name)}]`)
    .join(', ');

  return `from typing import List, Optional, Dict, Tuple, Set
import sys, json, time, io, math, collections, heapq, bisect, itertools

${userCode}

if __name__ == "__main__":
    __orig_stdout = sys.stdout
    __cases = json.loads(sys.stdin.read())
    for __i, __tc in enumerate(__cases):
        __buf = io.StringIO()
        sys.stdout = __buf
        __t0 = time.perf_counter()
        __ok = True
        __out = None
        __err = ""
        try:
            __sol = Solution()
            __fn = getattr(__sol, ${JSON.stringify(functionName)}, None)
            if __fn is None:
                raise AttributeError("Method '${functionName}' is not defined on Solution")
            __out = __fn(${argExtractors})
        except Exception as __e:
            __ok = False
            __err = f"{type(__e).__name__}: {__e}"
        __ms = round((time.perf_counter() - __t0) * 1000.0, 2)
        sys.stdout = __orig_stdout
        __payload = {
            "index": __i,
            "ok": __ok,
            "output": __out,
            "stdout": __buf.getvalue().rstrip("\\n"),
            "runtimeMs": __ms,
            "error": __err,
        }
        __orig_stdout.write("__GL_CASE__" + json.dumps(__payload) + "\\n")
        __orig_stdout.flush()
`;
}
