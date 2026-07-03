"use client";

import { useEffect, useState } from "react";

const MIYAKO_LAT = 24.8057;
const MIYAKO_LON = 125.2811;

interface WeatherData {
  temperature: number;
  weatherCode: number;
}

// WMO weather codes -> emoji + Japanese label
const WEATHER_CODE_MAP: Record<number, { icon: string; label: string }> = {
  0: { icon: "☀️", label: "快晴" },
  1: { icon: "🌤️", label: "晴れ" },
  2: { icon: "⛅", label: "晴れ時々曇り" },
  3: { icon: "☁️", label: "曇り" },
  45: { icon: "🌫️", label: "霧" },
  48: { icon: "🌫️", label: "霧" },
  51: { icon: "🌦️", label: "小雨" },
  53: { icon: "🌦️", label: "小雨" },
  55: { icon: "🌧️", label: "雨" },
  61: { icon: "🌦️", label: "小雨" },
  63: { icon: "🌧️", label: "雨" },
  65: { icon: "🌧️", label: "大雨" },
  71: { icon: "🌨️", label: "雪" },
  80: { icon: "🌦️", label: "にわか雨" },
  81: { icon: "🌧️", label: "にわか雨" },
  82: { icon: "⛈️", label: "激しい雨" },
  95: { icon: "⛈️", label: "雷雨" },
  96: { icon: "⛈️", label: "雷雨" },
  99: { icon: "⛈️", label: "雷雨" },
};

function describeWeatherCode(code: number) {
  return WEATHER_CODE_MAP[code] ?? { icon: "🌡️", label: "-" };
}

function useMiyakoClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  if (!now) return "";
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);
}

interface WeatherWidgetProps {
  onWeatherChange?: (weatherCode: number | null) => void;
}

export default function WeatherWidget({ onWeatherChange }: WeatherWidgetProps = {}) {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [error, setError] = useState(false);
  const clockText = useMiyakoClock();

  useEffect(() => {
    let cancelled = false;

    async function fetchWeather() {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${MIYAKO_LAT}&longitude=${MIYAKO_LON}&current=temperature_2m,weather_code&timezone=Asia%2FTokyo`
        );
        if (!res.ok) throw new Error("weather fetch failed");
        const data = await res.json();
        if (cancelled) return;
        setWeather({
          temperature: data.current.temperature_2m,
          weatherCode: data.current.weather_code,
        });
        onWeatherChange?.(data.current.weather_code);
      } catch (err) {
        console.error("Weather fetch failed:", err);
        if (!cancelled) {
          setError(true);
          onWeatherChange?.(null);
        }
      }
    }

    fetchWeather();
    const interval = setInterval(fetchWeather, 15 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md rounded-full px-3 py-1.5 w-fit">
      <span className="text-sm text-white font-mono tabular-nums">{clockText}</span>
      <span className="text-white/30">|</span>
      {error && <span className="text-xs text-white/60">天気情報を取得できません</span>}
      {!error && !weather && <span className="text-xs text-white/60">天気を取得中…</span>}
      {!error && weather && (
        <>
          <span className="text-lg leading-none">{describeWeatherCode(weather.weatherCode).icon}</span>
          <span className="text-sm text-white font-medium">{Math.round(weather.temperature)}°C</span>
          <span className="text-xs text-white/60">{describeWeatherCode(weather.weatherCode).label}</span>
        </>
      )}
    </div>
  );
}
