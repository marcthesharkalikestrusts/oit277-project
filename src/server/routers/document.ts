// @ts-nocheck
import { z } from "zod";
import { router, protectedProcedure } from "@/server/trpc";
import { TRPCError } from "@trpc/server";

export const documentRouter = router({
  list: protectedProcedure
    .input(
      z.object({
        trust_id: z.string().uuid(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("documents")
        .select("*")
        .eq("trust_id", input.trust_id)
        .order("created_at", { ascending: false });

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch documents.",
        });
      }

      return data ?? [];
    }),

  getGenerated: protectedProcedure
    .input(
      z.object({
        trust_id: z.string().uuid(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("generated_documents")
        .select(
          `
          *,
          generated_document_clauses (*)
        `
        )
        .eq("trust_id", input.trust_id)
        .order("created_at", { ascending: false });

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch generated documents.",
        });
      }

      return data ?? [];
    }),

  createReview: protectedProcedure
    .input(
      z.object({
        trust_id: z.string().uuid(),
        generated_document_id: z.string().uuid(),
        decision: z.enum(["approved", "changes_requested", "rejected"]),
        comments: z.string().max(5000).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Verify the user is internal staff
      const { data: profile, error: profileError } = await ctx.supabase
        .from("users")
        .select("is_internal_staff")
        .eq("id", ctx.user.id)
        .single();

      if (profileError || !profile?.is_internal_staff) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only internal staff can create document reviews.",
        });
      }

      const { data, error } = await ctx.serviceRole
        .from("document_reviews")
        .insert({
          trust_id: input.trust_id,
          generated_document_id: input.generated_document_id,
          reviewer_user_id: ctx.user.id,
          decision: input.decision,
          comments: input.comments ?? null,
        })
        .select()
        .single();

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create document review.",
        });
      }

      return data;
    }),
});
