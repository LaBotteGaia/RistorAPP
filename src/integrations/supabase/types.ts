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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      contract_profiles: {
        Row: {
          code: string
          id: string
          max_daily_minutes: number | null
          max_weekly_minutes: number | null
          min_rest_minutes: number
          name: string
          tenant_id: string
          verified_by_consultant: boolean
        }
        Insert: {
          code: string
          id?: string
          max_daily_minutes?: number | null
          max_weekly_minutes?: number | null
          min_rest_minutes?: number
          name: string
          tenant_id: string
          verified_by_consultant?: boolean
        }
        Update: {
          code?: string
          id?: string
          max_daily_minutes?: number | null
          max_weekly_minutes?: number | null
          min_rest_minutes?: number
          name?: string
          tenant_id?: string
          verified_by_consultant?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "contract_profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      coverage_requirements: {
        Row: {
          area_id: string
          id: string
          location_id: string
          min_headcount: number
          role_id: string
          service_window_id: string
          tenant_id: string
          weekday: number
        }
        Insert: {
          area_id: string
          id?: string
          location_id: string
          min_headcount: number
          role_id: string
          service_window_id: string
          tenant_id: string
          weekday: number
        }
        Update: {
          area_id?: string
          id?: string
          location_id?: string
          min_headcount?: number
          role_id?: string
          service_window_id?: string
          tenant_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "coverage_requirements_tenant_id_location_id_area_id_fkey"
            columns: ["tenant_id", "location_id", "area_id"]
            isOneToOne: false
            referencedRelation: "operational_areas"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "coverage_requirements_tenant_id_location_id_role_id_fkey"
            columns: ["tenant_id", "location_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "coverage_requirements_tenant_id_location_id_service_window_fkey"
            columns: ["tenant_id", "location_id", "service_window_id"]
            isOneToOne: false
            referencedRelation: "service_windows"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
        ]
      }
      department_day_closures: {
        Row: {
          config_version_id: string
          department_id: string
          location_id: string
          tenant_id: string
          weekday: number
        }
        Insert: {
          config_version_id: string
          department_id: string
          location_id: string
          tenant_id: string
          weekday: number
        }
        Update: {
          config_version_id?: string
          department_id?: string
          location_id?: string
          tenant_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "department_day_closures_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_day_closures_tenant_id_location_id_config_versi_fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "location_config_versions"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "department_day_closures_tenant_id_location_id_config_versi_fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "v_effective_offsets"
            referencedColumns: ["tenant_id", "location_id", "config_version_id"]
          },
        ]
      }
      department_day_slots: {
        Row: {
          config_version_id: string
          department_id: string
          end_time: string | null
          headcount: number
          id: string
          location_id: string
          role_id: string | null
          service_window_id: string | null
          start_time: string
          tenant_id: string
          weekday: number
        }
        Insert: {
          config_version_id: string
          department_id: string
          end_time?: string | null
          headcount?: number
          id?: string
          location_id: string
          role_id?: string | null
          service_window_id?: string | null
          start_time: string
          tenant_id: string
          weekday: number
        }
        Update: {
          config_version_id?: string
          department_id?: string
          end_time?: string | null
          headcount?: number
          id?: string
          location_id?: string
          role_id?: string | null
          service_window_id?: string | null
          start_time?: string
          tenant_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "department_day_slots_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_day_slots_service_window_id_fkey"
            columns: ["service_window_id"]
            isOneToOne: false
            referencedRelation: "service_windows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "department_day_slots_tenant_id_location_id_config_version__fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "location_config_versions"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "department_day_slots_tenant_id_location_id_config_version__fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "v_effective_offsets"
            referencedColumns: ["tenant_id", "location_id", "config_version_id"]
          },
          {
            foreignKeyName: "department_day_slots_tenant_id_location_id_role_id_fkey"
            columns: ["tenant_id", "location_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
        ]
      }
      departments: {
        Row: {
          id: string
          location_id: string
          name: string
          tenant_id: string
          work_group_id: string
        }
        Insert: {
          id?: string
          location_id: string
          name: string
          tenant_id: string
          work_group_id: string
        }
        Update: {
          id?: string
          location_id?: string
          name?: string
          tenant_id?: string
          work_group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "departments_tenant_id_work_group_id_fkey"
            columns: ["tenant_id", "work_group_id"]
            isOneToOne: false
            referencedRelation: "work_groups"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      employee_documents: {
        Row: {
          category: string
          created_at: string
          employee_id: string
          id: string
          name: string
          path: string
          tenant_id: string
        }
        Insert: {
          category?: string
          created_at?: string
          employee_id: string
          id?: string
          name: string
          path: string
          tenant_id: string
        }
        Update: {
          category?: string
          created_at?: string
          employee_id?: string
          id?: string
          name?: string
          path?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_documents_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_locations: {
        Row: {
          employee_id: string
          location_id: string
          tenant_id: string
        }
        Insert: {
          employee_id: string
          location_id: string
          tenant_id: string
        }
        Update: {
          employee_id?: string
          location_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_locations_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_locations_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      employee_roles: {
        Row: {
          employee_id: string
          is_primary: boolean
          level: number
          role_id: string
          tenant_id: string
        }
        Insert: {
          employee_id: string
          is_primary?: boolean
          level?: number
          role_id: string
          tenant_id: string
        }
        Update: {
          employee_id?: string
          is_primary?: boolean
          level?: number
          role_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_roles_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employee_roles_tenant_id_role_id_fkey"
            columns: ["tenant_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      employee_service_prefs: {
        Row: {
          employee_id: string
          pref: string
          tenant_id: string
          weekday: number
          window_code: string
        }
        Insert: {
          employee_id: string
          pref: string
          tenant_id: string
          weekday: number
          window_code?: string
        }
        Update: {
          employee_id?: string
          pref?: string
          tenant_id?: string
          weekday?: number
          window_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_service_prefs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_service_prefs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          active: boolean
          contract_profile_id: string | null
          email: string | null
          exempt_from_clock: boolean
          full_name: string
          hour_margin_min: number | null
          id: string
          max_shifts_by_window: Json
          max_shifts_week: number | null
          min_shifts_week: number | null
          pin_failed: number
          pin_hash: string | null
          pin_locked_until: string | null
          split_days_target: number | null
          split_pref: string
          tenant_id: string
          user_id: string | null
        }
        Insert: {
          active?: boolean
          contract_profile_id?: string | null
          email?: string | null
          exempt_from_clock?: boolean
          full_name: string
          hour_margin_min?: number | null
          id?: string
          max_shifts_by_window?: Json
          max_shifts_week?: number | null
          min_shifts_week?: number | null
          pin_failed?: number
          pin_hash?: string | null
          pin_locked_until?: string | null
          split_days_target?: number | null
          split_pref?: string
          tenant_id: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          contract_profile_id?: string | null
          email?: string | null
          exempt_from_clock?: boolean
          full_name?: string
          hour_margin_min?: number | null
          id?: string
          max_shifts_by_window?: Json
          max_shifts_week?: number | null
          min_shifts_week?: number | null
          pin_failed?: number
          pin_hash?: string | null
          pin_locked_until?: string | null
          split_days_target?: number | null
          split_pref?: string
          tenant_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_tenant_id_contract_profile_id_fkey"
            columns: ["tenant_id", "contract_profile_id"]
            isOneToOne: false
            referencedRelation: "contract_profiles"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "employees_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      employment_contracts: {
        Row: {
          bypass_hour_limits: boolean
          ccnl_level: string | null
          employee_id: string
          hired_on: string | null
          hourly_pay_cents: number | null
          id: string
          job_title: string | null
          kind: Database["public"]["Enums"]["contract_kind"]
          payroll_code: string | null
          tenant_id: string
          valid_period: unknown
          weekly_contract_minutes: number | null
        }
        Insert: {
          bypass_hour_limits?: boolean
          ccnl_level?: string | null
          employee_id: string
          hired_on?: string | null
          hourly_pay_cents?: number | null
          id?: string
          job_title?: string | null
          kind: Database["public"]["Enums"]["contract_kind"]
          payroll_code?: string | null
          tenant_id: string
          valid_period: unknown
          weekly_contract_minutes?: number | null
        }
        Update: {
          bypass_hour_limits?: boolean
          ccnl_level?: string | null
          employee_id?: string
          hired_on?: string | null
          hourly_pay_cents?: number | null
          id?: string
          job_title?: string | null
          kind?: Database["public"]["Enums"]["contract_kind"]
          payroll_code?: string | null
          tenant_id?: string
          valid_period?: unknown
          weekly_contract_minutes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employment_contracts_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      kiosk_devices: {
        Row: {
          created_at: string
          id: string
          location_id: string
          name: string
          revoked_at: string | null
          tenant_id: string
          token_hash: string
        }
        Insert: {
          created_at?: string
          id?: string
          location_id: string
          name?: string
          revoked_at?: string | null
          tenant_id: string
          token_hash: string
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string
          name?: string
          revoked_at?: string | null
          tenant_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "kiosk_devices_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kiosk_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_ledger: {
        Row: {
          amount_centihours: number
          corrects_id: number | null
          created_at: string
          created_by: string | null
          employee_id: string
          id: number
          kind: Database["public"]["Enums"]["ledger_kind"]
          leave_kind: Database["public"]["Enums"]["leave_kind"]
          leave_request_id: string | null
          note: string | null
          tenant_id: string
          vacation_year: number
        }
        Insert: {
          amount_centihours: number
          corrects_id?: number | null
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: never
          kind: Database["public"]["Enums"]["ledger_kind"]
          leave_kind: Database["public"]["Enums"]["leave_kind"]
          leave_request_id?: string | null
          note?: string | null
          tenant_id: string
          vacation_year: number
        }
        Update: {
          amount_centihours?: number
          corrects_id?: number | null
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: never
          kind?: Database["public"]["Enums"]["ledger_kind"]
          leave_kind?: Database["public"]["Enums"]["leave_kind"]
          leave_request_id?: string | null
          note?: string | null
          tenant_id?: string
          vacation_year?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_ledger_corrects_id_fkey"
            columns: ["corrects_id"]
            isOneToOne: false
            referencedRelation: "leave_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_ledger_leave_request_id_fkey"
            columns: ["leave_request_id"]
            isOneToOne: false
            referencedRelation: "leave_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_ledger_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          created_at: string
          debit_centihours: number
          decided_at: string | null
          decided_by: string | null
          employee_id: string
          end_date: string
          ends_at: string
          id: string
          kind: Database["public"]["Enums"]["leave_kind"]
          leave_span: unknown
          source: string
          start_date: string
          starts_at: string
          status: Database["public"]["Enums"]["leave_status"]
          tenant_id: string
        }
        Insert: {
          created_at?: string
          debit_centihours: number
          decided_at?: string | null
          decided_by?: string | null
          employee_id: string
          end_date: string
          ends_at: string
          id?: string
          kind: Database["public"]["Enums"]["leave_kind"]
          leave_span?: unknown
          source?: string
          start_date: string
          starts_at: string
          status?: Database["public"]["Enums"]["leave_status"]
          tenant_id: string
        }
        Update: {
          created_at?: string
          debit_centihours?: number
          decided_at?: string | null
          decided_by?: string | null
          employee_id?: string
          end_date?: string
          ends_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["leave_kind"]
          leave_span?: unknown
          source?: string
          start_date?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["leave_status"]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "leave_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      location_config_versions: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          location_id: string
          note: string | null
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          location_id: string
          note?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          location_id?: string
          note?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_config_versions_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      location_templates: {
        Row: {
          created_at: string
          id: string
          name: string
          payload: Json
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          payload: Json
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          payload?: Json
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          ccnl: string
          clock_settings: Json
          created_at: string
          day_rollover: string | null
          id: string
          kind: Database["public"]["Enums"]["location_kind"]
          kiosk_pin_hash: string | null
          name: string
          patron_day: string | null
          patron_name: string | null
          schedule_rules: Json
          tenant_id: string
        }
        Insert: {
          address?: string | null
          ccnl?: string
          clock_settings?: Json
          created_at?: string
          day_rollover?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["location_kind"]
          kiosk_pin_hash?: string | null
          name: string
          patron_day?: string | null
          patron_name?: string | null
          schedule_rules?: Json
          tenant_id: string
        }
        Update: {
          address?: string | null
          ccnl?: string
          clock_settings?: Json
          created_at?: string
          day_rollover?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["location_kind"]
          kiosk_pin_hash?: string | null
          name?: string
          patron_day?: string | null
          patron_name?: string | null
          schedule_rules?: Json
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      member_work_groups: {
        Row: {
          tenant_id: string
          user_id: string
          work_group_id: string
        }
        Insert: {
          tenant_id: string
          user_id: string
          work_group_id: string
        }
        Update: {
          tenant_id?: string
          user_id?: string
          work_group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_work_groups_tenant_id_user_id_fkey"
            columns: ["tenant_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tenant_members"
            referencedColumns: ["tenant_id", "user_id"]
          },
          {
            foreignKeyName: "member_work_groups_tenant_id_work_group_id_fkey"
            columns: ["tenant_id", "work_group_id"]
            isOneToOne: false
            referencedRelation: "work_groups"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      operational_areas: {
        Row: {
          department_id: string
          id: string
          location_id: string
          name: string
          tenant_id: string
        }
        Insert: {
          department_id: string
          id?: string
          location_id: string
          name: string
          tenant_id: string
        }
        Update: {
          department_id?: string
          id?: string
          location_id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operational_areas_tenant_id_location_id_department_id_fkey"
            columns: ["tenant_id", "location_id", "department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
        ]
      }
      role_offsets: {
        Row: {
          area_id: string | null
          config_version_id: string
          end_offset_min: number
          id: string
          location_id: string
          role_id: string
          start_offset_min: number
          tenant_id: string
        }
        Insert: {
          area_id?: string | null
          config_version_id: string
          end_offset_min: number
          id?: string
          location_id: string
          role_id: string
          start_offset_min?: number
          tenant_id: string
        }
        Update: {
          area_id?: string | null
          config_version_id?: string
          end_offset_min?: number
          id?: string
          location_id?: string
          role_id?: string
          start_offset_min?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_offsets_tenant_id_location_id_area_id_fkey"
            columns: ["tenant_id", "location_id", "area_id"]
            isOneToOne: false
            referencedRelation: "operational_areas"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "role_offsets_tenant_id_location_id_config_version_id_fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "location_config_versions"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "role_offsets_tenant_id_location_id_config_version_id_fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "v_effective_offsets"
            referencedColumns: ["tenant_id", "location_id", "config_version_id"]
          },
          {
            foreignKeyName: "role_offsets_tenant_id_location_id_role_id_fkey"
            columns: ["tenant_id", "location_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
        ]
      }
      roles: {
        Row: {
          archived_at: string | null
          code: string
          department_id: string
          id: string
          is_critical: boolean
          is_heavy: boolean
          location_id: string
          name: string
          sort_order: number
          tenant_id: string
        }
        Insert: {
          archived_at?: string | null
          code: string
          department_id: string
          id?: string
          is_critical?: boolean
          is_heavy?: boolean
          location_id: string
          name: string
          sort_order?: number
          tenant_id: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          department_id?: string
          id?: string
          is_critical?: boolean
          is_heavy?: boolean
          location_id?: string
          name?: string
          sort_order?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_tenant_id_location_id_department_id_fkey"
            columns: ["tenant_id", "location_id", "department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
        ]
      }
      rollover_periods: {
        Row: {
          day_rollover: string
          ends_on: string
          id: string
          label: string
          location_id: string
          period: unknown
          starts_on: string
          tenant_id: string
        }
        Insert: {
          day_rollover: string
          ends_on: string
          id?: string
          label: string
          location_id: string
          period?: unknown
          starts_on: string
          tenant_id: string
        }
        Update: {
          day_rollover?: string
          ends_on?: string
          id?: string
          label?: string
          location_id?: string
          period?: unknown
          starts_on?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rollover_periods_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      schedule_weeks: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          status: Database["public"]["Enums"]["week_status"]
          tenant_id: string
          week_start: string
          work_group_id: string
        }
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          status?: Database["public"]["Enums"]["week_status"]
          tenant_id: string
          week_start: string
          work_group_id: string
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          status?: Database["public"]["Enums"]["week_status"]
          tenant_id?: string
          week_start?: string
          work_group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_weeks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_weeks_tenant_id_work_group_id_fkey"
            columns: ["tenant_id", "work_group_id"]
            isOneToOne: false
            referencedRelation: "work_groups"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      service_day_overrides: {
        Row: {
          close_time: string
          location_id: string
          service_date: string
          service_window_id: string
          tenant_id: string
        }
        Insert: {
          close_time: string
          location_id: string
          service_date: string
          service_window_id: string
          tenant_id: string
        }
        Update: {
          close_time?: string
          location_id?: string
          service_date?: string
          service_window_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_day_overrides_tenant_id_location_id_service_window_fkey"
            columns: ["tenant_id", "location_id", "service_window_id"]
            isOneToOne: false
            referencedRelation: "service_windows"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
        ]
      }
      service_window_hours: {
        Row: {
          close_time: string
          config_version_id: string
          location_id: string
          open_time: string
          service_window_id: string
          tenant_id: string
        }
        Insert: {
          close_time: string
          config_version_id: string
          location_id: string
          open_time: string
          service_window_id: string
          tenant_id: string
        }
        Update: {
          close_time?: string
          config_version_id?: string
          location_id?: string
          open_time?: string
          service_window_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_window_hours_tenant_id_location_id_config_version__fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "location_config_versions"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "service_window_hours_tenant_id_location_id_config_version__fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "v_effective_offsets"
            referencedColumns: ["tenant_id", "location_id", "config_version_id"]
          },
          {
            foreignKeyName: "service_window_hours_tenant_id_location_id_service_window__fkey"
            columns: ["tenant_id", "location_id", "service_window_id"]
            isOneToOne: false
            referencedRelation: "service_windows"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
        ]
      }
      service_windows: {
        Row: {
          code: string
          id: string
          label: string
          location_id: string
          sort_order: number
          tenant_id: string
        }
        Insert: {
          code: string
          id?: string
          label: string
          location_id: string
          sort_order?: number
          tenant_id: string
        }
        Update: {
          code?: string
          id?: string
          label?: string
          location_id?: string
          sort_order?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_windows_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      shift_changes: {
        Row: {
          action: string
          after_row: Json | null
          before_row: Json | null
          changed_at: string
          changed_by: string | null
          id: number
          leave_movement_id: number | null
          note: string | null
          reason: Database["public"]["Enums"]["change_reason"]
          shift_id: string
          tenant_id: string
          week_start: string
          work_group_id: string
        }
        Insert: {
          action: string
          after_row?: Json | null
          before_row?: Json | null
          changed_at?: string
          changed_by?: string | null
          id?: never
          leave_movement_id?: number | null
          note?: string | null
          reason: Database["public"]["Enums"]["change_reason"]
          shift_id: string
          tenant_id: string
          week_start: string
          work_group_id: string
        }
        Update: {
          action?: string
          after_row?: Json | null
          before_row?: Json | null
          changed_at?: string
          changed_by?: string | null
          id?: never
          leave_movement_id?: number | null
          note?: string | null
          reason?: Database["public"]["Enums"]["change_reason"]
          shift_id?: string
          tenant_id?: string
          week_start?: string
          work_group_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_changes_leave_movement_id_fkey"
            columns: ["leave_movement_id"]
            isOneToOne: false
            referencedRelation: "leave_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_changes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      shifts: {
        Row: {
          area_id: string
          config_version_id: string | null
          created_at: string
          employee_id: string | null
          ends_at: string
          id: string
          location_id: string
          role_id: string
          service_date: string
          service_window_id: string
          shift_span: unknown
          split_group_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["shift_status"]
          tenant_id: string
          version: number
        }
        Insert: {
          area_id: string
          config_version_id?: string | null
          created_at?: string
          employee_id?: string | null
          ends_at: string
          id?: string
          location_id: string
          role_id: string
          service_date: string
          service_window_id: string
          shift_span?: unknown
          split_group_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["shift_status"]
          tenant_id: string
          version?: number
        }
        Update: {
          area_id?: string
          config_version_id?: string | null
          created_at?: string
          employee_id?: string | null
          ends_at?: string
          id?: string
          location_id?: string
          role_id?: string
          service_date?: string
          service_window_id?: string
          shift_span?: unknown
          split_group_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["shift_status"]
          tenant_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "shifts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shifts_tenant_id_location_id_area_id_fkey"
            columns: ["tenant_id", "location_id", "area_id"]
            isOneToOne: false
            referencedRelation: "operational_areas"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "shifts_tenant_id_location_id_config_version_id_fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "location_config_versions"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "shifts_tenant_id_location_id_config_version_id_fkey"
            columns: ["tenant_id", "location_id", "config_version_id"]
            isOneToOne: false
            referencedRelation: "v_effective_offsets"
            referencedColumns: ["tenant_id", "location_id", "config_version_id"]
          },
          {
            foreignKeyName: "shifts_tenant_id_location_id_employee_id_fkey"
            columns: ["tenant_id", "location_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employee_locations"
            referencedColumns: ["tenant_id", "location_id", "employee_id"]
          },
          {
            foreignKeyName: "shifts_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "shifts_tenant_id_location_id_role_id_fkey"
            columns: ["tenant_id", "location_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
          {
            foreignKeyName: "shifts_tenant_id_location_id_service_window_id_fkey"
            columns: ["tenant_id", "location_id", "service_window_id"]
            isOneToOne: false
            referencedRelation: "service_windows"
            referencedColumns: ["tenant_id", "location_id", "id"]
          },
        ]
      }
      tenant_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          employee_id: string | null
          expires_at: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["member_role"]
          status: string
          tenant_id: string
          token: string
          work_group_ids: string[]
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          employee_id?: string | null
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          status?: string
          tenant_id: string
          token?: string
          work_group_ids?: string[]
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          employee_id?: string | null
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          status?: string
          tenant_id?: string
          token?: string
          work_group_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "tenant_invitations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_invitations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_members: {
        Row: {
          role: Database["public"]["Enums"]["member_role"]
          tenant_id: string
          user_id: string
        }
        Insert: {
          role: Database["public"]["Enums"]["member_role"]
          tenant_id: string
          user_id: string
        }
        Update: {
          role?: Database["public"]["Enums"]["member_role"]
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          created_at: string
          day_rollover: string
          id: string
          name: string
          setup_step: number
          timezone: string
          vacation_year_start_month: number
        }
        Insert: {
          created_at?: string
          day_rollover?: string
          id?: string
          name: string
          setup_step?: number
          timezone?: string
          vacation_year_start_month?: number
        }
        Update: {
          created_at?: string
          day_rollover?: string
          id?: string
          name?: string
          setup_step?: number
          timezone?: string
          vacation_year_start_month?: number
        }
        Relationships: []
      }
      time_entries: {
        Row: {
          auto_closed: boolean
          clock_in: string
          clock_out: string | null
          created_at: string
          edited_by: string | null
          employee_id: string
          id: string
          in_method: string
          location_id: string
          note: string | null
          out_method: string | null
          shift_id: string | null
          tenant_id: string
        }
        Insert: {
          auto_closed?: boolean
          clock_in: string
          clock_out?: string | null
          created_at?: string
          edited_by?: string | null
          employee_id: string
          id?: string
          in_method?: string
          location_id: string
          note?: string | null
          out_method?: string | null
          shift_id?: string | null
          tenant_id: string
        }
        Update: {
          auto_closed?: boolean
          clock_in?: string
          clock_out?: string | null
          created_at?: string
          edited_by?: string | null
          employee_id?: string
          id?: string
          in_method?: string
          location_id?: string
          note?: string | null
          out_method?: string | null
          shift_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      work_groups: {
        Row: {
          code: string
          id: string
          name: string
          sort_order: number
          tenant_id: string
        }
        Insert: {
          code: string
          id?: string
          name: string
          sort_order?: number
          tenant_id: string
        }
        Update: {
          code?: string
          id?: string
          name?: string
          sort_order?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_groups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      leave_balances: {
        Row: {
          balance_centihours: number | null
          employee_id: string | null
          leave_kind: Database["public"]["Enums"]["leave_kind"] | null
          tenant_id: string | null
          vacation_year: number | null
        }
        Relationships: [
          {
            foreignKeyName: "leave_ledger_tenant_id_employee_id_fkey"
            columns: ["tenant_id", "employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      v_effective_offsets: {
        Row: {
          area_id: string | null
          config_version_id: string | null
          effective_from: string | null
          end_offset_min: number | null
          location_id: string | null
          role_id: string | null
          start_offset_min: number | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "location_config_versions_tenant_id_location_id_fkey"
            columns: ["tenant_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      v_weekly_hours: {
        Row: {
          employee_id: string | null
          tenant_id: string | null
          week_start: string | null
          worked_minutes: number | null
        }
        Relationships: [
          {
            foreignKeyName: "shifts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _close_stale_entries: {
        Args: { p_employee?: string; p_tenant: string }
        Returns: number
      }
      _kiosk: {
        Args: { p_token: string }
        Returns: {
          created_at: string
          id: string
          location_id: string
          name: string
          revoked_at: string | null
          tenant_id: string
          token_hash: string
        }
        SetofOptions: {
          from: "*"
          to: "kiosk_devices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _ledger_usage_from_change: {
        Args: {
          p_centihours: number
          p_employee: string
          p_note: string
          p_reason: Database["public"]["Enums"]["change_reason"]
          p_tenant: string
          p_year: number
        }
        Returns: number
      }
      _punch: {
        Args: { p_employee: string; p_location: string; p_method: string }
        Returns: Json
      }
      _qr_code: {
        Args: { p_secret: string; p_window: number }
        Returns: string
      }
      accept_invitation: { Args: { p_token: string }; Returns: string }
      apply_shift_change: {
        Args: {
          p_action: string
          p_debit_centihours?: number
          p_employee_id?: string
          p_note?: string
          p_patch: Json
          p_reason: Database["public"]["Enums"]["change_reason"]
          p_shift_id: string
          p_tenant: string
          p_vacation_year?: number
        }
        Returns: string
      }
      attendance_refresh: { Args: { p_tenant: string }; Returns: number }
      batch_assign_shifts: { Args: { p_assignments: Json }; Returns: number }
      can_lead_role: {
        Args: { p_role: string; p_tenant: string }
        Returns: boolean
      }
      clock_scan: { Args: { p_code: string; p_device: string }; Returns: Json }
      create_tenant: {
        Args: { p_name: string; p_timezone?: string; p_vacation_month?: number }
        Returns: string
      }
      delete_role: { Args: { p_role: string }; Returns: string }
      effective_config_version: {
        Args: { p_location: string; p_service_date: string }
        Returns: string
      }
      effective_rollover: {
        Args: { p_location: string; p_service_date: string }
        Returns: string
      }
      generate_week: {
        Args: {
          p_location: string
          p_week_start: string
          p_work_group?: string
        }
        Returns: number
      }
      invitation_preview: {
        Args: { p_token: string }
        Returns: {
          email: string
          expired: boolean
          has_account: boolean
          role: Database["public"]["Enums"]["member_role"]
          status: string
          tenant_name: string
        }[]
      }
      is_group_lead: {
        Args: { p_tenant: string; p_work_group: string }
        Returns: boolean
      }
      is_tenant_manager: { Args: { p_tenant: string }; Returns: boolean }
      is_tenant_member: { Args: { p_tenant: string }; Returns: boolean }
      kiosk_info: { Args: { p_token: string }; Returns: Json }
      kiosk_pin_punch: {
        Args: { p_employee: string; p_pin: string; p_token: string }
        Returns: Json
      }
      kiosk_register: {
        Args: { p_location: string; p_name?: string }
        Returns: string
      }
      kiosk_staff: {
        Args: { p_token: string }
        Returns: {
          full_name: string
          id: string
        }[]
      }
      kiosk_unlock: {
        Args: { p_pin: string; p_token: string }
        Returns: boolean
      }
      manual_time_entry: {
        Args: {
          p_employee: string
          p_in: string
          p_location: string
          p_note: string
          p_out: string
        }
        Returns: string
      }
      my_contract: {
        Args: never
        Returns: {
          kind: Database["public"]["Enums"]["contract_kind"]
          valid_from: string
          valid_to: string
          weekly_contract_minutes: number
        }[]
      }
      role_work_group: {
        Args: { p_role: string; p_tenant: string }
        Returns: string
      }
      service_instant: {
        Args: {
          p_local_time: string
          p_location: string
          p_offset_min?: number
          p_service_date: string
        }
        Returns: string
      }
      set_employee_pin: {
        Args: { p_employee: string; p_pin: string }
        Returns: undefined
      }
      set_kiosk_pin: {
        Args: { p_location: string; p_pin: string }
        Returns: undefined
      }
      set_my_pin: { Args: { p_pin: string }; Returns: undefined }
      team_availability: {
        Args: {
          p_from: string
          p_tenant: string
          p_to: string
          p_work_group: string
        }
        Returns: {
          employee_id: string
          ends_at: string
          starts_at: string
        }[]
      }
      team_directory: {
        Args: { p_tenant: string; p_work_group: string }
        Returns: {
          active: boolean
          employee_id: string
          full_name: string
        }[]
      }
      team_leave_balance: {
        Args: { p_tenant: string; p_work_group: string }
        Returns: {
          employee_id: string
          ferie_residue_centihours: number
          full_name: string
        }[]
      }
      team_shift_changes: {
        Args: { p_tenant: string; p_week_start: string; p_work_group: string }
        Returns: {
          action: string
          after_row: Json
          before_row: Json
          changed_at: string
          changed_by: string
          id: number
          shift_id: string
        }[]
      }
      tenant_access_list: {
        Args: { p_tenant: string }
        Returns: {
          email: string
          employee_name: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }[]
      }
    }
    Enums: {
      change_reason: "ferie" | "permesso" | "malattia" | "altro"
      contract_kind:
        | "tempo_pieno"
        | "part_time"
        | "chiamata"
        | "collaborazione_coordinata"
        | "socio_lavoratore"
        | "collaboratore_familiare"
        | "tirocinante"
        | "stagista"
      leave_kind: "ferie" | "permesso" | "rol" | "ex_festivita"
      leave_status: "proposed" | "agreed" | "rejected" | "cancelled"
      ledger_kind: "accrual" | "usage" | "carry_over" | "expiry" | "adjustment"
      location_kind:
        | "pubblico_esercizio"
        | "bistrot"
        | "agriturismo"
        | "pizzeria"
      member_role: "owner" | "manager" | "responsabile" | "employee"
      shift_status: "draft" | "published" | "cancelled"
      week_status: "draft" | "confirmed"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      change_reason: ["ferie", "permesso", "malattia", "altro"],
      contract_kind: [
        "tempo_pieno",
        "part_time",
        "chiamata",
        "collaborazione_coordinata",
        "socio_lavoratore",
        "collaboratore_familiare",
        "tirocinante",
        "stagista",
      ],
      leave_kind: ["ferie", "permesso", "rol", "ex_festivita"],
      leave_status: ["proposed", "agreed", "rejected", "cancelled"],
      ledger_kind: ["accrual", "usage", "carry_over", "expiry", "adjustment"],
      location_kind: [
        "pubblico_esercizio",
        "bistrot",
        "agriturismo",
        "pizzeria",
      ],
      member_role: ["owner", "manager", "responsabile", "employee"],
      shift_status: ["draft", "published", "cancelled"],
      week_status: ["draft", "confirmed"],
    },
  },
} as const
