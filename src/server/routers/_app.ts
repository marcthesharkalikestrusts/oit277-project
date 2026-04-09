import { router } from "@/server/trpc";
import { trustRouter } from "./trust";
import { userRouter } from "./user";
import { assetRouter } from "./asset";
import { documentRouter } from "./document";

export const appRouter = router({
  trust: trustRouter,
  user: userRouter,
  asset: assetRouter,
  document: documentRouter,
});

export type AppRouter = typeof appRouter;
