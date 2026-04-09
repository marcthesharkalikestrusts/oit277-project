export type TrustStatus =
  | "onboarding"
  | "kyc_pending"
  | "questionnaire"
  | "doc_generation"
  | "attorney_review"
  | "signing"
  | "paywall"
  | "asset_connection"
  | "active"
  | "suspended"
  | "closed";

export type PartyType =
  | "grantor"
  | "co_grantor"
  | "trustee"
  | "successor_trustee"
  | "beneficiary"
  | "guardian";

export type AssetType =
  | "cash"
  | "securities"
  | "real_estate"
  | "equity"
  | "life_insurance";

export type OwnershipStatus =
  | "pending_transfer"
  | "titled_in_trust"
  | "sold"
  | "distributed";

export type DocType =
  | "revocable_trust"
  | "certificate_of_trust"
  | "pour_over_will"
  | "power_of_attorney"
  | "healthcare_directive"
  | "grant_deed"
  | "pcor"
  | "financial_statement"
  | "id_document"
  | "letter_of_wishes";

export type DocumentStatus =
  | "draft"
  | "under_review"
  | "approved"
  | "executed"
  | "superseded";

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          date_of_birth: string | null;
          ssn_token: string | null;
          is_internal_staff: boolean;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["users"]["Row"], "created_at">;
        Update: Partial<Database["public"]["Tables"]["users"]["Insert"]>;
      };
      kyc_records: {
        Row: {
          id: string;
          user_id: string;
          provider: string;
          legal_name: string | null;
          date_of_birth: string | null;
          id_number: string | null;
          expiry_date: string | null;
          issuing_country: string | null;
          id_front_path: string | null;
          id_back_path: string | null;
          status: string;
          raw_extraction: Record<string, any> | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["kyc_records"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["kyc_records"]["Insert"]>;
      };
      trusts: {
        Row: {
          id: string;
          legal_name: string | null;
          status: TrustStatus;
          trust_type: string;
          tax_status: string;
          jurisdiction: string | null;
          situs_state: string | null;
          ein: string | null;
          opened_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["trusts"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["trusts"]["Insert"]>;
      };
      trust_parties: {
        Row: {
          id: string;
          trust_id: string;
          user_id: string | null;
          party_name: string;
          party_type: PartyType;
          beneficiary_type: string | null;
          share_percent: number | null;
          age_of_distribution: number | null;
          distribution_standard: string | null;
          is_minor: boolean;
          sequence_no: number | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["trust_parties"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["trust_parties"]["Insert"]>;
      };
      trust_profiles: {
        Row: {
          id: string;
          trust_id: string;
          primary_purpose: string[];
          has_co_trustees: boolean;
          has_real_estate: boolean;
          has_equity: boolean;
          income_matching: boolean;
          education_trigger: boolean;
          special_instructions: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["trust_profiles"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["trust_profiles"]["Insert"]>;
      };
      trust_intake_forms: {
        Row: {
          id: string;
          trust_id: string;
          status: string;
          locked_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["trust_intake_forms"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["trust_intake_forms"]["Insert"]>;
      };
      trust_intake_answers: {
        Row: {
          id: string;
          form_id: string;
          trust_id: string;
          field_key: string;
          field_value: Record<string, any>;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["trust_intake_answers"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["trust_intake_answers"]["Insert"]>;
      };
      assets: {
        Row: {
          id: string;
          trust_id: string;
          asset_type: AssetType;
          title: string;
          estimated_value: number | null;
          estimated_valued_at: string | null;
          cost_basis: number | null;
          ownership_status: OwnershipStatus;
          custodian_account_ref: string | null;
          notes: string | null;
          acquired_at: string | null;
          disposed_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["assets"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["assets"]["Insert"]>;
      };
      asset_valuations: {
        Row: {
          id: string;
          asset_id: string;
          value: number;
          source: string;
          valued_at: string;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["asset_valuations"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["asset_valuations"]["Insert"]>;
      };
      distribution_schedules: {
        Row: {
          id: string;
          trust_id: string;
          beneficiary_party_id: string;
          schedule_type: string;
          trigger_event: string | null;
          trigger_age: number | null;
          percent_of_corpus: number | null;
          distribution_standard: string;
          is_active: boolean;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["distribution_schedules"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["distribution_schedules"]["Insert"]>;
      };
      documents: {
        Row: {
          id: string;
          trust_id: string;
          doc_type: DocType;
          title: string;
          storage_path: string | null;
          sensitivity_level: string;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["documents"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["documents"]["Insert"]>;
      };
      generated_documents: {
        Row: {
          id: string;
          trust_id: string;
          document_id: string | null;
          doc_type: DocType;
          version_number: number;
          status: DocumentStatus;
          rendered_content: string | null;
          storage_path: string | null;
          generation_input_snapshot: Record<string, any> | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["generated_documents"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["generated_documents"]["Insert"]>;
      };
      generated_document_clauses: {
        Row: {
          id: string;
          generated_document_id: string;
          clause_key: string;
          clause_type: string;
          rendered_body: string;
          plain_english: string | null;
          sort_order: number;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["generated_document_clauses"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["generated_document_clauses"]["Insert"]>;
      };
      document_reviews: {
        Row: {
          id: string;
          trust_id: string;
          generated_document_id: string;
          reviewer_user_id: string;
          decision: string;
          comments: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["document_reviews"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["document_reviews"]["Insert"]>;
      };
      document_signing_packets: {
        Row: {
          id: string;
          trust_id: string;
          provider_name: string;
          provider_packet_ref: string | null;
          status: string;
          completed_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["document_signing_packets"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["document_signing_packets"]["Insert"]>;
      };
      document_signers: {
        Row: {
          id: string;
          packet_id: string;
          user_id: string;
          signer_role: string;
          signature_status: string;
          signed_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["document_signers"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["document_signers"]["Insert"]>;
      };
      trust_billing_profiles: {
        Row: {
          id: string;
          trust_id: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          plan_tier: string | null;
          accounting_active: boolean;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["trust_billing_profiles"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["trust_billing_profiles"]["Insert"]>;
      };
      distribution_requests: {
        Row: {
          id: string;
          trust_id: string;
          asset_id: string;
          beneficiary_party_id: string;
          amount: number;
          purpose: string | null;
          current_stage: string;
          final_status: string;
          approved_at: string | null;
          paid_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["distribution_requests"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["distribution_requests"]["Insert"]>;
      };
      assistant_sessions: {
        Row: {
          id: string;
          trust_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["assistant_sessions"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["assistant_sessions"]["Insert"]>;
      };
      assistant_messages: {
        Row: {
          id: string;
          session_id: string;
          role: string;
          content: string;
          retrieved_chunk_ids: string[] | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["assistant_messages"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["assistant_messages"]["Insert"]>;
      };
      template_clauses: {
        Row: {
          id: string;
          doc_type: string;
          clause_key: string;
          clause_type: string;
          title: string;
          body_template: string;
          condition_expression: string;
          jurisdiction: string;
          jurisdiction_overrides: Record<string, any> | null;
          sort_order: number;
          status: string;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["template_clauses"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["template_clauses"]["Insert"]>;
      };
      ledger_accounts: {
        Row: {
          id: string;
          trust_id: string;
          name: string;
          account_type: string;
          normal_side: string;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["ledger_accounts"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["ledger_accounts"]["Insert"]>;
      };
      ledger_transactions: {
        Row: {
          id: string;
          trust_id: string;
          description: string;
          transaction_date: string;
          entries: Record<string, any>[];
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["ledger_transactions"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["ledger_transactions"]["Insert"]>;
      };
      workflow_tasks: {
        Row: {
          id: string;
          trust_id: string;
          task_type: string;
          title: string;
          description: string | null;
          status: string;
          assigned_to: string | null;
          due_at: string | null;
          completed_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["workflow_tasks"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["workflow_tasks"]["Insert"]>;
      };
      partner_connections: {
        Row: {
          id: string;
          user_id: string;
          provider: string;
          access_token_encrypted: string | null;
          refresh_token_encrypted: string | null;
          expires_at: string | null;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["partner_connections"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["partner_connections"]["Insert"]>;
      };
    };
    Views: {};
    Functions: {};
    Enums: {};
  };
}
