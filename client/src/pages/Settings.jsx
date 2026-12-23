import { getLevelInfo } from '@config/progression.js';
import { RANK_TIERS } from '@config/ranks.js';
import { Lock, Save, ShieldCheck, Trash2, Volume2, VolumeX, Flame } from 'lucide-react';
import { useState } from 'react';
import api from '../api/axios';
import AngularCard from '../components/ui/AngularCard';
import Avatar from '../components/ui/Avatar';
import GlowButton from '../components/ui/GlowButton';
import RankCrest from '../components/ui/RankCrest';
import SectionHeader from '../components/ui/SectionHeader';
import {
  AVATAR_CATALOG,
  AVATAR_FRAMES,
  isAvatarUnlocked,
  isFrameUnlocked,
} from '../config/avatars';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getHighestRating, getRankInfo } from '../utils/tiers';

const ACCENTS = [
  { id: 'green', label: 'Electric Green', swatch: 'bg-[#00ff88]' },
  { id: 'purple', label: 'Neon Purple', swatch: 'bg-[#a855f7]' },
  { id: 'cyan', label: 'Cyber Cyan', swatch: 'bg-[#22d3ee]' },
];

const LANGUAGES = [
  { id: 'javascript', label: 'JavaScript' },
  { id: 'python', label: 'Python' },
  { id: 'cpp', label: 'C++' },
  { id: 'java', label: 'Java' },
];

