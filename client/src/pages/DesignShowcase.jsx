import { RANK_TIERS, getRankInfo } from '@config/ranks.js';
import { Flame, Shield, Swords, Zap } from 'lucide-react';
import { useState } from 'react';
import AngularCard from '../components/ui/AngularCard';
import Avatar from '../components/ui/Avatar';
import { ClassBadge, DifficultyIntensity } from '../components/ui/ClassIcon';
import GlowButton from '../components/ui/GlowButton';
import RankCrest from '../components/ui/RankCrest';
import SectionHeader from '../components/ui/SectionHeader';
import StatChip from '../components/ui/StatChip';
import XPBar from '../components/ui/XPBar';
import { AVATAR_CATALOG, AVATAR_FRAMES } from '../config/avatars';
import { useToast } from '../context/ToastContext';

const SAMPLE_RATINGS = [
  { rating: 450, rank: null },
  { rating: 1050, rank: null },
  { rating: 1350, rank: null },
  { rating: 1650, rank: null },
  { rating: 1950, rank: null },
  { rating: 2250, rank: null },
  { rating: 2480, rank: null },
  { rating: 2740, rank: 7 },
];

export default function DesignShowcase() {
  const { pushToast } = useToast();
  const [selectedTier, setSelectedTier] = useState('crown');

  const previewTierObj = RANK_TIERS.find((t) => t.id === selectedTier) || RANK_TIERS[5];

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 pb-24 sm:px-6">
      {/* Banner */}
      <AngularCard variant="hero" tierTheme={previewTierObj.theme} innerClassName="p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.25em] text-neon-green">
              GridLok Design System // Stage A
            </p>
            <h1 className="mt-1 font-display text-3xl font-black uppercase tracking-wide text-white sm:text-4xl">
              Esports UI, Rank Crests & Avatar Vault
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              Original SVG crests across 8 ranked tiers, 48 custom operative avatars paired with
              progressive frames, dynamic rank tinting, and angular HUD components.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <GlowButton
              onClick={() =>
                pushToast({
                  type: 'badge',
                  title: 'Badge Unlocked: First Blood',
                  message: 'Scored the opening solve in a ranked match!',
                })
              }
            >
              <Zap className="h-4 w-4" />
              Trigger Badge Toast
            </GlowButton>
            <GlowButton
              variant="purple"
              onClick={() =>
                pushToast({
                  type: 'success',
                  title: 'Division Promotion',
                  message: 'Promoted to Crown II (+28 Elo)!',
                })
              }
            >
              <Shield className="h-4 w-4" />
              Test Promotion
            </GlowButton>
          </div>
        </div>
      </AngularCard>

      {/* Rank Crests Showcase */}
      <section className="space-y-4">
        <SectionHeader
          kicker="8 Ranked Tiers"
          title="Original SVG Rank Crests & Color Themes"
          accentColor="#fbbf24"
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_RATINGS.map((sample) => {
            const info = getRankInfo(sample.rating, sample.rank);
            const active = selectedTier === info.tierId;
            return (
              <AngularCard
                key={info.tierId}
                hoverable
                tierTheme={info.theme}
                onClick={() => setSelectedTier(info.tierId)}
                className={`cursor-pointer ${active ? 'ring-2 ring-white/50' : ''}`}
                innerClassName="p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <RankCrest
                    rating={sample.rating}
                    leaderboardRank={sample.rank}
                    size="md"
                    showLabel
                    showProgress
                  />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 font-mono text-[11px] text-zinc-400">
                  <span>Rating: {sample.rating}</span>
                  <span style={{ color: info.theme.accentText }}>{info.theme.primary}</span>
                </div>
              </AngularCard>
            );
          })}
        </div>
      </section>

      {/* HUD Primitives & Problem Classes */}
      <section className="grid gap-6 lg:grid-cols-2">
        <AngularCard innerClassName="space-y-4 p-6">
          <SectionHeader kicker="Telemetry HUD" title="XP, Chips & Buttons" accentColor="#22d3ee" />
          <XPBar totalXp={1420} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatChip label="Win Rate" value="68%" icon={Swords} accentColor="#00ff88" />
            <StatChip label="Win Streak" value="7🔥" icon={Flame} accentColor="#fbbf24" />
            <StatChip label="Peak Tier" value="Conq #7" icon={Shield} accentColor="#fde047" />
          </div>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <GlowButton size="sm">Primary</GlowButton>
            <GlowButton size="sm" variant="purple">Purple</GlowButton>
            <GlowButton size="sm" variant="tier" tierTheme={previewTierObj.theme}>Tier Accent</GlowButton>
            <GlowButton size="sm" variant="danger">Forfeit</GlowButton>
            <GlowButton size="sm" variant="ghost">Ghost</GlowButton>
          </div>
        </AngularCard>

        <AngularCard innerClassName="space-y-4 p-6">
          <SectionHeader kicker="DSA Combat Classes" title="7 Classes & Difficulty" accentColor="#a855f7" />
          <div className="flex flex-wrap gap-2">
            <ClassBadge topics={['arrays']} />
            <ClassBadge topics={['graphs']} />
            <ClassBadge topics={['dp']} />
            <ClassBadge topics={['greedy']} />
            <ClassBadge topics={['stacks']} />
            <ClassBadge topics={['binary-search']} />
            <ClassBadge topics={['bit-manipulation']} />
          </div>
          <div className="flex flex-wrap items-center gap-5 border-t border-white/10 pt-3">
            <DifficultyIntensity difficulty="easy" points={1} />
            <DifficultyIntensity difficulty="medium" points={2} />
            <DifficultyIntensity difficulty="hard" points={3} />
          </div>
        </AngularCard>
      </section>

      {/* Avatar Frames + 48 Characters */}
      <section className="space-y-4">
        <SectionHeader
          kicker="8 Frames · 48 SVG Characters"
          title="Unlockable Frames & Operative Roster"
          accentColor="#00ff88"
        />
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-8">
          {AVATAR_FRAMES.map((frame, i) => (
            <AngularCard key={frame.id} innerClassName="flex flex-col items-center p-3 text-center">
              <Avatar
                avatarId={`${frame.id}-01`}
                frameTier={frame.id}
                level={10 + i * 5}
                size="md"
              />
              <p className="mt-2 font-hud text-xs font-bold uppercase text-white">{frame.name}</p>
              <p className="font-mono text-[10px] text-zinc-400">{frame.requiredTier}</p>
            </AngularCard>
          ))}
        </div>

        <AngularCard innerClassName="p-5">
          <p className="mb-3 font-mono text-xs uppercase tracking-wider text-zinc-400">
            All 48 Original SVG Operatives (6 per Rank Tier)
          </p>
          <div className="grid grid-cols-6 gap-3 sm:grid-cols-8 md:grid-cols-12">
            {AVATAR_CATALOG.map((av) => (
              <div key={av.id} className="flex flex-col items-center gap-1 text-center">
                <Avatar avatarId={av.id} frameTier={av.tier} size="sm" />
                <span className="truncate w-full font-mono text-[9px] text-zinc-400">{av.name}</span>
              </div>
            ))}
          </div>
        </AngularCard>
      </section>
    </div>
  );
}
