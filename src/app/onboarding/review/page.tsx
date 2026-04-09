// @ts-nocheck
"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Shield,
  AlertCircle,
} from "lucide-react";

type ReviewStatus =
  | "attorney_review"
  | "changes_requested"
  | "signing"
  | "approved";

interface ReviewInfo {
  trustStatus: ReviewStatus;
  trustName: string;
  trustId: string;
  reviewNotes?: string;
  reviewedAt?: string;
  reviewerName?: string;
}

export default function ReviewPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [reviewInfo, setReviewInfo] = useState<ReviewInfo | null>(null);

  const fetchReviewStatus = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/login");
        return;
      }

      // Get user's trust
      const { data: parties } = await supabase
        .from("trust_parties")
        .select("trust_id")
        .eq("user_id", user.id)
        .eq("party_type", "grantor")
        .order("created_at", { ascending: false })
        .limit(1);

      if (!parties?.length) {
        router.push("/onboarding/questionnaire");
        return;
      }

      const trustId = parties[0].trust_id;

      const { data: trust } = await supabase
        .from("trusts")
        .select("id, legal_name, status")
        .eq("id", trustId)
        .single();

      if (!trust) return;

      // Check for review records
      const { data: reviews } = await supabase
        .from("document_reviews")
        .select("*")
        .eq("trust_id", trustId)
        .order("created_at", { ascending: false })
        .limit(1);

      const latestReview = reviews?.[0];

      setReviewInfo({
        trustStatus: trust.status as ReviewStatus,
        trustName: trust.legal_name,
        trustId: trust.id,
        reviewNotes: latestReview?.notes,
        reviewedAt: latestReview?.created_at,
        reviewerName: latestReview?.reviewer_name,
      });
    } catch (err) {
      console.error("Error fetching review status:", err);
    } finally {
      setLoading(false);
    }
  }, [supabase, router]);

  // Initial load
  useEffect(() => {
    fetchReviewStatus();
  }, [fetchReviewStatus]);

  // Poll for status changes every 30 seconds
  useEffect(() => {
    const interval = setInterval(fetchReviewStatus, 30000);
    return () => clearInterval(interval);
  }, [fetchReviewStatus]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!reviewInfo) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Unable to load review status.</p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => router.push("/onboarding/questionnaire")}
        >
          Back to questionnaire
        </Button>
      </div>
    );
  }

  const isApproved =
    reviewInfo.trustStatus === "signing" ||
    reviewInfo.trustStatus === "approved";
  const isChangesRequested = reviewInfo.trustStatus === "changes_requested";
  const isPending = reviewInfo.trustStatus === "attorney_review";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Attorney Review</h1>
        <p className="text-muted-foreground mt-2">{reviewInfo.trustName}</p>
      </div>

      {/* Status card */}
      <Card
        className={`border-2 ${
          isApproved
            ? "border-green-200 bg-green-50/50"
            : isChangesRequested
            ? "border-amber-200 bg-amber-50/50"
            : "border-blue-200 bg-blue-50/50"
        }`}
      >
        <CardContent className="p-8">
          <div className="flex items-start gap-4">
            {isApproved ? (
              <CheckCircle2 className="h-12 w-12 text-green-600 flex-shrink-0" />
            ) : isChangesRequested ? (
              <AlertCircle className="h-12 w-12 text-amber-600 flex-shrink-0" />
            ) : (
              <Clock className="h-12 w-12 text-blue-600 flex-shrink-0" />
            )}
            <div className="space-y-2">
              {isApproved && (
                <>
                  <h2 className="text-2xl font-bold text-green-800">
                    Approved
                  </h2>
                  <p className="text-green-700">
                    Your trust document has been reviewed and approved by our
                    attorney. You can now proceed to signing.
                  </p>
                  {reviewInfo.reviewerName && (
                    <p className="text-sm text-green-600">
                      Reviewed by {reviewInfo.reviewerName}
                      {reviewInfo.reviewedAt &&
                        ` on ${new Date(
                          reviewInfo.reviewedAt
                        ).toLocaleDateString()}`}
                    </p>
                  )}
                </>
              )}

              {isChangesRequested && (
                <>
                  <h2 className="text-2xl font-bold text-amber-800">
                    Changes Requested
                  </h2>
                  <p className="text-amber-700">
                    Our attorney has reviewed your trust and has some suggested
                    changes. Please review the notes below and update your
                    questionnaire answers if needed.
                  </p>
                  {reviewInfo.reviewNotes && (
                    <div className="mt-4 p-4 bg-white rounded-lg border border-amber-200">
                      <p className="text-sm font-medium text-amber-800 mb-1">
                        Attorney Notes:
                      </p>
                      <p className="text-sm text-amber-700">
                        {reviewInfo.reviewNotes}
                      </p>
                    </div>
                  )}
                </>
              )}

              {isPending && (
                <>
                  <h2 className="text-2xl font-bold text-blue-800">
                    Under Review
                  </h2>
                  <p className="text-blue-700">
                    Your trust is being reviewed by our attorney. This typically
                    takes less than 24 hours. We will notify you by email when
                    the review is complete.
                  </p>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Progress indicator */}
      {isPending && (
        <Card>
          <CardContent className="p-6">
            <h3 className="font-semibold mb-4">Review Progress</h3>
            <div className="space-y-4">
              {[
                {
                  label: "Document generated",
                  done: true,
                  icon: FileText,
                },
                {
                  label: "Submitted for attorney review",
                  done: true,
                  icon: Shield,
                },
                {
                  label: "Attorney reviewing document",
                  done: false,
                  active: true,
                  icon: Clock,
                },
                {
                  label: "Review complete",
                  done: false,
                  icon: CheckCircle2,
                },
              ].map((step, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div
                    className={`rounded-full p-1.5 ${
                      step.done
                        ? "bg-green-100 text-green-600"
                        : step.active
                        ? "bg-blue-100 text-blue-600"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <step.icon className="h-4 w-4" />
                  </div>
                  <span
                    className={`text-sm ${
                      step.done
                        ? "text-green-700 line-through"
                        : step.active
                        ? "text-blue-700 font-medium"
                        : "text-muted-foreground"
                    }`}
                  >
                    {step.label}
                  </span>
                  {step.active && (
                    <Loader2 className="h-3 w-3 animate-spin text-blue-500 ml-1" />
                  )}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-4">
              This page auto-refreshes every 30 seconds.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex justify-between">
        <Button
          variant="outline"
          onClick={() => router.push("/onboarding/document-preview")}
        >
          Back to Document
        </Button>

        {isApproved && (
          <Button
            size="lg"
            onClick={() => router.push("/onboarding/signing")}
          >
            Continue to Signing
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        )}

        {isChangesRequested && (
          <Button
            variant="outline"
            onClick={() => router.push("/onboarding/questionnaire")}
          >
            Update Questionnaire
          </Button>
        )}
      </div>
    </div>
  );
}
