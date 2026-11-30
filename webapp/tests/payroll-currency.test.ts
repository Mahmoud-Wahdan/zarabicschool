import { parseMajorAmountToMinor } from "../lib/payroll/currency";

test.each([
  ["100", 10000],
  ["100.25", 10025],
  ["0.01", 1],
  [" 010.5 ", 1050],
])("converts major amount %s to integer minor units", (value, expected) => {
  expect(parseMajorAmountToMinor(value)).toBe(expected);
});

test.each(["", "0", "0.00", "-1", "1.001", "one", "1e2"])(
  "rejects invalid major currency amount %s",
  (value) => {
    expect(parseMajorAmountToMinor(value)).toBeNull();
  },
);
