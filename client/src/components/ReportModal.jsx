import { Flag, X } from 'lucide-react';
import { useState } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import GlowButton from './ui/GlowButton';

export default function ReportModal({
  open,
  onClose,
  type = 'feedback', // 'player' | 'problem' | 'feedback'
  targetUserId = null,
  targetProblemId = null,
  targetLabel = '',
}) {
  const { pushToast } = useToast();
  const [reason, setReason] = useState(
    type === 'player'
      ? 'Suspected cheating / automated assistance'
      : type === 'problem'
        ? 'Broken test case or unclear statement'
        : 'Product feedback / bug report'
  );
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const title =
    type === 'player'
      ? `Report Player${targetLabel ? `: ${targetLabel}` : ''}`
      : type === 'problem'
        ? `Report Problem${targetLabel ? `: ${targetLabel}` : ''}`
        : 'Send Beta Feedback';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!details.trim() || details.trim().length < 5) {
      setError('Please include a brief description (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.post('/reports', {
        type,
        targetUserId,
        targetProblemId,
        reason: reason.trim(),
        details: details.trim(),
      });
      pushToast({
        type: 'success',
        title: type === 'feedback' ? 'Feedback Sent' : 'Report Submitted',
        message: 'Thank you — our moderation team will review this shortly.',
      });
      setDetails('');
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="clip-angular w-full max-w-md border border-white/15 bg-obsidian p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 font-hud text-sm font-bold uppercase tracking-wider text-white">
            <Flag className="h-4 w-4 text-neon-purple" />
            {title}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 font-mono text-xs text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Category / Reason
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={140}
              required
              className="mt-1.5 w-full rounded border border-white/10 bg-panel px-3 py-2 text-sm text-white outline-none focus:border-neon-purple"
            />
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Details
            </label>
            <textarea
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={2000}
              required
              placeholder="Describe what happened, match time, test case input, or idea..."
              className="mt-1.5 w-full rounded border border-white/10 bg-panel px-3 py-2 text-sm text-white outline-none focus:border-neon-green"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <GlowButton type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </GlowButton>
            <GlowButton type="submit" size="sm" disabled={submitting}>
              {submitting ? 'Sending...' : 'Submit'}
            </GlowButton>
          </div>
        </form>
      </div>
    </div>
  );
}