export default function Settings() {
  const { user, updatePreferences, refreshUser, logout } = useAuth();
  const { pushToast } = useToast();
  const prefs = user?.preferences || {};

  const [avatarId, setAvatarId] = useState(user?.avatarId || 'bronze-01');
  const [frameTier, setFrameTier] = useState(user?.frameTier || 'bronze');
  const [tierTab, setTierTab] = useState('all');
  const [themeAccent, setThemeAccent] = useState(prefs.themeAccent || 'green');
  const [fontSize, setFontSize] = useState(prefs.fontSize || 14);
  const [defaultLanguage, setDefaultLanguage] = useState(prefs.defaultLanguage || 'javascript');
  const [soundEnabled, setSoundEnabled] = useState(prefs.soundEnabled ?? true);
  const [saving, setSaving] = useState(false);

  // Account & Security states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [totpSetup, setTotpSetup] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [secBusy, setSecBusy] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSecBusy(true);
    try {
      const { data } = await api.post('/auth/change-password', { currentPassword, newPassword });
      pushToast({ type: 'success', title: 'Password Updated', message: data.message });
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      pushToast({ type: 'danger', title: 'Error', message: err.response?.data?.message || 'Password update failed' });
    } finally {
      setSecBusy(false);
    }
  };

  const handleChangeEmail = async (e) => {
    e.preventDefault();
    setSecBusy(true);
    try {
      const { data } = await api.post('/auth/change-email', { newEmail, password: emailPassword });
      pushToast({ type: 'info', title: 'Check Your Inbox', message: data.message });
      setNewEmail('');
      setEmailPassword('');
    } catch (err) {
      pushToast({ type: 'danger', title: 'Error', message: err.response?.data?.message || 'Email change failed' });
    } finally {
      setSecBusy(false);
    }
  };

  const handleSetup2FA = async () => {
    try {
      const { data } = await api.post('/auth/2fa/setup');
      setTotpSetup(data);
    } catch (err) {
      pushToast({ type: 'danger', title: '2FA Error', message: err.response?.data?.message || 'Failed starting 2FA' });
    }
  };

  const handleEnable2FA = async () => {
    try {
      const { data } = await api.post('/auth/2fa/enable', { token: totpCode });
      pushToast({ type: 'success', title: '2FA Enabled', message: data.message });
      setTotpSetup(null);
      setTotpCode('');
      refreshUser();
    } catch (err) {
      pushToast({ type: 'danger', title: 'Invalid Code', message: err.response?.data?.message || 'Invalid 2FA token' });
    }
  };

  const handleDisable2FA = async () => {
    try {
      const { data } = await api.post('/auth/2fa/disable', { token: totpCode });
      pushToast({ type: 'info', title: '2FA Disabled', message: data.message });
      setTotpCode('');
      refreshUser();
    } catch (err) {
      pushToast({ type: 'danger', title: 'Invalid Code', message: err.response?.data?.message || 'Failed disabling 2FA' });
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== 'DELETE') {
      pushToast({ type: 'danger', title: 'Confirmation Required', message: 'Type DELETE to confirm account removal.' });
      return;
    }
    setSecBusy(true);
    try {
      const { data } = await api.delete('/auth/account');
      pushToast({ type: 'info', title: 'Account Scheduled for Removal', message: data.message });
      await logout();
    } catch (err) {
      pushToast({ type: 'danger', title: 'Error', message: err.response?.data?.message || 'Delete failed' });
    } finally {
      setSecBusy(false);
    }
  };

  const peakRating = Math.max(getHighestRating(user?.ratings), user?.seasonBestRating ?? 1200);
  const peakRank = getRankInfo(peakRating, user?.conquerorRank);
  const unlockedTierIndex = peakRank.tierIndex;
  const bestDailyStreak = Math.max(user?.dailyStreak?.best || 0, user?.dailyStreak?.current || 0);
  const lvInfo = getLevelInfo(user?.xp ?? 0);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updatePreferences({
        avatarId,
        frameTier,
        themeAccent,
        fontSize: Number(fontSize),
        defaultLanguage,
        soundEnabled,
      });
      pushToast({
        type: 'success',
        title: 'Loadout Saved',
        message: 'Avatar, frame, and editor preferences updated.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Save Failed',
        message: err.response?.data?.message || 'Failed to save settings',
      });
    } finally {
      setSaving(false);
    }
  };

  const visibleAvatars =
    tierTab === 'all' ? AVATAR_CATALOG : AVATAR_CATALOG.filter((a) => a.tier === tierTab);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      {/* Live Preview Header */}
      <AngularCard variant="hero" tierTheme={peakRank.theme} innerClassName="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar avatarId={avatarId} frameTier={frameTier} level={lvInfo.level} size="xl" />
            <div>
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-neon-purple">
                Operative Locker
              </span>
              <h1 className="font-display text-2xl font-black uppercase text-white sm:text-3xl">
                {user?.username || 'Player'} Loadout
              </h1>
              <p className="mt-1 font-mono text-xs text-zinc-400">
                Peak Unlocked Tier:{' '}
                <span className="font-bold" style={{ color: peakRank.theme.accentText }}>
                  {peakRank.label}
                </span>{' '}
                (Higher tiers unlock more avatars & frames!)
              </p>
            </div>
          </div>
          <RankCrest rating={peakRating} leaderboardRank={user?.conquerorRank} size="lg" showLabel />
        </div>
      </AngularCard>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Avatar Frames Picker */}
        <AngularCard innerClassName="space-y-4 p-6">
          <SectionHeader kicker="Tier & Streak Borders" title="Avatar Frames" accentColor="#a855f7" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {AVATAR_FRAMES.map((frame) => {
              const unlocked = isFrameUnlocked(frame, unlockedTierIndex, bestDailyStreak);
              const selected = frameTier === frame.id;
              return (
                <button
                  key={frame.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => setFrameTier(frame.id)}
                  className={`clip-angular-sm flex flex-col items-center border p-3 text-center transition ${
                    selected
                      ? 'border-neon-green bg-neon-green/10'
                      : unlocked
                        ? 'border-white/10 bg-panel/80 hover:border-white/30'
                        : 'cursor-not-allowed border-white/5 bg-panel/30 opacity-60'
                  }`}
                >
                  <Avatar
                    avatarId={avatarId}
                    frameTier={frame.id}
                    size="md"
                    locked={!unlocked}
                  />
                  <span className="mt-2 font-hud text-[11px] font-bold uppercase text-white">
                    {frame.name}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase text-zinc-400">
                    {!unlocked && <Lock className="h-2.5 w-2.5" />}
                    {frame.requiredStreak ? `${frame.requiredStreak}d streak` : frame.requiredTier}
                  </span>
                </button>
              );
            })}
          </div>
        </AngularCard>

        {/* 48 Avatar Characters Picker */}
        <AngularCard innerClassName="space-y-4 p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SectionHeader kicker="48 Original Operatives" title="Choose Avatar" accentColor="#00ff88" />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setTierTab('all')}
                className={`clip-angular-sm px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                  tierTab === 'all' ? 'bg-neon-green text-obsidian' : 'bg-panel text-zinc-400'
                }`}
              >
                All
              </button>
              {RANK_TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTierTab(t.id)}
                  className={`clip-angular-sm px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                    tierTab === t.id ? 'bg-neon-green text-obsidian' : 'bg-panel text-zinc-400'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 md:grid-cols-8">
            {visibleAvatars.map((av) => {
              const unlocked = isAvatarUnlocked(av, unlockedTierIndex, bestDailyStreak);
              const selected = avatarId === av.id;
              return (
                <button
                  key={av.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => setAvatarId(av.id)}
                  title={
                    unlocked
                      ? av.name
                      : av.requiredStreak
                        ? `Unlocks at ${av.requiredStreak}-day Daily Streak`
                        : `Unlocks at ${av.tier.toUpperCase()}`
                  }
                  className={`clip-angular-sm flex flex-col items-center border p-2 text-center transition ${
                    selected
                      ? 'border-neon-green bg-neon-green/15 ring-1 ring-neon-green'
                      : unlocked
                        ? 'border-white/10 bg-panel/70 hover:border-white/30'
                        : 'cursor-not-allowed border-white/5 bg-panel/30 opacity-55'
                  }`}
                >
                  <Avatar avatarId={av.id} frameTier={av.tier} size="sm" locked={!unlocked} />
                  <span className="mt-1.5 w-full truncate font-mono text-[9px] text-zinc-300">
                    {av.name}
                  </span>
                  {av.requiredStreak ? (
                    <span className="inline-flex items-center gap-0.5 font-mono text-[8px] uppercase text-amber-300">
                      <Flame className="h-2 w-2" />
                      {av.requiredStreak}d streak
                    </span>
                  ) : !unlocked ? (
                    <span className="font-mono text-[8px] uppercase text-zinc-500">
                      {av.tier}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </AngularCard>

        {/* System & Editor Settings */}
        <AngularCard innerClassName="space-y-5 p-6">
          <SectionHeader kicker="System Config" title="IDE & Audio Preferences" accentColor="#22d3ee" />

          <div>
            <label className="block font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
              Theme Accent
            </label>
            <div className="mt-2 grid grid-cols-3 gap-3">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setThemeAccent(a.id)}
                  className={`clip-angular-sm flex items-center gap-2.5 border px-3.5 py-3 text-xs font-semibold transition ${
                    themeAccent === a.id
                      ? 'border-white bg-panel text-white'
                      : 'border-white/10 bg-panel/50 text-zinc-400 hover:text-white'
                  }`}
                >
                  <span className={`h-3.5 w-3.5 rounded-full ${a.swatch}`} />
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="defaultLanguage" className="block font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                Default Language
              </label>
              <select
                id="defaultLanguage"
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value)}
                className="mt-2 w-full rounded border border-white/10 bg-panel px-4 py-3 font-mono text-sm text-white outline-none focus:border-neon-green"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fontSize" className="block font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                Editor Font Size ({fontSize}px)
              </label>
              <select
                id="fontSize"
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="mt-2 w-full rounded border border-white/10 bg-panel px-4 py-3 font-mono text-sm text-white outline-none focus:border-neon-purple"
              >
                {[12, 14, 16, 18, 20].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}px
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="clip-angular-sm flex items-center justify-between border border-white/10 bg-panel p-4">
            <div>
              <div className="text-sm font-semibold text-white">Arena Sound Cues</div>
              <div className="text-xs text-zinc-400">
                Button clicks, match found, countdown, solves, rank reveal, and results.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className={`clip-angular-sm inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs font-bold transition ${
                soundEnabled
                  ? 'bg-neon-green text-obsidian'
                  : 'border border-white/10 bg-surface text-zinc-400'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              {soundEnabled ? 'ON' : 'MUTED'}
            </button>
          </div>

          <GlowButton type="submit" disabled={saving} size="lg" className="w-full">
            <Save className="h-4 w-4" />
            {saving ? 'Saving Loadout...' : 'Save Settings & Loadout'}
          </GlowButton>
        </AngularCard>
      </form>

      {/* Account Security & Recovery */}
      <AngularCard innerClassName="space-y-6 p-6">
        <SectionHeader kicker="Account Security" title="Credentials, Verification & Privacy" accentColor="#f43f5e" />

        {!user?.emailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/40 bg-amber-500/10 p-4">
            <div className="text-xs text-amber-200">
              <strong className="font-hud uppercase text-white">Email Unverified — Ranked Queues Locked:</strong>{' '}
              To prevent multi-accounting and keep Elo fair, verify your email ({user?.email}) before joining ranked matches or Daily Leaderboards. Practice & bot warm-up remain open.
            </div>
            <GlowButton
              type="button"
              size="sm"
              disabled={secBusy}
              onClick={async () => {
                setSecBusy(true);
                try {
                  const { data } = await api.post('/auth/resend-verification');
                  pushToast({ type: 'success', title: 'Verification Email Sent', message: data.message });
                } catch (err) {
                  pushToast({ type: 'danger', title: 'Error', message: err.response?.data?.message || 'Unable to resend verification' });
                } finally {
                  setSecBusy(false);
                }
              }}
            >
              Resend Verification Email
            </GlowButton>
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <form onSubmit={handleChangePassword} className="space-y-3 rounded-lg border border-white/10 bg-panel p-4">
            <p className="font-hud text-xs font-bold uppercase text-white">Change Password</p>
            <input
              type="password"
              required
              placeholder="Current password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded border border-white/10 bg-obsidian px-3 py-2 text-xs text-white outline-none focus:border-neon-green"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="New password (min 6 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded border border-white/10 bg-obsidian px-3 py-2 text-xs text-white outline-none focus:border-neon-green"
            />
            <GlowButton type="submit" size="sm" disabled={secBusy}>
              Update Password
            </GlowButton>
          </form>

          <form onSubmit={handleChangeEmail} className="space-y-3 rounded-lg border border-white/10 bg-panel p-4">
            <p className="font-hud text-xs font-bold uppercase text-white">
              Change Email ({user?.emailVerified ? 'Verified' : 'Unverified'})
            </p>
            <input
              type="email"
              required
              placeholder="New email address"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="w-full rounded border border-white/10 bg-obsidian px-3 py-2 text-xs text-white outline-none focus:border-neon-purple"
            />
            <input
              type="password"
              required
              placeholder="Confirm current password"
              value={emailPassword}
              onChange={(e) => setEmailPassword(e.target.value)}
              className="w-full rounded border border-white/10 bg-obsidian px-3 py-2 text-xs text-white outline-none focus:border-neon-purple"
            />
            <GlowButton type="submit" variant="purple" size="sm" disabled={secBusy}>
              Send Email Change Link
            </GlowButton>
          </form>
        </div>

        {/* Optional TOTP 2FA */}
        <div className="rounded-lg border border-white/10 bg-panel p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-hud text-xs font-bold uppercase text-white">
              <ShieldCheck className="h-4 w-4 text-neon-green" /> Two-Factor Authentication (TOTP)
            </div>
            <span className={`font-mono text-[11px] font-bold ${user?.totpEnabled ? 'text-neon-green' : 'text-zinc-400'}`}>
              {user?.totpEnabled ? 'ENABLED' : 'DISABLED'}
            </span>
          </div>
          {!user?.totpEnabled ? (
            totpSetup ? (
              <div className="space-y-2 font-mono text-xs text-zinc-300">
                <p>Add this Base32 secret to your Authenticator app: <span className="text-neon-green">{totpSetup.secret}</span></p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="6-digit code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    className="rounded border border-white/10 bg-obsidian px-3 py-1.5 text-white"
                  />
                  <GlowButton type="button" size="sm" onClick={handleEnable2FA}>Verify & Enable</GlowButton>
                </div>
              </div>
            ) : (
              <GlowButton type="button" variant="ghost" size="sm" onClick={handleSetup2FA}>
                Configure Authenticator 2FA
              </GlowButton>
            )
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 2FA code to disable"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                className="rounded border border-white/10 bg-obsidian px-3 py-1.5 font-mono text-xs text-white"
              />
              <GlowButton type="button" variant="danger" size="sm" onClick={handleDisable2FA}>
                Disable 2FA
              </GlowButton>
            </div>
          )}
        </div>

        {/* Soft Delete Account */}
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-4 space-y-3">
          <div className="flex items-center gap-2 font-hud text-xs font-bold uppercase text-rose-300">
            <Trash2 className="h-4 w-4" /> Danger Zone: Delete Account
          </div>
          <p className="text-xs text-zinc-400">
            Deactivates your account immediately and schedules full anonymization & personal data removal within 30 days. Type <strong className="text-white">DELETE</strong> to confirm.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Type DELETE"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              className="rounded border border-rose-500/30 bg-obsidian px-3 py-1.5 font-mono text-xs text-white"
            />
            <GlowButton type="button" variant="danger" size="sm" disabled={secBusy} onClick={handleDeleteAccount}>
              Delete My Account
            </GlowButton>
          </div>
        </div>
      </AngularCard>
    </div>
  );
}
