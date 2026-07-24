export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      alignment_offsets: {
        Row: {
          col_idx: number | null
          created_at: string
          id: string
          profile_id: string
          row_idx: number | null
          scope: string
          updated_at: string
          user_id: string
          x_mm: number
          y_mm: number
        }
        Insert: {
          col_idx?: number | null
          created_at?: string
          id?: string
          profile_id: string
          row_idx?: number | null
          scope: string
          updated_at?: string
          user_id: string
          x_mm?: number
          y_mm?: number
        }
        Update: {
          col_idx?: number | null
          created_at?: string
          id?: string
          profile_id?: string
          row_idx?: number | null
          scope?: string
          updated_at?: string
          user_id?: string
          x_mm?: number
          y_mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "alignment_offsets_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "alignment_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      alignment_profiles: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          printer_id: string
          sheet_id: string
          sheet_x_mm: number
          sheet_y_mm: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          printer_id: string
          sheet_id: string
          sheet_x_mm?: number
          sheet_y_mm?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          printer_id?: string
          sheet_id?: string
          sheet_x_mm?: number
          sheet_y_mm?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alignment_profiles_printer_id_fkey"
            columns: ["printer_id"]
            isOneToOne: false
            referencedRelation: "printers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alignment_profiles_sheet_id_fkey"
            columns: ["sheet_id"]
            isOneToOne: false
            referencedRelation: "label_sheets"
            referencedColumns: ["id"]
          },
        ]
      }
      application_settings: {
        Row: {
          company_logo: string | null
          company_name: string
          date_format: string
          id: string
          theme: string
          timezone: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          company_logo?: string | null
          company_name?: string
          date_format?: string
          id?: string
          theme?: string
          timezone?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          company_logo?: string | null
          company_name?: string
          date_format?: string
          id?: string
          theme?: string
          timezone?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      label_sheets: {
        Row: {
          columns: number
          created_at: string
          dpi: number
          h_gap_mm: number
          id: string
          label_height_mm: number
          label_width_mm: number
          left_margin_mm: number
          paper_height_mm: number
          paper_size: string
          paper_width_mm: number
          rows: number
          sheet_name: string
          status: string
          top_margin_mm: number
          updated_at: string
          user_id: string
          v_gap_mm: number
        }
        Insert: {
          columns?: number
          created_at?: string
          dpi?: number
          h_gap_mm?: number
          id?: string
          label_height_mm?: number
          label_width_mm?: number
          left_margin_mm?: number
          paper_height_mm?: number
          paper_size?: string
          paper_width_mm?: number
          rows?: number
          sheet_name: string
          status?: string
          top_margin_mm?: number
          updated_at?: string
          user_id: string
          v_gap_mm?: number
        }
        Update: {
          columns?: number
          created_at?: string
          dpi?: number
          h_gap_mm?: number
          id?: string
          label_height_mm?: number
          label_width_mm?: number
          left_margin_mm?: number
          paper_height_mm?: number
          paper_size?: string
          paper_width_mm?: number
          rows?: number
          sheet_name?: string
          status?: string
          top_margin_mm?: number
          updated_at?: string
          user_id?: string
          v_gap_mm?: number
        }
        Relationships: []
      }
      label_templates: {
        Row: {
          allow_product_binding: boolean
          created_at: string
          default_product_id: string | null
          description: string | null
          id: string
          label_height_mm: number
          label_sheet_id: string | null
          label_width_mm: number
          linked_brand: string | null
          linked_product_category: string | null
          orientation: string
          status: string
          supported_categories: string[]
          template_code: string
          template_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          allow_product_binding?: boolean
          created_at?: string
          default_product_id?: string | null
          description?: string | null
          id?: string
          label_height_mm?: number
          label_sheet_id?: string | null
          label_width_mm?: number
          linked_brand?: string | null
          linked_product_category?: string | null
          orientation?: string
          status?: string
          supported_categories?: string[]
          template_code: string
          template_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allow_product_binding?: boolean
          created_at?: string
          default_product_id?: string | null
          description?: string | null
          id?: string
          label_height_mm?: number
          label_sheet_id?: string | null
          label_width_mm?: number
          linked_brand?: string | null
          linked_product_category?: string | null
          orientation?: string
          status?: string
          supported_categories?: string[]
          template_code?: string
          template_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "label_templates_default_product_id_fkey"
            columns: ["default_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "label_templates_label_sheet_id_fkey"
            columns: ["label_sheet_id"]
            isOneToOne: false
            referencedRelation: "label_sheets"
            referencedColumns: ["id"]
          },
        ]
      }
      print_history: {
        Row: {
          calibration_reference: Json | null
          copies: number
          created_at: string
          id: string
          label_sheet_id: string | null
          labels_per_product: number
          labels_printed: number
          message: string | null
          pdf_byte_size: number | null
          pdf_reference: string | null
          print_job_id: string
          print_settings: Json | null
          printed_by: string | null
          printer_id: string | null
          printer_name: string | null
          printer_profile_id: string | null
          product_code: string | null
          product_id: string | null
          product_name: string | null
          sheet_name: string | null
          status: string
          template_id: string | null
          template_name: string | null
          user_id: string
        }
        Insert: {
          calibration_reference?: Json | null
          copies?: number
          created_at?: string
          id?: string
          label_sheet_id?: string | null
          labels_per_product?: number
          labels_printed?: number
          message?: string | null
          pdf_byte_size?: number | null
          pdf_reference?: string | null
          print_job_id: string
          print_settings?: Json | null
          printed_by?: string | null
          printer_id?: string | null
          printer_name?: string | null
          printer_profile_id?: string | null
          product_code?: string | null
          product_id?: string | null
          product_name?: string | null
          sheet_name?: string | null
          status?: string
          template_id?: string | null
          template_name?: string | null
          user_id: string
        }
        Update: {
          calibration_reference?: Json | null
          copies?: number
          created_at?: string
          id?: string
          label_sheet_id?: string | null
          labels_per_product?: number
          labels_printed?: number
          message?: string | null
          pdf_byte_size?: number | null
          pdf_reference?: string | null
          print_job_id?: string
          print_settings?: Json | null
          printed_by?: string | null
          printer_id?: string | null
          printer_name?: string | null
          printer_profile_id?: string | null
          product_code?: string | null
          product_id?: string | null
          product_name?: string | null
          sheet_name?: string | null
          status?: string
          template_id?: string | null
          template_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "print_history_label_sheet_id_fkey"
            columns: ["label_sheet_id"]
            isOneToOne: false
            referencedRelation: "label_sheets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "print_history_printer_id_fkey"
            columns: ["printer_id"]
            isOneToOne: false
            referencedRelation: "printers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "print_history_printer_profile_id_fkey"
            columns: ["printer_profile_id"]
            isOneToOne: false
            referencedRelation: "print_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "print_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "print_history_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "label_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      print_profiles: {
        Row: {
          created_at: string
          default_copies: number
          default_print_mode: string
          default_printer: string | null
          id: string
          label_sheet_id: string | null
          product_id: string
          template_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          default_copies?: number
          default_print_mode?: string
          default_printer?: string | null
          id?: string
          label_sheet_id?: string | null
          product_id: string
          template_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          default_copies?: number
          default_print_mode?: string
          default_printer?: string | null
          id?: string
          label_sheet_id?: string | null
          product_id?: string
          template_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "print_profiles_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "print_profiles_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "label_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      printer_compensation_profiles: {
        Row: {
          created_at: string
          h_offset_mm: number
          id: string
          is_default: boolean
          name: string
          notes: string | null
          updated_at: string
          user_id: string
          v_offset_mm: number
        }
        Insert: {
          created_at?: string
          h_offset_mm?: number
          id?: string
          is_default?: boolean
          name: string
          notes?: string | null
          updated_at?: string
          user_id: string
          v_offset_mm?: number
        }
        Update: {
          created_at?: string
          h_offset_mm?: number
          id?: string
          is_default?: boolean
          name?: string
          notes?: string | null
          updated_at?: string
          user_id?: string
          v_offset_mm?: number
        }
        Relationships: []
      }
      printers: {
        Row: {
          calibrated: boolean
          calibrated_at: string | null
          copies: number
          created_at: string
          h_offset_mm: number
          id: string
          is_default: boolean
          name: string
          paper_size: string | null
          paper_source: string | null
          quality: string
          scale: number
          status: string
          updated_at: string
          user_id: string
          v_offset_mm: number
        }
        Insert: {
          calibrated?: boolean
          calibrated_at?: string | null
          copies?: number
          created_at?: string
          h_offset_mm?: number
          id?: string
          is_default?: boolean
          name: string
          paper_size?: string | null
          paper_source?: string | null
          quality?: string
          scale?: number
          status?: string
          updated_at?: string
          user_id: string
          v_offset_mm?: number
        }
        Update: {
          calibrated?: boolean
          calibrated_at?: string | null
          copies?: number
          created_at?: string
          h_offset_mm?: number
          id?: string
          is_default?: boolean
          name?: string
          paper_size?: string | null
          paper_source?: string | null
          quality?: string
          scale?: number
          status?: string
          updated_at?: string
          user_id?: string
          v_offset_mm?: number
        }
        Relationships: []
      }
      products: {
        Row: {
          barcode: string
          brand: string | null
          category: string
          color: string | null
          cost_price: number | null
          country_of_origin: string | null
          created_at: string
          description: string | null
          hsn_code: string | null
          id: string
          is_active: boolean
          model_name: string
          model_number: string | null
          mrp: number
          product_code: string
          selling_price: number | null
          size: string | null
          updated_at: string
          user_id: string
          weight: number | null
        }
        Insert: {
          barcode: string
          brand?: string | null
          category: string
          color?: string | null
          cost_price?: number | null
          country_of_origin?: string | null
          created_at?: string
          description?: string | null
          hsn_code?: string | null
          id?: string
          is_active?: boolean
          model_name: string
          model_number?: string | null
          mrp?: number
          product_code: string
          selling_price?: number | null
          size?: string | null
          updated_at?: string
          user_id: string
          weight?: number | null
        }
        Update: {
          barcode?: string
          brand?: string | null
          category?: string
          color?: string | null
          cost_price?: number | null
          country_of_origin?: string | null
          created_at?: string
          description?: string | null
          hsn_code?: string | null
          id?: string
          is_active?: boolean
          model_name?: string
          model_number?: string | null
          mrp?: number
          product_code?: string
          selling_price?: number | null
          size?: string | null
          updated_at?: string
          user_id?: string
          weight?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          role: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          role?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          role?: string
        }
        Relationships: []
      }
      template_objects: {
        Row: {
          created_at: string
          height_mm: number
          id: string
          layer_order: number
          locked: boolean
          object_type: string
          opacity: number
          properties: Json
          rotation: number
          template_id: string
          updated_at: string
          user_id: string
          visible: boolean
          width_mm: number
          x_mm: number
          y_mm: number
        }
        Insert: {
          created_at?: string
          height_mm?: number
          id?: string
          layer_order?: number
          locked?: boolean
          object_type: string
          opacity?: number
          properties?: Json
          rotation?: number
          template_id: string
          updated_at?: string
          user_id: string
          visible?: boolean
          width_mm?: number
          x_mm?: number
          y_mm?: number
        }
        Update: {
          created_at?: string
          height_mm?: number
          id?: string
          layer_order?: number
          locked?: boolean
          object_type?: string
          opacity?: number
          properties?: Json
          rotation?: number
          template_id?: string
          updated_at?: string
          user_id?: string
          visible?: boolean
          width_mm?: number
          x_mm?: number
          y_mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "template_objects_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "label_templates"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      next_product_code: { Args: { _user_id: string }; Returns: string }
      next_template_code: { Args: { _user_id: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
