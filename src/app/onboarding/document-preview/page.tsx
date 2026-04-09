// @ts-nocheck
"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  ArrowRight,
  Loader2,
  MessageSquare,
  Send,
  X,
  FileText,
  Lightbulb,
} from "lucide-react";

interface DocumentClause {
  id: string;
  clause_type: string;
  sequence_no: number;
  rendered_body: string;
  plain_english: string;
  template_clause_id: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export default function DocumentPreviewPage() {
  const router = useRouter();
  const supabase = createClient();
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [trustId, setTrustId] = useState<string | null>(null);
  const [trustName, setTrustName] = useState("");
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [clauses, setClauses] = useState<DocumentClause[]>([]);
  const [selectedClauseId, setSelectedClauseId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [sessionId] = useState(() => crypto.randomUUID());

  const selectedClause = clauses.find((c) => c.id === selectedClauseId);

  // Load trust and document data
  useEffect(() => {
    async function loadDocument() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          router.push("/login");
          return;
        }

        // Find the user's most recent trust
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

        const currentTrustId = parties[0].trust_id;
        setTrustId(currentTrustId);

        // Fetch trust info
        const { data: trust } = await supabase
          .from("trusts")
          .select("legal_name")
          .eq("id", currentTrustId)
          .single();

        setTrustName(trust?.legal_name || "Your Trust");

        // Fetch generated document
        const { data: doc } = await supabase
          .from("generated_documents")
          .select("id")
          .eq("trust_id", currentTrustId)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        if (!doc) {
          // Document still generating, poll
          return;
        }

        setDocumentId(doc.id);

        // Fetch clauses
        const { data: docClauses } = await supabase
          .from("generated_document_clauses")
          .select("*")
          .eq("generated_document_id", doc.id)
          .order("sort_order", { ascending: true });

        if (docClauses?.length) {
          setClauses(docClauses as DocumentClause[]);
          setSelectedClauseId(docClauses[0].id);
        }
      } catch (err) {
        console.error("Error loading document:", err);
      } finally {
        setLoading(false);
      }
    }

    loadDocument();
  }, [supabase, router]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  // Handle text selection for "Ask a question" feature
  useEffect(() => {
    function handleSelection() {
      const selection = window.getSelection();
      if (selection && selection.toString().trim().length > 5) {
        setSelectedText(selection.toString().trim());
      }
    }
    document.addEventListener("mouseup", handleSelection);
    return () => document.removeEventListener("mouseup", handleSelection);
  }, []);

  const handleAskAboutSelection = useCallback(() => {
    if (!selectedText) return;
    setChatOpen(true);
    setChatInput(`Can you explain this part of the trust document: "${selectedText}"`);
    setSelectedText("");
  }, [selectedText]);

