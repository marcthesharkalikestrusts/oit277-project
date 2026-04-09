import { OnboardingProgress } from "@/components/onboarding/progress";

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/50 to-white">
      <nav className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="text-xl font-bold text-primary">Veros</div>
          <OnboardingProgress />
        </div>
      </nav>
      <main className="max-w-3xl mx-auto px-6 py-12">{children}</main>
    </div>
  );
}
