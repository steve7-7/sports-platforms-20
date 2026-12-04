import { Archive } from 'lucide-react';
import type { DataSource, SnapshotInfo } from '@/lib/sports-api';

interface Props {
  /** Which leg answered for the section this badge sits next to. */
  source?: DataSource | null;
  /** Capture details reported by the hook that loaded the figures. */
  info?: SnapshotInfo | null;
  className?: string;
}

function relativeAge(capturedAt: string): string {
  const ageMs = Date.now() - new Date(capturedAt).getTime();
  if (!Number.isFinite(ageMs) || ageMs < 0) return '';
  const minutes = Math.round(ageMs / 60_000);
  if (minutes < 60) return `${minutes}m old`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h old`;
  return `${Math.round(hours / 24)}d old`;
}

/**
 * Marks figures that came from a saved snapshot rather than a live answer.
 *
 * A snapshot is only ever served when the provider and the relay both failed,
 * so this badge is a warning, not a decoration: it says when the capture was
 * taken and turns amber once the data is old enough to mislead.
 */
export default function SnapshotBadge({ source, info, className = '' }: Props) {
  if (source !== 'snapshot') return null;

  const age = info?.capturedAt ? relativeAge(info.capturedAt) : '';
  const stale = info ? info.stale : true;

  const title = info?.capturedAt
    ? `Served from a saved snapshot captured ${new Date(info.capturedAt).toLocaleString()}${
        age ? ` (${age})` : ''
      }. The provider and the relay were both unreachable.`
    : 'Served from a saved snapshot because the provider and the relay were unreachable. The capture date is unknown.';

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 text-[10px] uppercase tracking-wide px-2 py-0.5 rounded border cursor-help ${
        stale
          ? 'border-amber-400/40 bg-amber-400/10 text-amber-300/90'
          : 'border-slate-400/30 bg-slate-400/10 text-slate-300/90'
      } ${className}`}
    >
      <Archive className="w-3 h-3" />
      Snapshot{age ? ` · ${age}` : ''}
      {stale ? ' · stale' : ''}
    </span>
  );
}
