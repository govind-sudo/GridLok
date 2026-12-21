import { spawn } from 'child_process';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Problem from '../models/Problem.js';
import { deepEqual } from '../services/judge.js';
import { createRng } from './rng.js';

dotenv.config();

const PY_RUNNER = `
import sys, json, time, math, collections, heapq, bisect, itertools
from typing import List, Optional, Dict, Tuple, Set

payload = json.loads(sys.stdin.read())
ref_code = payload["refCode"]
brute_code = payload["bruteCode"]
fn_name = payload["functionName"]
param_names = payload["paramNames"]
cases = payload["cases"]
fuzz_inputs = payload["fuzzInputs"]

ref_ns = {"List": List, "Optional": Optional, "Dict": Dict, "Tuple": Tuple, "Set": Set, "math": math, "collections": collections, "heapq": heapq, "bisect": bisect, "itertools": itertools}
brute_ns = dict(ref_ns)

exec(ref_code, ref_ns)
exec(brute_code, brute_ns)

ref_fn = getattr(ref_ns["Solution"](), fn_name)
brute_fn = getattr(brute_ns["Solution"](), fn_name)

case_outputs = []
for idx, c in enumerate(cases):
    args = [json.loads(json.dumps(c["input"][p])) for p in param_names]
    t0 = time.perf_counter()
    out = ref_fn(*args)
    ms = (time.perf_counter() - t0) * 1000.0
    if ms > 2000.0:
        raise TimeoutError(f"Reference timed out on case {idx}: {ms:.1f}ms")
    brute_out = None
    has_brute = False
    if not c.get("skipBrute", False):
        b_args = [json.loads(json.dumps(c["input"][p])) for p in param_names]
        t1 = time.perf_counter()
        brute_out = brute_fn(*b_args)
        b_ms = (time.perf_counter() - t1) * 1000.0
        if b_ms > 2000.0:
            raise TimeoutError(f"Brute force timed out on non-large case {idx}: {b_ms:.1f}ms")
        has_brute = True
    case_outputs.append({"output": out, "bruteOutput": brute_out, "hasBrute": has_brute, "ms": round(ms, 2)})

fuzz_outputs = []
for idx, inp in enumerate(fuzz_inputs):
    r_args = [json.loads(json.dumps(inp[p])) for p in param_names]
    b_args = [json.loads(json.dumps(inp[p])) for p in param_names]
    r_out = ref_fn(*r_args)
    b_out = brute_fn(*b_args)
    fuzz_outputs.append({"ref": r_out, "brute": b_out})

print(json.dumps({"caseOutputs": case_outputs, "fuzzOutputs": fuzz_outputs}))
`;

