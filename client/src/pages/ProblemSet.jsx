import { PROBLEM_CLASSES } from '@config/progression.js';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Flame,
  RotateCcw,
  Search,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import AngularCard from '../components/ui/AngularCard';
import { ClassBadge, DifficultyIntensity, getClassMeta } from '../components/ui/ClassIcon';
import GlowButton from '../components/ui/GlowButton';
import SectionHeader from '../components/ui/SectionHeader';
import { getRankInfo } from '../utils/tiers';

const LIMIT = 20;

const SORTABLE_COLUMNS = [
  { key: 'number', label: '#' },
  { key: 'title', label: 'Title' },
  { key: 'rating', label: 'Rating' },
  { key: 'difficulty', label: 'Difficulty' },
  { key: 'acceptance', label: 'Acceptance' },
];

function StatusIcon({ status }) {
  if (status === 'solved') {
    return (
      <span title="Solved" className="inline-flex items-center justify-center text-neon-green">
        <CheckCircle2 className="h-4 w-4" />
      </span>
    );
  }
  if (status === 'attempted') {
    return (
      <span title="Attempted" className="inline-flex items-center justify-center text-amber-400">
        <Clock className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span title="Unsolved" className="inline-flex items-center justify-center text-zinc-600">
      <Circle className="h-4 w-4" />
    </span>
  );
}

export default function ProblemSet() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Read filters/sort/page strictly from URL query string
  const sort = searchParams.get('sort') || 'rating';
  const order = searchParams.get('order') || 'asc';
  const difficulty = searchParams.get('difficulty') || '';
  const problemClass = searchParams.get('class') || '';
  const status = searchParams.get('status') || '';
  const topicsParam = searchParams.get('topics') || '';
  const selectedTopics = useMemo(
    () => (topicsParam ? topicsParam.split(',').map((t) => t.trim()).filter(Boolean) : []),
    [topicsParam]
  );
  const minRating = Math.max(800, Math.min(2800, Number(searchParams.get('minRating')) || 800));
  const maxRating = Math.max(minRating, Math.min(2800, Number(searchParams.get('maxRating')) || 2800));
  const qUrl = searchParams.get('q') || '';
  const page = Math.max(1, parseInt(searchParams.get('page'), 10) || 1);

  const [searchInput, setSearchInput] = useState(qUrl);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const topicsRef = useRef(null);

  const [problems, setProblems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [availableTopics, setAvailableTopics] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pickingRandom, setPickingRandom] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);

  // Keep search input synced when Back/Clear changes URL
  useEffect(() => {
    setSearchInput(qUrl);
  }, [qUrl]);

  // Persist current list query string for Back-to-list recovery
  const currentSearchStr = searchParams.toString() ? `?${searchParams.toString()}` : '';
  useEffect(() => {
    sessionStorage.setItem('gridlok_practice_list_query', currentSearchStr);
  }, [currentSearchStr]);

  // Close topics popover on outside click
  useEffect(() => {
    const onDocClick = (e) => {
      if (topicsRef.current && !topicsRef.current.contains(e.target)) {
        setTopicsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const updateParams = useCallback(
    (patch, resetPage = true) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (
          v === '' ||
          v === null ||
          v === undefined ||
          (k === 'minRating' && Number(v) <= 800) ||
          (k === 'maxRating' && Number(v) >= 2800) ||
          (k === 'sort' && v === 'rating') ||
          (k === 'order' && v === 'asc' && (patch.sort ?? sort) === 'rating') ||
          (k === 'page' && Number(v) <= 1)
        ) {
          next.delete(k);
        } else {
          next.set(k, String(v));
        }
      }
      if (resetPage && !('page' in patch)) {
        next.delete('page');
      }
      setSearchParams(next, { replace: false });
    },
    [searchParams, setSearchParams, sort]
  );

  // Debounce search input -> URL `q`
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput.trim() !== qUrl) {
        updateParams({ q: searchInput.trim() });
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [qUrl, searchInput, updateParams]);

  const fetchProblems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        sort,
        order,
        page,
        limit: LIMIT,
      };
      if (difficulty) params.difficulty = difficulty;
      if (problemClass) params.class = problemClass;
      if (status) params.status = status;
      if (selectedTopics.length) params.topics = selectedTopics.join(',');
      if (minRating > 800) params.minRating = minRating;
      if (maxRating < 2800) params.maxRating = maxRating;
      if (qUrl) params.q = qUrl;

      const { data } = await api.get('/problems', { params });
      setProblems(data.problems || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (data.availableTopics?.length) {
        setAvailableTopics(data.availableTopics);
      }
      setSummary(data.userSummary || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load problem set');
    } finally {
      setLoading(false);
    }
  }, [difficulty, maxRating, minRating, order, page, problemClass, qUrl, selectedTopics, sort, status]);

  useEffect(() => {
    fetchProblems();
  }, [fetchProblems]);

  const handleSortClick = (colKey) => {
    if (sort === colKey) {
      const nextOrder = order === 'asc' ? 'desc' : 'asc';
      const next = new URLSearchParams(searchParams);
      if (colKey === 'rating' && nextOrder === 'asc') {
        next.delete('sort');
        next.delete('order');
      } else {
        next.set('sort', colKey);
        next.set('order', nextOrder);
      }
      next.delete('page');
      setSearchParams(next);
    } else {
      const next = new URLSearchParams(searchParams);
      if (colKey === 'rating') {
        next.delete('sort');
        next.delete('order');
      } else {
        next.set('sort', colKey);
        next.set('order', 'asc');
      }
      next.delete('page');
      setSearchParams(next);
    }
  };

  const toggleTopic = (topic) => {
    const nextList = selectedTopics.includes(topic)
      ? selectedTopics.filter((t) => t !== topic)
      : [...selectedTopics, topic];
    updateParams({ topics: nextList.join(',') });
  };

  const clearAllFilters = () => {
    setSearchInput('');
    const next = new URLSearchParams();
    if (sort !== 'rating') next.set('sort', sort);
    if (order !== 'asc') next.set('order', order);
    setSearchParams(next);
  };

  const handleRandomProblem = async () => {
    setPickingRandom(true);
    setError('');
    try {
      const params = {};
      if (difficulty) params.difficulty = difficulty;
      if (problemClass) params.class = problemClass;
      if (status) params.status = status;
      if (selectedTopics.length) params.topics = selectedTopics.join(',');
      if (minRating > 800) params.minRating = minRating;
      if (maxRating < 2800) params.maxRating = maxRating;
      if (qUrl) params.q = qUrl;

      const { data } = await api.get('/problems/random', { params });
      if (data.slug) {
        navigate(`/practice/${data.slug}${currentSearchStr}`);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'No problems match your filters');
    } finally {
      setPickingRandom(false);
    }
  };

  const openProblem = (slug) => {
    navigate(`/practice/${slug}${currentSearchStr}`);
  };

  const activeChips = [];
  if (difficulty) activeChips.push({ key: 'difficulty', label: `Diff: ${difficulty}`, clear: () => updateParams({ difficulty: '' }) });
  if (problemClass) {
    const clsName = PROBLEM_CLASSES.find((c) => c.id === problemClass)?.name || problemClass;
    activeChips.push({ key: 'class', label: `Class: ${clsName}`, clear: () => updateParams({ class: '' }) });
  }
  if (status) activeChips.push({ key: 'status', label: `Status: ${status}`, clear: () => updateParams({ status: '' }) });
  if (minRating > 800 || maxRating < 2800) {
    activeChips.push({
      key: 'rating',
      label: `Rating: ${minRating}–${maxRating}`,
      clear: () => updateParams({ minRating: 800, maxRating: 2800 }),
    });
  }
  if (qUrl) activeChips.push({ key: 'q', label: `Search: "${qUrl}"`, clear: () => { setSearchInput(''); updateParams({ q: '' }); } });
  for (const t of selectedTopics) {
    activeChips.push({ key: `topic-${t}`, label: `Topic: ${t}`, clear: () => toggleTopic(t) });
  }

  const minRankColor = getRankInfo(minRating).theme.accentText;
  const maxRankColor = getRankInfo(maxRating).theme.accentText;

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-7 sm:px-6">
      {/* Header + Top Summary Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          kicker="Training Grounds"
          title="GridLok Problem Set"
          accentColor="#00ff88"
        />

        <GlowButton
          variant="purple"
          size="md"
          disabled={pickingRandom}
          onClick={handleRandomProblem}
        >
          <Shuffle className="h-4 w-4" />
          {pickingRandom ? 'Picking...' : 'Random Problem'}
        </GlowButton>
      </div>

      {/* Top Progress Strip */}
      <AngularCard innerClassName="p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
          <div className="flex items-center gap-4 lg:col-span-3">
            <div className="clip-angular-sm border border-neon-green/40 bg-neon-green/10 px-4 py-2.5 text-center">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">Solved</p>
              <p className="font-display text-xl font-black text-neon-green">
                {summary ? `${summary.solvedCount} / ${summary.totalCount}` : '— / —'}
              </p>
            </div>
            <div className="clip-angular-sm flex items-center gap-2 border border-amber-400/35 bg-amber-400/10 px-3.5 py-2.5">
              <Flame className="h-5 w-5 text-amber-400" />
              <div>
                <p className="font-mono text-[10px] uppercase text-zinc-400">Streak</p>
                <p className="font-display text-lg font-black text-amber-300">
                  {summary?.streak ?? 1}d
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-9">
            {[
              { label: 'Easy', solved: summary?.easySolved ?? 0, total: summary?.easyTotal ?? 40, color: '#00ff88' },
              { label: 'Medium', solved: summary?.mediumSolved ?? 0, total: summary?.mediumTotal ?? 50, color: '#fbbf24' },
              { label: 'Hard', solved: summary?.hardSolved ?? 0, total: summary?.hardTotal ?? 30, color: '#fb7185' },
            ].map((bar) => {
              const pct = bar.total > 0 ? Math.round((bar.solved / bar.total) * 100) : 0;
              return (
                <div key={bar.label} className="clip-angular-sm border border-white/10 bg-panel/75 px-3.5 py-2.5">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-bold uppercase" style={{ color: bar.color }}>
                      {bar.label}
                    </span>
                    <span className="text-zinc-300">
                      <span className="font-bold text-white">{bar.solved}</span> / {bar.total}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: bar.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </AngularCard>

      {/* Filters & Search Toolbar */}
      <AngularCard innerClassName="space-y-4 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-12">
          {/* Search box */}
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              aria-label="Search problems by title or topic"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title or topic (e.g. dijkstra, dp)..."
              className="w-full rounded border border-white/10 bg-panel py-2 pl-9 pr-3 font-mono text-xs text-white placeholder-zinc-500 outline-none focus:border-neon-green"
            />
          </div>

          {/* Difficulty select */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by difficulty"
              value={difficulty}
              onChange={(e) => updateParams({ difficulty: e.target.value })}
              className="w-full rounded border border-white/10 bg-panel px-3 py-2 font-mono text-xs text-white outline-none focus:border-neon-green"
            >
              <option value="">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          {/* Class select */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by class"
              value={problemClass}
              onChange={(e) => updateParams({ class: e.target.value })}
              className="w-full rounded border border-white/10 bg-panel px-3 py-2 font-mono text-xs text-white outline-none focus:border-neon-purple"
            >
              <option value="">All Classes</option>
              {PROBLEM_CLASSES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.subtitle})
                </option>
              ))}
            </select>
          </div>

          {/* Status select */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => updateParams({ status: e.target.value })}
              className="w-full rounded border border-white/10 bg-panel px-3 py-2 font-mono text-xs text-white outline-none focus:border-neon-green"
            >
              <option value="">All Status</option>
              <option value="unsolved">Unsolved</option>
              <option value="attempted">Attempted</option>
              <option value="solved">Solved</option>
            </select>
          </div>

          {/* Multi-select Topics dropdown */}
          <div ref={topicsRef} className="relative md:col-span-2">
            <button
              type="button"
              onClick={() => setTopicsOpen((o) => !o)}
              className="flex w-full items-center justify-between rounded border border-white/10 bg-panel px-3 py-2 font-mono text-xs text-white hover:border-neon-purple/60"
            >
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-neon-purple" />
                Topics {selectedTopics.length > 0 ? `(${selectedTopics.length})` : ''}
              </span>
              <span className="text-zinc-500">▾</span>
            </button>

            {topicsOpen && (
              <div className="absolute right-0 z-40 mt-1.5 max-h-72 w-64 overflow-y-auto rounded border border-white/15 bg-surface p-2.5 shadow-2xl">
                <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase text-zinc-400">
                  <span>Select Topics</span>
                  {selectedTopics.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateParams({ topics: '' })}
                      className="text-neon-green hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableTopics.map((t) => {
                    const active = selectedTopics.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTopic(t)}
                        className={`rounded px-2 py-1 font-mono text-[11px] transition ${
                          active
                            ? 'bg-neon-purple text-white font-bold'
                            : 'border border-white/10 bg-panel text-zinc-300 hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Rating Range Slider (800 - 2800) */}
        <div className="flex flex-wrap items-center gap-4 border-t border-white/10 pt-3">
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="uppercase text-zinc-400">Rating Range:</span>
            <span className="font-bold" style={{ color: minRankColor }}>
              {minRating}
            </span>
            <span className="text-zinc-500">–</span>
            <span className="font-bold" style={{ color: maxRankColor }}>
              {maxRating}
            </span>
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-3 min-w-[240px]">
            <label className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
              <span>Min</span>
              <input
                type="range"
                min={800}
                max={2800}
                step={50}
                value={minRating}
                onChange={(e) => {
                  const val = Math.min(Number(e.target.value), maxRating);
                  updateParams({ minRating: val });
                }}
                className="accent-neon-green"
              />
            </label>
            <label className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
              <span>Max</span>
              <input
                type="range"
                min={800}
                max={2800}
                step={50}
                value={maxRating}
                onChange={(e) => {
                  const val = Math.max(Number(e.target.value), minRating);
                  updateParams({ maxRating: val });
                }}
                className="accent-neon-purple"
              />
            </label>
          </div>

          <span className="font-mono text-xs text-zinc-400">
            Showing <span className="font-bold text-white">{total}</span> problems
          </span>
        </div>

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                className="clip-angular-sm inline-flex items-center gap-1.5 border border-neon-green/35 bg-neon-green/10 px-2.5 py-1 font-mono text-[11px] text-neon-green hover:bg-neon-green/20"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px] text-zinc-400 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Clear all
            </button>
          </div>
        )}
      </AngularCard>

      {/* Error State */}
      {error ? (
        <AngularCard innerClassName="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="font-hud text-sm font-bold uppercase text-rose-400">
              Problem Set Load Error
            </p>
            <p className="mt-1 font-mono text-xs text-zinc-300">{error}</p>
          </div>
          <GlowButton size="sm" onClick={fetchProblems}>
            Retry
          </GlowButton>
        </AngularCard>
      ) : loading ? (
        /* Loading Skeletons */
        <AngularCard innerClassName="space-y-2 p-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className="h-11 w-full animate-pulse rounded bg-panel/80"
            />
          ))}
        </AngularCard>
      ) : problems.length === 0 ? (
        /* Empty State */
        <AngularCard innerClassName="p-12 text-center">
          <p className="font-display text-lg font-bold uppercase text-white">
            No problems match your filters
          </p>
          <p className="mt-1 font-mono text-xs text-zinc-400">
            Adjust difficulty, class, topic tags, or rating bounds to see problems.
          </p>
          <div className="mt-5 flex justify-center">
            <GlowButton size="sm" onClick={clearAllFilters}>
              Clear all filters
            </GlowButton>
          </div>
        </AngularCard>
      ) : (
        <>
          {/* Desktop Table */}
          <AngularCard className="hidden md:block" innerClassName="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-panel/85 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-4 py-3.5 w-12">Status</th>
                    {SORTABLE_COLUMNS.slice(0, 2).map((col) => (
                      <th key={col.key} className="px-3 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSortClick(col.key)}
                          className={`inline-flex items-center gap-1 font-mono uppercase transition hover:text-white ${
                            sort === col.key ? 'text-neon-green font-bold' : ''
                          }`}
                        >
                          <span>{col.label}</span>
                          {sort === col.key ? (
                            order === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-40" />
                          )}
                        </button>
                      </th>
                    ))}
                    <th className="px-3 py-3.5">Class</th>
                    <th className="px-3 py-3.5">Topics</th>
                    {SORTABLE_COLUMNS.slice(2).map((col) => (
                      <th key={col.key} className="px-3 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleSortClick(col.key)}
                          className={`inline-flex items-center gap-1 font-mono uppercase transition hover:text-white ${
                            sort === col.key ? 'text-neon-green font-bold' : ''
                          }`}
                        >
                          <span>{col.label}</span>
                          {sort === col.key ? (
                            order === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-40" />
                          )}
                        </button>
                      </th>
                    ))}
                    <th className="px-4 py-3.5 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {problems.map((row) => {
                    const clsMeta = getClassMeta(row.class, row.topics);
                    const tierTheme = getRankInfo(row.rating).theme;
                    const isHovered = hoveredId === row._id;

                    return (
                      <tr
                        key={row._id}
                        onClick={() => openProblem(row.slug)}
                        onMouseEnter={() => setHoveredId(row._id)}
                        onMouseLeave={() => setHoveredId(null)}
                        className="cursor-pointer transition-colors"
                        style={{
                          backgroundColor: isHovered ? clsMeta.bgTint : undefined,
                          boxShadow: isHovered ? `inset 3px 0 0 ${clsMeta.color}` : undefined,
                        }}
                      >
                        <td className="px-4 py-3.5 text-center">
                          <StatusIcon status={row.status} />
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs text-zinc-400">
                          {row.number}
                        </td>
                        <td className="px-3 py-3.5 font-hud text-sm font-bold text-white">
                          {row.title}
                        </td>
                        <td className="px-3 py-3.5">
                          <ClassBadge classId={row.class} topics={row.topics} />
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {(row.topics || []).slice(0, 3).map((t) => (
                              <span
                                key={t}
                                className="rounded border border-white/10 bg-panel px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className="font-display text-sm font-black"
                            style={{ color: tierTheme.accentText }}
                            title={getRankInfo(row.rating).label}
                          >
                            {row.rating}
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <DifficultyIntensity
                            difficulty={row.difficulty}
                            points={row.points}
                            showPoints={false}
                          />
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs text-zinc-300">
                          {Number(row.acceptance || 0).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs font-bold text-zinc-200">
                          +{row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AngularCard>

          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {problems.map((row) => {
              const clsMeta = getClassMeta(row.class, row.topics);
              const tierTheme = getRankInfo(row.rating).theme;
              return (
                <AngularCard
                  key={row._id}
                  onClick={() => openProblem(row.slug)}
                  tierTheme={{
                    border: `${clsMeta.color}44`,
                    glow: clsMeta.glow,
                    gradient: 'linear-gradient(155deg, rgba(22,23,34,0.95), rgba(10,11,18,0.98))',
                  }}
                  size="sm"
                  className="cursor-pointer"
                  innerClassName="p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <StatusIcon status={row.status} />
                      <span className="font-mono text-xs text-zinc-400">#{row.number}</span>
                      <h3 className="font-hud text-sm font-bold text-white">{row.title}</h3>
                    </div>
                    <span
                      className="font-display text-sm font-black shrink-0"
                      style={{ color: tierTheme.accentText }}
                    >
                      {row.rating}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ClassBadge classId={row.class} topics={row.topics} />
                    <DifficultyIntensity difficulty={row.difficulty} points={row.points} />
                    <span className="font-mono text-[11px] text-zinc-400">
                      Acc: {Number(row.acceptance || 0).toFixed(1)}%
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {(row.topics || []).map((t) => (
                      <span
                        key={t}
                        className="rounded border border-white/10 bg-panel px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </AngularCard>
              );
            })}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="font-mono text-xs text-zinc-400">
              Page <span className="font-bold text-white">{page}</span> of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <GlowButton
                variant="ghost"
                size="sm"
                disabled={page <= 1}
                onClick={() => updateParams({ page: page - 1 }, false)}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </GlowButton>

              {Array.from({ length: totalPages }).map((_, i) => {
                const p = i + 1;
                if (totalPages > 7 && p !== 1 && p !== totalPages && Math.abs(p - page) > 1) {
                  if (p === 2 || p === totalPages - 1) {
                    return (
                      <span key={p} className="px-1 font-mono text-xs text-zinc-600">
                        …
                      </span>
                    );
                  }
                  return null;
                }
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => updateParams({ page: p }, false)}
                    className={`clip-angular-sm h-8 min-w-[2rem] px-2 font-mono text-xs font-bold transition ${
                      p === page
                        ? 'bg-neon-green text-obsidian shadow-neon-green'
                        : 'border border-white/10 bg-panel text-zinc-400 hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}

              <GlowButton
                variant="ghost"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: page + 1 }, false)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </GlowButton>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
