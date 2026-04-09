import { create } from "zustand";

interface OnboardingState {
  currentStep: number;
  trustId: string | null;
  answers: Record<string, any>;
  setStep: (step: number) => void;
  setTrustId: (id: string | null) => void;
  setAnswer: (key: string, value: any) => void;
  resetStore: () => void;
}

const initialState = {
  currentStep: 1,
  trustId: null,
  answers: {} as Record<string, any>,
};

export const useOnboardingStore = create<OnboardingState>((set) => ({
  ...initialState,

  setStep: (step: number) => {
    if (step < 1 || step > 8) return;
    set({ currentStep: step });
  },

  setTrustId: (id: string | null) => {
    set({ trustId: id });
  },

  setAnswer: (key: string, value: any) => {
    set((state) => ({
      answers: { ...state.answers, [key]: value },
    }));
  },

  resetStore: () => {
    set(initialState);
  },
}));