  const sendChatMessage = useCallback(async () => {
    if (!chatInput.trim() || !trustId || chatLoading) return;

    const userMessage = chatInput.trim();
    setChatInput("");
    setChatMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setChatLoading(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trustId,
          sessionId,
          message: userMessage,
          context: selectedClause
            ? `Currently viewing clause: ${selectedClause.clause_type}\n\n${selectedClause.rendered_body}`
            : undefined,
        }),
      });

      if (!response.ok) throw new Error("Chat request failed");

      // Handle streaming response
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let assistantMessage = "";

      setChatMessages((prev) => [...prev, { role: "assistant", content: "" }]);

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          assistantMessage += chunk;

          setChatMessages((prev) => {
            const updated = [...prev];
            updated[updated.length - 1] = {
              role: "assistant",
              content: assistantMessage,
            };
            return updated;
          });
        }
      }
    } catch (err) {
      console.error("Chat error:", err);
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "I'm sorry, I had trouble processing that. Please try again.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }, [chatInput, trustId, sessionId, selectedClause, chatLoading]);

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

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-muted-foreground">Loading your trust document...</p>
        </div>
      </div>
    );
  }

  if (!clauses.length) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-muted-foreground">
            Your trust document is being generated. This may take a minute...
          </p>
          <Button
            variant="outline"
            onClick={() => window.location.reload()}
            className="mt-4"
          >
            Refresh
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto -mx-6">
      {/* Header */}
      <div className="px-6 mb-6">
        <h1 className="text-2xl font-bold">{trustName}</h1>
        <p className="text-muted-foreground mt-1">
          Review your trust document below. Click on any section to see a
          plain-English explanation. Highlight text to ask questions.
        </p>
      </div>

      {/* Two-panel layout */}
      <div className="flex gap-6 px-6 relative">
        {/* Left panel: Document */}
        <div className="flex-1 min-w-0">
          <Card>
            <CardContent className="p-0">
              <ScrollArea className="h-[70vh]">
                <div className="p-8 space-y-8">
                  {/* Document title */}
                  <div className="text-center border-b pb-6">
                    <h2 className="text-xl font-bold uppercase tracking-wide">
                      Revocable Living Trust Agreement
                    </h2>
                    <p className="text-lg mt-2">{trustName}</p>
                  </div>

                  {/* Clauses */}
                  {clauses.map((clause, index) => (
                    <div
                      key={clause.id}
                      id={`clause-${clause.id}`}
                      className={`p-4 rounded-lg cursor-pointer transition-colors border-2 ${
                        selectedClauseId === clause.id
                          ? "border-primary bg-primary/5"
                          : "border-transparent hover:border-primary/20 hover:bg-muted/50"
                      }`}
                      onClick={() => setSelectedClauseId(clause.id)}
                    >
                      <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">
                        Article {toRoman(index + 1)}:{" "}
                        {clause.clause_type.replace(/_/g, " ")}
                      </h3>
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

        {/* Right sidebar: AI Explanation */}
        <div className="w-80 flex-shrink-0">
          <div className="sticky top-24 space-y-4">
            {/* Explanation card */}
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Lightbulb className="h-5 w-5 text-amber-500" />
                  <h3 className="font-semibold text-sm">Plain English</h3>
                </div>
                {selectedClause ? (
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {selectedClause.plain_english ||
                      "Explanation is being generated..."}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Click on a section of the document to see its explanation.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Ask about selected text */}
            {selectedText && (
              <Card className="border-primary">
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground mb-2">
                    Selected text:
                  </p>
                  <p className="text-sm italic mb-3 line-clamp-3">
                    &ldquo;{selectedText}&rdquo;
                  </p>
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={handleAskAboutSelection}
                  >
                    <MessageSquare className="h-4 w-4 mr-2" />
                    Ask about this
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Open chat button */}
            {!chatOpen && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => setChatOpen(true)}
              >
                <MessageSquare className="h-4 w-4 mr-2" />
                Ask a question
              </Button>
            )}

            {/* Table of contents */}
            <Card>
              <CardContent className="p-4">
                <h3 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground mb-3">
                  Sections
                </h3>
                <div className="space-y-1">
                  {clauses.map((clause, i) => (
                    <button
                      key={clause.id}
                      onClick={() => {
                        setSelectedClauseId(clause.id);
                        document
                          .getElementById(`clause-${clause.id}`)
                          ?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className={`w-full text-left text-xs py-1.5 px-2 rounded transition-colors ${
                        selectedClauseId === clause.id
                          ? "bg-primary/10 text-primary font-medium"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      {toRoman(i + 1)}.{" "}
                      {clause.clause_type.replace(/_/g, " ")}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Chat drawer */}
      {chatOpen && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg z-50">
          <div className="max-w-4xl mx-auto">
            {/* Chat header */}
            <div className="flex items-center justify-between p-4 border-b">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-primary" />
                <h3 className="font-semibold">Ask about your trust</h3>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setChatOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Chat messages */}
            <ScrollArea className="h-48 p-4">
              <div className="space-y-3">
                {chatMessages.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-6">
                    Ask any question about your trust document. For example:
                    &ldquo;What happens if my successor trustee can&apos;t serve?&rdquo;
                  </p>
                )}
                {chatMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex ${
                      msg.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[80%] rounded-lg px-4 py-2 text-sm ${
                        msg.role === "user"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted"
                      }`}
                    >
                      {msg.content || (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            </ScrollArea>

            {/* Chat input */}
            <div className="p-4 border-t">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendChatMessage();
                    }
                  }}
                  placeholder="Ask a question about your trust document..."
                  className="flex-1 border rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                  disabled={chatLoading}
                />
                <Button
                  size="icon"
                  onClick={sendChatMessage}
                  disabled={!chatInput.trim() || chatLoading}
                >
                  {chatLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Continue button */}
      <div className="px-6 mt-6 flex justify-end">
        <Button
          onClick={() => router.push("/onboarding/review")}
          size="lg"
        >
          Continue to Review
          <ArrowRight className="h-4 w-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}
