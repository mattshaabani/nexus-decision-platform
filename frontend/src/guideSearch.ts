import type { ApplicationResult, GuideTopic } from "./api";

const questions: Record<GuideTopic, { label: string; terms: string }> = {
  improve: {
    label: "چگونه امتیازم را بهتر کنم؟",
    terms: "امتیاز رتبه بهبود افزایش بالا ببرم اعتبارسنجی بهتر ارتقا بیشتر",
  },
  amount: {
    label: "آیا مبلغ کمتر نتیجه را تغییر می‌دهد؟",
    terms: "مبلغ قیمت کمتر کاهش پایین خرید کوچکتر ارزون ارزان",
  },
  review: {
    label: "چگونه درخواست بازبینی بدهم؟",
    terms: "بازبینی اعتراض پشتیبانی پیگیری اصلاح اشتباه مدارک تصحیح بررسی مجدد",
  },
};

function words(text: string) {
  return text.normalize("NFKC").replace(/ي|ى/g, "ی").replace(/ك/g, "ک")
    .replace(/\u0640|\p{M}/gu, "")
    .split(/[^\p{L}]+/u).filter(word => word.length >= 3);
}

const ignored = new Set(words("چرا چطور چگونه باید میشه کنم برای این است شده درخواست دارم بدم چه میتونم اگر شد"));
const reasons = words("چرا دلیل علت نشد نشدم تایید نکردید دلایل");

function matches(query: string[], text: string) {
  const tokens = words(text);
  return query.some(term => tokens.some(token =>
    term === token || (token.length >= 4 && term.startsWith(token))
  ));
}

// Only a selected topic identifier can cross the API boundary.
export function searchGuide(raw: string, items: ApplicationResult["guidance"]) {
  const tokens = words(raw);
  const query = tokens.filter(word => !ignored.has(word));
  const all = !raw.trim();
  const topics = (Object.keys(questions) as GuideTopic[])
    .filter(topic => all || matches(query, questions[topic].terms))
    .map(topic => ({topic, label: questions[topic].label}));
  const why = !topics.length && tokens.some(word => reasons.includes(word)) || /(?:^|\s)رد(?:\s|$)/.test(raw);
  const passages = all ? [] : items.filter(item =>
    matches(query, item.title + " " + item.text) ||
    (why && ["guide-fa-v1-1", "guide-fa-v1-2", "guide-fa-v1-3"].includes(item.source))
  );
  return {topics, passages};
}
