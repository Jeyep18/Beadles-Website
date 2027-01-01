import type { OperatorCapacityDecision, OperatorCapacityRequest } from "./operator-api";

export const MAX_CLASS_SLOTS = 10;
export const MAX_NOTE_LENGTH = 500;

const when = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
export const fmt = (iso: string) => when.format(new Date(iso));
export const stars = (rating: number | null) => (rating ? `${rating}/5` : "No rating");
export const slotWord = (n: number) => (n === 1 ? "slot" : "slots");
export const parsePositiveInt = (raw: string) => (/^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN);
export const slotsThatFit = (req: OperatorCapacityRequest) => Math.max(0, MAX_CLASS_SLOTS - req.class_allowance);
export const maxPartialGrant = (req: OperatorCapacityRequest) => Math.min(req.requested_slots - 1, slotsThatFit(req));
export const exceedsMaxSlots = (req: OperatorCapacityRequest) =>
  req.class_allowance + req.requested_slots > MAX_CLASS_SLOTS;

export const SETTING_LABELS: Record<string, string> = {
  applications_open: "beadle applications",
  manager_access_open: "new beadle access",
  app_hold: "workspace hold",
  class_capacity: "class slot controls",
};

export function formatLastChangeValue(value: unknown): string {
  if (typeof value === "boolean") return value ? "on" : "off";
  if (typeof value === "number" || typeof value === "string") return String(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const parts: string[] = [];
    if (typeof record.activation_open === "boolean") parts.push(`activation ${record.activation_open ? "open" : "closed"}`);
    if (typeof record.creation_open === "boolean") parts.push(`class creation ${record.creation_open ? "open" : "closed"}`);
    if (typeof record.requests_open === "boolean") parts.push(`slot requests ${record.requests_open ? "open" : "closed"}`);
    if (typeof record.active_class_ceiling === "number") parts.push(`platform limit ${record.active_class_ceiling}`);
    if (parts.length > 0) return parts.join(", ");
    return Object.entries(record)
      .map(([k, v]) => `${k.replace(/_/g, " ")}: ${typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)}`)
      .join(", ");
  }
  return "updated";
}

export function formatSlotDecision(d: OperatorCapacityDecision): string {
  if (d.status === "approved") {
    return `Approved (+${d.granted_slots}, limit ${d.allowance_before} → ${d.allowance_after})`;
  }
  if (d.status === "partially_approved") {
    return `Approved fewer (+${d.granted_slots} of ${d.requested_slots}, limit ${d.allowance_before} → ${d.allowance_after})`;
  }
  return `Declined (${d.requested_slots} requested, limit stayed ${d.allowance_before})`;
}
