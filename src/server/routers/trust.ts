// @ts-nocheck
import { z } from "zod";
import { router, protectedProcedure } from "@/server/trpc";
import { TRPCError } from "@trpc/server";
import type { TrustStatus, PartyType } from "@/types/database";

/** Valid state transitions for trust status. */
const VALID_TRANSITIONS: Record<TrustStatus, TrustStatus[]> = {
  onboarding: ["kyc_pending"],
  kyc_pending: ["questionnaire"],
  questionnaire: ["doc_generation"],
  doc_generation: ["attorney_review"],
  attorney_review: ["signing", "doc_generation"],
  signing: ["paywall"],
  paywall: ["asset_connection"],
  asset_connection: ["active"],
  active: ["suspended", "closed"],
  suspended: ["active", "closed"],
  closed: [],
};

const partyInputSchema = z.object({
  party_name: z.string().min(1).max(200),
  party_type: z.enum([
    "grantor",
    "co_grantor",
    "trustee",
    "successor_trustee",
    "beneficiary",
    "guardian",
  ]),
  user_id: z.string().uuid().nullable().optional(),
  beneficiary_type: z.string().nullable().optional(),
  share_percent: z.number().min(0).max(100).nullable().optional(),
  age_of_distribution: z.number().int().positive().nullable().optional(),
  distribution_standard: z.string().nullable().optional(),
  is_minor: z.boolean().default(false),
  sequence_no: z.number().int().positive().nullable().optional(),
});

export const trustRouter = router({
  getMyTrust: protectedProcedure.query(async ({ ctx }) => {
    // Find trusts where the current user is the grantor
    const { data: partyRows, error: partyError } = await ctx.supabase
      .from("trust_parties")
      .select("trust_id")
      .eq("user_id", ctx.user.id)
      .eq("party_type", "grantor");

    if (partyError || !partyRows || partyRows.length === 0) {
      return null;
    }

    const trustId = partyRows[0].trust_id;

    const { data, error } = await ctx.supabase
      .from("trusts")
      .select("*")
      .eq("id", trustId)
      .single();

    if (error) {
      return null;
    }

    return data;
  }),

  createTrust: protectedProcedure
    .input(
      z.object({
        trust_type: z.string().min(1).default("revocable_living"),
        tax_status: z.string().min(1).default("grantor"),
        jurisdiction: z.string().min(1).optional(),
        situs_state: z.string().length(2).optional(),
        parties: z.array(partyInputSchema).min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { parties, ...trustFields } = input;

      // Create the trust
      const { data: trust, error: trustError } = await ctx.serviceRole
        .from("trusts")
        .insert({
          ...trustFields,
          status: "onboarding" as TrustStatus,
        })
        .select()
        .single();

      if (trustError || !trust) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create trust.",
        });
      }

      // Insert parties
      const partyRows = parties.map((p) => ({
        trust_id: trust.id,
        party_name: p.party_name,
        party_type: p.party_type as PartyType,
        user_id: p.user_id ?? null,
        beneficiary_type: p.beneficiary_type ?? null,
        share_percent: p.share_percent ?? null,
        age_of_distribution: p.age_of_distribution ?? null,
        distribution_standard: p.distribution_standard ?? null,
        is_minor: p.is_minor,
        sequence_no: p.sequence_no ?? null,
      }));

      const { error: partiesError } = await ctx.serviceRole
        .from("trust_parties")
        .insert(partyRows);

      if (partiesError) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Trust created but failed to add parties.",
        });
      }

      // Create an intake form for the trust
      await ctx.serviceRole.from("trust_intake_forms").insert({
        trust_id: trust.id,
        status: "in_progress",
      });

      return trust;
    }),

  updateTrustStatus: protectedProcedure
    .input(
      z.object({
        trust_id: z.string().uuid(),
        new_status: z.enum([
          "onboarding",
          "kyc_pending",
          "questionnaire",
          "doc_generation",
          "attorney_review",
          "signing",
          "paywall",
          "asset_connection",
          "active",
          "suspended",
          "closed",
        ]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Fetch current trust
      const { data: trust, error: fetchError } = await ctx.supabase
        .from("trusts")
        .select("*")
        .eq("id", input.trust_id)
        .single();

      if (fetchError || !trust) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Trust not found.",
        });
      }

      // Validate state transition
      const currentStatus = trust.status as TrustStatus;
      const allowed = VALID_TRANSITIONS[currentStatus] ?? [];
      if (!allowed.includes(input.new_status)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Cannot transition from "${currentStatus}" to "${input.new_status}".`,
        });
      }

      const { data, error } = await ctx.serviceRole
        .from("trusts")
        .update({ status: input.new_status })
        .eq("id", input.trust_id)
        .select()
        .single();

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update trust status.",
        });
      }

      return data;
    }),

  submitIntakeAnswers: protectedProcedure
    .input(
      z.object({
        trust_id: z.string().uuid(),
        answers: z.record(z.string(), z.any()),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Find or create the intake form
      const { data: form, error: formError } = await ctx.supabase
        .from("trust_intake_forms")
        .select("*")
        .eq("trust_id", input.trust_id)
        .single();

      if (formError || !form) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Intake form not found for this trust.",
        });
      }

      if (form.locked_at) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Intake form is locked and cannot be modified.",
        });
      }

      // Upsert each answer
      const upserts = Object.entries(input.answers).map(([key, value]) => ({
        form_id: form.id,
        trust_id: input.trust_id,
        field_key: key,
        field_value: typeof value === "object" ? value : { value },
      }));

      for (const upsert of upserts) {
        // Check if answer already exists
        const { data: existing } = await ctx.supabase
          .from("trust_intake_answers")
          .select("id")
          .eq("form_id", upsert.form_id)
          .eq("field_key", upsert.field_key)
          .single();

        if (existing) {
          await ctx.serviceRole
            .from("trust_intake_answers")
            .update({ field_value: upsert.field_value })
            .eq("id", existing.id);
        } else {
          await ctx.serviceRole.from("trust_intake_answers").insert(upsert);
        }
      }

      return { success: true };
    }),

  getIntakeAnswers: protectedProcedure
    .input(
      z.object({
        trust_id: z.string().uuid(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("trust_intake_answers")
        .select("*")
        .eq("trust_id", input.trust_id);

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch intake answers.",
        });
      }

      // Convert to a record keyed by field_key
      const answers: Record<string, any> = {};
      for (const row of data ?? []) {
        answers[row.field_key] = row.field_value;
      }

      return answers;
    }),
});
