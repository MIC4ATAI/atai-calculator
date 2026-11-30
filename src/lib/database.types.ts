
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "access_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": number,"new_role": string | null,"old_role": string | null,"org_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"new_role"?: string | null,"old_role"?: string | null,"org_id": string,"user_id": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"new_role"?: string | null,"old_role"?: string | null,"org_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"calc_events": {
                  Row: {
                    "actor": string,"actor_id": string | null,"created_at": string,"field": string,"id": number,"new_value": Json | null,"old_value": Json | null,"org_id": string,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor": string,"actor_id"?: string | null,"created_at"?: string,"field": string,"id"?: never,"new_value"?: Json | null,"old_value"?: Json | null,"org_id": string,"session_id": string
                  }
                  Update: {
                    "actor"?: string,"actor_id"?: string | null,"created_at"?: string,"field"?: string,"id"?: never,"new_value"?: Json | null,"old_value"?: Json | null,"org_id"?: string,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calc_events_session_id_org_id_fkey"
      columns: ["session_id","org_id"]
isOneToOne: false
      referencedRelation: "calc_sessions"
      referencedColumns: ["id","org_id"]
    }
                  ]
                },"calc_sessions": {
                  Row: {
                    "company_id": string | null,"consultant_id": string,"created_at": string,"id": string,"inputs": NonNullable<Json>,"mix_kh": number | null,"org_id": string,"params": NonNullable<Json>,"reply": string,"revealed": boolean,"status": string,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id"?: string | null,"consultant_id": string,"created_at"?: string,"id"?: string,"inputs"?: NonNullable<Json>,"mix_kh"?: number | null,"org_id": string,"params"?: NonNullable<Json>,"reply"?: string,"revealed"?: boolean,"status"?: string,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string | null,"consultant_id"?: string,"created_at"?: string,"id"?: string,"inputs"?: NonNullable<Json>,"mix_kh"?: number | null,"org_id"?: string,"params"?: NonNullable<Json>,"reply"?: string,"revealed"?: boolean,"status"?: string,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calc_sessions_company_fkey"
      columns: ["company_id","org_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "calc_sessions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"calc_snapshots": {
                  Row: {
                    "calc_version": string,"created_at": string,"id": string,"inputs": NonNullable<Json>,"mix": NonNullable<Json>,"org_id": string,"params": NonNullable<Json>,"result": NonNullable<Json>,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calc_version": string,"created_at"?: string,"id"?: string,"inputs": NonNullable<Json>,"mix": NonNullable<Json>,"org_id": string,"params": NonNullable<Json>,"result": NonNullable<Json>,"session_id": string
                  }
                  Update: {
                    "calc_version"?: string,"created_at"?: string,"id"?: string,"inputs"?: NonNullable<Json>,"mix"?: NonNullable<Json>,"org_id"?: string,"params"?: NonNullable<Json>,"result"?: NonNullable<Json>,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calc_snapshots_session_id_org_id_fkey"
      columns: ["session_id","org_id"]
isOneToOne: false
      referencedRelation: "calc_sessions"
      referencedColumns: ["id","org_id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "building_no": string | null,"city": string | null,"created_at": string,"fetched_at": string,"gus_raw": Json | null,"gus_status": string,"gus_type": string | null,"id": string,"name": string | null,"nip": string,"org_id": string,"postal_code": string | null,"regon": string | null,"street": string | null,"unit_no": string | null,"voivodeship": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "building_no"?: string | null,"city"?: string | null,"created_at"?: string,"fetched_at"?: string,"gus_raw"?: Json | null,"gus_status"?: string,"gus_type"?: string | null,"id"?: string,"name"?: string | null,"nip": string,"org_id": string,"postal_code"?: string | null,"regon"?: string | null,"street"?: string | null,"unit_no"?: string | null,"voivodeship"?: string | null
                  }
                  Update: {
                    "building_no"?: string | null,"city"?: string | null,"created_at"?: string,"fetched_at"?: string,"gus_raw"?: Json | null,"gus_status"?: string,"gus_type"?: string | null,"id"?: string,"name"?: string | null,"nip"?: string,"org_id"?: string,"postal_code"?: string | null,"regon"?: string | null,"street"?: string | null,"unit_no"?: string | null,"voivodeship"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "companies_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_deliveries": {
                  Row: {
                    "created_at": string,"error": string | null,"id": number,"lead_id": string,"org_id": string,"provider": string,"provider_message_id": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error"?: string | null,"id"?: never,"lead_id": string,"org_id": string,"provider": string,"provider_message_id"?: string | null,"status": string
                  }
                  Update: {
                    "created_at"?: string,"error"?: string | null,"id"?: never,"lead_id"?: string,"org_id"?: string,"provider"?: string,"provider_message_id"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_deliveries_lead_id_org_id_fkey"
      columns: ["lead_id","org_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id","org_id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "company_id": string,"consultant_id": string,"created_at": string,"email": string,"id": string,"org_id": string,"session_id": string,"snapshot_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"consultant_id": string,"created_at"?: string,"email": string,"id"?: string,"org_id": string,"session_id": string,"snapshot_id": string
                  }
                  Update: {
                    "company_id"?: string,"consultant_id"?: string,"created_at"?: string,"email"?: string,"id"?: string,"org_id"?: string,"session_id"?: string,"snapshot_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_company_id_org_id_fkey"
      columns: ["company_id","org_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "leads_session_id_org_id_fkey"
      columns: ["session_id","org_id"]
isOneToOne: false
      referencedRelation: "calc_sessions"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "leads_snapshot_id_session_id_fkey"
      columns: ["snapshot_id","session_id"]
isOneToOne: false
      referencedRelation: "calc_snapshots"
      referencedColumns: ["id","session_id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"id": string,"org_id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"org_id": string,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"org_id"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_outbox": {
                  Row: {
                    "attempts": number,"claimed_until": string | null,"consultant_id": string,"created_at": string,"id": number,"kind": string,"new_visit": boolean,"org_id": string,"sent_at": string | null,"session_id": string,"status": string,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"claimed_until"?: string | null,"consultant_id": string,"created_at"?: string,"id"?: never,"kind": string,"new_visit"?: boolean,"org_id": string,"sent_at"?: string | null,"session_id": string,"status"?: string,"visit_id": string
                  }
                  Update: {
                    "attempts"?: number,"claimed_until"?: string | null,"consultant_id"?: string,"created_at"?: string,"id"?: never,"kind"?: string,"new_visit"?: boolean,"org_id"?: string,"sent_at"?: string | null,"session_id"?: string,"status"?: string,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_outbox_session_id_org_id_fkey"
      columns: ["session_id","org_id"]
isOneToOne: false
      referencedRelation: "calc_sessions"
      referencedColumns: ["id","org_id"]
    },{
      foreignKeyName: "notification_outbox_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "session_visits"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "brand": NonNullable<Json>,"created_at": string,"cta_notice": string | null,"default_params": NonNullable<Json>,"id": string,"name": string,"nip": string | null,"privacy_policy_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: NonNullable<Json>,"created_at"?: string,"cta_notice"?: string | null,"default_params"?: NonNullable<Json>,"id"?: string,"name": string,"nip"?: string | null,"privacy_policy_url"?: string | null
                  }
                  Update: {
                    "brand"?: NonNullable<Json>,"created_at"?: string,"cta_notice"?: string | null,"default_params"?: NonNullable<Json>,"id"?: string,"name"?: string,"nip"?: string | null,"privacy_policy_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"platform_operators": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"notify_channel": string | null,"notify_target": string | null,"phone": string | null,"photo_url": string | null,"signature": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"notify_channel"?: string | null,"notify_target"?: string | null,"phone"?: string | null,"photo_url"?: string | null,"signature"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"notify_channel"?: string | null,"notify_target"?: string | null,"phone"?: string | null,"photo_url"?: string | null,"signature"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"session_visits": {
                  Row: {
                    "changed": boolean,"id": string,"last_activity_at": string,"org_id": string,"session_id": string,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed"?: boolean,"id"?: string,"last_activity_at"?: string,"org_id": string,"session_id": string,"started_at"?: string
                  }
                  Update: {
                    "changed"?: boolean,"id"?: string,"last_activity_at"?: string,"org_id"?: string,"session_id"?: string,"started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_visits_session_id_org_id_fkey"
      columns: ["session_id","org_id"]
isOneToOne: false
      referencedRelation: "calc_sessions"
      referencedColumns: ["id","org_id"]
    }
                  ]
                },"usage_events": {
                  Row: {
                    "consultant_id": string | null,"created_at": string,"event_type": string,"id": number,"org_id": string,"session_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "consultant_id"?: string | null,"created_at"?: string,"event_type": string,"id"?: never,"org_id": string,"session_id"?: string | null
                  }
                  Update: {
                    "consultant_id"?: string | null,"created_at"?: string,"event_type"?: string,"id"?: never,"org_id"?: string,"session_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "usage_events_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "usage_events_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "calc_sessions"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "attach_company_to_session":
{ Args: { "p_company": Json,"p_token": string }; Returns: string
                           },
"claim_notifications":
{ Args: { "p_limit"?: number,"p_session_id"?: string }; Returns: Json
                           },
"create_calc_session":
{ Args: { "p_org_id": string }; Returns: {
              "company_id": string | null,
"consultant_id": string,
"created_at": string,
"id": string,
"inputs": NonNullable<Json>,
"mix_kh": number | null,
"org_id": string,
"params": NonNullable<Json>,
"reply": string,
"revealed": boolean,
"status": string,
"token": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "calc_sessions"
        isOneToOne: true
        isSetofReturn: false
      } },
"find_user_id_by_email":
{ Args: { "p_email": string }; Returns: string
                           },
"finish_notification":
{ Args: { "p_id": number,"p_outcome": string }; Returns: undefined
                           },
"guest_patch_calc_session":
{ Args: { "p_mix_kh"?: number,"p_patch": Json,"p_reply"?: string,"p_token": string }; Returns: boolean
                           },
"list_org_members":
{ Args: { "p_org_id": string }; Returns: {
              "created_at": string,"email": string,"full_name": string,"membership_id": string,"role": string,"user_id": string
            }[]
                           },
"patch_calc_session_inputs":
{ Args: { "p_patch": Json,"p_session_id": string }; Returns: undefined
                           },
"prepare_calculation_delivery":
{ Args: { "p_calc": Json,"p_email": string,"p_expected_updated_at": string,"p_token": string }; Returns: Json
                           },
"record_guest_visit":
{ Args: { "p_token": string }; Returns: boolean
                           },
"restore_session_to_snapshot":
{ Args: { "p_token": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
