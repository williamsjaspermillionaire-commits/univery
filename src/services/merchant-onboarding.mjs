export const MERCHANT_OPERATING_DAYS = Object.freeze([
  Object.freeze({ key: "monday", label: "Monday", shortLabel: "Mon" }),
  Object.freeze({ key: "tuesday", label: "Tuesday", shortLabel: "Tue" }),
  Object.freeze({ key: "wednesday", label: "Wednesday", shortLabel: "Wed" }),
  Object.freeze({ key: "thursday", label: "Thursday", shortLabel: "Thu" }),
  Object.freeze({ key: "friday", label: "Friday", shortLabel: "Fri" }),
  Object.freeze({ key: "saturday", label: "Saturday", shortLabel: "Sat" }),
  Object.freeze({ key: "sunday", label: "Sunday", shortLabel: "Sun" })
]);

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidMerchantOperatingHours(hours) {
  if (!hours || typeof hours !== "object" || Array.isArray(hours)) return false;
  const expectedDays = MERCHANT_OPERATING_DAYS.map(({ key }) => key);
  if (Object.keys(hours).length !== expectedDays.length || expectedDays.some((day) => !Object.hasOwn(hours, day))) {
    return false;
  }

  let hasOpenDay = false;
  for (const day of expectedDays) {
    const entry = hours[day];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const keys = Object.keys(entry).sort();
    if (keys.join(",") !== "close,closed,open" || typeof entry.closed !== "boolean") return false;

    if (entry.closed) {
      if (entry.open !== null || entry.close !== null) return false;
      continue;
    }

    if (
      typeof entry.open !== "string" ||
      typeof entry.close !== "string" ||
      !TIME_PATTERN.test(entry.open) ||
      !TIME_PATTERN.test(entry.close) ||
      entry.open >= entry.close
    ) {
      return false;
    }
    hasOpenDay = true;
  }
  return hasOpenDay;
}

export function buildMerchantOperatingHours(formData) {
  if (!formData || typeof formData.get !== "function") {
    throw new TypeError("Merchant operating hours require form data.");
  }

  const hours = {};
  for (const { key } of MERCHANT_OPERATING_DAYS) {
    const closed = formData.get(`hours_${key}_closed`) === "yes";
    hours[key] = closed
      ? { closed: true, open: null, close: null }
      : {
          closed: false,
          open: String(formData.get(`hours_${key}_open`) || ""),
          close: String(formData.get(`hours_${key}_close`) || "")
        };
  }

  if (!isValidMerchantOperatingHours(hours)) {
    throw new Error("Set a valid opening and closing time for at least one day.");
  }
  return hours;
}
