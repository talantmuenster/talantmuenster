'use client';

import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import { Button } from '@/components/ui/Button';
import type { CalendarEvent } from '@/type/type';
import { useLocale } from 'next-intl';

type MobileEvent = CalendarEvent & { onRegister?: () => void };
type Props = {
  events: MobileEvent[];
};

export default function MobileEventsSlider({ events }: Props) {
  return (
    <div className="mt-6 w-full">
      <Swiper
        slidesPerView={1.1}
        spaceBetween={16}
        loop={false}
        onSwiper={() => console.log('SWIPER INIT')}
      >
        {events.map(event => (
          <SwiperSlide key={event.id}>
            <MobileEventCard event={event} />
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}

function MobileEventCard({ event }: { event: MobileEvent }) {
  const locale = useLocale();
  
  const getText = (content: any) => {
    if (!content) return '';
    if (typeof content === 'string') return content;
    return content[locale as keyof typeof content] || content.ru || '';
  };

  const date = new Date(event.date);
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const weekday = date.toLocaleDateString('ru-RU', { weekday: 'long' });

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm">
      <div className="bg-primary-light/20 rounded-xl p-4 text-center mb-3">
        <div className="text-xl font-heading text-primary">
          {day}.{month}
        </div>
        <div className="text-sm text-primary capitalize">
          {weekday}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm text-text-secondary mb-1">
        <span>{event.endTime ? `${event.startTime} – ${event.endTime}` : event.startTime}</span>
        {event.href && (
          <span className="rounded-full bg-[#FFE4CB] px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-[#C2410C]">
            {locale === 'de' ? 'Programm' : locale === 'en' ? 'Program' : 'Программа'}
          </span>
        )}
      </div>

      <div className="font-medium text-primary mb-1">
        {getText(event.title)}
      </div>

      <div className="text-sm text-text-secondary mb-3">
        {getText(event.description)}
      </div>

      {event.href ? (
        <a href={event.href} className="block text-sm text-primary hover:text-accent transition mb-3">
          Подробнее →
        </a>
      ) : (
        <button className="text-sm text-primary hover:text-accent transition mb-3">
          Подробнее →
        </button>
      )}

      {event.href ? (
        <Button size="sm" className="w-full" href={event.href}>
          Регистрация
        </Button>
      ) : (
        event.registrationUrl && (
          <Button size="sm" className="w-full" onClick={event.onRegister}>
            Регистрация
          </Button>
        )
      )}
    </div>
  );
}
