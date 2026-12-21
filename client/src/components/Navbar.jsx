import { getLevelInfo } from '@config/progression.js';
import { Bell, Calendar, Code2, Flame, Home, LogOut, MessageSquarePlus, Shield, Swords, Trophy, User, Settings } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { socket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import { getHighestRating, getRankInfo } from '../utils/tiers';
import Avatar from './ui/Avatar';
import GlowButton from './ui/GlowButton';
import RankCrest from './ui/RankCrest';

const desktopLinks = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/lobby', label: 'Play', icon: Swords },
  { to: '/daily', label: 'Daily', icon: Calendar, isDaily: true },
  { to: '/practice', label: 'Practice', icon: Code2 },
  { to: '/leaderboard', label: 'Ladder', icon: Trophy },
  { to: '/profile', label: 'Profile', icon: User },
];

const mobileBottomLinks = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/lobby', label: 'Arena', icon: Swords },
  { to: '/daily', label: 'Daily', icon: Calendar, isDaily: true },
  { to: '/practice', label: 'Practice', icon: Code2 },
  { to: '/leaderboard', label: 'Ranks', icon: Trophy },
  { to: '/profile', label: 'Profile', icon: User },
];

export default function Navbar({ onOpenFeedback }) {
  const { isAuthenticated, loading, user, logout } = useAuth();
  const navigate = useNavigate();
  const displayRating = getHighestRating(user?.ratings);
  const rankInfo = getRankInfo(displayRating, user?.conquerorRank || null);
  const lvInfo = getLevelInfo(user?.xp ?? 0);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dailySolvedToday, setDailySolvedToday] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef(null);

  const fetchNotifications = useCallback(() => {
    if (!isAuthenticated) return;
    api
      .get('/daily/notifications')
      .then((res) => {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
        setDailySolvedToday(Boolean(res.data.dailySolvedToday));
      })
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    fetchNotifications();
    if (!isAuthenticated) return undefined;

    const onNewDaily = () => fetchNotifications();
    const onDailySolved = () => setDailySolvedToday(true);
    socket.on('daily:new_challenge', onNewDaily);
    window.addEventListener('gridlok:daily-solved', onDailySolved);
    return () => {
      socket.off('daily:new_challenge', onNewDaily);
      window.removeEventListener('gridlok:daily-solved', onDailySolved);
    };
  }, [fetchNotifications, isAuthenticated]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await api.post('/daily/notifications/read');
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // Ignore
    }
  };

  const visibleDesktop = [
    ...desktopLinks,
    ...(isAuthenticated ? [{ to: '/settings', label: 'Locker', icon: Settings }] : []),
    ...(user?.role === 'admin' ? [{ to: '/admin', label: 'Admin', icon: Shield }] : []),
  ];

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-white/10 bg-obsidian/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="group flex items-center gap-2.5">
            <span className="clip-angular-sm flex h-9 w-9 items-center justify-center border border-neon-green/50 bg-neon-green/15 font-display text-sm font-black text-neon-green shadow-neon-green transition group-hover:bg-neon-green group-hover:text-obsidian">
              GL
            </span>
            <div className="leading-none">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-xl font-black tracking-wider text-white">
                  GRID<span className="text-neon-green">LOK</span>
                </span>
                <span className="rounded border border-neon-purple/45 bg-neon-purple/15 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-widest text-neon-purple">
                  BETA
                </span>
              </div>
              <span className="block font-mono text-[9px] uppercase tracking-[0.25em] text-zinc-500">
                Arena Circuit
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {visibleDesktop.map((link) => {
              const Icon = link.icon;
              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/'}
                  className={({ isActive }) =>
                    `clip-angular-sm flex items-center gap-1.5 px-3.5 py-2 font-hud text-xs font-bold uppercase tracking-wider transition ${
                      isActive
                        ? 'border border-neon-green/45 bg-panel text-neon-green shadow-[0_0_16px_rgba(0,255,136,0.16)]'
                        : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {link.label}
                  {link.isDaily && isAuthenticated && !dailySolvedToday && (
                    <span
                      className="ml-0.5 h-2 w-2 animate-pulse rounded-full bg-neon-green shadow-[0_0_8px_#00ff88]"
                      title="Unsolved Daily Challenge"
                    />
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            {loading ? (
              <div className="clip-angular-sm h-10 w-32 animate-pulse bg-panel" />
            ) : isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenFeedback?.()}
                  title="Send Beta Feedback"
                  className="clip-angular-sm hidden h-9 items-center gap-1.5 border border-white/10 bg-panel px-2.5 font-mono text-[11px] font-semibold text-zinc-300 transition hover:border-neon-purple/50 hover:text-neon-purple sm:inline-flex"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Feedback
                </button>
                <div className="relative" ref={bellRef}>
                  <button
                    type="button"
                    onClick={() => setBellOpen((prev) => !prev)}
                    aria-label="Notifications"
                    className="clip-angular-sm relative flex h-9 w-9 items-center justify-center border border-white/10 bg-panel text-zinc-300 transition hover:border-neon-green/50 hover:text-neon-green"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute right-1 top-1 flex h-2.5 w-2.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-400" />
                      </span>
                    )}
                  </button>

                  {bellOpen && (
                    <div className="clip-angular-sm absolute right-0 mt-2 w-80 border border-white/15 bg-obsidian/95 p-3 shadow-2xl backdrop-blur-xl">
                      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                        <span className="font-hud text-xs font-bold uppercase tracking-wider text-white">
                          Circuit Alerts ({unreadCount})
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="font-mono text-[10px] text-neon-green hover:underline"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 space-y-2 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <p className="py-4 text-center font-mono text-xs text-zinc-500">
                            No notifications yet.
                          </p>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setBellOpen(false);
                                if (n.type === 'queue_empty_warning') {
                                  navigate('/admin');
                                } else {
                                  navigate('/daily');
                                }
                              }}
                              className={`w-full rounded-lg border p-2.5 text-left transition hover:border-white/25 ${
                                n.read
                                  ? 'border-white/5 bg-panel/40 opacity-70'
                                  : n.type === 'streak_at_risk'
                                    ? 'border-amber-400/50 bg-amber-500/10'
                                    : n.type === 'queue_empty_warning'
                                      ? 'border-rose-500/50 bg-rose-500/10'
                                      : 'border-neon-green/40 bg-neon-green/10'
                              }`}
                            >
                              <div className="font-hud text-xs font-bold uppercase text-white">
                                {n.title}
                              </div>
                              <p className="mt-0.5 font-mono text-[11px] text-zinc-300">
                                {n.message}
                              </p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <Link
                  to="/profile"
                  className="clip-angular-sm flex items-center gap-2.5 border bg-panel/90 px-2.5 py-1 transition hover:brightness-110"
                  style={{
                    borderColor: rankInfo.theme.border,
                    boxShadow: `0 0 18px -6px ${rankInfo.theme.glow}`,
                  }}
                >
                  <Avatar
                    avatarId={user.avatarId || 'bronze-01'}
                    frameTier={user.frameTier || 'bronze'}
                    level={lvInfo.level}
                    size="xs"
                  />
                  <div className="hidden leading-tight sm:block">
                    <div className="flex items-center gap-1.5">
                      <span className="font-hud text-xs font-bold uppercase tracking-wide text-white">
                        {user.username}
                      </span>
                      {(user.loginStreak?.count ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-bold text-amber-300">
                          <Flame className="h-3 w-3" />
                          {user.loginStreak.count}
                        </span>
                      )}
                    </div>
                    <p
                      className="font-mono text-[10px] font-bold"
                      style={{ color: rankInfo.theme.accentText }}
                    >
                      {rankInfo.label} · {displayRating}
                    </p>
                  </div>
                  <RankCrest rating={displayRating} leaderboardRank={user?.conquerorRank} size="xs" showPips={false} />
                </Link>

                <button
                  type="button"
                  onClick={logout}
                  title="Logout"
                  className="clip-angular-sm flex h-9 w-9 items-center justify-center border border-white/10 bg-panel text-zinc-400 transition hover:border-rose-500/50 hover:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Link to="/login">
                <GlowButton size="sm">Enter Arena</GlowButton>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-obsidian/95 px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl md:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around">
          {mobileBottomLinks.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 px-3 py-1 font-hud text-[10px] font-bold uppercase tracking-wider transition ${
                    isActive ? 'text-neon-green' : 'text-zinc-500 hover:text-zinc-200'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{link.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </>
  );
}
