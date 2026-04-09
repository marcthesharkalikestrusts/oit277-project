import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { createServerSupabaseClient, createServiceRoleClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import type { SupabaseClient, User } from "@supabase/supabase-js";

export type Context = {
  supabase: SupabaseClient<Database>;
  serviceRole: SupabaseClient<Database>;
  user: User | null;
};

export async function createContext(): Promise<Context> {
  const supabase = createServerSupabaseClient();
  const serviceRole = createServiceRoleClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return {
    supabase,
    serviceRole,
    user,
  };
}

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape }) {
    return shape;
  },
});

export const router = t.router;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(
  t.middleware(async ({ ctx, next }) => {
    if (!ctx.user) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "You must be logged in to perform this action.",
      });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  })
);
