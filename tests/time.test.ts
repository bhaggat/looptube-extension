import { describe, expect, it } from 'vitest';
import { clamp, formatTime, parseTime } from '../src/shared/time';

describe('time helpers', () => {
  it('formats seconds into m:ss and h:mm:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(3661)).toBe('1:01:01');
    expect(formatTime(-5)).toBe('0:00');
    expect(formatTime(42.5, true)).toBe('0:42.5');
    expect(formatTime(42.0, true)).toBe('0:42');
  });

  it('parses m:ss, h:mm:ss, and raw seconds', () => {
    expect(parseTime('0:30')).toBe(30);
    expect(parseTime('2:45')).toBe(165);
    expect(parseTime('1:01:05')).toBe(3665);
    expect(parseTime('90')).toBe(90);
    expect(parseTime('2:75')).toBeNull();
    expect(parseTime('abc')).toBeNull();
  });

  it('clamps values safely', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-2, 0, 10)).toBe(0);
    expect(clamp(20, 0, 10)).toBe(10);
  });
});
