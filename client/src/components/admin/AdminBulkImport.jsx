import { ArrowLeft, CheckCircle2, Download, FileUp, Play, XCircle } from 'lucide-react';
import { useState } from 'react';
import api from '../../api/axios';

const SAMPLE_TEMPLATE = [
  {
    title: 'Relay Sum Check',
    slug: 'relay-sum-check',
    difficulty: 'easy',
    rating: 950,
    class: 'striker',
    topics: ['arrays', 'math'],
    timeControls: ['blitz', 'rapid'],
    description:
      'Given an array of active relay latencies `nums`, return the sum of all non-negative signal readings across the sector.',
    inputFormat: 'int[] nums',
    outputFormat: 'int',
    constraints: ['1 <= nums.length <= 10^4', '-10^4 <= nums[i] <= 10^4'],
    examples: [
      { input: 'nums = [3, -1, 4]', output: '7', explanation: 'Only 3 and 4 are non-negative, summing to 7.' },
      { input: 'nums = [-5, -2]', output: '0', explanation: 'No non-negative values exist, so return 0.' },
    ],
    functionName: 'relaySumCheck',
    params: [{ name: 'nums', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    expectedComplexity: 'O(n)',
    referenceLanguage: 'python',
    referenceSolution:
      'class Solution:\n    def relaySumCheck(self, nums: List[int]) -> int:\n        return sum(x for x in nums if x >= 0)\n',
    bruteForceLanguage: 'python',
    bruteForceSolution: '',
    dailyDate: '',
    testCases: [
      { input: { nums: [3, -1, 4] }, expected: 7, isHidden: false, explanation: 'Example 1' },
      { input: { nums: [-5, -2] }, expected: 0, isHidden: false, explanation: 'Example 2' },
      { input: { nums: [0] }, expected: 0, isHidden: false, explanation: 'Zero edge case' },
      { input: { nums: [10, 20, 30] }, expected: 60, isHidden: false, explanation: 'All positive' },
      { input: { nums: [] }, expected: 0, isHidden: true, explanation: 'Empty input' },
      { input: { nums: [1, -1, 2, -2, 3] }, expected: 6, isHidden: true, explanation: 'Mixed signs' },
      { input: { nums: [10000] }, expected: 10000, isHidden: true, explanation: 'Upper value' },
      { input: { nums: Array.from({ length: 120 }, () => 1) }, expected: 120, isHidden: true, explanation: 'Large array' },
    ],
  },
];

export default function AdminBulkImport({ onBack, onComplete, setActionMsg, setError }) {
  const [rawJson, setRawJson] = useState('');
  const [previewRows, setPreviewRows] = useState(null);
  const [expandedDiffRow, setExpandedDiffRow] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [runningBatch, setRunningBatch] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, label: '' });
  const [rowResults, setRowResults] = useState({});

  const handleDownloadTemplate = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_TEMPLATE, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gridlok-problem-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawJson(text);
    runPreview(text);
  };

  const runPreview = async (jsonText = rawJson) => {
    setError('');
    setActionMsg('');
    setLoadingPreview(true);
    try {
      const parsed = JSON.parse(jsonText);
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      const { data } = await api.post('/admin/problems/bulk-import/preview', { rows });
      setPreviewRows(data.rows || []);
      setRowResults({});
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Invalid JSON input');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleImportQueue = async () => {
    if (!previewRows) return;
    const validRows = previewRows.filter((r) => r.valid);
    if (validRows.length === 0) {
      setError('No valid rows to import');
      return;
    }

    setRunningBatch(true);
    setError('');
    setActionMsg('');
    setProgress({ current: 0, total: validRows.length, label: 'Starting batch...' });

    let successCount = 0;
    for (let i = 0; i < validRows.length; i += 1) {
      const row = validRows[i];
      setProgress({
        current: i + 1,
        total: validRows.length,
        label: `Processing ${row.title} (${i + 1}/${validRows.length})...`,
      });
      setRowResults((prev) => ({
        ...prev,
        [row.rowIndex]: { status: 'working', message: 'Saving draft & running self-test...' },
      }));

      try {
        const { data: upRes } = await api.post('/admin/problems/bulk-import/upsert', {
          problem: row.normalized,
        });
        const pid = upRes.problem._id;

        const { data: stRes } = await api.post(`/admin/problems/${pid}/self-test`);
        if (!stRes.passed) {
          setRowResults((prev) => ({
            ...prev,
            [row.rowIndex]: {
              status: 'failed',
              message: `Self-test failed (${stRes.passedCount}/${stRes.totalCount}) — kept as draft`,
            },
          }));
          continue;
        }

        await api.post(`/admin/problems/${pid}/publish`, {
          scheduleDateKey: row.dailyDate || undefined,
        });

        successCount += 1;
        setRowResults((prev) => ({
          ...prev,
          [row.rowIndex]: {
            status: 'done',
            message: row.dailyDate
              ? `Published & scheduled (${row.dailyDate})`
              : 'Published',
          },
        }));
      } catch (err) {
        setRowResults((prev) => ({
          ...prev,
          [row.rowIndex]: {
            status: 'failed',
            message: err.response?.data?.message || 'Import error (kept as draft)',
          },
        }));
      }
    }

    setRunningBatch(false);
    setActionMsg(`Bulk import complete: ${successCount}/${validRows.length} problems published`);
    onComplete?.();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-zinc-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div>
            <h2 className="font-display text-lg font-black uppercase text-white">
              Bulk Problem JSON Import
            </h2>
            <p className="font-mono text-xs text-zinc-400">
              Upload JSON array, inspect schema/date errors & diffs, then run queued self-tests before auto-publishing.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-1.5 rounded-xl border border-neon-green/50 bg-neon-green/10 px-3.5 py-2 font-mono text-xs font-bold text-neon-green hover:bg-neon-green/20"
        >
          <Download className="h-3.5 w-3.5" />
          Download Template JSON
        </button>
      </div>

      {/* Upload / Paste Area */}
      <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-neon-purple/50 bg-neon-purple/15 px-4 py-2 font-mono text-xs font-bold text-purple-200 hover:bg-neon-purple/25">
            <FileUp className="h-4 w-4" />
            Choose .json File
            <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
          </label>

          <button
            type="button"
            disabled={loadingPreview || !rawJson.trim()}
            onClick={() => runPreview()}
            className="rounded-xl bg-white/10 px-4 py-2 font-mono text-xs font-bold text-white hover:bg-white/20 disabled:opacity-40"
          >
            {loadingPreview ? 'Validating...' : 'Preview & Validate JSON'}
          </button>
        </div>

        <textarea
          rows={6}
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          placeholder='Paste a JSON array of problem objects (same schema as seed, optional "dailyDate": "YYYY-MM-DD")...'
          className="w-full rounded-xl border border-border bg-panel p-3 font-mono text-xs text-white outline-none focus:border-neon-green"
        />
      </div>

      {/* Queue Progress Bar */}
      {(runningBatch || progress.total > 0) && (
        <div className="rounded-2xl border border-neon-green/40 bg-surface p-4 font-mono text-xs">
          <div className="mb-2 flex justify-between text-zinc-200">
            <span>{progress.label}</span>
            <span>
              {progress.current}/{progress.total}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-panel">
            <div
              className="h-full bg-neon-green transition-all"
              style={{
                width: `${progress.total ? Math.round((progress.current / progress.total) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Preview Table */}
      {previewRows && (
        <div className="space-y-4 rounded-2xl border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-zinc-300">
              Validated <strong className="text-white">{previewRows.length}</strong> rows •{' '}
              <strong className="text-neon-green">
                {previewRows.filter((r) => r.valid).length} valid
              </strong>
            </span>

            <button
              type="button"
              disabled={runningBatch || previewRows.every((r) => !r.valid)}
              onClick={handleImportQueue}
              className="inline-flex items-center gap-1.5 rounded-xl bg-neon-green px-4 py-2 font-mono text-xs font-bold text-obsidian hover:brightness-110 disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5" />
              {runningBatch ? 'Running Self-Tests...' : 'Import, Self-Test & Publish Valid'}
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-border bg-panel text-[11px] uppercase text-zinc-400">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Title / Slug</th>
                  <th className="px-3 py-2">Diff</th>
                  <th className="px-3 py-2">Daily Date</th>
                  <th className="px-3 py-2">Validation & Diff</th>
                  <th className="px-3 py-2">Import Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {previewRows.map((row) => {
                  const resState = rowResults[row.rowIndex];
                  return (
                    <tr key={row.rowIndex}>
                      <td className="px-3 py-2 text-zinc-400">{row.rowIndex + 1}</td>
                      <td className="px-3 py-2">
                        <div className="font-bold text-white">{row.title}</div>
                        <div className="text-[11px] text-zinc-500">
                          {row.slug}
                          {row.existsInDb && (
                            <span className="ml-1.5 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                              EXISTS (UPSERT)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 uppercase text-zinc-300">
                        {row.difficulty} · {row.rating}
                      </td>
                      <td className="px-3 py-2 text-zinc-300">{row.dailyDate || '—'}</td>
                      <td className="px-3 py-2">
                        {row.valid ? (
                          <span className="inline-flex items-center gap-1 text-neon-green">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Valid
                            {row.warnings.length > 0 && (
                              <span className="ml-1 text-amber-300">
                                ({row.warnings.length} warnings)
                              </span>
                            )}
                          </span>
                        ) : (
                          <ul className="list-disc pl-4 text-rose-300">
                            {row.errors.map((e, idx) => (
                              <li key={idx}>{e}</li>
                            ))}
                          </ul>
                        )}
                        {row.existsInDb && row.diff && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDiffRow(expandedDiffRow === row.rowIndex ? null : row.rowIndex)
                            }
                            className="ml-2 text-neon-purple underline"
                          >
                            {expandedDiffRow === row.rowIndex
                              ? 'Hide Diff'
                              : `View Diff (${row.diff.length})`}
                          </button>
                        )}
                        {expandedDiffRow === row.rowIndex && row.diff && (
                          <div className="mt-2 space-y-1 rounded border border-neon-purple/40 bg-obsidian p-2 text-[11px]">
                            {row.diff.length === 0 ? (
                              <span className="text-zinc-500">No field changes detected.</span>
                            ) : (
                              row.diff.map((d) => (
                                <div key={d.field}>
                                  <strong className="text-purple-300">{d.field}:</strong>{' '}
                                  <span className="text-rose-300">{JSON.stringify(d.before)}</span> →{' '}
                                  <span className="text-neon-green">{JSON.stringify(d.after)}</span>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {resState ? (
                          <span
                            className={`inline-flex items-center gap-1 font-bold ${
                              resState.status === 'done'
                                ? 'text-neon-green'
                                : resState.status === 'failed'
                                  ? 'text-rose-300'
                                  : 'text-amber-300'
                            }`}
                          >
                            {resState.status === 'failed' && <XCircle className="h-3.5 w-3.5" />}
                            {resState.message}
                          </span>
                        ) : (
                          <span className="text-zinc-500">Pending</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