function runPythonVerifier(payload) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-c', PY_RUNNER], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Python verification subprocess timed out (>30s)'));
    }, 30000);

    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        return reject(new Error(stderr.trim() || `Python exited with code ${code}`));
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (e) {
        reject(new Error(`Invalid verifier JSON: ${e.message}`));
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

function validateMetadata(p) {
  if (!p.slug || !p.title) return 'Missing slug or title';
  if (!['easy', 'medium', 'hard'].includes(p.difficulty)) return 'Invalid difficulty';
  if (!Array.isArray(p.examples) || p.examples.length !== 2) return 'Must have 2 examples';
  if (p.examples.some((ex) => !ex.explanation || !ex.explanation.trim())) {
    return 'All examples must have explanations';
  }
  if (!p.expectedComplexity) return 'Missing expectedComplexity';
  if (p.difficulty === 'hard' && p.timeControls?.includes('blitz')) {
    return 'Hard problems cannot be in blitz timeControls';
  }
  if (!Array.isArray(p.testCases) || p.testCases.length < 8 || p.testCases.length > 15) {
    return `Must have 8-15 test cases (got ${p.testCases?.length})`;
  }
  const hiddenCount = p.testCases.filter((tc) => tc.isHidden).length;
  if (hiddenCount / p.testCases.length < 0.4) {
    return `At least 40% of test cases must be hidden (${hiddenCount}/${p.testCases.length})`;
  }
  if (!p.referencePy || !p.bruteForcePy || typeof p.fuzz !== 'function') {
    return 'Missing referencePy, bruteForcePy, or fuzz generator';
  }
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const batchArg = args.find((a) => a.startsWith('--batch='));
  const batchNum = batchArg ? Number(batchArg.split('=')[1]) : null;
  const skipDb = args.includes('--skip-db');

  const { loadProblems } = await import('./problemBank.js');
  const problems = await loadProblems(batchNum);

  let dbMap = new Map();
  let dbConnected = false;
  if (!skipDb && process.env.MONGO_URI) {
    try {
      await mongoose.connect(process.env.MONGO_URI);
      dbConnected = true;
      const existing = await Problem.find({
        slug: { $in: problems.map((p) => p.slug) },
      })
        .select('slug testCases')
        .lean();
      dbMap = new Map(existing.map((d) => [d.slug, d]));
    } catch (err) {
      console.warn('DB check skipped (could not connect):', err.message);
    }
  }

  const diffCounts = { easy: 0, medium: 0, hard: 0 };
  const topicCounts = {};
  const failures = [];
  const seenSlugs = new Set();

  for (let i = 0; i < problems.length; i++) {
    const p = problems[i];
    if (seenSlugs.has(p.slug)) {
      failures.push({ slug: p.slug, error: 'Duplicate slug' });
      continue;
    }
    seenSlugs.add(p.slug);

    diffCounts[p.difficulty] = (diffCounts[p.difficulty] || 0) + 1;
    for (const t of p.topics || []) {
      topicCounts[t] = (topicCounts[t] || 0) + 1;
    }

    const metaErr = validateMetadata(p);
    if (metaErr) {
      failures.push({ slug: p.slug, error: metaErr });
      continue;
    }

    const rng = createRng(202600 + i * 97);
    const fuzzInputs = [];
    for (let k = 0; k < 200; k++) {
      fuzzInputs.push(p.fuzz(rng));
    }

    try {
      const res = await runPythonVerifier({
        refCode: p.referencePy,
        bruteCode: p.bruteForcePy,
        functionName: p.functionName,
        paramNames: p.params.map((x) => x.name),
        cases: p.testCases.map((tc) => ({
          input: tc.input,
          skipBrute: Boolean(tc.isLarge),
        })),
        fuzzInputs,
      });

      for (let cIdx = 0; cIdx < p.testCases.length; cIdx++) {
        const tc = p.testCases[cIdx];
        const out = res.caseOutputs[cIdx];
        if (!deepEqual(out.output, tc.expected, p.returnType, p.compareMode)) {
          throw new Error(
            `Case ${cIdx} mismatch: ref=${JSON.stringify(out.output)}, expected=${JSON.stringify(tc.expected)}`
          );
        }
        if (
          out.hasBrute &&
          !deepEqual(out.output, out.bruteOutput, p.returnType, p.compareMode)
        ) {
          throw new Error(
            `Case ${cIdx} ref vs brute mismatch: ref=${JSON.stringify(out.output)}, brute=${JSON.stringify(out.bruteOutput)}`
          );
        }
      }

      for (let fIdx = 0; fIdx < res.fuzzOutputs.length; fIdx++) {
        const fo = res.fuzzOutputs[fIdx];
        if (!deepEqual(fo.ref, fo.brute, p.returnType, p.compareMode)) {
          throw new Error(
            `Fuzz #${fIdx} mismatch on ${JSON.stringify(fuzzInputs[fIdx])}: ref=${JSON.stringify(fo.ref)}, brute=${JSON.stringify(fo.brute)}`
          );
        }
      }

      const dbDoc = dbMap.get(p.slug);
      if (dbDoc) {
        if (dbDoc.testCases.length !== p.testCases.length) {
          throw new Error(
            `DB testCases length (${dbDoc.testCases.length}) != seed (${p.testCases.length}); run npm run seed`
          );
        }
        for (let cIdx = 0; cIdx < dbDoc.testCases.length; cIdx++) {
          const dbExpected = dbDoc.testCases[cIdx].expected;
          const refOut = res.caseOutputs[cIdx].output;
          if (!deepEqual(refOut, dbExpected, p.returnType, p.compareMode)) {
            throw new Error(
              `DB case ${cIdx} expected mismatch: ref=${JSON.stringify(refOut)}, db=${JSON.stringify(dbExpected)}`
            );
          }
        }
      }

      process.stdout.write('.');
    } catch (err) {
      process.stdout.write('F');
      failures.push({ slug: p.slug, error: err.message });
    }
  }

  console.log('\n');
  console.log('=== GridLok Problem Verification Report ===');
  console.log(`Checked: ${problems.length} problems${batchNum ? ` (batch ${batchNum})` : ''}`);
  console.log('Difficulty counts:', diffCounts);
  console.log('Topic counts:', topicCounts);
  console.log(`Failures: ${failures.length}`);
  for (const f of failures) {
    console.error(`  [FAIL] ${f.slug}: ${f.error}`);
  }

  if (dbConnected) {
    await mongoose.disconnect();
  }

  if (failures.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
