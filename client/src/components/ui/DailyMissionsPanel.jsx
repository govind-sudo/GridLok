import { CheckCircle2, Flame, Gift, Target } from 'lucide-react';
import { useState } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { playSound } from '../../utils/sound';
import AngularCard from './AngularCard';
import GlowButton from './GlowButton';
import SectionHeader from './SectionHeader';

export default function DailyMissionsPanel() {
  const { user, setUserData } = useAuth();
  const { pushToast } = useToast();
  const [claimingId, setClaimingId] = useState('');

  if (!user) return null;

  const missions = user.dailyMissions?.missions || [];
  const streakCount = user.loginStreak?.count ?? 1;

  const handleClaim = async (mission) => {
    setClaimingId(mission.id);
    try {
      const { data } = await api.post(`/users/missions/${encodeURIComponent(mission.id)}/claim`);
      setUserData({
        ...user,
        xp: data.xp,
        dailyMissions: data.dailyMissions,
        badges: data.badges,
        missionsClaimedTotal: data.missionsClaimedTotal,
      });
      playSound('solve');
      pushToast({
        type: 'success',
        title: `Mission Claimed (+${data.xpEarned} XP)`,
        message: mission.title,
      });
      if (data.newBadges?.length) {
        data.newBadges.forEach((b) =>
          pushToast({
            type: 'badge',
            title: 'Badge Unlocked!',
            message: b,
          })
        );
      }
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Claim Failed',
        message: err.response?.data?.message || 'Could not claim mission yet',
      });
    } finally {
      setClaimingId('');
    }
  };

  return (
    <AngularCard innerClassName="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeader kicker="Daily Operations" title="Missions & Login Streak" accentColor="#fbbf24" />
        <div className="clip-angular-sm flex items-center gap-2 border border-amber-400/40 bg-amber-400/10 px-3 py-1.5">
          <Flame className="h-4 w-4 text-amber-400" />
          <span className="font-display text-sm font-black text-amber-300">{streakCount}D</span>
          <span className="font-mono text-[10px] uppercase text-zinc-400">Streak</span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {missions.length === 0 ? (
          <p className="font-mono text-xs text-zinc-400">Daily missions sync automatically.</p>
        ) : (
          missions.map((m) => {
            const done = m.progress >= m.target;
            const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
            return (
              <div
                key={m.id}
                className={`clip-angular-sm flex flex-col justify-between border p-4 ${
                  m.claimed
                    ? 'border-white/10 bg-panel/40 opacity-75'
                    : done
                      ? 'border-neon-green/50 bg-neon-green/5'
                      : 'border-white/10 bg-panel/85'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-amber-300">
                      <Target className="h-3.5 w-3.5" />
                      +{m.xpReward} XP
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      {m.progress} / {m.target}
                    </span>
                  </div>
                  <h3 className="mt-2 font-hud text-sm font-bold uppercase text-white">{m.title}</h3>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-neon-green transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3">
                  {m.claimed ? (
                    <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-neon-green">
                      <CheckCircle2 className="h-4 w-4" />
                      Claimed
                    </div>
                  ) : done ? (
                    <GlowButton
                      size="sm"
                      disabled={claimingId === m.id}
                      onClick={() => handleClaim(m)}
                      className="w-full"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      {claimingId === m.id ? 'Claiming...' : 'Claim XP'}
                    </GlowButton>
                  ) : (
                    <div className="font-mono text-[10px] uppercase text-zinc-500">In Progress</div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </AngularCard>
  );
}
