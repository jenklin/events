'use client';

/**
 * Event Page Client Component
 * Handles RSVP form and interactions
 */

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import KaraokePlaylist from './KaraokePlaylist';
import RouteMap, { legText, type RoutePoint } from './RouteMap';

interface EventPageProps {
  event: any; // Event data from server component
}

interface CustomQuestion {
  name: string;
  label: string;
  // 'checkboxes' = pick any number of options; stored as one string joined by CHECKBOX_SEP.
  type?: 'text' | 'email' | 'tel' | 'select' | 'textarea' | 'checkboxes';
  required?: boolean;
  options?: string[];
  placeholder?: string;
  help?: string;
  // Also ask this question on each additional-guest row (select/checkboxes/text only).
  // Answers are stored per guest in plusOneContacts[i].answers[name].
  perGuest?: boolean;
  // Only show this question when another question's answer is/contains `value`
  // (checked per person: main answers for the main form, each guest's own answers on guest rows).
  showIf?: { question: string; value: string };
  // Label shown on each additional-guest row when perGuest is set (falls back to label).
  guestLabel?: string;
}

interface PlusOneContact {
  name: string;
  phone: string;
  kakao: string;
  answers?: Record<string, string>;
}

// Map links for a location query. In Korea, Kakao/Naver are the maps guests
// actually navigate with; Google is the fallback for visitors.
const mapLinksFor = (query: string, queryKo?: string) => [
  { label: 'Kakao Map', href: `https://map.kakao.com/?q=${encodeURIComponent(queryKo || query)}` },
  { label: 'Naver Map', href: `https://map.naver.com/p/search/${encodeURIComponent(queryKo || query)}` },
  { label: 'Google Maps', href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` },
];

// Multi-choice answers are stored as a single string so custom_responses stays
// Record<string, string> (same shape as every other answer, readable in exports).
const CHECKBOX_SEP = '; ';

// Minimal inline markup for event copy: **text** renders bold. React escapes
// everything else, so content can't inject HTML.
const withBold = (text: string) =>
  text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 ? <strong key={i} className="font-semibold text-white">{part}</strong> : part
  );

const isShown = (q: { showIf?: { question: string; value: string } }, answers: Record<string, string> = {}) =>
  !q.showIf || (answers[q.showIf.question] || '').split(CHECKBOX_SEP).includes(q.showIf.value);

function CheckboxGroup({
  idBase,
  options,
  value,
  onChange,
  label,
}: {
  idBase: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const selected = value ? value.split(CHECKBOX_SEP) : [];
  const toggle = (o: string) => {
    const next = selected.includes(o) ? selected.filter((x) => x !== o) : [...selected, o];
    // Keep the configured option order regardless of click order.
    onChange(options.filter((x) => next.includes(x)).join(CHECKBOX_SEP));
  };
  return (
    <div role="group" aria-label={label} className="space-y-2">
      {options.map((o, k) => (
        <label
          key={o}
          htmlFor={`${idBase}-${k}`}
          className="flex items-center gap-3 min-h-[44px] px-3 py-2 rounded-md border border-white/10 bg-paradigm-deep-black/40 text-paradigm-text cursor-pointer has-[:checked]:border-paradigm-purple"
        >
          <input
            id={`${idBase}-${k}`}
            type="checkbox"
            checked={selected.includes(o)}
            onChange={() => toggle(o)}
            className="w-5 h-5 shrink-0 accent-[var(--brand-primary,#8b5cf6)]"
          />
          <span className="text-sm">{o}</span>
        </label>
      ))}
    </div>
  );
}

export default function EventPage({ event }: EventPageProps) {
  const [selectedStatus, setSelectedStatus] = useState<'going' | 'maybe' | 'cant_go' | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState(event.verifiedEmail || '');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestKakao, setGuestKakao] = useState('');
  const [plusOnes, setPlusOnes] = useState(0);
  const [plusOneContacts, setPlusOneContacts] = useState<PlusOneContact[]>([]);
  const [bringingFood, setBringingFood] = useState(false);
  const [foodItems, setFoodItems] = useState<any[]>([]);
  const [notes, setNotes] = useState('');
  // Answers to data-driven custom questions (event.rsvp.customQuestions), keyed by question name.
  const customQuestions: CustomQuestion[] = event.rsvp?.customQuestions || [];
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const setGuestCount = (n: number) => {
    const next = Math.max(0, Math.min(event.rsvp.maxPlusOnes, n));
    setPlusOnes(next);
    setPlusOneContacts((prev) => Array.from({ length: next }, (_, i) => prev[i] || { name: '', phone: '', kakao: '' }));
  };
  const renderCustomQuestion = (q: CustomQuestion) => {
    if (!isShown(q, customAnswers)) return null;
    const id = `cq-${q.name}`;
    const value = customAnswers[q.name] || '';
    const set = (v: string) => setCustomAnswers((prev) => ({ ...prev, [q.name]: v }));
    const cls =
      'w-full min-h-[44px] px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors';
    return (
      <div key={q.name}>
        <label htmlFor={id} className="block text-sm font-medium text-paradigm-text mb-1">
          {q.label}
          {!q.required && ' (optional)'}
        </label>
        {q.help && <p className="text-xs text-paradigm-muted mb-2">{q.help}</p>}
        {q.type === 'textarea' ? (
          <textarea id={id} value={value} onChange={(e) => set(e.target.value)} required={q.required} rows={2} placeholder={q.placeholder} className={cls} />
        ) : q.type === 'checkboxes' ? (
          <CheckboxGroup idBase={id} options={q.options || []} value={value} onChange={set} label={q.label} />
        ) : q.type === 'select' ? (
          <select id={id} value={value} onChange={(e) => set(e.target.value)} required={q.required} className={cls}>
            <option value="">Select…</option>
            {(q.options || []).map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input id={id} type={q.type || 'text'} value={value} onChange={(e) => set(e.target.value)} required={q.required} placeholder={q.placeholder} className={cls} />
        )}
      </div>
    );
  };
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [hasRsvp, setHasRsvp] = useState(false);
  // The status as saved on the server (selectedStatus is the form's unsaved choice).
  const [savedStatus, setSavedStatus] = useState<'going' | 'maybe' | 'cant_go' | null>(null);
  // Bumped after a successful RSVP so the karaoke section re-reads the upgraded access cookie.
  const [rsvpVersion, setRsvpVersion] = useState(0);
  const [showLocationDetails, setShowLocationDetails] = useState(!event.location.hideUntilRsvp);

  // Check for existing RSVP
  const checkExistingRsvp = async (email: string) => {
    try {
      const response = await fetch(`/api/events/${event.id}/rsvp?email=${encodeURIComponent(email)}`);
      const data = await response.json();

      if (data.hasRsvp) {
        setHasRsvp(true);
        setSavedStatus(data.rsvp.status);
        setSelectedStatus(data.rsvp.status);
        setGuestName(data.rsvp.guestName);
        setGuestPhone(data.rsvp.guestPhone || '');
        setGuestKakao(data.rsvp.customResponses?.kakaoId || '');
        setNotes(data.rsvp.customResponses?.notes || '');
        setCustomAnswers(
          Object.fromEntries(
            customQuestions
              .map((q) => [q.name, data.rsvp.customResponses?.[q.name]])
              .filter(([, v]) => typeof v === 'string')
          )
        );
        const count = data.rsvp.plusOnes || 0;
        setPlusOnes(count);
        const savedContacts: PlusOneContact[] = data.rsvp.customResponses?.plusOneContacts
          || (data.rsvp.plusOneNames || []).map((name: string) => ({ name, phone: '', kakao: '' }));
        setPlusOneContacts(
          Array.from({ length: count }, (_, i) => savedContacts[i] || { name: '', phone: '', kakao: '' })
        );
        setBringingFood(data.rsvp.bringingFood || false);
        setFoodItems(data.rsvp.foodItems || []);

        if (data.rsvp.status === 'going' || data.rsvp.approvalStatus === 'approved') {
          setShowLocationDetails(true);
        }
      }
    } catch (error) {
      console.error('Error checking RSVP:', error);
    }
  };

  // Returning guests: the access cookie already identifies them, so load their
  // saved RSVP on arrival instead of waiting for them to retype their email.
  useEffect(() => {
    if (event.verifiedEmail) checkExistingRsvp(event.verifiedEmail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEmailBlur = () => {
    if (guestEmail && guestEmail.includes('@')) {
      checkExistingRsvp(guestEmail);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitMessage(null);

    try {
      const response = await fetch(`/api/events/${event.id}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName,
          guestEmail,
          guestPhone,
          status: selectedStatus,
          plusOnes,
          plusOneNames: plusOneContacts.map((c) => c.name).filter(Boolean),
          customResponses: {
            ...(guestKakao ? { kakaoId: guestKakao } : {}),
            ...(plusOnes > 0
              ? {
                  // Drop answers to questions hidden for that guest (e.g. shuttle legs
                  // after unticking "I'd like a seat").
                  plusOneContacts: plusOneContacts.map((c) =>
                    c.answers
                      ? {
                          ...c,
                          answers: Object.fromEntries(
                            Object.entries(c.answers).filter(([name]) => {
                              const q = customQuestions.find((x) => x.name === name);
                              return !q || isShown(q, c.answers);
                            })
                          ),
                        }
                      : c
                  ),
                }
              : {}),
            ...Object.fromEntries(
              customQuestions
                .filter((q) => isShown(q, customAnswers))
                .map((q) => [q.name, (customAnswers[q.name] || '').trim()])
                .filter(([, v]) => v)
            ),
          },
          bringingFood,
          foodItems,
          // Song requests are managed in the Karaoke Playlist section (own API);
          // omitting musicContribution keeps them intact on RSVP updates.
          notes,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setRsvpVersion((v) => v + 1);
        setHasRsvp(true);
        setSavedStatus(selectedStatus);
        setSubmitMessage({
          type: 'success',
          text: data.message || 'RSVP submitted successfully!',
        });

        if (data.requiresApproval) {
          setSubmitMessage({
            type: 'success',
            text: data.approvalMessage,
          });
        } else if (selectedStatus === 'going') {
          setShowLocationDetails(true);
        }
      } else {
        setSubmitMessage({
          type: 'error',
          text: data.error || 'Failed to submit RSVP',
        });
      }
    } catch (error) {
      setSubmitMessage({
        type: 'error',
        text: 'An error occurred. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDate = (date: string) => {
    const opts: Intl.DateTimeFormatOptions = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    };
    // Date-only values ("2026-12-25") must not hit the Date UTC parser:
    // toLocaleDateString then shifts to the viewer's zone, so anyone west of
    // UTC sees the previous day. Parse them as a local calendar date instead.
    const d = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00`) : new Date(date);
    // Bilingual audiences (e.g. Seoul family events) show the date in a second
    // locale as well, each on its own line so neither date wraps mid-phrase.
    const lines = [d.toLocaleDateString(event.locale || 'en-US', opts)];
    if (event.secondaryLocale) {
      lines.push(d.toLocaleDateString(event.secondaryLocale, opts));
    }
    return lines.map((line) => (
      <span key={line} className="block">{line}</span>
    ));
  };

  // "You're going" status + Add to calendar, shown once an RSVP is saved.
  const statusText = savedStatus === 'going'
    ? "You're going ✓"
    : savedStatus === 'maybe'
      ? "You're a maybe"
      : savedStatus === 'cant_go'
        ? "You can't make it — we'll miss you"
        : null;
  const calendarLinks = (className: string) =>
    event.calendar && (savedStatus === 'going' || savedStatus === 'maybe') ? (
      <div className={`flex flex-wrap gap-2 ${className}`}>
        <a
          href={event.calendar.icsUrl}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-paradigm-purple/40 px-4 text-sm font-medium text-white hover:bg-paradigm-purple/15 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
          Add to calendar
        </a>
        <a
          href={event.calendar.googleUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center rounded-md border border-paradigm-purple/40 px-4 text-sm font-medium text-white hover:bg-paradigm-purple/15 transition-colors"
        >
          Google Calendar
        </a>
      </div>
    ) : null;

  // "Please RSVP by" line from event.rsvp.deadline (date-only, parsed as a local
  // calendar date like formatDate). Year omitted — the deadline is always near the event.
  const rsvpDeadlineNote = (className: string) => {
    const deadline: string | null = event.rsvp?.deadline || null;
    if (!deadline) return null;
    const d = new Date(`${deadline}T00:00:00`);
    if (isNaN(d.getTime())) return null;
    const opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' };
    return (
      <p className={className}>
        Please RSVP by <span className="font-semibold">{d.toLocaleDateString(event.locale || 'en-US', opts)}</span>
        {event.secondaryLocale && (
          <span className="block">{d.toLocaleDateString(event.secondaryLocale, opts)}</span>
        )}
      </p>
    );
  };

  const formatTime = (time: string) => {
    if (!time) return '';
    // Only convert plain 24h "HH:MM" / "HH:MM:SS" values (Postgres time
    // columns include seconds); pass through anything already
    // human-formatted ("5:30 PM", "Midnight") untouched.
    if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(time)) return time;
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    // Non-breaking space so "11:59 PM" never wraps between number and meridiem
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const scrollTo = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  // White-label branding (template-engine contract). Events may re-theme the
  // page via branding.colors and replace/hide platform branding entirely.
  const branding = event.branding || {};
  const hidePlatform = branding.hidePlatformBranding === true;
  const brandVars = branding.colors?.primary
    ? ({
        '--brand-primary': branding.colors.primary,
        '--brand-primary-light': `color-mix(in srgb, ${branding.colors.primary} 55%, white)`,
        ...(branding.colors.secondary
          ? {
              '--brand-secondary': branding.colors.secondary,
              '--brand-secondary-light': `color-mix(in srgb, ${branding.colors.secondary} 45%, white)`,
            }
          : {}),
      } as React.CSSProperties)
    : undefined;

  return (
    <div
      style={brandVars}
      lang={event.locale ? event.locale.split('-')[0] : undefined}
      className="min-h-screen supports-[height:100dvh]:min-h-[100dvh] bg-gradient-to-br from-paradigm-deep-black via-[#0b0a14] to-paradigm-deep-black text-paradigm-text"
    >
      {/* Header / Nav */}
      <header className="sticky top-0 z-50 bg-paradigm-panel/80 backdrop-blur-lg border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          {branding.logoUrl ? (
            <img src={branding.logoUrl} alt={branding.organizationName || event.title} className="h-8 w-auto" />
          ) : branding.organizationName ? (
            <span className="font-semibold text-white">{branding.organizationName}</span>
          ) : hidePlatform ? (
            <span aria-hidden className="h-8" />
          ) : (
            <a href="/" className="flex items-center hover:scale-105 transition-transform">
              <img src="/favicon.svg" alt="cloudpeers" className="h-8 w-auto" />
            </a>
          )}
          <nav className="hidden md:flex items-center gap-2 text-sm font-medium text-paradigm-muted">
            {!event.hideDetailsCard && (
              <a href="#details" onClick={scrollTo('details')} className="inline-flex min-h-[44px] items-center px-2 hover:text-paradigm-purple-light transition-colors">Details</a>
            )}
            {event.schedule?.length > 0 && (
              <a href="#schedule" onClick={scrollTo('schedule')} className="inline-flex min-h-[44px] items-center px-2 hover:text-paradigm-purple-light transition-colors">Schedule</a>
            )}
            {!event.hideDetailsCard && (
              <a href="#venue" onClick={scrollTo('venue')} className="inline-flex min-h-[44px] items-center px-2 hover:text-paradigm-purple-light transition-colors">Venue</a>
            )}
            {event.mapPoints?.length > 0 && (
              <a href="#map" onClick={scrollTo('map')} className="inline-flex min-h-[44px] items-center px-2 hover:text-paradigm-purple-light transition-colors">Map</a>
            )}
            {event.rsvp.enabled && (
              <a href="#rsvp" onClick={scrollTo('rsvp')} className="inline-flex min-h-[44px] items-center px-2 hover:text-paradigm-purple-light transition-colors">RSVP</a>
            )}
            {event.music?.enabled && (
              <a href="#songs" onClick={scrollTo('songs')} className="inline-flex min-h-[44px] items-center px-2 hover:text-paradigm-purple-light transition-colors">Songs</a>
            )}
            <a href="#qr" onClick={scrollTo('qr')} className="inline-flex min-h-[44px] items-center px-2 hover:text-paradigm-purple-light transition-colors">QR</a>
            {event.galleryAlbumId && (
              <a href={`/gallery/a/${event.galleryAlbumId}`} className="inline-flex min-h-[44px] items-center px-2 hover:text-paradigm-purple-light transition-colors">Gallery</a>
            )}
          </nav>
        </div>
        {/* Mobile anchor nav — horizontally scrollable pill bar */}
        <nav className="md:hidden flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_85%,transparent)]">
          {(
            [
              ...(event.hideDetailsCard ? [] : [['details', 'Details']]),
              ...(event.schedule?.length > 0 ? [['schedule', 'Schedule']] : []),
              ...(event.hideDetailsCard ? [] : [['venue', 'Venue']]),
              ...(event.mapPoints?.length > 0 ? [['map', 'Map']] : []),
              ...(event.rsvp.enabled ? [['rsvp', 'RSVP']] : []),
              ...(event.music?.enabled ? [['songs', 'Songs']] : []),
              ['qr', 'QR'],
              ...(event.galleryAlbumId ? [['gallery', 'Gallery']] : []),
            ] as Array<[string, string]>
          ).map(([id, label]) => (
            <a
              key={id}
              href={id === 'gallery' && event.galleryAlbumId ? `/gallery/a/${event.galleryAlbumId}` : `#${id}`}
              onClick={id === 'gallery' ? undefined : scrollTo(id)}
              className="shrink-0 whitespace-nowrap px-3 py-2 min-h-[44px] inline-flex items-center rounded-full bg-white/5 border border-white/10 text-sm text-paradigm-text"
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      {/* Cover Image */}
      {event.coverImage.url && (
        <div className="w-full h-64 md:h-96 bg-cover bg-center" style={{ backgroundImage: `url(${event.coverImage.url})` }} />
      )}

      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Hero */}
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4 whitespace-pre-line [text-wrap:balance]">{event.title}</h1>
          {event.description && (
            <p className="text-lg text-paradigm-muted max-w-2xl mx-auto whitespace-pre-line">{withBold(event.description)}</p>
          )}

          {/* Quick facts */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 mt-6 text-paradigm-text">
            {event.date && (
              <span className="inline-flex items-start gap-2 text-left max-w-full">
                <svg className="w-5 h-5 shrink-0 mt-0.5 text-paradigm-purple-light" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
                <span>{formatDate(event.date)}</span>
              </span>
            )}
            {event.startTime && (
              <span className="inline-flex items-start gap-2 text-left max-w-full">
                <svg className="w-5 h-5 shrink-0 mt-0.5 text-paradigm-purple-light" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                <span className="whitespace-nowrap">{formatTime(event.startTime)}{event.endTime && ` – ${formatTime(event.endTime)}`}</span>
              </span>
            )}
            {(event.location.name || event.location.address) && showLocationDetails && !event.location.hideInHero && (
              <span className="inline-flex items-start gap-2 text-left max-w-full">
                <svg className="w-5 h-5 shrink-0 mt-0.5 text-paradigm-purple-light" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 21s-7-5.5-7-11a7 7 0 1114 0c0 5.5-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                {event.location.name || event.location.address}
              </span>
            )}
          </div>

          {event.rsvp.enabled && (
            <div className="mt-8">
              {statusText && (
                <p className="mb-4 text-xl font-semibold text-white" role="status">{statusText}</p>
              )}
              {calendarLinks('mb-4 justify-center')}
              {hasRsvp ? (
                <Button type="button" variant="outline" onClick={scrollTo('rsvp')} className="h-12 px-6">View or change your RSVP</Button>
              ) : (
                <Button type="button" onClick={scrollTo('rsvp')} className="h-14 px-8 text-lg bg-paradigm-purple hover:bg-paradigm-purple hover:opacity-90 text-white">RSVP Now</Button>
              )}
              {!hasRsvp && rsvpDeadlineNote('mt-3 text-sm text-paradigm-muted')}
            </div>
          )}
        </div>

        {/* Event Details Card — data-driven opt-out via config.hideDetailsCard */}
        {!event.hideDetailsCard && (
        <Card id="details" className="p-6 mb-6 scroll-mt-24">
          <div className="space-y-4">
            {/* Date & Time */}
            <div>
              <h3 className="font-semibold text-white mb-2">When</h3>
              <p className="text-paradigm-text">
                {formatDate(event.date)}
                {formatTime(event.startTime)}
                {event.endTime && ` – ${formatTime(event.endTime)}`}
                {event.timezone && (
                  <span className="block text-sm text-paradigm-muted">
                    {event.timezone.split('/').pop()!.replace(/_/g, ' ')} time
                  </span>
                )}
              </p>
            </div>

            {/* Location */}
            <div id="venue" className="scroll-mt-24">
              <h3 className="font-semibold text-white mb-2">Where</h3>
              {showLocationDetails ? (
                <div className="text-paradigm-text">
                  {event.location.name && <p className="font-medium">{event.location.name}</p>}
                  {event.location.address && <p>{event.location.address}</p>}
                  {event.location.description && <p className="text-sm mt-1">{event.location.description}</p>}
                  {event.location.nearestStation && (
                    <p className="text-sm text-paradigm-muted mt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <svg className="w-4 h-4 text-paradigm-teal-light" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="14" rx="2" /><path d="M9 21l-1.5-3M15 21l1.5-3M5 11h14" /></svg>
                        Transit &amp; parking: {event.location.nearestStation}
                      </span>
                    </p>
                  )}
                  {event.location.googleMapsLink && (
                    <a
                      href={event.location.googleMapsLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 mt-3 px-4 py-2.5 min-h-[44px] rounded-lg bg-paradigm-teal/15 text-paradigm-teal-light hover:bg-paradigm-teal/25 transition-colors text-sm font-semibold"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M14 3h7v7M10 14L21 3M21 14v5a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h5" /></svg>
                      View on Google Maps
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-paradigm-muted italic">Location details will be shared after you RSVP</p>
              )}
            </div>

            {/* Host */}
            <div>
              <h3 className="font-semibold text-white mb-2">Hosted by</h3>
              <p className="text-paradigm-text">{event.host.name}</p>
            </div>

            {/* Cost */}
            {event.cost.hasCost && (
              <div>
                <h3 className="font-semibold text-white mb-2">Cost</h3>
                <p className="text-paradigm-text">
                  {event.cost.amount} {event.cost.currency}
                  {event.cost.perPerson && ' per person'}
                  {event.cost.description && (
                    <span className="text-sm text-paradigm-muted block mt-1">{event.cost.description}</span>
                  )}
                </p>
              </div>
            )}

            {/* Capacity */}
            {event.capacity.enabled && event.visibility.showGuestCount && (
              <div>
                <h3 className="font-semibold text-white mb-2">Capacity</h3>
                <div className="flex items-center gap-2">
                  <Badge variant={event.capacity.isAtCapacity ? 'destructive' : 'default'}>
                    {event.capacity.currentGuests} / {event.capacity.maxGuests} guests
                  </Badge>
                  {event.capacity.isAtCapacity && event.capacity.enableWaitlist && (
                    <span className="text-sm text-paradigm-gold">Waitlist available</span>
                  )}
                </div>
              </div>
            )}

            {/* RSVP Stats */}
            {event.visibility.showGuestCount && event.stats.going + event.stats.maybe > 0 && (
              <div>
                <h3 className="font-semibold text-white mb-2">RSVPs</h3>
                <div className="flex gap-4">
                  <Badge className="bg-paradigm-purple text-white hover:bg-paradigm-purple">{event.stats.going} Going</Badge>
                  <Badge className="bg-paradigm-teal text-white hover:bg-paradigm-teal">{event.stats.maybe} Maybe</Badge>
                </div>
              </div>
            )}
          </div>
        </Card>
        )}

        {/* What to Expect */}
        {event.whatToExpect && (
          <Card className="p-6 mb-6">
            <h2 className="text-2xl font-bold text-white mb-4">What to Expect</h2>
            {event.whatToExpect.intro && (
              <p className="text-paradigm-text mb-4">{event.whatToExpect.intro}</p>
            )}
            {event.whatToExpect.items.length > 0 && (
              <ul className="space-y-3">
                {event.whatToExpect.items.map((item: string, i: number) => (
                  <li key={i} className="flex items-start gap-3 text-paradigm-text">
                    <svg className="w-5 h-5 text-paradigm-teal-light mt-0.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {/* Schedule / Agenda timeline */}
        {event.schedule?.length > 0 && (
          <Card id="schedule" className="p-6 mb-6 scroll-mt-24">
            <h2 className="text-2xl font-bold text-white mb-6">Schedule</h2>
            <div className="space-y-0">
              {event.schedule.map((item: { time?: string; title?: string; description?: string }, i: number) => (
                <div key={i} className="flex flex-col sm:flex-row gap-1 sm:gap-4 pb-5 last:pb-0 border-b border-white/5 last:border-0 mb-5 last:mb-0">
                  <div className="sm:shrink-0 sm:w-20 text-paradigm-purple-light font-bold text-sm pt-0.5">
                    {item.time ? formatTime(item.time) : ''}
                  </div>
                  <div className="flex-1 relative sm:pl-4 sm:border-l-2 border-paradigm-purple/30">
                    {item.title && <div className="font-semibold text-white">{item.title}</div>}
                    {item.description && (
                      <div className="text-sm text-paradigm-muted mt-1 whitespace-pre-line">{withBold(item.description)}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Getting Around — key locations with maps (data-driven via config.mapPoints) */}
        {event.mapPoints?.length > 0 && (
          <Card id="map" className="p-6 mb-6 scroll-mt-24">
            <h2 className="text-2xl font-bold text-white mb-2">Getting Around</h2>
            <p className="text-sm text-paradigm-muted mb-6">
              {event.mapLayout === 'route'
                ? 'The day’s stops in order. Tap a location to open it in your maps app.'
                : 'Tap a location to open it in your maps app.'}
            </p>
            {event.mapLayout === 'route' && (
              <div className="mb-8">
                <RouteMap points={event.mapPoints as RoutePoint[]} />
              </div>
            )}
            <div className="space-y-8">
              {event.mapPoints.map(
                (
                  point: {
                    name?: string;
                    label?: string;
                    address?: string;
                    note?: string;
                    query?: string;
                    queryKo?: string;
                    embed?: boolean;
                    lat?: number;
                    lng?: number;
                  },
                  i: number
                ) => {
                  const isRoute = event.mapLayout === 'route';
                  const leg = isRoute && i > 0 ? legText(event.mapPoints[i - 1], point) : null;
                  return (
                  <div key={i}>
                    {leg && (
                      <div className="text-xs text-paradigm-muted mb-3 -mt-4 flex items-center gap-2">
                        <span aria-hidden>↓</span> {leg} from stop {i}
                      </div>
                    )}
                    <div className={isRoute ? 'flex gap-3' : ''}>
                    {isRoute && (
                      <div
                        aria-hidden
                        className="shrink-0 w-8 h-8 rounded-full bg-paradigm-purple text-white font-bold flex items-center justify-center"
                      >
                        {i + 1}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                    {point.label && (
                      <div className="text-sm text-paradigm-purple-light font-bold">{point.label}</div>
                    )}
                    {point.name && <div className="font-semibold text-white text-lg">{point.name}</div>}
                    {point.address && (
                      <div className="text-sm text-paradigm-muted mt-1 whitespace-pre-line">{point.address}</div>
                    )}
                    {point.note && (
                      <div className="text-sm text-paradigm-muted italic mt-1">{point.note}</div>
                    )}
                    {point.query && (
                      <>
                        <div className="flex flex-wrap gap-2 mt-3">
                          {mapLinksFor(point.query, point.queryKo).map((link) => (
                            <a
                              key={link.label}
                              href={link.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-auto whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 min-h-[44px] rounded-lg bg-paradigm-teal/15 text-paradigm-teal-light hover:bg-paradigm-teal/25 transition-colors text-sm font-semibold"
                            >
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 21s-7-5.5-7-11a7 7 0 1114 0c0 5.5-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                              {link.label}
                            </a>
                          ))}
                        </div>
                        {!isRoute && point.embed !== false && (
                          <div className="mt-3 rounded-xl overflow-hidden border border-white/10">
                            <iframe
                              src={`https://maps.google.com/maps?q=${encodeURIComponent(point.query)}&output=embed&hl=${event.mapLang || 'ko'}`}
                              className="w-full h-56 md:h-72 border-0"
                              loading="lazy"
                              title={`Map: ${point.name || point.query}`}
                              referrerPolicy="no-referrer-when-downgrade"
                            />
                          </div>
                        )}
                      </>
                    )}
                    </div>
                    </div>
                  </div>
                  );
                }
              )}
            </div>
            {/* Data-driven footer note under the map (config.mapFooter: { title?, body }) */}
            {event.mapFooter?.body && (
              <div className="mt-8 rounded-xl border border-white/10 bg-white/5 p-4">
                {event.mapFooter.title && (
                  <div className="font-semibold text-white mb-2">{event.mapFooter.title}</div>
                )}
                <div className="text-sm text-paradigm-text whitespace-pre-line">{withBold(event.mapFooter.body)}</div>
              </div>
            )}
          </Card>
        )}

        {/* RSVP Form */}
        {event.rsvp.enabled && (
          <Card id="rsvp" className="p-6 scroll-mt-24">
            <h2 className={`text-2xl font-bold text-white ${event.rsvp?.deadline && !hasRsvp ? 'mb-2' : 'mb-6'}`}>
              {hasRsvp ? 'Update Your RSVP' : 'RSVP'}
            </h2>
            {!hasRsvp && rsvpDeadlineNote('mb-6 text-sm text-paradigm-muted')}
            {statusText && (
              <div className="mb-6 rounded-md border border-paradigm-teal/30 bg-paradigm-teal/15 p-4">
                <p className="font-semibold text-paradigm-teal-light">{statusText}</p>
                <p className="mt-1 text-sm text-paradigm-text">Change anything below and press Update RSVP.</p>
                {calendarLinks('mt-3')}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Status Selection */}
              <div>
                <label className="block text-sm font-medium text-paradigm-text mb-3">Will you attend?</label>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <Button
                    type="button"
                    variant={selectedStatus === 'going' ? 'default' : 'outline'}
                    onClick={() => setSelectedStatus('going')}
                    className={`h-12 px-1 sm:px-4 ${selectedStatus === 'going' ? 'bg-paradigm-purple hover:bg-paradigm-purple hover:opacity-90 text-white' : ''}`}
                  >
                    Going
                  </Button>
                  <Button
                    type="button"
                    variant={selectedStatus === 'maybe' ? 'default' : 'outline'}
                    onClick={() => setSelectedStatus('maybe')}
                    className={`h-12 px-1 sm:px-4 ${selectedStatus === 'maybe' ? 'bg-paradigm-purple hover:bg-paradigm-purple hover:opacity-90 text-white' : ''}`}
                  >
                    Maybe
                  </Button>
                  <Button
                    type="button"
                    variant={selectedStatus === 'cant_go' ? 'default' : 'outline'}
                    onClick={() => setSelectedStatus('cant_go')}
                    className={`h-12 px-1 sm:px-4 ${selectedStatus === 'cant_go' ? 'bg-paradigm-purple hover:bg-paradigm-purple hover:opacity-90 text-white' : ''}`}
                  >
                    Can't Go
                  </Button>
                </div>
              </div>

              {/* Guest Info */}
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="rsvp-name" className="block text-sm font-medium text-paradigm-text mb-2">Name *</label>
                  <input
                    id="rsvp-name"
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    required
                    autoComplete="name"
                    className="w-full px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="rsvp-email" className="block text-sm font-medium text-paradigm-text mb-2">Email *</label>
                  <input
                    id="rsvp-email"
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    onBlur={handleEmailBlur}
                    required
                    autoComplete="email"
                    inputMode="email"
                    className="w-full px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="rsvp-phone" className="block text-sm font-medium text-paradigm-text mb-2">Phone *</label>
                  <input
                    id="rsvp-phone"
                    type="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    required
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="+82 10-0000-0000"
                    className="w-full px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors"
                  />
                </div>
                <div>
                  <label htmlFor="rsvp-kakao" className="block text-sm font-medium text-paradigm-text mb-2">KakaoTalk ID (optional)</label>
                  <input
                    id="rsvp-kakao"
                    type="text"
                    value={guestKakao}
                    onChange={(e) => setGuestKakao(e.target.value)}
                    className="w-full px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors"
                  />
                </div>
              </div>

              {/* Per-guest custom questions: the respondent's own answer comes before
                  the additional-guest rows, which repeat the question per guest. */}
              {customQuestions.filter((q) => q.perGuest).map(renderCustomQuestion)}

              {/* Plus Ones */}
              {event.rsvp.allowPlusOnes && selectedStatus === 'going' && (
                <div>
                  <label className="block text-sm font-medium text-paradigm-text mb-1">
                    Additional guests
                  </label>
                  <p className="text-xs text-paradigm-muted mb-2">
                    How many people are coming with you? Add one row per person, including children.
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setGuestCount(plusOnes - 1)}
                      disabled={plusOnes <= 0}
                      aria-label="Remove a guest"
                      className="h-12 w-12 shrink-0 rounded-lg border border-white/15 bg-paradigm-deep-black/40 text-2xl leading-none text-paradigm-text disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-paradigm-purple"
                    >
                      −
                    </button>
                    <output aria-live="polite" className="min-w-[2.5rem] text-center text-xl font-semibold text-white">
                      {plusOnes}
                    </output>
                    <button
                      type="button"
                      onClick={() => setGuestCount(plusOnes + 1)}
                      disabled={plusOnes >= event.rsvp.maxPlusOnes}
                      aria-label="Add a guest"
                      className="h-12 w-12 shrink-0 rounded-lg border border-white/15 bg-paradigm-deep-black/40 text-2xl leading-none text-paradigm-text disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-paradigm-purple"
                    >
                      +
                    </button>
                  </div>

                  {/* One row per plus-one: name, phone, kakao */}
                  {plusOneContacts.map((contact, i) => (
                    <div key={i} className="mt-3 p-3 rounded-lg border border-white/10 bg-paradigm-deep-black/20">
                      <div className="text-xs font-semibold text-paradigm-muted mb-2">Guest {i + 2}</div>
                      <div className="grid sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={contact.name}
                          onChange={(e) =>
                            setPlusOneContacts((prev) => prev.map((c, j) => (j === i ? { ...c, name: e.target.value } : c)))
                          }
                          placeholder="Name (adult or child)"
                          aria-label={`Guest ${i + 2} name`}
                          className="w-full px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors"
                        />
                        <input
                          type="tel"
                          value={contact.phone}
                          onChange={(e) =>
                            setPlusOneContacts((prev) => prev.map((c, j) => (j === i ? { ...c, phone: e.target.value } : c)))
                          }
                          placeholder="Phone (optional)"
                          aria-label={`Guest ${i + 2} phone`}
                          className="w-full px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors"
                        />
                        <input
                          type="text"
                          value={contact.kakao}
                          onChange={(e) =>
                            setPlusOneContacts((prev) => prev.map((c, j) => (j === i ? { ...c, kakao: e.target.value } : c)))
                          }
                          placeholder="KakaoTalk ID (optional)"
                          aria-label={`Guest ${i + 2} KakaoTalk ID`}
                          className="w-full px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors"
                        />
                      </div>
                      {/* Per-guest custom questions (customQuestions with perGuest: true) */}
                      {customQuestions
                        .filter((q) => q.perGuest && isShown(q, contact.answers))
                        .map((q) => {
                          const value = contact.answers?.[q.name] || '';
                          const set = (v: string) =>
                            setPlusOneContacts((prev) =>
                              prev.map((c, j) => (j === i ? { ...c, answers: { ...(c.answers || {}), [q.name]: v } } : c))
                            );
                          const cls =
                            'w-full min-h-[44px] px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors';
                          const label = q.guestLabel || q.label;
                          return (
                            <div key={q.name} className="mt-3">
                              <label htmlFor={`cq-${q.name}-${i}`} className="block text-xs font-medium text-paradigm-muted mb-1">
                                {label}
                              </label>
                              {q.type === 'checkboxes' ? (
                                <CheckboxGroup
                                  idBase={`cq-${q.name}-${i}`}
                                  options={q.options || []}
                                  value={value}
                                  onChange={set}
                                  label={`Guest ${i + 2} ${label}`}
                                />
                              ) : q.type === 'select' ? (
                                <select id={`cq-${q.name}-${i}`} value={value} onChange={(e) => set(e.target.value)} className={cls}>
                                  <option value="">Select…</option>
                                  {(q.options || []).map((o) => (
                                    <option key={o} value={o}>{o}</option>
                                  ))}
                                </select>
                              ) : (
                                <input id={`cq-${q.name}-${i}`} type="text" value={value} onChange={(e) => set(e.target.value)} placeholder={q.placeholder} className={cls} />
                              )}
                            </div>
                          );
                        })}
                    </div>
                  ))}
                </div>
              )}

              {/* Group-level custom questions (data-driven via config.rsvpOptions.customQuestions) */}
              {customQuestions.filter((q) => !q.perGuest).map(renderCustomQuestion)}

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-paradigm-text mb-2">Notes (optional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 bg-paradigm-deep-black/40 text-paradigm-text placeholder:text-paradigm-muted border border-white/10 rounded-md focus:outline-none focus:ring-2 focus:ring-paradigm-purple focus:border-paradigm-purple transition-colors"
                  placeholder="Anything else the host should know?"
                />
              </div>

              {/* Submit Message */}
              {submitMessage && (
                <div
                  className={`p-4 rounded-md ${
                    submitMessage.type === 'success'
                      ? 'bg-paradigm-teal/15 text-paradigm-teal-light border border-paradigm-teal/30'
                      : 'bg-destructive/15 text-paradigm-coral-light border border-destructive/30'
                  }`}
                >
                  {submitMessage.text}
                </div>
              )}

              {/* Submit Button */}
              <Button type="submit" disabled={!selectedStatus || isSubmitting} className="w-full h-12 bg-paradigm-purple hover:bg-paradigm-purple hover:opacity-90 text-white">
                {isSubmitting ? 'Submitting...' : hasRsvp ? 'Update RSVP' : 'Submit RSVP'}
              </Button>

              {event.rsvp.requireApproval && (
                <p className="text-sm text-paradigm-muted text-center">
                  Note: Your RSVP will require host approval
                </p>
              )}
            </form>
          </Card>
        )}

        {/* Karaoke Playlist — guest song requests (data-driven: enable_music_contributions) */}
        {event.music?.enabled && (
          <KaraokePlaylist
            key={rsvpVersion}
            eventId={event.id}
            verifiedEmail={event.verifiedEmail || null}
            instructions={event.music.instructions || null}
            playlistLinks={event.music.playlistLinks || []}
            maxPerGuest={event.music.maxSongsPerGuest || 1}
          />
        )}

        {/* QR Code + share link */}
        <Card id="qr" className="p-6 mt-6 scroll-mt-24 text-center">
          <h2 className="text-2xl font-bold text-white mb-2">Quick Access</h2>
          <p className="text-paradigm-muted mb-6">Scan to open this event on your phone, or share the link.</p>
          <div className="flex justify-center mb-6">
            <div className="bg-white p-4 rounded-xl inline-block">
              {/* Build-free QR: existing GET /api/events/[id]/qr returns a PNG of the event URL */}
              <img
                src={event.qrImageUrl}
                alt={`QR code linking to ${event.title}`}
                width={192}
                height={192}
                className="w-48 h-48"
              />
            </div>
          </div>
          <p className="text-sm text-paradigm-muted">
            Or share this link:
            <br />
            <code className="inline-block mt-2 bg-paradigm-deep-black/60 text-paradigm-text px-3 py-1 rounded-md break-all">
              {event.eventUrl}
            </code>
          </p>
        </Card>

        {/* Photo Gallery */}
        <Card id="gallery" className="p-6 mt-6 scroll-mt-24 text-center">
          <h2 className="text-2xl font-bold text-white mb-2">Event Photos</h2>
          {event.galleryAlbumId ? (
            <>
              <p className="text-paradigm-muted mb-6">View and download photos shared from this event.</p>
              <a
                href={`/gallery/a/${event.galleryAlbumId}`}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-paradigm-purple to-paradigm-teal text-white rounded-xl font-semibold hover:shadow-lg hover:shadow-paradigm-purple/20 transition-all"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="m21 17-5-5-9 8" /></svg>
                View Gallery
              </a>
            </>
          ) : (
            <p className="text-paradigm-muted">
              Photos will be available here after the event.
            </p>
          )}
        </Card>
      </div>

      {/* Footer — omitted for white-label events */}
      {!hidePlatform && (
        <footer className="mt-12 border-t border-white/10 bg-paradigm-panel/40">
          <div className="max-w-4xl mx-auto px-4 py-8 flex flex-col items-center gap-4">
            <img src="/favicon.svg" alt="cloudpeers" className="h-8 w-auto opacity-80" />
            <p className="text-sm text-paradigm-muted">
              Hosted on{' '}
              <a href="https://events.cloudpeers.com" className="text-paradigm-purple-light hover:underline">
                cloudpeers Events
              </a>
            </p>
          </div>
        </footer>
      )}
    </div>
  );
}
