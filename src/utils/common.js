import { DateTime } from "luxon";

export const getUTF8Length = str => new TextEncoder().encode(str).length;
export const requiredRule = v => !!v || '필수 값입니다.';
export function hasKoreanBatchim(korean) {
    if (typeof korean !== 'string') return null;

    const lastChar = korean[korean.length - 1];
    const unicode = lastChar.charCodeAt(0);
    if (unicode < 0xac00 || unicode > 0xd7a3) return null;
    return (unicode - 44032) % 28 !== 0;
}
export function maxBytesRuleFactory(maxBytes, label = "해당 값") {
    return v => getUTF8Length(v) <= maxBytes || `${label}${hasKoreanBatchim(label) ? "은" : "는"} ${maxBytes} Bytes 까지만 입력 가능합니다.`;
}

export const formatDateTime = dateTime => dateTime.toISO().substring(0, 19);

export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

// Returns a sort group number for a stellar (lower = earlier in list)
// Active by generation (gen > 0) → active staff (gen 0) → graduated by generation → graduated staff
export function getStellarGroupRank(stellar) {
  if (!stellar.isGraduated && stellar.generation > 0) return 0;
  if (!stellar.isGraduated && stellar.generation === 0) return 1;
  if (stellar.isGraduated && stellar.generation > 0)  return 2;
  return 3; // isGraduated && generation === 0
}

// Label of the group a stellar belongs to in the filter.
// Former staff stay in the staff group; graduated members of all generations share one group.
export function getStellarGroupLabel(stellar) {
  if (stellar.generation === 0) return '스태프';
  return stellar.isGraduated ? '졸업생' : `${stellar.generation}기생`;
}

// Schedules are stored in Korean local time (no time zone in the API).
// "Now" and dates are compared in this zone, so that the view is right on devices in other zones.
export const SCHEDULE_TIME_ZONE = 'Asia/Seoul';
export const nowInScheduleZone = () => DateTime.now().setZone(SCHEDULE_TIME_ZONE);
export const parseScheduleDate = isoDate => DateTime.fromISO(isoDate, { zone: SCHEDULE_TIME_ZONE });

export const findStellar = (stellars, stellarId) => stellars.find(s => s.id === stellarId) || null;

// Short Korean name for compact labels; falls back to the full name when not set
export const getStellarShortName = stellar => stellar?.nameKorShort || stellar?.nameKor || '';

export const formatScheduleTime = startDateTime =>
  DateTime.fromISO(startDateTime).toLocaleString({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

// "16:00", or "16:00 ~ 17:00" when the schedule has an expected start window
export const formatScheduleStart = ({ startDateTime, startDateTimeUntil }) =>
  [startDateTime, startDateTimeUntil].filter(Boolean).map(formatScheduleTime).join(' ~ ');

// Same limit as the API (Schedule.MAX_START_WINDOW)
export const MAX_START_WINDOW_HOURS = 12;

// "9:00", "09:00" or "0900" → "09:00"; null if it is not a time
export function parseTime(text) {
  const [, hour, minute] = text.trim().match(/^(\d{1,2}:|\d{2})(\d{2})$/) ?? [];
  if (!hour || parseInt(hour, 10) > 23 || Number(minute) > 59) return null;
  return `${hour.replace(':', '').padStart(2, '0')}:${minute}`;
}

// The end of the expected start window as a DateTime. A time ("HH:mm") earlier than the start means the next day.
export function getStartWindowEnd(startDateTime, time) {
  const start = parseScheduleDate(startDateTime);
  const [hour, minute] = time.split(':').map(Number);
  const end = start.set({ hour, minute });
  return end < start ? end.plus({ days: 1 }) : end;
}

// Returns an error message, or null if the window is valid
export function getStartWindowError(startDateTime, time) {
  const start = parseScheduleDate(startDateTime);
  const end = getStartWindowEnd(startDateTime, time);
  if (end.toMillis() === start.toMillis()) return '앞뒤 시각이 같습니다.';
  if (end > start.plus({ hours: MAX_START_WINDOW_HOURS })) {
    return `${MAX_START_WINDOW_HOURS}시간 이내로 입력해 주세요.`;
  }
  return null;
}

// Editors used to write the end of the window at the beginning of the title: "- 17:00 생일 방송 예정".
// The space after the time is required, so that a time still being typed does not match.
export function splitTitleTimePrefix(title) {
  const [prefix, timeText] = title.match(/^\s*[-~]\s*(\d{1,2}:\d{2})\s+/) ?? [];
  const time = timeText && parseTime(timeText);
  return time ? { prefix, time, rest: title.slice(prefix.length) } : null;
}

// Day off (휴방), marked explicitly by editors. Not inferred from the title: "휴방 or 짧방" may still be a stream.
export const isDayOff = schedule => schedule.isDayOff;

// WCAG relative luminance of a hex color ("RRGGBB" or "#RRGGBB")
function getRelativeLuminance(hex) {
  const value = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(value.substring(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Returns pure "#000" or "#fff", whichever has the higher contrast on the given background.
// Keep the result opaque and unmodified: the contrast is only guaranteed for these exact colors.
export function getContrastTextColor(backgroundHex) {
  const luminance = getRelativeLuminance(backgroundHex);
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  return contrastWithBlack >= contrastWithWhite ? '#000' : '#fff';
}
