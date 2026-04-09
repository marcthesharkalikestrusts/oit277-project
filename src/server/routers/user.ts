// @ts-nocheck
import { z } from "zod";
import { router, protectedProcedure } from "@/server/trpc";
import { TRPCError } from "@trpc/server";

export const userRouter = router({
  getProfile: protectedProcedure.query(async ({ ctx }) => {
    const { data, error } = await ctx.supabase
      .from("users")
      .select("*")
      .eq("id", ctx.user.id)
      .single();

    if (error) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "User profile not found.",
      });
    }

    return data;
  }),

  updateProfile: protectedProcedure
    .input(
      z.object({
        full_name: z.string().min(1).max(200).optional(),
        date_of_birth: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD format")
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { data, error } = await ctx.serviceRole
        .from("users")
        .update(input)
        .eq("id", ctx.user.id)
        .select()
        .single();

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update profile.",
        });
      }

      return data;
    }),

  createKycRecord: protectedProcedure
    .input(
      z.object({
        id_front_path: z.string().min(1),
        id_back_path: z.string().min(1),
        provider: z.string().default("manual"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { data, error } = await ctx.serviceRole
        .from("kyc_records")
        .insert({
          user_id: ctx.user.id,
          provider: input.provider,
          id_front_path: input.id_front_path,
          id_back_path: input.id_back_path,
          status: "pending",
        })
        .select()
        .single();

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create KYC record.",
        });
      }

      return data;
    }),
});
