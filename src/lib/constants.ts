export const CATEGORIES = [
  "Restaurants",
  "Barbershop",
  "Salon",
  "Car Service",
  "Healthcare",
  "Sports & Recreation",
  "Others",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const BOOKING_STATUSES = [
  "Pending",
  "Confirmed",
  "Rejected",
  "Cancelled",
  "Completed",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
export const INACTIVITY_WARNING_MS = 4 * 60 * 1000; // Warn at 4 minutes (60s left)

export interface DayHours {
  open: string;
  close: string;
  closed: boolean;
}

export type OperatingHours = Record<
  "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun",
  DayHours
>;

export const DAY_LABELS: { key: keyof OperatingHours; label: string }[] = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
];

export const DEFAULT_OPERATING_HOURS: OperatingHours = {
  mon: { open: "09:00", close: "20:00", closed: false },
  tue: { open: "09:00", close: "20:00", closed: false },
  wed: { open: "09:00", close: "20:00", closed: false },
  thu: { open: "09:00", close: "21:00", closed: false },
  fri: { open: "09:00", close: "21:00", closed: false },
  sat: { open: "10:00", close: "21:00", closed: false },
  sun: { open: "10:00", close: "18:00", closed: false },
};
