import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { WidgetBoard } from './WidgetBoard';
import { Bookmark } from 'lucide-react';
import type { DesktopPreferences } from '../hooks/useAppearance';
import type { WorkspaceResource } from '../data/workspace';
import { WeatherWidget } from './WeatherWidget';
import './widgets.css';

function Clock() {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setTime(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  const minute = time.getMinutes() + time.getSeconds() / 60;
  const hour = time.getHours() + minute / 60;
  return (
    <div className="widget clock-widget" role="img" aria-label={time.toLocaleTimeString()}>
      <svg viewBox="-55 -55 110 110" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => (
          <path
            key={i}
            className={i % 5 ? 'clock-tick' : 'clock-tick clock-tick-major'}
            d={i % 5 ? 'M0 -50v2.4' : 'M0 -50v6'}
            transform={`rotate(${i * 6})`}
          />
        ))}
        {[12, 3, 6, 9].map((n, i) => (
          <text
            key={n}
            className="clock-number"
            x={[0, 36, 0, -36][i]}
            y={[-31, 3.5, 39, 3.5][i]}
            textAnchor="middle"
          >
            {n}
          </text>
        ))}
        <g className="clock-hands">
          <path d="M0 4V-25" strokeWidth="4.5" transform={`rotate(${hour * 30})`} />
          <path d="M0 4V-38" strokeWidth="2.75" transform={`rotate(${minute * 6})`} />
          <path
            className="clock-second"
            d="M0 8V-43"
            strokeWidth="1.25"
            transform={`rotate(${time.getSeconds() * 6})`}
          />
        </g>
        <circle className="clock-pin" r="2.6" />
      </svg>
    </div>
  );
}

function Calendar({ today }: { today: Date }) {
  return (
    <section
      className="widget calendar-widget"
      aria-label={today.toLocaleDateString(undefined, { dateStyle: 'full' })}
    >
      <span className="calendar-weekday">
        {today.toLocaleDateString('en', { weekday: 'long' })}
      </span>
      <strong className="calendar-date">{today.getDate()}</strong>
      <span className="calendar-month">
        {today.toLocaleDateString('en', { month: 'long' })}
      </span>
    </section>
  );
}

interface Props {
  preferences: DesktopPreferences;
  update: (changes: Partial<DesktopPreferences>) => void;
  resources: WorkspaceResource[];
  ready: boolean;
  now: number;
  openArchive: () => void;
  edit: () => void;
}

export function DesktopWidgets({ preferences, resources, ready, now, openArchive, edit, update }: Props) {
  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(now);
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - 6 + i);
      return { date, count: 0 };
    });
    const byDate = new Map(days.map((day) => [day.date.toDateString(), day]));
    for (const item of resources) {
      const day = byDate.get(new Date(item.createdAt).toDateString());
      if (day) day.count++;
    }
    return days;
  }, [resources, now]);
  const peak = Math.max(1, ...week.map((day) => day.count));
  const total = week.reduce((sum, day) => sum + day.count, 0);
  return (
    <WidgetBoard
      preferences={preferences}
      update={update}
      edit={edit}
      cards={{
        clock: <Clock />,
        calendar: <Calendar today={new Date(now)} />,
        weather: <WeatherWidget fahrenheit={preferences.fahrenheit} />,
        archive: (
          <button className="widget archive-widget" onClick={openArchive} title="Open All Saves">
            <span className="archive-head">
              <Bookmark size={11} strokeWidth={2.2} fill="currentColor" />
              <span>All saves</span>
            </span>
            <span
              className="archive-count"
              style={{ '--digits': resources.length.toLocaleString().length } as CSSProperties}
            >
              <strong>{ready ? resources.length.toLocaleString() : '—'}</strong>
              <span>{ready ? `+${total} this week` : '\u00a0'}</span>
            </span>
            <span className="archive-week" aria-hidden="true">
              {week.map(({ date, count }, i) => (
                <span
                  key={i}
                  className="archive-day"
                  title={date.toLocaleDateString() + ' · ' + count}
                >
                  <span className="archive-bar">
                    <span
                      className="archive-bar-fill"
                      style={{ height: (count ? 18 + (82 * count) / peak : 8) + '%' }}
                    />
                  </span>
                </span>
              ))}
            </span>
          </button>
        ),
      }}
    />
  );
}
