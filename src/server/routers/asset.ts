// @ts-nocheck
import { z } from "zod";
import { router, protectedProcedure } from "@/server/trpc";
import { TRPCError } from "@trpc/server";
import type { AssetType, OwnershipStatus } from "@/types/database";

const assetTypeEnum = z.enum([
  "cash",
  "securities",
  "real_estate",
  "equity",
  "life_insurance",
]);

const ownershipStatusEnum = z.enum([
  "pending_transfer",
  "titled_in_trust",
  "sold",
  "distributed",
]);

export const assetRouter = router({
  list: protectedProcedure
    .input(
      z.object({
        trust_id: z.string().uuid(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("assets")
        .select("*")
        .eq("trust_id", input.trust_id)
        .order("created_at", { ascending: false });

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch assets.",
        });
      }

      return data ?? [];
    }),

  create: protectedProcedure
    .input(
      z.object({
        trust_id: z.string().uuid(),
        asset_type: assetTypeEnum,
        title: z.string().min(1).max(300),
        estimated_value: z.number().positive().nullable().optional(),
        cost_basis: z.number().nullable().optional(),
        ownership_status: ownershipStatusEnum.default("pending_transfer"),
        custodian_account_ref: z.string().nullable().optional(),
        notes: z.string().max(2000).nullable().optional(),
        acquired_at: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { data, error } = await ctx.serviceRole
        .from("assets")
        .insert({
          trust_id: input.trust_id,
          asset_type: input.asset_type as AssetType,
          title: input.title,
          estimated_value: input.estimated_value ?? null,
          cost_basis: input.cost_basis ?? null,
          ownership_status: (input.ownership_status ?? "pending_transfer") as OwnershipStatus,
          custodian_account_ref: input.custodian_account_ref ?? null,
          notes: input.notes ?? null,
          acquired_at: input.acquired_at ?? null,
        })
        .select()
        .single();

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create asset.",
        });
      }

      return data;
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        title: z.string().min(1).max(300).optional(),
        asset_type: assetTypeEnum.optional(),
        estimated_value: z.number().positive().nullable().optional(),
        cost_basis: z.number().nullable().optional(),
        ownership_status: ownershipStatusEnum.optional(),
        custodian_account_ref: z.string().nullable().optional(),
        notes: z.string().max(2000).nullable().optional(),
        acquired_at: z.string().nullable().optional(),
        disposed_at: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...fields } = input;

      const { data, error } = await ctx.serviceRole
        .from("assets")
        .update(fields)
        .eq("id", id)
        .select()
        .single();

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update asset.",
        });
      }

      return data;
    }),

  getValuations: protectedProcedure
    .input(
      z.object({
        asset_id: z.string().uuid(),
      })
    )
    .query(async ({ ctx, input }) => {
      const { data, error } = await ctx.supabase
        .from("asset_valuations")
        .select("*")
        .eq("asset_id", input.asset_id)
        .order("valued_at", { ascending: false });

      if (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to fetch valuations.",
        });
      }

      return data ?? [];
    }),
});
