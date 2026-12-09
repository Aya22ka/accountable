import {
  expectedRevenue,
  formatAgo,
  formatDate,
  formatFollowUp,
  formatLongDate,
  formatMoney,
  formatMoneyShort,
  formatMonth,
  formatPercent,
  formatRange,
  formatTime,
  plural,
} from "./format";

describe("money", () => {
  it("shows full amounts with USD", () => {
    expect(formatMoney(48000)).toBe("$48,000 USD");
    expect(formatMoney(1010000)).toBe("$1,010,000 USD");
    expect(formatMoney(0)).toBe("$0 USD");
    expect(formatMoney(436100)).toBe("$436,100 USD");
  });

  it("shows short amounts for tight places", () => {
    expect(formatMoneyShort(48000)).toBe("$48k");
    expect(formatMoneyShort(18600)).toBe("$18.6k");
    expect(formatMoneyShort(186000)).toBe("$186k");
    expect(formatMoneyShort(3420000)).toBe("$3.42M");
    expect(formatMoneyShort(1500000)).toBe("$1.5M");
    expect(formatMoneyShort(950)).toBe("$950");
    expect(formatMoneyShort(0)).toBe("$0");
    expect(formatMoneyShort(999_999)).toBe("$1M");
  });

  it("works out expected revenue like the server, halves rounding up", () => {
    expect(expectedRevenue(48000, 75)).toBe(36000);
    expect(expectedRevenue(12345, 50)).toBe(6173);
    expect(expectedRevenue(999, 33)).toBe(330);
  });
});

describe("percentages and counts", () => {
  it("formats percentages", () => {
    expect(formatPercent(75)).toBe("75%");
    expect(formatPercent(0)).toBe("0%");
  });

  it("formats ranges and plurals", () => {
    expect(formatRange(1, 50, 2140)).toBe("1–50 of 2,140");
    expect(formatRange(0, 0, 0)).toBe("0 of 0");
    expect(plural(1, "deal")).toBe("1 deal");
    expect(plural(26, "deal")).toBe("26 deals");
    expect(plural(2, "activity", "activities")).toBe("2 activities");
  });
});

describe("dates", () => {
  it("formats calendar dates without shifting the day", () => {
    expect(formatDate("2026-12-09")).toBe("9 Dec 2026");
    expect(formatDate("2027-01-01")).toBe("1 Jan 2027");
    expect(formatLongDate("2026-12-09")).toBe("Wednesday 9 December 2026");
    expect(formatMonth("2026-12")).toBe("Dec");
    expect(formatMonth("2026-12", true)).toBe("Dec 2026");
  });

  it("describes follow-ups relative to today", () => {
    const today = "2026-12-09";
    expect(formatFollowUp("2026-12-09", today)).toBe("Today");
    expect(formatFollowUp("2026-12-10", today)).toBe("Tomorrow");
    expect(formatFollowUp("2026-12-08", today)).toBe("1 day overdue");
    expect(formatFollowUp("2026-12-06", today)).toBe("3 days overdue");
    expect(formatFollowUp("2026-12-14", today)).toBe("14 Dec 2026");
    expect(formatFollowUp("2027-01-01", "2026-12-31")).toBe("Tomorrow");
  });

  it("formats times in 24 hours, local time", () => {
    const local = new Date(2026, 11, 9, 14, 30);
    expect(formatTime(local.toISOString())).toBe("14:30");
    expect(formatTime(new Date(2026, 11, 9, 9, 5).toISOString())).toBe("09:05");
  });

  it("says how long ago something happened", () => {
    const now = new Date(2026, 11, 9, 15, 0);
    const at = (h: number, m = 0, day = 9) => new Date(2026, 11, day, h, m).toISOString();
    expect(formatAgo(at(15, 0), now)).toBe("Just now");
    expect(formatAgo(at(14, 55), now)).toBe("5 minutes ago");
    expect(formatAgo(at(13, 0), now)).toBe("2 hours ago");
    expect(formatAgo(at(10, 0, 8), now)).toBe("Yesterday");
    expect(formatAgo(at(10, 0, 7), now)).toBe("7 Dec 2026");
  });
});
