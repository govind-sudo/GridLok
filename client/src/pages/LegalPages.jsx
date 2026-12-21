import { Mail, ShieldAlert, Scale, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import AngularCard from '../components/ui/AngularCard';

function LegalShell({ kicker, title, icon: Icon, children }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <AngularCard variant="hero" innerClassName="space-y-6 p-6 sm:p-10">
        <div className="flex items-center gap-3 border-b border-white/10 pb-5">
          <div className="clip-angular-sm flex h-11 w-11 items-center justify-center border border-neon-green/40 bg-neon-green/10 text-neon-green">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-neon-green">{kicker}</p>
            <h1 className="font-display text-2xl font-black uppercase tracking-wide text-white sm:text-3xl">
              {title}
            </h1>
          </div>
        </div>
        <div className="space-y-5 text-sm leading-relaxed text-zinc-300">{children}</div>
        <div className="border-t border-white/10 pt-4 font-mono text-xs text-zinc-500">
          Questions? Visit our <Link to="/contact" className="text-neon-green hover:underline">Contact page</Link>.
        </div>
      </AngularCard>
    </div>
  );
}

export function TermsPage() {
  return (
    <LegalShell kicker="Legal Agreement" title="Terms of Service" icon={Scale}>
      <p className="rounded border border-amber-400/40 bg-amber-500/10 px-3 py-2 font-mono text-xs text-amber-300">
        TODO-LEGAL: Replace the operator entity name, jurisdiction, and contact address below before general launch.
      </p>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">1. Acceptance of Terms</h2>
        <p>
          By creating an account or competing on GridLok ([TODO-LEGAL: Operator Legal Name]), you agree to these Terms of Service, our Privacy Policy, and our Fair Play Policy. You must be at least 13 years old (or the minimum digital consent age in your country).
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">2. Accounts & Conduct</h2>
        <p>
          You are responsible for maintaining the security of your credentials and for all activity under your account. Usernames and display names must follow our community standards and avoid profanity, impersonation, or hate speech.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">3. Code Execution & Sandboxing</h2>
        <p>
          Submitted code is executed in isolated Judge0 containers. Any attempt to probe, escape, overload, or abuse the sandbox or platform infrastructure results in immediate account termination.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">4. Service Availability</h2>
        <p>
          GridLok is provided in Beta on an "as-is" basis. Rated matches impacted by verified judge outages are voided cleanly without rating penalties. [TODO-LEGAL: Governing Law & Dispute Jurisdiction].
        </p>
      </section>
    </LegalShell>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell kicker="Data Protection" title="Privacy Policy" icon={ShieldCheck}>
      <p className="rounded border border-amber-400/40 bg-amber-500/10 px-3 py-2 font-mono text-xs text-amber-300">
        TODO-LEGAL: Customize DPO/privacy email and regional data compliance disclosures (GDPR/CCPA/DPDP).
      </p>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">1. Data We Collect</h2>
        <p>
          We store your chosen username, email address, bcrypt password hash (or Google account subject ID), match ratings, submissions, and essential security telemetry (anti-cheat tab-blur/paste counters during rated matches).
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">2. Cookies</h2>
        <p>
          GridLok sets strictly necessary <code className="text-neon-green">httpOnly</code> authentication cookies (<code className="text-zinc-200">gridlok_access</code>, <code className="text-zinc-200">gridlok_refresh</code>) and a CSRF protection cookie (<code className="text-zinc-200">gridlok_csrf</code>). We do not use advertising or cross-site tracking cookies.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">3. Retention & Account Deletion</h2>
        <p>
          You may permanently delete your account from Settings. Upon deletion, your account is disabled immediately and personal identifiers (email, username, tokens) are anonymized within 30 days while preserving aggregate anonymous leaderboard integrity.
        </p>
      </section>
    </LegalShell>
  );
}

export function FairPlayPage() {
  return (
    <LegalShell kicker="Competitive Integrity" title="Fair Play & Anti-Cheat Policy" icon={ShieldAlert}>
      <p className="rounded border border-amber-400/40 bg-amber-500/10 px-3 py-2 font-mono text-xs text-amber-300">
        TODO-LEGAL: Review appeal timelines and sanction policies with your moderation team.
      </p>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">1. Prohibited Assistance</h2>
        <p>
          During ranked 1v1 matches and the Daily Leaderboard challenge, players must solve problems independently. Using AI code generators, LLMs, external problem solutions, multi-accounting, sandbagging/win-trading, or browser automation is strictly forbidden.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-hud text-base font-bold uppercase text-white">2. Automated Detection & Review</h2>
        <p>
          Rated matches record tab-switch durations, large pastes (&gt;200 chars), anomalous solve speeds, and token n-gram similarity against opponent submissions. Flagged matches enter human moderation (<span className="text-amber-300">Under Review</span>) where admins may clear, void ratings, or ban repeat offenders.
        </p>
      </section>
    </LegalShell>
  );
}

export function ContactPage() {
  return (
    <LegalShell kicker="Support & Appeals" title="Contact GridLok" icon={Mail}>
      <p className="rounded border border-amber-400/40 bg-amber-500/10 px-3 py-2 font-mono text-xs text-amber-300">
        TODO-LEGAL: Update official support & security email addresses before launch.
      </p>
      <p>
        Need help with an account, match void appeal, or bug report? Reach us through:
      </p>
      <ul className="list-disc space-y-2 pl-5 font-mono text-xs text-zinc-300">
        <li>General Support & Moderation Appeals: <span className="text-neon-green">support@gridlok.example [TODO-LEGAL]</span></li>
        <li>Security Vulnerability Disclosure: <span className="text-neon-purple">security@gridlok.example [TODO-LEGAL]</span></li>
        <li>In-App Feedback: Signed-in players can click the <strong className="text-white">Feedback</strong> button in the navigation bar at any time.</li>
      </ul>
    </LegalShell>
  );
}
