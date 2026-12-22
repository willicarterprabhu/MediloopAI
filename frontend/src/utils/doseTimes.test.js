import { parseDoseTimes } from './doseTimes.js';

// Simple lightweight test runner
function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

console.log('Testing doseTimes rules...');

// Reference order placement time: 10:00 AM on 2026-10-12
const refTime = new Date('2026-10-12T10:00:00');

// 1. after lunch: 13:00 (same day because 13:00 > 10:00)
const afterLunch = parseDoseTimes('after lunch', refTime);
assert(afterLunch.length === 1, 'after lunch returns 1 slot');
assert(afterLunch[0].time.getHours() === 13, 'after lunch is 13:00');
assert(afterLunch[0].time.getDate() === 12, 'after lunch is today');

// 2. before breakfast: 07:30 (should roll to next day because 07:30 < 10:00)
const beforeBreakfast = parseDoseTimes('before breakfast', refTime);
assert(beforeBreakfast.length === 1, 'before breakfast returns 1 slot');
assert(beforeBreakfast[0].time.getHours() === 7 && beforeBreakfast[0].time.getMinutes() === 30, 'before breakfast is 07:30');
assert(beforeBreakfast[0].time.getDate() === 13, 'before breakfast rolled to next day');

// 3. pattern d-d-d: "1-0-1" -> Morning (08:00 next day) and Night (21:00 today)
const ddd = parseDoseTimes('1-0-1', refTime);
assert(ddd.length === 2, '1-0-1 returns 2 slots');
assert(ddd[0].label === 'Morning' && ddd[0].time.getHours() === 8 && ddd[0].time.getDate() === 13, 'Morning rolled to next day');
assert(ddd[1].label === 'Night' && ddd[1].time.getHours() === 21 && ddd[1].time.getDate() === 12, 'Night is today');

// 4. TDS / thrice a day: 08:00, 14:00, 20:00
const tds = parseDoseTimes('thrice a day', refTime);
assert(tds.length === 3, 'thrice a day returns 3 slots');
assert(tds[0].time.getHours() === 8 && tds[1].time.getHours() === 14 && tds[2].time.getHours() === 20, 'TDS times 8, 14, 20');

// 5. BD / twice a day: 08:00, 20:00
const bd = parseDoseTimes('twice a day', refTime);
assert(bd.length === 2, 'twice a day returns 2 slots');

// 6. once daily: 09:00
const od = parseDoseTimes('once daily', refTime);
assert(od.length === 1 && od[0].time.getHours() === 9, 'once daily is 09:00');

// 7. Unrecognised / missing timing creates NO reminder
const missing = parseDoseTimes('', refTime);
assert(missing.length === 0, 'empty string returns 0 slots');
const unknown = parseDoseTimes('as required for pain', refTime);
assert(unknown.length === 0, 'unknown phrase returns 0 slots');

console.log('All doseTimes tests passed successfully!');
