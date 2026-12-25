import { useEffect, useState } from 'react';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  MapPin,
  Moon,
  Search,
  Snowflake,
  Sun,
  X,
} from 'lucide-react';

type City = { name: string; country: string; latitude: number; longitude: number };
type Forecast = { temperature_2m: number; weather_code: number; is_day: number };
const cityKey = 'arcivo.widget.city';

function savedCity(): City | null {
  try {
    const city = JSON.parse(localStorage.getItem(cityKey) ?? 'null');
    return typeof city?.name === 'string' && Number.isFinite(city.latitude) && Number.isFinite(city.longitude)
      ? city
      : null;
  } catch {
    return null;
  }
}

function conditions({ weather_code: code, is_day }: Forecast) {
  if (code === 0) return [is_day ? Sun : Moon, 'Clear'] as const;
  if (code <= 2) return [is_day ? CloudSun : Cloud, 'Partly cloudy'] as const;
  if (code === 3) return [Cloud, 'Overcast'] as const;
  if (code <= 48) return [CloudFog, 'Fog'] as const;
  if (code >= 95) return [CloudLightning, 'Thunderstorms'] as const;
  if ((code >= 71 && code <= 77) || code >= 85) return [Snowflake, 'Snow'] as const;
  return [CloudRain, code < 60 ? 'Drizzle' : 'Rain'] as const;
}

function CityPicker({ choose }: { choose: (value: City | null) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<City[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setResults(undefined);
    setError(false);
    if (query.trim().length < 2) return;
    const timer = window.setTimeout(async () => {
      try {
        const url =
          'https://geocoding-api.open-meteo.com/v1/search?count=4&name=' + encodeURIComponent(query.trim());
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw Error();
        setResults((await response.json()).results ?? []);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return (
    <>
      <div className="weather-search">
        <Search size={13} />
        <input
          autoFocus
          aria-label="Search cities"
          placeholder="Search cities"
          value={query}
          onKeyDown={(e) => {
            if (e.key === 'Escape') choose(null);
          }}
          onChange={(e) => setQuery(e.target.value)}
          className="weather-search-input"
        />
        <button type="button" className="weather-search-close" aria-label="Close city search" onClick={() => choose(null)}>
          <X size={13} />
        </button>
      </div>
      <div className="weather-results" role="status">
        {error
          ? 'Search unavailable. Try again.'
          : results?.length === 0
            ? 'No matching cities'
            : !results && (query.trim().length < 2 ? 'Search by city with Open-Meteo.' : 'Searching…')}
        {results?.map((city) => (
          <button
            type="button"
            key={city.latitude + ',' + city.longitude}
            className="weather-result"
            onClick={() => choose(city)}
          >
            {city.name}, {city.country}
          </button>
        ))}
      </div>
    </>
  );
}

export function WeatherWidget({ fahrenheit }: { fahrenheit: boolean }) {
  const [city, setCity] = useState(savedCity);
  const [editing, setEditing] = useState(false);
  const [weather, setWeather] = useState<Forecast>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!city) return;
    const controller = new AbortController();
    async function load(place: City) {
      try {
        const params = new URLSearchParams({
          latitude: String(place.latitude),
          longitude: String(place.longitude),
          current: 'temperature_2m,weather_code,is_day',
        });
        const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const { current } = await response.json();
        if (!Number.isFinite(current?.temperature_2m) || !Number.isFinite(current.weather_code))
          throw Error();
        setWeather(current);
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    setFailed(false);
    void load(city);
    const timer = window.setInterval(() => void load(city), 900000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [city, retry]);

  const [Icon, label] = weather ? conditions(weather) : ([CloudSun, 'Weather'] as const);
  return (
    <section
      aria-label="Weather"
      className="widget weather-widget"
      data-night={weather?.is_day === 0}
      data-search={editing}
    >
      {!editing && <span className="weather-orb" aria-hidden="true" />}
      {editing ? (
        <CityPicker
          choose={(place) => {
            if (place) {
              setCity(place);
              setWeather(undefined);
              try {
                localStorage.setItem(cityKey, JSON.stringify(place));
              } catch {
                /* session only */
              }
            }
            setEditing(false);
          }}
        />
      ) : (
        <>
          <div className="weather-head">
            <button
              type="button"
              className="weather-city"
              title="Change weather city"
              onClick={() => setEditing(true)}
            >
              <MapPin size={11} />
              <span>{city?.name ?? 'Weather'}</span>
            </button>
            {weather && !failed && (
              <Icon className="weather-glyph" size={17} strokeWidth={1.75} fill="currentColor" fillOpacity={0.14} />
            )}
          </div>
          <div className="weather-body">
            {!city ? (
              <button type="button" className="weather-pick" onClick={() => setEditing(true)}>
                Choose city
              </button>
            ) : failed ? (
              <button type="button" className="weather-retry" onClick={() => setRetry((n) => n + 1)}>
                Unavailable · Retry
              </button>
            ) : (
              <span className="weather-temp">
                {weather
                  ? Math.round(fahrenheit ? weather.temperature_2m * 1.8 + 32 : weather.temperature_2m) +
                    (fahrenheit ? '°F' : '°C')
                  : '…'}
              </span>
            )}
            {city && !failed && weather && <span className="weather-condition">{label}</span>}
          </div>
          <div className="weather-foot">
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>
          </div>
        </>
      )}
    </section>
  );
}
