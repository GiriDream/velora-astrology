const { resolveBirthInstant, parseDate, parseTime } = require('../src/astro/time');

describe('astro/time — Birth Instant & DST Edge Cases', () => {
  test('resolves IST (+05:30) wall clock accurately', () => {
    const res = resolveBirthInstant({
      dateLocal: '1993-08-14',
      timeLocal: '09:42',
      tzIdentifier: 'Asia/Kolkata',
    });
    expect(res.offsetMinutes).toBe(330);
    expect(res.isInDST).toBe(false);
    expect(res.utcISO).toBe('1993-08-14T04:12:00.000Z');
    expect(res.warnings).toEqual([]);
  });

  test('flags NONEXISTENT_LOCAL_TIME on US spring-forward gap', () => {
    const res = resolveBirthInstant({
      dateLocal: '2024-03-10',
      timeLocal: '02:30',
      tzIdentifier: 'America/New_York',
    });
    expect(res.warnings).toContain('NONEXISTENT_LOCAL_TIME');
  });

  test('flags AMBIGUOUS_LOCAL_TIME on US fall-back overlap and picks earlier instant', () => {
    const res = resolveBirthInstant({
      dateLocal: '2024-11-03',
      timeLocal: '01:30',
      tzIdentifier: 'America/New_York',
    });
    expect(res.warnings).toContain('AMBIGUOUS_LOCAL_TIME');
    // Earlier instant in America/New_York is EDT (-04:00 = -240 mins) -> 05:30 UTC
    expect(res.offsetMinutes).toBe(-240);
    expect(res.utcISO).toBe('2024-11-03T05:30:00.000Z');
  });

  test('rejects invalid date or time formats', () => {
    expect(() => parseDate('1993-02-30')).toThrow();
    expect(() => parseTime('25:10')).toThrow();
  });
});
