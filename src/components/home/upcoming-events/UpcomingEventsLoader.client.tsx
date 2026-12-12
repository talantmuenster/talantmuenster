'use client';

import { useEffect, useState } from 'react';
import { CalendarEvent } from '@/type/type';
import { UpcomingEvents } from './UpcomingEvents';

type Localized = { ru: string; en: string; de: string };
type ProgramLesson = {
  day: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
  time: string;
  endTime?: string;
  title?: Localized;
};
type PublicProgram = {
  id?: string;
  slug?: string;
  title?: Localized;
  schedule?: { items?: ProgramLesson[] };
};

const DAY_INDEX: Record<ProgramLesson['day'], number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const MAX_ITEMS = 3;
const DAYS_AHEAD = 7;

const pad = (n: number) => String(n).padStart(2, '0');
const toDateString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Ближайшие занятия программ (из расписания в админке) на следующие 7 дней */
function lessonsFromPrograms(programs: PublicProgram[]): CalendarEvent[] {
  const now = new Date();
  const nowTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const out: CalendarEvent[] = [];
  programs.forEach((p) => {
    if (!p.slug) return;
    (p.schedule?.items || []).forEach((lesson, i) => {
      const target = DAY_INDEX[lesson.day];
      if (target === undefined) return;
      let offset = (target - now.getDay() + 7) % 7;
      // Сегодняшнее занятие, которое уже закончилось, переносим на следующую неделю
      if (offset === 0 && (lesson.endTime || lesson.time || '') < nowTime) offset = 7;
      if (offset >= DAYS_AHEAD) return;
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      const lessonTitle = lesson.title && (lesson.title.ru || lesson.title.en || lesson.title.de) ? lesson.title : p.title;
      out.push({
        id: `program-${p.id || p.slug}-${i}`,
        title: lessonTitle,
        description: p.title,
        date: toDateString(date),
        startTime: lesson.time || '',
        endTime: lesson.endTime || '',
        href: `/programs/${p.slug}`,
        createdAt: '',
        updatedAt: '',
      });
    });
  });
  return out;
}

export default function UpcomingEventsLoader() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);

  useEffect(() => {
    const load = async () => {
      const [eventsRes, programsRes] = await Promise.allSettled([
        fetch('/api/admin/events').then((r) => (r.ok ? r.json() : [])),
        fetch('/api/programs').then((r) => (r.ok ? r.json() : [])),
      ]);

      const fromEvents: CalendarEvent[] =
        eventsRes.status === 'fulfilled' && Array.isArray(eventsRes.value)
          ? eventsRes.value
              .filter((e: any) => e.published)
              .map((e: any) => ({
                id: e.id,
                title: typeof e.title === 'string' ? e.title : (e.title?.ru || ''),
                description: typeof e.description === 'string' ? e.description : (e.description?.ru || ''),
                date: e.date,
                startTime: e.startTime || '',
                endTime: e.endTime || '',
                registrationUrl: e.registrationUrl || '#',
                createdAt: e.createdAt || '',
                updatedAt: e.updatedAt || '',
              }))
          : [];

      const fromPrograms =
        programsRes.status === 'fulfilled' && Array.isArray(programsRes.value)
          ? lessonsFromPrograms(programsRes.value)
          : [];

      // Мероприятия и занятия программ вместе, по дате и времени
      const merged = [...fromEvents, ...fromPrograms].sort((a, b) =>
        `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
      );

      // Сначала отбрасываем прошедшие мероприятия, потом берём первые 3
      const today = toDateString(new Date());
      setEvents(merged.filter((e) => e.date && e.date >= today).slice(0, MAX_ITEMS));
    };

    load().catch((err) => console.error('Failed to load upcoming events:', err));
  }, []);

  return <UpcomingEvents calendarEvents={events} />;
}
