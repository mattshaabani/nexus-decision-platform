const stamp = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Tehran",
});

export function decisionTime(value?: string) {
  const date = new Date(value ?? "");
  return Number.isNaN(date.getTime()) ? "زمان ثبت نشده" : stamp.format(date);
}
