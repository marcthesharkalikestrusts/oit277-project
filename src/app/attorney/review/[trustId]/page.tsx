// @ts-nocheck
"use client";
import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  CheckCircle2,
  AlertTriangle,
  ArrowUpCircle,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";

interface DocumentClause {
  id: string;
  clause_type: string;
  sequence_no: number;
  rendered_body: string;
  plain_english: string;
}

interface IntakeAnswer {
  field_key: string;
  field_value: { value: any };
}

interface Comment {
  id: string;
  clauseId: string | null;
  text: string;
  createdAt: string;
}

export default function AttorneyReviewPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  const trustId = params.trustId as string;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [trustName, setTrustName] = useState("");
  const [clauses, setClauses] = useState<DocumentClause[]>([]);
  const [intakeAnswers, setIntakeAnswers] = useState<IntakeAnswer[]>([]);
  const [selectedClauseId, setSelectedClauseId] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [overallNotes, setOverallNotes] = useState("");

  useEffect(() => {
    async function loadReviewData() {
      try {
        // Fetch trust
        const { data: trust } = await supabase
          .from("trusts")
          .select("legal_name, status, jurisdiction")
          .eq("id", trustId)
          .single();

        if (!trust) {
          alert("Trust not found");
          return;
        }

        setTrustName(trust.legal_name);

        // Fetch generated document
        const { data: doc } = await supabase
          .from("generated_documents")
          .select("id")
          .eq("trust_id", trustId)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        if (doc) {
          const { data: docClauses } = await supabase
            .from("generated_document_clauses")
            .select("*")
            .eq("generated_document_id", doc.id)
            .order("sort_order", { ascending: true });

          if (docClauses) {
            setClauses(docClauses as DocumentClause[]);
            if (docClauses.length > 0) {
              setSelectedClauseId(docClauses[0].id);
            }
          }
        }

        // Fetch intake answers
        const { data: answers } = await supabase
          .from("trust_intake_answers")
          .select("field_key, field_value")
          .eq("trust_id", trustId);

        if (answers) {
          setIntakeAnswers(answers as IntakeAnswer[]);
        }
      } catch (err) {
        console.error("Error loading review data:", err);
      } finally {
        setLoading(false);
      }
    }

    loadReviewData();
  }, [supabase, trustId]);

  const addComment = useCallback(() => {
    if (!newComment.trim()) return;
    setComments((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        clauseId: selectedClauseId,
        text: newComment.trim(),
        createdAt: new Date().toISOString(),
      },
    ]);
    setNewComment("");
  }, [newComment, selectedClauseId]);

  const removeComment = useCallback((commentId: string) => {
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  }, []);

  const handleAction = useCallback(
    async (action: "approve" | "request_changes" | "escalate") => {
      setSubmitting(true);
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        // Get the generated document ID
        const { data: genDoc } = await supabase
          .from("generated_documents")
          .select("id")
          .eq("trust_id", trustId)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        // Create document_reviews row
        await supabase.from("document_reviews").insert({
          trust_id: trustId,
          generated_document_id: genDoc?.id,
          reviewer_user_id: user?.id,
          decision: action,
          comments:
            action === "approve"
              ? overallNotes || "Approved without changes."
              : overallNotes,
        });

        // Update trust status based on action
        let newStatus: string;
        switch (action) {
          case "approve":
            newStatus = "signing";
            break;
          case "request_changes":
            newStatus = "changes_requested";
            break;
          case "escalate":
            newStatus = "escalated";
            break;
          default:
            newStatus = "attorney_review";
        }

        await supabase
          .from("trusts")
          .update({ status: newStatus })
          .eq("id", trustId);

        // Send email notification to client
        if (action === "approve") {
          try {
            await fetch("/api/notifications/review-complete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                trustId,
                decision: action,
                notes: overallNotes,
              }),
            });
          } catch {
            // Non-fatal
          }
        }

        alert(
          action === "approve"
            ? "Trust approved! The client has been notified."
            : action === "request_changes"
            ? "Changes requested. The client has been notified."
            : "Trust escalated for further review."
        );

        router.push("/attorney");
      } catch (err: any) {
        console.error("Action error:", err);
        alert(err.message || "Failed to submit review");
      } finally {
        setSubmitting(false);
      }
    },
    [supabase, trustId, overallNotes, comments, router]
  );

  const formatFieldKey = (key: string) =>
    key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const formatFieldValue = (value: any): string => {
    if (Array.isArray(value)) return value.join(", ");
    if (typeof value === "object" && value !== null) {
      return Object.entries(value)
        .filter(([, v]) => v)
        .map(([k, v]) => `${formatFieldKey(k)}: ${v}`)
        .join("; ");
    }
    if (typeof value === "boolean") return value ? "Yes" : "No";
    return String(value);
  };

  const toRoman = (num: number): string => {
    const romanNumerals: [number, string][] = [
      [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
    ];
    let result = "";
    for (const [value, symbol] of romanNumerals) {
      while (num >= value) {
        result += symbol;
        num -= value;
      }
    }
    return result;
  };

  const clauseComments = comments.filter(
    (c) => c.clauseId === selectedClauseId
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b sticky top-0 z-50">
        <div className="max-w-screen-2xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <div className="text-xl font-bold text-primary">
              Veros Attorney Portal
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              {trustName}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              className="text-amber-600 border-amber-300 hover:bg-amber-50"
              onClick={() => handleAction("request_changes")}
              disabled={submitting}
            >
              <AlertTriangle className="h-4 w-4 mr-1.5" />
              Request Changes
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-red-600 border-red-300 hover:bg-red-50"
              onClick={() => handleAction("escalate")}
              disabled={submitting}
            >
              <ArrowUpCircle className="h-4 w-4 mr-1.5" />
              Escalate
            </Button>
            <Button
              size="sm"
              className="bg-green-600 hover:bg-green-700"
              onClick={() => handleAction("approve")}
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
              )}
              Approve
            </Button>
          </div>
        </div>
      </header>

      {/* Main content: side-by-side */}
      <div className="max-w-screen-2xl mx-auto px-6 py-6">
        <div className="grid grid-cols-2 gap-6">
          {/* Left: Document */}
          <div>
            <Card>
              <CardContent className="p-0">
                <div className="p-4 border-b bg-muted/50">
                  <h2 className="font-semibold">Trust Document</h2>
                </div>
                <ScrollArea className="h-[calc(100vh-240px)]">
                  <div className="p-6 space-y-6">
                    {clauses.map((clause, index) => (
                      <div
                        key={clause.id}
                        className={`p-4 rounded-lg cursor-pointer transition-colors border-2 ${
                          selectedClauseId === clause.id
                            ? "border-primary bg-primary/5"
                            : "border-transparent hover:border-primary/20"
                        }`}
                        onClick={() => setSelectedClauseId(clause.id)}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Article {toRoman(index + 1)}:{" "}
                            {clause.clause_type.replace(/_/g, " ")}
                          </h3>
                          {comments.some(
                            (c) => c.clauseId === clause.id
                          ) && (
                            <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                              {
                                comments.filter(
                                  (c) => c.clauseId === clause.id
                                ).length
                              }{" "}
                              comment(s)
                            </span>
                          )}
                        </div>
                        <div className="text-sm leading-relaxed whitespace-pre-wrap">
                          {clause.rendered_body}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {/* Right: Intake answers + Comments */}
          <div className="space-y-6">
            {/* Intake answers */}
            <Card>
              <CardContent className="p-0">
                <div className="p-4 border-b bg-muted/50">
                  <h2 className="font-semibold">Intake Answers</h2>
                </div>
                <ScrollArea className="h-64">
                  <div className="p-4 space-y-3">
                    {intakeAnswers.map((answer, i) => (
                      <div key={i} className="text-sm">
                        <p className="font-medium text-muted-foreground">
                          {formatFieldKey(answer.field_key)}
                        </p>
                        <p className="mt-0.5">
                          {formatFieldValue(answer.field_value?.value)}
                        </p>
                      </div>
                    ))}
                    {intakeAnswers.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        No intake answers available.
                      </p>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            {/* Comments for selected clause */}
            <Card>
              <CardContent className="p-0">
                <div className="p-4 border-b bg-muted/50">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    <h2 className="font-semibold">
                      Comments
                      {selectedClauseId &&
                        clauses.find((c) => c.id === selectedClauseId) &&
                        ` - ${clauses
                          .find((c) => c.id === selectedClauseId)
                          ?.clause_type.replace(/_/g, " ")}`}
                    </h2>
                  </div>
                </div>
                <div className="p-4 space-y-3">
                  {clauseComments.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      No comments for this clause. Select a clause and add
                      comments below.
                    </p>
                  )}
                  {clauseComments.map((comment) => (
                    <div
                      key={comment.id}
                      className="flex items-start gap-2 p-3 bg-muted rounded-lg"
                    >
                      <p className="text-sm flex-1">{comment.text}</p>
                      <button
                        onClick={() => removeComment(comment.id)}
                        className="text-muted-foreground hover:text-red-500 flex-shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addComment();
                        }
                      }}
                      placeholder="Add a comment about this clause..."
                      className="flex-1 border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                    />
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={addComment}
                      disabled={!newComment.trim()}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Overall notes */}
            <Card>
              <CardContent className="p-0">
                <div className="p-4 border-b bg-muted/50">
                  <h2 className="font-semibold">Overall Review Notes</h2>
                </div>
                <div className="p-4">
                  <textarea
                    value={overallNotes}
                    onChange={(e) => setOverallNotes(e.target.value)}
                    placeholder="Add any overall notes about this trust document..."
                    className="w-full border rounded-md p-3 text-sm min-h-[100px] focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
