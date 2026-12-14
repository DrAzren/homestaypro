import type { ISODate } from "./types";

/**
 * Malaysian national public holidays used for "public holiday pricing".
 *
 * Dates that follow the Islamic or lunar calendar are published estimates and
 * are confirmed by the authorities closer to the day; state-only holidays are
 * not included. Owners can always override the nightly price on a booking.
 */
export const PUBLIC_HOLIDAYS: Record<ISODate, string> = {
  // 2025
  "2025-12-25": "Christmas Day",
  // 2026
  "2026-01-01": "New Year's Day",
  "2026-02-17": "Chinese New Year",
  "2026-02-18": "Chinese New Year (2nd day)",
  "2026-03-21": "Hari Raya Aidilfitri",
  "2026-03-22": "Hari Raya Aidilfitri (2nd day)",
  "2026-05-01": "Labour Day",
  "2026-05-27": "Hari Raya Haji",
  "2026-05-31": "Wesak Day",
  "2026-06-01": "Agong's Birthday",
  "2026-06-17": "Awal Muharram",
  "2026-08-25": "Maulidur Rasul",
  "2026-08-31": "Merdeka Day",
  "2026-09-16": "Malaysia Day",
  "2026-11-08": "Deepavali",
  "2026-12-25": "Christmas Day",
  // 2027
  "2027-01-01": "New Year's Day",
  "2027-02-06": "Chinese New Year",
  "2027-02-07": "Chinese New Year (2nd day)",
  "2027-03-10": "Hari Raya Aidilfitri",
  "2027-03-11": "Hari Raya Aidilfitri (2nd day)",
  "2027-05-01": "Labour Day",
  "2027-05-17": "Hari Raya Haji",
  "2027-05-20": "Wesak Day",
  "2027-06-06": "Awal Muharram",
  "2027-06-07": "Agong's Birthday",
  "2027-08-15": "Maulidur Rasul",
  "2027-08-31": "Merdeka Day",
  "2027-09-16": "Malaysia Day",
  "2027-10-28": "Deepavali",
  "2027-12-25": "Christmas Day",
};

export function holidayName(d: ISODate): string | undefined {
  return PUBLIC_HOLIDAYS[d];
}
