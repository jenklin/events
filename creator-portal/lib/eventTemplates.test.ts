// Run: npx tsx creator-portal/lib/eventTemplates.test.ts
import { EVENT_TEMPLATES, findTemplate } from './eventTemplates';
import { eventFormSchema } from './eventSchema';

let failed = 0;
const ok = (c: boolean, m: string) => { if (!c) { failed++; console.error('FAIL', m); } };
const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };

ok(EVENT_TEMPLATES.length === 4 && new Set(EVENT_TEMPLATES.map((t) => t.id)).size === 4, 'four distinct templates');
ok(findTemplate('salon')?.requireApproval === true && findTemplate('nope') === null && findTemplate(null) === null, 'lookup');
for (const t of EVENT_TEMPLATES) {
  ok(1.05 / (lum(t.colors.primary) + 0.05) >= 4.5, `${t.id}: white on primary meets AA`);
  // The colors reach the event page only if the create schema keeps them.
  const parsed = eventFormSchema.shape.urlBranding.safeParse({ customSlug: 'sample-event', branding: { colors: { primary: t.colors.primary, secondary: t.colors.secondary } } });
  ok(parsed.success && (parsed.data as any).branding?.colors?.primary === t.colors.primary, `${t.id}: colors survive the schema`);
  ok(!/guest list|password|every (first|week|month)/i.test(t.startsWith.join(' ') + t.description), `${t.id}: promises nothing the creator cannot set`);
}
console.log(failed ? `${failed} failed` : 'eventTemplates: all passed');
process.exit(failed ? 1 : 0);
