import { Activity, AlertTriangle, Check, Database, Mail, Megaphone, UserCheck, Wrench, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import api from '../../api/axios';

export default function AdminOpsTab({ setActionMsg, setError }) {
  const [reports, setReports] = useState([]);
  const [filterStatus, setFilterStatus] = useState('open');
  const [sys, setSys] = useState({
    maintenanceMode: false,
    maintenanceMessage: '',
    announcement: { enabled: false, message: '', variant: 'info' },
    judgeCircuitOpen: false,
    atlasStorage: null,
  });
  const [metrics, setMetrics] = useState(null);
  const [maintInput, setMaintInput] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annVariant, setAnnVariant] = useState('info');
  const [annEnabled, setAnnEnabled] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [verifyIdentifier, setVerifyIdentifier] = useState('');
  const [busyTool, setBusyTool] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [repRes, sysRes, metRes] = await Promise.all([
        api.get('/admin/reports', { params: { status: filterStatus } }),
        api.get('/admin/system'),
        api.get('/metrics').catch(() => ({ data: null })),
      ]);
      setReports(repRes.data.reports || []);
      const s = sysRes.data || {};
      setSys(s);
      setMaintInput(s.maintenanceMessage || '');
      setAnnEnabled(Boolean(s.announcement?.enabled));
      setAnnMessage(s.announcement?.message || '');
      setAnnVariant(s.announcement?.variant || 'info');
      setMetrics(metRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed loading admin ops data');
    }
  }, [filterStatus, setError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleMaint = async (enabled) => {
    setError('');
    setActionMsg('');
    try {
      const { data } = await api.post('/admin/system/maintenance', {
        enabled,
        message: maintInput,
      });
      setSys((prev) => ({ ...prev, ...data }));
      setActionMsg(`Maintenance mode ${enabled ? 'enabled' : 'disabled'}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed toggling maintenance mode');
    }
  };

  const handleSaveAnnouncement = async (e) => {
    e.preventDefault();
    setError('');
    setActionMsg('');
    try {
      const { data } = await api.post('/admin/system/announcement', {
        enabled: annEnabled,
        message: annMessage,
        variant: annVariant,
      });
      setSys((prev) => ({ ...prev, ...data }));
      setActionMsg('Announcement banner updated');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed updating announcement');
    }
  };

  const handleReportStatus = async (id, status) => {
    try {
      await api.patch(`/admin/reports/${id}`, { status });
      setActionMsg(`Report marked ${status}`);
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed updating report');
    }
  };

  const handleSendTestEmail = async (e) => {
    e.preventDefault();
    setBusyTool(true);
    setError('');
    setActionMsg('');
    try {
      const { data } = await api.post('/admin/system/test-email', { to: testEmailTo });
      setActionMsg(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Test email failed');
    } finally {
      setBusyTool(false);
    }
  };

  const handleManualVerifyUser = async (e) => {
    e.preventDefault();
    if (!verifyIdentifier.trim()) return;
    setBusyTool(true);
    setError('');
    setActionMsg('');
    try {
      const { data } = await api.post('/admin/users/verify', { identifier: verifyIdentifier.trim() });
      setActionMsg(data.message);
      setVerifyIdentifier('');
    } catch (err) {
      setError(err.response?.data?.message || 'Manual verification failed');
    } finally {
      setBusyTool(false);
    }
  };

  const storage = metrics?.atlasStorage || sys?.atlasStorage;
  const mongoOps = metrics?.mongoOps;

  return (
    <div className="space-y-6">
      {/* Atlas M0 512 MB Storage & 100 Ops/Sec Budget Meters */}
      {(storage || mongoOps) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {storage && (
            <div className="rounded-xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-hud text-sm font-bold uppercase text-white">
                  <Database className="h-4 w-4 text-cyan-400" /> Atlas M0 Storage ({storage.totalUsedMb} / {storage.quotaMb} MB)
                </div>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                    storage.overThreshold80 ? 'bg-rose-500/20 text-rose-300' : 'bg-neon-green/15 text-neon-green'
                  }`}
                >
                  {storage.usagePct}% USED {storage.overThreshold80 ? '· >=80% ALERT' : ''}
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-panel">
                <div
                  className={`h-full transition-all ${storage.overThreshold80 ? 'bg-rose-500' : 'bg-neon-green'}`}
                  style={{ width: `${Math.min(100, storage.usagePct)}%` }}
                />
              </div>
              <p className="mt-2 font-mono text-[10px] text-zinc-400">
                Data: {storage.dataSizeMb} MB · Indexes: {storage.indexSizeMb} MB · Collections: {storage.collections}
              </p>
            </div>
          )}

          {mongoOps && (
            <div className="rounded-xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-hud text-sm font-bold uppercase text-white">
                  <Activity className="h-4 w-4 text-neon-purple" /> Mongo Ops/Sec ({mongoOps.opsPerSec} / {mongoOps.budgetPerSec})
                </div>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                    mongoOps.overThreshold70 ? 'bg-rose-500/20 text-rose-300' : 'bg-neon-green/15 text-neon-green'
                  }`}
                >
                  {mongoOps.usagePct}% BUDGET {mongoOps.overThreshold70 ? '· >=70% ALERT' : ''}
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-panel">
                <div
                  className={`h-full transition-all ${mongoOps.overThreshold70 ? 'bg-rose-500' : 'bg-neon-purple'}`}
                  style={{ width: `${Math.min(100, mongoOps.usagePct)}%` }}
                />
              </div>
              <p className="mt-2 font-mono text-[10px] text-zinc-400">
                Writes/s: {mongoOps.writesPerSec} · Reads/s: {mongoOps.readsPerSec} · Peak: {mongoOps.peakOpsPerSec}/s
              </p>
            </div>
          )}
        </div>
      )}

      {/* Email Deliverability Test & Manual User Verification */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleSendTestEmail} className="rounded-xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center gap-2 font-hud text-sm font-bold uppercase text-white">
            <Mail className="h-4 w-4 text-neon-green" /> Send Test Email (SPF/DKIM Check)
          </div>
          <div className="flex gap-2">
            <input
              type="email"
              value={testEmailTo}
              onChange={(e) => setTestEmailTo(e.target.value)}
              placeholder="Leave blank to send to your admin email"
              className="flex-1 rounded border border-white/10 bg-panel px-3 py-2 text-xs text-white outline-none focus:border-neon-green"
            />
            <button
              type="submit"
              disabled={busyTool}
              className="rounded-lg bg-neon-green px-4 py-2 font-mono text-xs font-bold text-obsidian hover:brightness-110 disabled:opacity-50"
            >
              Send Test
            </button>
          </div>
        </form>

        <form onSubmit={handleManualVerifyUser} className="rounded-xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center gap-2 font-hud text-sm font-bold uppercase text-white">
            <UserCheck className="h-4 w-4 text-cyan-300" /> Manually Verify Player Email (Audit Logged)
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={verifyIdentifier}
              onChange={(e) => setVerifyIdentifier(e.target.value)}
              placeholder="Username or email address..."
              className="flex-1 rounded border border-white/10 bg-panel px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={busyTool}
              className="rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-4 py-2 font-mono text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
            >
              Verify User
            </button>
          </div>
        </form>
      </div>
      {/* Live Judge Metrics Snapshot */}
      {metrics && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="mb-3 flex items-center gap-2 font-hud text-sm font-bold uppercase text-white">
            <Activity className="h-4 w-4 text-neon-green" /> Live Judge & Server Telemetry
          </div>
          <div className="grid gap-3 sm:grid-cols-5">
            <div className="rounded-lg border border-white/10 bg-panel p-3">
              <div className="font-mono text-[10px] uppercase text-zinc-400">Queue Depth</div>
              <div className="mt-1 font-display text-xl font-black text-white">{metrics.queueDepth}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-panel p-3">
              <div className="font-mono text-[10px] uppercase text-zinc-400">Active / Cap</div>
              <div className="mt-1 font-display text-xl font-black text-neon-green">
                {metrics.activeCount} / {metrics.maxConcurrency}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-panel p-3">
              <div className="font-mono text-[10px] uppercase text-zinc-400">Wait p95</div>
              <div className="mt-1 font-display text-xl font-black text-white">{metrics.waitMs?.p95 ?? 0}ms</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-panel p-3">
              <div className="font-mono text-[10px] uppercase text-zinc-400">Exec p95</div>
              <div className="mt-1 font-display text-xl font-black text-white">{metrics.execMs?.p95 ?? 0}ms</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-panel p-3">
              <div className="font-mono text-[10px] uppercase text-zinc-400">Circuit Breaker</div>
              <div
                className={`mt-1 font-display text-base font-black ${
                  metrics.circuitState === 'CLOSED' ? 'text-neon-green' : 'text-rose-400'
                }`}
              >
                {metrics.circuitState}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Maintenance & Announcement Controls */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-hud text-sm font-bold uppercase text-white">
              <Wrench className="h-4 w-4 text-amber-300" /> Maintenance Mode
            </div>
            <span
              className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                sys.maintenanceMode ? 'bg-rose-500/20 text-rose-300' : 'bg-neon-green/15 text-neon-green'
              }`}
            >
              {sys.maintenanceMode ? 'PAUSED' : 'ONLINE'}
            </span>
          </div>
          <input
            type="text"
            value={maintInput}
            onChange={(e) => setMaintInput(e.target.value)}
            placeholder="Maintenance message shown to players..."
            className="w-full rounded border border-white/10 bg-panel px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleToggleMaint(true)}
              className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 font-mono text-xs font-bold text-rose-300 hover:bg-rose-500/25"
            >
              Enable Maintenance
            </button>
            <button
              type="button"
              onClick={() => handleToggleMaint(false)}
              className="rounded-lg border border-neon-green/40 bg-neon-green/15 px-3 py-2 font-mono text-xs font-bold text-neon-green hover:bg-neon-green/25"
            >
              Resume Arena
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveAnnouncement} className="rounded-xl border border-border bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-hud text-sm font-bold uppercase text-white">
              <Megaphone className="h-4 w-4 text-neon-purple" /> Global Status Banner
            </div>
            <label className="flex items-center gap-2 font-mono text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={annEnabled}
                onChange={(e) => setAnnEnabled(e.target.checked)}
                className="accent-neon-green"
              />
              Active
            </label>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              placeholder="e.g. Scheduled maintenance Sunday 02:00 IST"
              className="flex-1 rounded border border-white/10 bg-panel px-3 py-2 text-xs text-white outline-none focus:border-neon-purple"
            />
            <select
              value={annVariant}
              onChange={(e) => setAnnVariant(e.target.value)}
              className="rounded border border-white/10 bg-panel px-2 py-2 font-mono text-xs text-white"
            >
              <option value="info">info</option>
              <option value="warning">warning</option>
              <option value="danger">danger</option>
              <option value="success">success</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-lg bg-neon-purple px-4 py-2 font-mono text-xs font-bold text-white hover:brightness-110"
          >
            Save Banner
          </button>
        </form>
      </div>

      {/* Reports & Feedback Inbox */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-hud text-sm font-bold uppercase text-white">
            <AlertTriangle className="h-4 w-4 text-amber-300" /> Player, Problem & Feedback Reports ({reports.length})
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded border border-white/10 bg-panel px-3 py-1.5 font-mono text-xs text-white"
          >
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed</option>
            <option value="all">All</option>
          </select>
        </div>

        {reports.length === 0 ? (
          <p className="py-6 text-center font-mono text-xs text-zinc-500">No reports in this view.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div key={r._id} className="rounded-lg border border-white/10 bg-panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-neon-green">
                        {r.type}
                      </span>
                      <span className="font-mono text-xs font-semibold text-white">{r.reason}</span>
                      {r.targetUser && (
                        <span className="font-mono text-[11px] text-rose-300">
                          Target user: {r.targetUser.username}
                        </span>
                      )}
                      {r.targetProblem && (
                        <span className="font-mono text-[11px] text-cyan-300">
                          Problem: {r.targetProblem.title}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-zinc-300">{r.details}</p>
                    <p className="mt-1 font-mono text-[10px] text-zinc-500">
                      From: {r.reporter?.username || 'Anonymous'} · {new Date(r.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReportStatus(r._id, 'resolved')}
                      className="inline-flex items-center gap-1 rounded border border-neon-green/40 bg-neon-green/10 px-2.5 py-1 font-mono text-[11px] text-neon-green hover:bg-neon-green/20"
                    >
                      <Check className="h-3 w-3" /> Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportStatus(r._id, 'dismissed')}
                      className="inline-flex items-center gap-1 rounded border border-white/10 bg-surface px-2.5 py-1 font-mono text-[11px] text-zinc-400 hover:text-white"
                    >
                      <X className="h-3 w-3" /> Dismiss
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
