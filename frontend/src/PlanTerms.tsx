import type { Plan } from "./api";

export function PlanTerms({plan, outcome}: {plan: Plan; outcome: string}) {
  return (
    <section className="plan-terms">
      <strong>طرح آزمایشی · {plan.installments.toLocaleString("fa-IR")} قسط</strong>
      <p>{plan.guarantee_required
        ? "ضمانت از شرایط این طرح است و به امتیاز متقاضی بستگی ندارد."
        : "این طرح به ضمانت نیاز ندارد."}</p>
      {plan.guarantee_required && (
        <p>{outcome === "approve"
          ? "این طرح پس از تأیید اعتبار به بررسی ضمانت نیاز دارد. در این نسخه مدرکی دریافت نمی‌شود."
          : "در این مرحله نیازی به ارائه ضمانت نیست."}</p>
      )}
    </section>
  );
}
