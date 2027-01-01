"use client";

// Thế giới thật quyết định khung cảnh: giờ trong ngày, ngày lễ, thời tiết
import { useEffect, useState } from "react";

// Xếp theo thứ tự trong năm; ÂL = âm lịch
export const EVENTS = {
  newyear: { label: "Tết Dương lịch", when: "1/1", emoji: "🎆", greeting: "Chúc mừng năm mới" },
  tet: { label: "Tết Nguyên đán", when: "1/1 ÂL", emoji: "🧧", greeting: "Cung chúc tân xuân" },
  valentine: { label: "Valentine", when: "14/2", emoji: "💝", greeting: "Happy Valentine" },
  nguyentieu: { label: "Tết Nguyên tiêu", when: "15/1 ÂL", emoji: "🏮", greeting: "Rằm tháng Giêng an lành" },
  women: { label: "Quốc tế Phụ nữ", when: "8/3", emoji: "🌷", greeting: "Chúc mừng ngày 8/3" },
  hungvuong: { label: "Giỗ Tổ Hùng Vương", when: "10/3 ÂL", emoji: "🥁", greeting: "Giỗ Tổ Hùng Vương" },
  liberation: { label: "Lễ 30/4 - 1/5", when: "30/4", emoji: "🇻🇳", greeting: "Mừng lễ 30/4 - 1/5" },
  children: { label: "Quốc tế Thiếu nhi", when: "1/6", emoji: "🎈", greeting: "Vui ngày Thiếu nhi" },
  doanngo: { label: "Tết Đoan ngọ", when: "5/5 ÂL", emoji: "🍑", greeting: "Vui Tết Đoan ngọ" },
  vulan: { label: "Vu Lan", when: "15/7 ÂL", emoji: "🪷", greeting: "Mùa Vu Lan báo hiếu" },
  independence: { label: "Quốc khánh", when: "2/9", emoji: "🇻🇳", greeting: "Mừng Quốc khánh 2/9" },
  midautumn: { label: "Trung thu", when: "15/8 ÂL", emoji: "🥮", greeting: "Vui Tết Trung thu" },
  vnwomen: { label: "Phụ nữ Việt Nam", when: "20/10", emoji: "💐", greeting: "Chúc mừng ngày 20/10" },
  halloween: { label: "Halloween", when: "31/10", emoji: "🎃", greeting: "Happy Halloween" },
  teachers: { label: "Nhà giáo Việt Nam", when: "20/11", emoji: "📚", greeting: "Tri ân thầy cô 20/11" },
  sale: { label: "Ngày hội mua sắm", when: "11/11, 12/12", emoji: "🛍️", greeting: "Siêu sale hôm nay" },
  christmas: { label: "Giáng sinh", when: "25/12", emoji: "🎄", greeting: "Giáng sinh an lành" },
};
export type EventId = keyof typeof EVENTS;

export const CITIES = { hanoi: ["Hà Nội", 21.03, 105.85], danang: ["Đà Nẵng", 16.05, 108.2], hcm: ["TP.HCM", 10.82, 106.63] } as const;

export type Weather = "clear" | "cloudy" | "fog" | "rain" | "storm" | "snow";
export const WEATHER: Record<Weather, [string, string]> = {
  clear: ["☀️", "Nắng"],
  cloudy: ["☁️", "Nhiều mây"],
  fog: ["🌫️", "Sương mù"],
  rain: ["🌧️", "Mưa"],
  storm: ["⛈️", "Giông"],
  snow: ["❄️", "Tuyết"],
};

// Ngày âm lịch do trình duyệt tính sẵn. Mỗi dịp trang trí sớm vài ngày; trùng nhau thì dòng trên được ưu tiên
export function eventOn(date: Date): EventId | null {
  const parts = new Intl.DateTimeFormat("en-u-ca-chinese", { month: "numeric", day: "numeric" }).formatToParts(date);
  const lunarMonth = parts.find((p) => p.type === "month")?.value;
  const lunarDay = Number(parts.find((p) => p.type === "day")?.value);
  const solar = (month: number, from: number, to = from) => date.getMonth() + 1 === month && date.getDate() >= from && date.getDate() <= to;
  const lunar = (month: number, from: number, to: number) => lunarMonth === String(month) && lunarDay >= from && lunarDay <= to;

  if (lunar(12, 23, 30) || lunar(1, 1, 7)) return "tet";
  if (solar(12, 31) || solar(1, 1, 3)) return "newyear";
  if (solar(2, 12, 14)) return "valentine";
  if (lunar(1, 13, 15)) return "nguyentieu";
  if (solar(3, 6, 8)) return "women";
  if (solar(4, 29, 30) || solar(5, 1, 2)) return "liberation";
  if (lunar(3, 8, 10)) return "hungvuong";
  if (solar(5, 31) || solar(6, 1)) return "children";
  if (lunar(5, 3, 5)) return "doanngo";
  if (solar(8, 31) || solar(9, 1, 3)) return "independence";
  if (lunar(7, 13, 15)) return "vulan";
  if (lunar(8, 10, 16)) return "midautumn";
  if (solar(10, 18, 20)) return "vnwomen";
  if (solar(10, 28, 31)) return "halloween";
  if (solar(11, 18, 20)) return "teachers";
  if (solar(11, 11) || solar(12, 12)) return "sale";
  if (solar(12, 15, 26)) return "christmas";
  return null;
}

const fromCode = (code: number): Weather =>
  code >= 95 ? "storm" : (code >= 71 && code <= 77) || code === 85 || code === 86 ? "snow" : code >= 51 ? "rain" : code >= 45 ? "fog" : code >= 2 ? "cloudy" : "clear";

function useStored(key: string, fallback: string) {
  const [value, setValue] = useState(fallback);
  useEffect(() => setValue(localStorage.getItem(key) ?? fallback), [key, fallback]);
  return [value, (next: string) => { localStorage.setItem(key, next); setValue(next); }] as const;
}

export function useWorld() {
  const [time, setTime] = useStored("office-time", "auto");
  const [season, setSeason] = useStored("office-event", "auto");
  const [place, setPlace] = useStored("office-weather", "off");
  const [now, setNow] = useState(() => new Date());
  const [live, setLive] = useState<{ weather: Weather; temp: number } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setLive(null);
    const city = CITIES[place as keyof typeof CITIES];
    if (!city) return;
    // Chỉ gửi toạ độ thành phố đã chọn, không gửi vị trí hay thông tin người dùng
    const load = () =>
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${city[1]}&longitude=${city[2]}&current=temperature_2m,weather_code`, { referrerPolicy: "no-referrer" })
        .then((res) => (res.ok ? res.json() : Promise.reject()))
        .then((data) => setLive({ weather: fromCode(data.current.weather_code), temp: Math.round(data.current.temperature_2m) }))
        .catch(() => setLive(null));
    load();
    const timer = setInterval(load, 15 * 60_000);
    return () => clearInterval(timer);
  }, [place]);

  const hour = now.getHours();
  const preview = place.startsWith("try-") ? (place.slice(4) as Weather) : null;
  return {
    night: time === "auto" ? hour < 6 || hour >= 18 : time === "night",
    event: season === "auto" ? eventOn(now) : season in EVENTS ? (season as EventId) : null,
    weather: preview ?? live?.weather ?? null,
    temp: preview ? null : live?.temp ?? null,
    city: CITIES[place as keyof typeof CITIES]?.[0],
    year: now.getFullYear(),
    settings: { time, setTime, season, setSeason, place, setPlace },
  };
}
