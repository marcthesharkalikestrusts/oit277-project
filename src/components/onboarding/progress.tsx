"use client";

import { usePathname } from "next/navigation";

const STEPS = [
  { path: "/onboarding/identity", label: "Identity", step: 1 },
  { path: "/onboarding/questionnaire", label: "Questionnaire", step: 2 },
  { path: "/onboarding/document-preview", label: "Document", step: 3 },
  { path: "/onboarding/review", label: "Review", step: 4 },
  { path: "/onboarding/signing", label: "Signing", step: 5 },
  { path: "/onboarding/paywall", label: "Payment", step: 6 },
  { path: "/onboarding/assets", label: "Assets", step: 7 },
];

export function OnboardingProgress() {
  const pathname = usePathname();
  const currentStep = STEPS.find((s) => pathname.startsWith(s.path))?.step ?? 1;

  return (
    <div className="flex items-center gap-1">
      {STEPS.map((step) => (
        <div key={step.step} className="flex items-center">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium transition-colors ${
              step.step < currentStep
                ? "bg-primary text-primary-foreground"
                : step.step === currentStep
                ? "bg-primary text-primary-foreground ring-2 ring-primary/30"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {step.step < currentStep ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              step.step
            )}
          </div>
          {step.step < STEPS.length && (
            <div
              className={`w-6 h-0.5 ${
                step.step < currentStep ? "bg-primary" : "bg-muted"
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}
