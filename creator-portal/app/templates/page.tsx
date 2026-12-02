import Link from 'next/link';
import type { Metadata } from 'next';
import { EVENT_TEMPLATES } from '@/lib/eventTemplates';

export const metadata: Metadata = { title: 'Event templates - cloudpeers Events' };

/** Four starting points. "Start from this" opens the creator with the template's wording, colors and features filled in. */
export default function TemplatesPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-paradigm-deep-black via-[#0b0a14] to-paradigm-deep-black text-paradigm-text">
      <header className="border-b border-white/10 bg-paradigm-panel/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex shrink-0 items-center gap-3">
            <img src="/favicon.svg" alt="cloudpeers" className="w-10 h-10" />
            <span className="text-xl font-semibold text-white">Event templates</span>
          </Link>
          <Link href="/creator" className="inline-flex min-h-[44px] items-center whitespace-nowrap px-4 rounded-xl border border-white/15 text-sm font-semibold text-white hover:border-white/30">
            Start from scratch
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <p className="text-paradigm-muted max-w-2xl mb-8">
          Pick a starting point. It fills in wording, colors and which features are on. You can change all of it before you launch.
        </p>
        <ul className="grid gap-5 sm:grid-cols-2">
          {EVENT_TEMPLATES.map((t) => (
            <li key={t.id} className="flex flex-col rounded-2xl border border-white/10 bg-paradigm-panel/70 overflow-hidden">
              <div className="h-24 flex" aria-hidden="true">
                <div className="flex-1" style={{ background: t.colors.primary }} />
                <div className="w-1/3" style={{ background: t.colors.secondary }} />
              </div>
              <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
                <h2 className="text-xl font-semibold text-white">{t.name}</h2>
                <p className="text-paradigm-muted">{t.summary}</p>
                <ul className="flex flex-wrap gap-2">
                  {t.startsWith.map((s) => (
                    <li key={s} className="rounded-full border border-white/10 px-3 py-1 text-sm text-paradigm-text">{s}</li>
                  ))}
                </ul>
                <Link
                  href={`/creator?template=${t.id}`}
                  className="mt-auto inline-flex min-h-[48px] items-center justify-center rounded-xl px-5 font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  style={{ background: t.colors.primary }}
                >
                  Start from this
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
