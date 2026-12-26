export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      campaign_engagements: {
        Row: {
          action_kind: string;
          campaign_id: string;
          created_at: string;
          feedback_text: string | null;
          id: string;
          participant_id: string;
          resolved_at: string | null;
          resolved_by: string | null;
          settle_after: string;
          status: string;
          transfer_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action_kind: string;
          campaign_id: string;
          created_at?: string;
          feedback_text?: string | null;
          id?: string;
          participant_id: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          settle_after?: string;
          status?: string;
          transfer_id?: string | null;
        };
        Update: {
          action_kind?: string;
          campaign_id?: string;
          created_at?: string;
          feedback_text?: string | null;
          id?: string;
          participant_id?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          settle_after?: string;
          status?: string;
          transfer_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "campaign_engagements_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
        ];
      };
      campaigns: {
        Row: {
          canonical_url: string;
          created_at: string;
          escrow_balance: number;
          id: string;
          language: string;
          niche: string;
          order_quantity: number;
          owner_id: string;
          platform: string;
          preview_url: string | null;
          provider_media_id: string | null;
          requested_services: string[];
          state: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          canonical_url: string;
          created_at?: string;
          escrow_balance?: number;
          id?: string;
          language: string;
          niche: string;
          order_quantity?: number;
          owner_id?: string;
          platform: string;
          preview_url?: string | null;
          provider_media_id?: string | null;
          requested_services?: string[];
          state?: string;
          title: string;
        };
        Update: {
          canonical_url?: string;
          created_at?: string;
          escrow_balance?: number;
          id?: string;
          language?: string;
          niche?: string;
          order_quantity?: number;
          owner_id?: string;
          platform?: string;
          preview_url?: string | null;
          provider_media_id?: string | null;
          requested_services?: string[];
          state?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "campaigns_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      creator_profiles: {
        Row: {
          display_name: string;
          is_public: boolean;
          language: string;
          niche: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          display_name: string;
          is_public?: boolean;
          language: string;
          niche: string;
          user_id?: string;
        };
        Update: {
          display_name?: string;
          is_public?: boolean;
          language?: string;
          niche?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "creator_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_logs: {
        Row: {
          actor_id: string;
          campaign_id: string;
          created_at: string;
          id: string;
          outcome: string;
          reason: string;
          report_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          campaign_id: string;
          created_at?: string;
          id?: string;
          outcome: string;
          reason: string;
          report_id: string;
        };
        Update: {
          actor_id?: string;
          campaign_id?: string;
          created_at?: string;
          id?: string;
          outcome?: string;
          reason?: string;
          report_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moderation_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "moderation_logs_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "moderation_logs_report_id_fkey";
            columns: ["report_id"];
            isOneToOne: true;
            referencedRelation: "reports";
            referencedColumns: ["id"];
          },
        ];
      };
      oauth_states: {
        Row: {
          consumed_at: string | null;
          created_at: string;
          expires_at: string;
          provider: string;
          state_hash: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          consumed_at?: string | null;
          created_at?: string;
          expires_at: string;
          provider: string;
          state_hash: string;
          user_id: string;
        };
        Update: {
          consumed_at?: string | null;
          created_at?: string;
          expires_at?: string;
          provider?: string;
          state_hash?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "oauth_states_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      social_connection_tokens: {
        Row: {
          access_token: string;
          provider: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_token: string;
          provider: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          access_token?: string;
          provider?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_connection_tokens_user_id_provider_fkey";
            columns: ["user_id", "provider"];
            isOneToOne: true;
            referencedRelation: "social_connections";
            referencedColumns: ["user_id", "provider"];
          },
        ];
      };
      social_connections: {
        Row: {
          account_type: string | null;
          connected_at: string;
          id: string;
          provider: string;
          provider_user_id: string;
          provider_username: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_type?: string | null;
          connected_at?: string;
          id?: string;
          provider: string;
          provider_user_id: string;
          provider_username?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          account_type?: string | null;
          connected_at?: string;
          id?: string;
          provider?: string;
          provider_user_id?: string;
          provider_username?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_connections_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          assigned_to: string | null;
          campaign_id: string;
          created_at: string;
          details: string;
          id: string;
          reason: string;
          reporter_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_to?: string | null;
          campaign_id: string;
          created_at?: string;
          details?: string;
          id?: string;
          reason: string;
          reporter_id?: string;
          status?: string;
        };
        Update: {
          assigned_to?: string | null;
          campaign_id?: string;
          created_at?: string;
          details?: string;
          id?: string;
          reason?: string;
          reporter_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_roles: {
        Row: {
          role: Database["public"]["Enums"]["staff_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          role: Database["public"]["Enums"]["staff_role"];
          user_id: string;
        };
        Update: {
          role?: Database["public"]["Enums"]["staff_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      users: {
        Row: {
          created_at: string;
          id: string;
          state: Database["public"]["Enums"]["account_state"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          state?: Database["public"]["Enums"]["account_state"];
        };
        Update: {
          created_at?: string;
          id?: string;
          state?: Database["public"]["Enums"]["account_state"];
        };
        Relationships: [];
      };
      wallet_postings: {
        Row: {
          account_id: string | null;
          amount: number;
          transaction_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          amount: number;
          transaction_id: string;
        };
        Update: {
          account_id?: string | null;
          amount?: number;
          transaction_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wallet_postings_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "wallet_postings_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "wallet_transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      wallet_transactions: {
        Row: {
          business_key: string;
          created_at: string;
          id: string;
          kind: string;
          member_id: string;
          source_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          business_key: string;
          created_at?: string;
          id?: string;
          kind: string;
          member_id: string;
          source_id?: string | null;
        };
        Update: {
          business_key?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          member_id?: string;
          source_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "wallet_transactions_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["user_id"];
          },
        ];
      };
      wallets: {
        Row: {
          available: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          available?: number;
          user_id: string;
        };
        Update: {
          available?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      assign_listing_report: {
        Args: { assignee: string; report: string };
        Returns: undefined;
      };
      list_report_moderators: {
        Args: Record<PropertyKey, never>;
        Returns: {
          display_name: string;
          id: string;
        }[];
      };
      record_campaign_engagement: {
        Args: { p_action_kind: string; p_campaign_id: string; p_feedback_text?: string };
        Returns: Json;
      };
      review_campaign_engagement: {
        Args: { p_decision: string; p_engagement_id: string };
        Returns: Json;
      };
      settle_due_engagements: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      settle_verified_like: {
        Args: { p_campaign_id: string; p_participant_id: string };
        Returns: Json;
      };
      settle_verified_subscribe: {
        Args: { p_campaign_id: string; p_participant_id: string };
        Returns: Json;
      };
      top_up_campaign_escrow: {
        Args: { p_campaign_id: string };
        Returns: Json;
      };
      resolve_listing_report: {
        Args: { decision: string; note: string; report: string };
        Returns: undefined;
      };
    };
    Enums: {
      account_state: "active" | "suspended";
      staff_role: "moderator" | "admin" | "super_admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      account_state: ["active", "suspended"],
      staff_role: ["moderator", "admin", "super_admin"],
    },
  },
} as const;
