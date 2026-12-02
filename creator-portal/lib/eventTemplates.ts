/**
 * Event templates: starting points for the creator. A template fills in wording, colors and which
 * features are on; the host edits everything after. Designs: the "Event templates" canvas (2026-12-01).
 *
 * Only what the creator can actually set lives here. Guest lists, event passwords and recurring dates
 * are not in the creator, so no template promises them.
 */

export type TemplateId = 'holiday' | 'salon' | 'meetup' | 'reunion';

export interface EventTemplate {
  id: TemplateId;
  name: string;
  /** One line on the templates page. */
  summary: string;
  /** What the template turns on, as the host would say it. */
  startsWith: string[];
  /** Filled into the form; the host replaces it. */
  description: string;
  startTime: string;
  endTime: string;
  capacity: number | null;
  potluckEnabled: boolean;
  musicEnabled: boolean;
  galleryEnabled: boolean;
  requireApproval: boolean;
  /** Event page colors. Primary carries white button text, so every primary is at least 4.5:1 against white. */
  colors: { primary: string; secondary: string };
}

export const EVENT_TEMPLATES: readonly EventTemplate[] = [
  {
    id: 'holiday',
    name: 'Holiday party',
    summary: 'A warm evening at home or in a hall, with food and music from the guests.',
    startsWith: ['Potluck sign-up', 'Song requests', 'Photo album for guests'],
    description: 'Join us for an evening of food, music and good company. Bring a dish to share if you can.',
    startTime: '18:00',
    endTime: '22:00',
    capacity: null,
    potluckEnabled: true,
    musicEnabled: true,
    galleryEnabled: true,
    requireApproval: false,
    colors: { primary: '#b45309', secondary: '#d4b86a' },
  },
  {
    id: 'salon',
    name: 'Salon or talk',
    summary: 'A speaker, a topic and a room of people who came to talk about it.',
    startsWith: ['Seat limit', 'You confirm each RSVP', 'Photo album for guests'],
    description: 'A short talk, then open conversation. Seats are limited and the host confirms each one.',
    startTime: '19:00',
    endTime: '21:30',
    capacity: 40,
    potluckEnabled: false,
    musicEnabled: false,
    galleryEnabled: true,
    requireApproval: true,
    colors: { primary: '#7c3aed', secondary: '#c4b5fd' },
  },
  {
    id: 'meetup',
    name: 'Meetup or drop-in',
    summary: 'Come when you can, stay as long as you like. Open to anyone.',
    startsWith: ['Open RSVP', 'Simple page, quick to set up'],
    description: 'Bring what you are working on. Stay for ten minutes or three hours. RSVP so we can plan seats and snacks.',
    startTime: '17:00',
    endTime: '20:00',
    capacity: null,
    potluckEnabled: false,
    musicEnabled: false,
    galleryEnabled: false,
    requireApproval: false,
    colors: { primary: '#0f766e', secondary: '#5eead4' },
  },
  {
    id: 'reunion',
    name: 'Reunion or gathering',
    summary: 'People who share a past, with the photos and memories to prove it.',
    startsWith: ['Photo album for guests', 'Potluck sign-up'],
    description: 'It has been too long. Come catch up, bring old photos, and share the stories only this group remembers.',
    startTime: '16:00',
    endTime: '21:00',
    capacity: null,
    potluckEnabled: true,
    musicEnabled: false,
    galleryEnabled: true,
    requireApproval: false,
    colors: { primary: '#8a6d3b', secondary: '#e7dcc6' },
  },
];

export function findTemplate(id: string | null | undefined): EventTemplate | null {
  return EVENT_TEMPLATES.find((t) => t.id === id) ?? null;
}
