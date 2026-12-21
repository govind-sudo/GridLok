import { AVATAR_CATALOG } from '../config/avatars';
import { ChevronRight, Shield, Swords, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { socket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Avatar from './ui/Avatar';
import GlowButton from './ui/GlowButton';

export default function OnboardingFlow({ onClose }) {
  const { user, setUserData } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [username, setUsername] = useState(user?.username || '');
  const [avatarId, setAvatarId] = useState(user?.avatarId || 'bronze-01');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const starterAvatars = AVATAR_CATALOG.filter((a) => a.tier === 'bronze');

  const completeOnboarding = async ({ launchBot = false } = {}) => {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.post('/auth/onboarding', {
        username: username.trim(),
        avatarId,
        completed: true,
      });
      setUserData(data.user);
      if (launchBot) {
        const onMatchFound = ({ matchId }) => {
          socket.off('match:found', onMatchFound);
          onClose?.();
          navigate(`/match/${matchId}`);
        };
        socket.on('match:found', onMatchFound);
        socket.emit('match:play_bot', { timeControl: 'blitz' });
        pushToast({
          type: 'success',
          title: 'Warm-up Bot Match Ready!',
          message: 'Entering your first unrated Blitz bot match...',
        });
      } else {
        onClose?.();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save operative setup.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="clip-angular w-full max-w-xl border border-neon-green/40 bg-obsidian p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="font-mono text-xs uppercase tracking-widest text-neon-green">
            Operative Calibration · Step {step} of 3
          </div>
          <button
            type="button"
            onClick={() => completeOnboarding({ launchBot: false })}
            className="font-mono text-xs text-zinc-400 hover:text-white"
          >
            Skip Tutorial
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded border border-rose-500/40 bg-rose-500/10 p-3 font-mono text-xs text-rose-300">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="mt-5 space-y-5">
            <div className="flex items-center gap-3">
              <UserCheck className="h-6 w-6 text-neon-green" />
              <h2 className="font-display text-2xl font-black uppercase text-white">
                Claim Callsign & Avatar
              </h2>
            </div>

            <div>
              <label className="block font-mono text-xs uppercase text-zinc-400">
                Handle (3-20 alphanumeric/underscore)
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={20}
                className="mt-1.5 w-full rounded border border-white/10 bg-panel px-4 py-2.5 text-sm text-white outline-none focus:border-neon-green"
              />
            </div>

            <div>
              <p className="mb-2 font-mono text-xs uppercase text-zinc-400">Starter Avatar</p>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {starterAvatars.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setAvatarId(av.id)}
                    className={`clip-angular-sm flex flex-col items-center gap-1 border p-2 transition ${
                      avatarId === av.id
                        ? 'border-neon-green bg-neon-green/10'
                        : 'border-white/10 bg-panel hover:border-white/30'
                    }`}
                  >
                    <Avatar avatarId={av.id} frameTier="bronze" size="sm" />
                    <span className="truncate font-mono text-[10px] text-zinc-300">{av.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <GlowButton onClick={() => setStep(2)}>
                Next: How Matches Work <ChevronRight className="h-4 w-4" />
              </GlowButton>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-5 space-y-5">
            <div className="flex items-center gap-3">
              <Shield className="h-6 w-6 text-neon-purple" />
              <h2 className="font-display text-2xl font-black uppercase text-white">
                How GridLok Works
              </h2>
            </div>

            <div className="grid gap-3 text-sm text-zinc-300 sm:grid-cols-3">
              <div className="clip-angular-sm border border-white/10 bg-panel p-4">
                <p className="font-hud text-xs font-bold uppercase text-neon-green">1. Shared Set</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Both players solve the exact same problems in the same order under Blitz (5m), Rapid (10m), or Classic (20m) clocks.
                </p>
              </div>
              <div className="clip-angular-sm border border-white/10 bg-panel p-4">
                <p className="font-hud text-xs font-bold uppercase text-neon-purple">2. Scoring</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Easy = 1 pt, Medium = 2 pts, Hard = 3 pts. Solve all problems to win immediately, or lead when time expires.
                </p>
              </div>
              <div className="clip-angular-sm border border-white/10 bg-panel p-4">
                <p className="font-hud text-xs font-bold uppercase text-amber-300">3. Ranks & XP</p>
                <p className="mt-1 text-xs text-zinc-400">
                  Climb from Bronze III through Conqueror #100. Unlock avatar frames, badges, and daily streaks along the way.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <GlowButton variant="ghost" size="sm" onClick={() => setStep(1)}>
                Back
              </GlowButton>
              <GlowButton onClick={() => setStep(3)}>
                Next: First Match <ChevronRight className="h-4 w-4" />
              </GlowButton>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-5 space-y-5">
            <div className="flex items-center gap-3">
              <Swords className="h-6 w-6 text-neon-green" />
              <h2 className="font-display text-2xl font-black uppercase text-white">
                Ready for Your First Match?
              </h2>
            </div>
            <p className="text-sm text-zinc-300">
              Jump into an instant, zero-risk <strong className="text-neon-green">Blitz Practice Bot Match</strong> to test the live IDE, runner, and duel HUD — or head straight to the dashboard.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <GlowButton
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => completeOnboarding({ launchBot: false })}
              >
                Go to Dashboard
              </GlowButton>
              <GlowButton
                size="lg"
                disabled={saving}
                onClick={() => completeOnboarding({ launchBot: true })}
              >
                <Swords className="h-4 w-4" />
                {saving ? 'Deploying...' : 'Launch Free Bot Match'}
              </GlowButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
