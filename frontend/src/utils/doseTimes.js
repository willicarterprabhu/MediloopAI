/**
 * Dose Times Parsing Rules (Asia/Kolkata / Local IST).
 *
 * Rules:
 * - after lunch: 13:00
 * - before lunch: 12:00
 * - after breakfast: 09:00
 * - before breakfast: 07:30
 * - after dinner: 21:00
 * - before dinner: 19:30
 * - bedtime or "at night": 21:30
 * - pattern d-d-d (morning/afternoon/night): 08:00 / 13:00 / 21:00 for each slot with a 1
 * - thrice a day or TDS: 08:00, 14:00, 20:00
 * - twice a day, BD or "2 times": 08:00, 20:00
 * - once daily: 09:00
 * - Unrecognised or missing timing creates NO reminder (returns []). Never guess.
 * - Doses earlier than order placement time roll to the next day.
 */

const NAMED_SLOTS = [
  { match: 'after lunch', label: 'After Lunch', h: 13, m: 0 },
  { match: 'before lunch', label: 'Before Lunch', h: 12, m: 0 },
  { match: 'after breakfast', label: 'After Breakfast', h: 9, m: 0 },
  { match: 'before breakfast', label: 'Before Breakfast', h: 7, m: 30 },
  { match: 'after dinner', label: 'After Dinner', h: 21, m: 0 },
  { match: 'before dinner', label: 'Before Dinner', h: 19, m: 30 },
  { match: 'bedtime', label: 'Bedtime', h: 21, m: 30 },
  { match: 'at night', label: 'Night', h: 21, m: 30 },
];

function createDoseDate(h, m, orderPlacedAt) {
  const d = new Date(orderPlacedAt);
  d.setHours(h, m, 0, 0);
  if (d <= orderPlacedAt) {
    // Rolls to the next day if earlier than order placement time
    d.setDate(d.getDate() + 1);
  }
  return d;
}

export function parseDoseTimes(frequencyText, orderPlacedAt = new Date()) {
  if (!frequencyText || typeof frequencyText !== 'string') return [];
  const freq = frequencyText.trim().toLowerCase();
  if (!freq) return [];

  // Check named phrases first
  for (const slot of NAMED_SLOTS) {
    if (freq.includes(slot.match)) {
      return [{
        label: slot.label,
        time: createDoseDate(slot.h, slot.m, orderPlacedAt),
      }];
    }
  }

  // Check d-d-d pattern (e.g. "1-0-1", "1-1-1", "0-0-1")
  const ddMatch = /^(\d)-(\d)-(\d)$/.exec(freq);
  if (ddMatch) {
    const slots = [];
    const morning = parseInt(ddMatch[1], 10);
    const afternoon = parseInt(ddMatch[2], 10);
    const night = parseInt(ddMatch[3], 10);

    if (morning > 0) {
      slots.push({
        label: 'Morning',
        time: createDoseDate(8, 0, orderPlacedAt),
      });
    }
    if (afternoon > 0) {
      slots.push({
        label: 'Afternoon',
        time: createDoseDate(13, 0, orderPlacedAt),
      });
    }
    if (night > 0) {
      slots.push({
        label: 'Night',
        time: createDoseDate(21, 0, orderPlacedAt),
      });
    }
    return slots;
  }

  // Thrice a day / TDS (08:00, 14:00, 20:00)
  if (freq.includes('thrice a day') || freq.includes('thrice') || freq.includes('tds') || freq.includes('3 times')) {
    return [
      { label: 'Morning', time: createDoseDate(8, 0, orderPlacedAt) },
      { label: 'Afternoon', time: createDoseDate(14, 0, orderPlacedAt) },
      { label: 'Evening', time: createDoseDate(20, 0, orderPlacedAt) },
    ];
  }

  // Twice a day / BD / 2 times (08:00, 20:00)
  if (freq.includes('twice a day') || freq.includes('twice') || freq.includes('bd') || freq.includes('2 times')) {
    return [
      { label: 'Morning', time: createDoseDate(8, 0, orderPlacedAt) },
      { label: 'Evening', time: createDoseDate(20, 0, orderPlacedAt) },
    ];
  }

  // Once daily (09:00)
  if (freq.includes('once daily') || freq.includes('once a day') || freq.includes('od')) {
    return [
      { label: 'Daily (Morning)', time: createDoseDate(9, 0, orderPlacedAt) },
    ];
  }

  // Unrecognised timing text -> return empty array (NO reminder, never guess)
  return [];
}
