export function formatScheduledDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(value));
}

export interface PurchaseAvailability {
  preorderOnly: boolean;
  canOrderNow: boolean;
  canOrderLater: boolean;
  leadDays: number;
}

export function canPurchase(item: { inStock?: boolean; availability?: PurchaseAvailability }) {
  return item.availability
    ? item.availability.canOrderNow || item.availability.canOrderLater
    : item.inStock !== false;
}
