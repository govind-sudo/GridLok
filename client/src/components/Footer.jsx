import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-white/10 bg-obsidian/90 px-4 py-8 text-xs text-zinc-500 sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-display font-black tracking-wider text-zinc-200">
              GRID<span className="text-neon-green">LOK</span>
            </span>
            <span className="rounded border border-neon-purple/40 bg-neon-purple/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-neon-purple">
              BETA
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              · Competitive 1v1 DSA Arena
            </span>
          </div>
          <p className="font-mono text-[10px] text-zinc-600">
            Essential Security Cookies Only: GridLok uses strictly necessary httpOnly session & CSRF cookies (no ad trackers).
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px]">
          <Link to="/terms" className="transition hover:text-neon-green">
            Terms of Service
          </Link>
          <Link to="/privacy" className="transition hover:text-neon-green">
            Privacy Policy
          </Link>
          <Link to="/fair-play" className="transition hover:text-neon-green">
            Fair Play Policy
          </Link>
          <Link to="/contact" className="transition hover:text-neon-green">
            Contact
          </Link>
        </nav>
      </div>
    </footer>
  );
}
