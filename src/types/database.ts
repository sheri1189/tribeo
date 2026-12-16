
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "ai_jobs": {
                  Row: {
                    "cost_usd": number | null,"created_at": string | null,"error": string | null,"id": string,"input_tokens": number | null,"job_type": string | null,"latency_ms": number | null,"model": string | null,"output_tokens": number | null,"status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_usd"?: number | null,"created_at"?: string | null,"error"?: string | null,"id"?: string,"input_tokens"?: number | null,"job_type"?: string | null,"latency_ms"?: number | null,"model"?: string | null,"output_tokens"?: number | null,"status"?: string | null
                  }
                  Update: {
                    "cost_usd"?: number | null,"created_at"?: string | null,"error"?: string | null,"id"?: string,"input_tokens"?: number | null,"job_type"?: string | null,"latency_ms"?: number | null,"model"?: string | null,"output_tokens"?: number | null,"status"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"app_config": {
                  Row: {
                    "key": string,"updated_at": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"appreciation_notes": {
                  Row: {
                    "created_at": string | null,"from_user": string | null,"id": string,"note": string | null,"read_at": string | null,"response_id": string | null,"to_user": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"from_user"?: string | null,"id"?: string,"note"?: string | null,"read_at"?: string | null,"response_id"?: string | null,"to_user"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"from_user"?: string | null,"id"?: string,"note"?: string | null,"read_at"?: string | null,"response_id"?: string | null,"to_user"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "appreciation_notes_from_user_fkey"
      columns: ["from_user"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "appreciation_notes_from_user_fkey"
      columns: ["from_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appreciation_notes_response_id_fkey"
      columns: ["response_id"]
isOneToOne: false
      referencedRelation: "responses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appreciation_notes_to_user_fkey"
      columns: ["to_user"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "appreciation_notes_to_user_fkey"
      columns: ["to_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"blocks": {
                  Row: {
                    "blocked": string,"blocker": string,"created_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked": string,"blocker": string,"created_at"?: string | null
                  }
                  Update: {
                    "blocked"?: string,"blocker"?: string,"created_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_blocked_fkey"
      columns: ["blocked"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "blocks_blocked_fkey"
      columns: ["blocked"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocker_fkey"
      columns: ["blocker"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "blocks_blocker_fkey"
      columns: ["blocker"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cafes": {
                  Row: {
                    "active": boolean | null,"address": string | null,"capacity": number | null,"city_id": string | null,"id": string,"is_partner": boolean | null,"lat": number | null,"lng": number | null,"name": string,"offer": string | null,"opening_hours": Json | null,"price_band": string | null,"qr_secret": string | null,"tags": (string)[] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean | null,"address"?: string | null,"capacity"?: number | null,"city_id"?: string | null,"id"?: string,"is_partner"?: boolean | null,"lat"?: number | null,"lng"?: number | null,"name": string,"offer"?: string | null,"opening_hours"?: Json | null,"price_band"?: string | null,"qr_secret"?: string | null,"tags"?: (string)[] | null
                  }
                  Update: {
                    "active"?: boolean | null,"address"?: string | null,"capacity"?: number | null,"city_id"?: string | null,"id"?: string,"is_partner"?: boolean | null,"lat"?: number | null,"lng"?: number | null,"name"?: string,"offer"?: string | null,"opening_hours"?: Json | null,"price_band"?: string | null,"qr_secret"?: string | null,"tags"?: (string)[] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cafes_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"circle_health": {
                  Row: {
                    "circle_id": string,"day": string,"score": number | null,"signals": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id": string,"day": string,"score"?: number | null,"signals"?: Json | null
                  }
                  Update: {
                    "circle_id"?: string,"day"?: string,"score"?: number | null,"signals"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "circle_health_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                },"circle_members": {
                  Row: {
                    "accepted_at": string | null,"circle_id": string,"declined_at": string | null,"joined_at": string | null,"last_active_at": string | null,"paused_until": string | null,"shared_interests": (string)[] | null,"status": Database["public"]['Enums']["member_status"] | null,"user_id": string,"why_fit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"circle_id": string,"declined_at"?: string | null,"joined_at"?: string | null,"last_active_at"?: string | null,"paused_until"?: string | null,"shared_interests"?: (string)[] | null,"status"?: Database["public"]['Enums']["member_status"] | null,"user_id": string,"why_fit"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"circle_id"?: string,"declined_at"?: string | null,"joined_at"?: string | null,"last_active_at"?: string | null,"paused_until"?: string | null,"shared_interests"?: (string)[] | null,"status"?: Database["public"]['Enums']["member_status"] | null,"user_id"?: string,"why_fit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "circle_members_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "circle_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "circle_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"circle_messages": {
                  Row: {
                    "body": string | null,"circle_id": string | null,"created_at": string | null,"deleted_at": string | null,"id": string,"kind": string | null,"media_path": string | null,"moderation": Database["public"]['Enums']["moderation_status"] | null,"reply_to": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"circle_id"?: string | null,"created_at"?: string | null,"deleted_at"?: string | null,"id"?: string,"kind"?: string | null,"media_path"?: string | null,"moderation"?: Database["public"]['Enums']["moderation_status"] | null,"reply_to"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"circle_id"?: string | null,"created_at"?: string | null,"deleted_at"?: string | null,"id"?: string,"kind"?: string | null,"media_path"?: string | null,"moderation"?: Database["public"]['Enums']["moderation_status"] | null,"reply_to"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "circle_messages_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "circle_messages_reply_to_fkey"
      columns: ["reply_to"]
isOneToOne: false
      referencedRelation: "circle_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "circle_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "circle_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"circles": {
                  Row: {
                    "backfill_until": string | null,"city_id": string | null,"closed_at": string | null,"created_at": string | null,"graduated_at": string | null,"id": string,"invite_deadline": string | null,"is_demo": boolean | null,"name": string | null,"permanent_votes": Json | null,"season_starts_on": string | null,"started_at": string | null,"status": Database["public"]['Enums']["circle_status"] | null,"type": Database["public"]['Enums']["circle_type"] | null,"vibe": Json | null,"video_unlocks_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "backfill_until"?: string | null,"city_id"?: string | null,"closed_at"?: string | null,"created_at"?: string | null,"graduated_at"?: string | null,"id"?: string,"invite_deadline"?: string | null,"is_demo"?: boolean | null,"name"?: string | null,"permanent_votes"?: Json | null,"season_starts_on"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["circle_status"] | null,"type"?: Database["public"]['Enums']["circle_type"] | null,"vibe"?: Json | null,"video_unlocks_at"?: string | null
                  }
                  Update: {
                    "backfill_until"?: string | null,"city_id"?: string | null,"closed_at"?: string | null,"created_at"?: string | null,"graduated_at"?: string | null,"id"?: string,"invite_deadline"?: string | null,"is_demo"?: boolean | null,"name"?: string | null,"permanent_votes"?: Json | null,"season_starts_on"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["circle_status"] | null,"type"?: Database["public"]['Enums']["circle_type"] | null,"vibe"?: Json | null,"video_unlocks_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "circles_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"cities": {
                  Row: {
                    "country": string,"id": string,"is_open": boolean | null,"name": string,"pool_target": number | null,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "country": string,"id"?: string,"is_open"?: boolean | null,"name": string,"pool_target"?: number | null,"timezone": string
                  }
                  Update: {
                    "country"?: string,"id"?: string,"is_open"?: boolean | null,"name"?: string,"pool_target"?: number | null,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"daily_prompts": {
                  Row: {
                    "allowed_kinds": (Database["public"]['Enums']["response_kind"])[] | null,"circle_id": string | null,"day_number": number,"drops_at": string,"expires_at": string,"host_id": string | null,"id": string,"source": string | null,"text": string,"theme": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allowed_kinds"?: (Database["public"]['Enums']["response_kind"])[] | null,"circle_id"?: string | null,"day_number": number,"drops_at": string,"expires_at": string,"host_id"?: string | null,"id"?: string,"source"?: string | null,"text": string,"theme"?: string | null
                  }
                  Update: {
                    "allowed_kinds"?: (Database["public"]['Enums']["response_kind"])[] | null,"circle_id"?: string | null,"day_number"?: number,"drops_at"?: string,"expires_at"?: string,"host_id"?: string | null,"id"?: string,"source"?: string | null,"text"?: string,"theme"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_prompts_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "daily_prompts_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "daily_prompts_host_id_fkey"
      columns: ["host_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"device_tokens": {
                  Row: {
                    "platform": string | null,"token": string,"updated_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "platform"?: string | null,"token": string,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "platform"?: string | null,"token"?: string,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "device_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "device_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"erasure_requests": {
                  Row: {
                    "at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"user_id": string
                  }
                  Update: {
                    "at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "erasure_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "erasure_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"feedback": {
                  Row: {
                    "circle_id": string | null,"closeness": number | null,"created_at": string | null,"id": string,"moment": string | null,"note": string | null,"user_id": string | null,"would_meet_again": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id"?: string | null,"closeness"?: number | null,"created_at"?: string | null,"id"?: string,"moment"?: string | null,"note"?: string | null,"user_id"?: string | null,"would_meet_again"?: Json | null
                  }
                  Update: {
                    "circle_id"?: string | null,"closeness"?: number | null,"created_at"?: string | null,"id"?: string,"moment"?: string | null,"note"?: string | null,"user_id"?: string | null,"would_meet_again"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feedback_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "feedback_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"interests_catalog": {
                  Row: {
                    "category": string,"label": string,"slug": string,"sort": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"label": string,"slug": string,"sort"?: number | null
                  }
                  Update: {
                    "category"?: string,"label"?: string,"slug"?: string,"sort"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"match_pool": {
                  Row: {
                    "city_id": string | null,"declines": number | null,"joined_at": string | null,"priority": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id"?: string | null,"declines"?: number | null,"joined_at"?: string | null,"priority"?: number | null,"user_id": string
                  }
                  Update: {
                    "city_id"?: string | null,"declines"?: number | null,"joined_at"?: string | null,"priority"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_pool_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_pool_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "match_pool_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"matching_runs": {
                  Row: {
                    "city_id": string | null,"created_at": string | null,"finished_at": string | null,"id": string,"requested_by": string | null,"result": Json | null,"status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id"?: string | null,"created_at"?: string | null,"finished_at"?: string | null,"id"?: string,"requested_by"?: string | null,"result"?: Json | null,"status"?: string | null
                  }
                  Update: {
                    "city_id"?: string | null,"created_at"?: string | null,"finished_at"?: string | null,"id"?: string,"requested_by"?: string | null,"result"?: Json | null,"status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "matching_runs_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"meetup_rsvps": {
                  Row: {
                    "checked_in_at": string | null,"meetup_id": string,"mood": number | null,"note": string | null,"response": string | null,"safety_pulse": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_in_at"?: string | null,"meetup_id": string,"mood"?: number | null,"note"?: string | null,"response"?: string | null,"safety_pulse"?: number | null,"user_id": string
                  }
                  Update: {
                    "checked_in_at"?: string | null,"meetup_id"?: string,"mood"?: number | null,"note"?: string | null,"response"?: string | null,"safety_pulse"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meetup_rsvps_meetup_id_fkey"
      columns: ["meetup_id"]
isOneToOne: false
      referencedRelation: "meetups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetup_rsvps_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "meetup_rsvps_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"meetups": {
                  Row: {
                    "activity_deck": Json | null,"cafe_id": string | null,"circle_id": string | null,"id": string,"options": Json | null,"scheduled_at": string | null,"season_id": string | null,"slot_votes": NonNullable<Json>,"status": Database["public"]['Enums']["meetup_status"] | null,"theme": string | null,"week_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_deck"?: Json | null,"cafe_id"?: string | null,"circle_id"?: string | null,"id"?: string,"options"?: Json | null,"scheduled_at"?: string | null,"season_id"?: string | null,"slot_votes"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["meetup_status"] | null,"theme"?: string | null,"week_no": number
                  }
                  Update: {
                    "activity_deck"?: Json | null,"cafe_id"?: string | null,"circle_id"?: string | null,"id"?: string,"options"?: Json | null,"scheduled_at"?: string | null,"season_id"?: string | null,"slot_votes"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["meetup_status"] | null,"theme"?: string | null,"week_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "meetups_cafe_id_fkey"
      columns: ["cafe_id"]
isOneToOne: false
      referencedRelation: "cafes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetups_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetups_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"memory_consents": {
                  Row: {
                    "circle_id": string,"include_answers": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id": string,"include_answers"?: boolean,"user_id": string
                  }
                  Update: {
                    "circle_id"?: string,"include_answers"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memory_consents_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memory_consents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "memory_consents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"memory_items": {
                  Row: {
                    "caption": string | null,"circle_id": string | null,"created_at": string | null,"id": string,"kind": string | null,"media_path": string | null,"ref_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string | null,"circle_id"?: string | null,"created_at"?: string | null,"id"?: string,"kind"?: string | null,"media_path"?: string | null,"ref_id"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "caption"?: string | null,"circle_id"?: string | null,"created_at"?: string | null,"id"?: string,"kind"?: string | null,"media_path"?: string | null,"ref_id"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "memory_items_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memory_items_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "memory_items_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_events": {
                  Row: {
                    "action": string | null,"categories": Json | null,"content_id": string | null,"content_type": string | null,"created_at": string | null,"id": string,"provider": string | null,"severity": number | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action"?: string | null,"categories"?: Json | null,"content_id"?: string | null,"content_type"?: string | null,"created_at"?: string | null,"id"?: string,"provider"?: string | null,"severity"?: number | null,"user_id"?: string | null
                  }
                  Update: {
                    "action"?: string | null,"categories"?: Json | null,"content_id"?: string | null,"content_type"?: string | null,"created_at"?: string | null,"id"?: string,"provider"?: string | null,"severity"?: number | null,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"category": string | null,"data": Json | null,"dedupe_key": string | null,"id": string,"read_at": string | null,"send_at": string | null,"sent_at": string | null,"title": string | null,"type": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"category"?: string | null,"data"?: Json | null,"dedupe_key"?: string | null,"id"?: string,"read_at"?: string | null,"send_at"?: string | null,"sent_at"?: string | null,"title"?: string | null,"type"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"category"?: string | null,"data"?: Json | null,"dedupe_key"?: string | null,"id"?: string,"read_at"?: string | null,"send_at"?: string | null,"sent_at"?: string | null,"title"?: string | null,"type"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pricing": {
                  Row: {
                    "amount_cents": number,"country": string,"currency": string,"id": string,"product": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"country": string,"currency": string,"id"?: string,"product": string
                  }
                  Update: {
                    "amount_cents"?: number,"country"?: string,"currency"?: string,"id"?: string,"product"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "age_pref_range": number | null,"availability": Json | null,"avatar_key": string | null,"budget_band": string | null,"circle_pref": Database["public"]['Enums']["circle_type"] | null,"city_id": string | null,"consented_at": string | null,"created_at": string | null,"date_of_birth": string | null,"first_name": string,"gender": string | null,"goals": (string)[] | null,"id": string,"interest_embedding": string | null,"interest_text": string | null,"interests": (string)[] | null,"is_demo": boolean | null,"language": string | null,"languages": (string)[] | null,"notif_prefs": Json | null,"notify_time": string | null,"onboarding_done": boolean | null,"onboarding_draft": Json | null,"onboarding_step": number | null,"personality": Json | null,"phone": string | null,"photo_path": string | null,"pronouns": string | null,"quiet_end": string | null,"quiet_start": string | null,"role": Database["public"]['Enums']["user_role"] | null,"status": string | null,"strikes": number | null,"suspended_until": string | null,"terms_version": string | null,"timezone": string | null,"values_vec": Json | null,"verified": boolean | null,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "age_pref_range"?: number | null,"availability"?: Json | null,"avatar_key"?: string | null,"budget_band"?: string | null,"circle_pref"?: Database["public"]['Enums']["circle_type"] | null,"city_id"?: string | null,"consented_at"?: string | null,"created_at"?: string | null,"date_of_birth"?: string | null,"first_name"?: string,"gender"?: string | null,"goals"?: (string)[] | null,"id": string,"interest_embedding"?: string | null,"interest_text"?: string | null,"interests"?: (string)[] | null,"is_demo"?: boolean | null,"language"?: string | null,"languages"?: (string)[] | null,"notif_prefs"?: Json | null,"notify_time"?: string | null,"onboarding_done"?: boolean | null,"onboarding_draft"?: Json | null,"onboarding_step"?: number | null,"personality"?: Json | null,"phone"?: string | null,"photo_path"?: string | null,"pronouns"?: string | null,"quiet_end"?: string | null,"quiet_start"?: string | null,"role"?: Database["public"]['Enums']["user_role"] | null,"status"?: string | null,"strikes"?: number | null,"suspended_until"?: string | null,"terms_version"?: string | null,"timezone"?: string | null,"values_vec"?: Json | null,"verified"?: boolean | null,"verified_at"?: string | null
                  }
                  Update: {
                    "age_pref_range"?: number | null,"availability"?: Json | null,"avatar_key"?: string | null,"budget_band"?: string | null,"circle_pref"?: Database["public"]['Enums']["circle_type"] | null,"city_id"?: string | null,"consented_at"?: string | null,"created_at"?: string | null,"date_of_birth"?: string | null,"first_name"?: string,"gender"?: string | null,"goals"?: (string)[] | null,"id"?: string,"interest_embedding"?: string | null,"interest_text"?: string | null,"interests"?: (string)[] | null,"is_demo"?: boolean | null,"language"?: string | null,"languages"?: (string)[] | null,"notif_prefs"?: Json | null,"notify_time"?: string | null,"onboarding_done"?: boolean | null,"onboarding_draft"?: Json | null,"onboarding_step"?: number | null,"personality"?: Json | null,"phone"?: string | null,"photo_path"?: string | null,"pronouns"?: string | null,"quiet_end"?: string | null,"quiet_start"?: string | null,"role"?: Database["public"]['Enums']["user_role"] | null,"status"?: string | null,"strikes"?: number | null,"suspended_until"?: string | null,"terms_version"?: string | null,"timezone"?: string | null,"values_vec"?: Json | null,"verified"?: boolean | null,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"prompts_bank": {
                  Row: {
                    "active": boolean | null,"allowed_kinds": (Database["public"]['Enums']["response_kind"])[] | null,"id": string,"intensity": number | null,"min_day": number,"text": string,"theme": string | null,"week": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean | null,"allowed_kinds"?: (Database["public"]['Enums']["response_kind"])[] | null,"id"?: string,"intensity"?: number | null,"min_day"?: number,"text": string,"theme"?: string | null,"week"?: number | null
                  }
                  Update: {
                    "active"?: boolean | null,"allowed_kinds"?: (Database["public"]['Enums']["response_kind"])[] | null,"id"?: string,"intensity"?: number | null,"min_day"?: number,"text"?: string,"theme"?: string | null,"week"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"reports": {
                  Row: {
                    "created_at": string | null,"details": string | null,"handled_by": string | null,"id": string,"reason": string | null,"reporter": string | null,"resolution": string | null,"status": Database["public"]['Enums']["report_status"] | null,"target_id": string | null,"target_type": string | null,"target_user": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"details"?: string | null,"handled_by"?: string | null,"id"?: string,"reason"?: string | null,"reporter"?: string | null,"resolution"?: string | null,"status"?: Database["public"]['Enums']["report_status"] | null,"target_id"?: string | null,"target_type"?: string | null,"target_user"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"details"?: string | null,"handled_by"?: string | null,"id"?: string,"reason"?: string | null,"reporter"?: string | null,"resolution"?: string | null,"status"?: Database["public"]['Enums']["report_status"] | null,"target_id"?: string | null,"target_type"?: string | null,"target_user"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_reporter_fkey"
      columns: ["reporter"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "reports_reporter_fkey"
      columns: ["reporter"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_target_user_fkey"
      columns: ["target_user"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "reports_target_user_fkey"
      columns: ["target_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"responses": {
                  Row: {
                    "body": string | null,"circle_id": string | null,"created_at": string | null,"duration_sec": number | null,"id": string,"is_late": boolean | null,"kind": Database["public"]['Enums']["response_kind"],"media_path": string | null,"moderation": Database["public"]['Enums']["moderation_status"] | null,"prompt_id": string | null,"transcript": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"circle_id"?: string | null,"created_at"?: string | null,"duration_sec"?: number | null,"id"?: string,"is_late"?: boolean | null,"kind": Database["public"]['Enums']["response_kind"],"media_path"?: string | null,"moderation"?: Database["public"]['Enums']["moderation_status"] | null,"prompt_id"?: string | null,"transcript"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"circle_id"?: string | null,"created_at"?: string | null,"duration_sec"?: number | null,"id"?: string,"is_late"?: boolean | null,"kind"?: Database["public"]['Enums']["response_kind"],"media_path"?: string | null,"moderation"?: Database["public"]['Enums']["moderation_status"] | null,"prompt_id"?: string | null,"transcript"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "responses_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "responses_prompt_id_fkey"
      columns: ["prompt_id"]
isOneToOne: false
      referencedRelation: "daily_prompts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "responses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "responses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ritual_packs": {
                  Row: {
                    "circle_id": string,"ideas": NonNullable<Json>,"month": string
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id": string,"ideas": NonNullable<Json>,"month": string
                  }
                  Update: {
                    "circle_id"?: string,"ideas"?: NonNullable<Json>,"month"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ritual_packs_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                },"season_passes": {
                  Row: {
                    "amount_cents": number | null,"created_at": string | null,"currency": string | null,"id": string,"provider": string | null,"provider_ref": string | null,"season_id": string | null,"status": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number | null,"created_at"?: string | null,"currency"?: string | null,"id"?: string,"provider"?: string | null,"provider_ref"?: string | null,"season_id"?: string | null,"status"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number | null,"created_at"?: string | null,"currency"?: string | null,"id"?: string,"provider"?: string | null,"provider_ref"?: string | null,"season_id"?: string | null,"status"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "season_passes_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "season_passes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "season_passes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"seasons": {
                  Row: {
                    "circle_id": string | null,"created_at": string | null,"id": string,"starts_on": string | null,"status": string | null,"votes": Json | null,"week_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id"?: string | null,"created_at"?: string | null,"id"?: string,"starts_on"?: string | null,"status"?: string | null,"votes"?: Json | null,"week_count"?: number | null
                  }
                  Update: {
                    "circle_id"?: string | null,"created_at"?: string | null,"id"?: string,"starts_on"?: string | null,"status"?: string | null,"votes"?: Json | null,"week_count"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "seasons_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "current_period_end": string | null,"entitlements": Json | null,"plan": string | null,"provider": string | null,"status": string | null,"updated_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "current_period_end"?: string | null,"entitlements"?: Json | null,"plan"?: string | null,"provider"?: string | null,"status"?: string | null,"updated_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "current_period_end"?: string | null,"entitlements"?: Json | null,"plan"?: string | null,"provider"?: string | null,"status"?: string | null,"updated_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"trusted_contacts": {
                  Row: {
                    "id": string,"name": string | null,"phone": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"name"?: string | null,"phone"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "id"?: string,"name"?: string | null,"phone"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trusted_contacts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "trusted_contacts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"verifications": {
                  Row: {
                    "created_at": string | null,"id": string,"note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"selfie_path": string,"status": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"id"?: string,"note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"selfie_path": string,"status"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"id"?: string,"note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"selfie_path"?: string,"status"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "verifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "circle_member_public"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "verifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"video_sessions": {
                  Row: {
                    "circle_id": string | null,"ended_at": string | null,"id": string,"participants": Json | null,"room_name": string | null,"started_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id"?: string | null,"ended_at"?: string | null,"id"?: string,"participants"?: Json | null,"room_name"?: string | null,"started_at"?: string | null
                  }
                  Update: {
                    "circle_id"?: string | null,"ended_at"?: string | null,"id"?: string,"participants"?: Json | null,"room_name"?: string | null,"started_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_sessions_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "circle_member_public": {
                  Row: {
                    "avatar_key": string | null,"circle_id": string,"first_name": string,"has_photo": boolean | null,"interests": (string)[] | null,"is_me": boolean | null,"joined_at": string | null,"photo_path": string | null,"shared_interests": (string)[] | null,"status": Database["public"]['Enums']["member_status"] | null,"user_id": string,"why_fit": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "circle_members_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "activate_circle":
{ Args: { "p_circle": string }; Returns: undefined
                           },
"add_memory_item":
{ Args: { "p_body"?: string,"p_circle": string,"p_kind": string,"p_media_path"?: string }; Returns: string
                           },
"admin_apply_matching":
{ Args: { "p_city": string,"p_groups": Json,"p_run"?: string }; Returns: number
                           },
"admin_backfill":
{ Args: { "p_circle": string,"p_shared"?: (string)[],"p_user": string,"p_why"?: string }; Returns: undefined
                           },
"admin_get_candidates":
{ Args: { "p_ids": (string)[] }; Returns: Json
                           },
"admin_get_match_pool":
{ Args: { "p_city": string }; Returns: Json
                           },
"admin_list_cafes":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_list_reports":
{ Args: { "p_status"?: string }; Returns: Json
                           },
"admin_list_verifications":
{ Args: { "p_status"?: string }; Returns: Json
                           },
"admin_open_circles":
{ Args: { "p_city": string }; Returns: Json
                           },
"admin_reset_time":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_resolve_report":
{ Args: { "p_action": string,"p_id": string }; Returns: undefined
                           },
"admin_review_verification":
{ Args: { "p_approve": boolean,"p_id": string,"p_note"?: string }; Returns: undefined
                           },
"admin_run_matching":
{ Args: { "p_city": string }; Returns: Json
                           },
"admin_set_time_multiplier":
{ Args: { "p_jump_days"?: number,"p_multiplier": number }; Returns: Json
                           },
"admin_set_user_status":
{ Args: { "p_action": string,"p_user": string }; Returns: undefined
                           },
"allowed_kinds_for_day":
{ Args: { "p_day": number,"p_kinds": (Database["public"]['Enums']["response_kind"])[] }; Returns: (Database["public"]['Enums']["response_kind"])[]
                           },
"apply_entitlement":
{ Args: { "p_active": boolean,"p_amount"?: number,"p_currency"?: string,"p_period_end"?: string,"p_product": string,"p_provider": string,"p_ref": string,"p_season": string,"p_user": string }; Returns: undefined
                           },
"apply_user_sanction":
{ Args: { "p_action": string,"p_user": string }; Returns: undefined
                           },
"begin_erasure":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"block_user":
{ Args: { "p_user": string }; Returns: undefined
                           },
"build_activity_deck":
{ Args: { "p_meetup": string }; Returns: Json
                           },
"build_ritual_pack":
{ Args: { "p_circle": string }; Returns: undefined
                           },
"check_in":
{ Args: { "p_code": string,"p_id": string,"p_lat"?: number,"p_lng"?: number }; Returns: undefined
                           },
"circle_day":
{ Args: { "c": string }; Returns: number
                           },
"config_flag":
{ Args: { "p_key": string }; Returns: boolean
                           },
"config_int":
{ Args: { "p_default": number,"p_key": string }; Returns: number
                           },
"confirm_meetup":
{ Args: { "p_id": string }; Returns: undefined
                           },
"create_circles_from_groups":
{ Args: { "p_city": string,"p_groups": Json,"p_run"?: string }; Returns: number
                           },
"current_prompt_id":
{ Args: { "p_circle": string }; Returns: string
                           },
"delete_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"delete_message":
{ Args: { "p_id": string }; Returns: undefined
                           },
"dev_promote_self":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"dispatch_notifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"dissolve_circle":
{ Args: { "p_circle": string }; Returns: undefined
                           },
"effective_now":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"erasing_now":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"expired_media":
{ Args: { "p_days"?: number }; Returns: {
              "bucket": string,"path": string
            }[]
                           },
"export_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"generate_due_prompts":
{ Args: { "p_circle"?: string }; Returns: number
                           },
"get_circle_home":
{ Args: { "p_circle": string }; Returns: Json
                           },
"get_circle_insights":
{ Args: { "p_circle": string }; Returns: Json
                           },
"get_graduation":
{ Args: { "p_circle": string }; Returns: Json
                           },
"get_meetup":
{ Args: { "p_id": string }; Returns: Json
                           },
"get_memory_book":
{ Args: { "p_circle": string }; Returns: Json
                           },
"get_my_appreciation_notes":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_blocks":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_circles":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_my_host_duty":
{ Args: { "p_circle": string }; Returns: Json
                           },
"get_my_reports":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_pool_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_prompt_days":
{ Args: { "p_circle": string }; Returns: Json
                           },
"get_season":
{ Args: { "p_circle": string }; Returns: Json
                           },
"get_time_state":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_today_prompt":
{ Args: { "p_circle": string,"p_day"?: number }; Returns: Json
                           },
"get_verification_status":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"has_answered":
{ Args: { "p": string }; Returns: boolean
                           },
"has_season_pass":
{ Args: { "p_season": string,"p_user": string }; Returns: boolean
                           },
"host_prompt_options":
{ Args: { "p_circle": string,"p_day": number }; Returns: Json
                           },
"host_set_prompt":
{ Args: { "p_circle": string,"p_day": number,"p_text": string }; Returns: undefined
                           },
"in_quiet_hours":
{ Args: { "p_user": string }; Returns: boolean
                           },
"invite_to_circle":
{ Args: { "p_circle": string,"p_shared"?: (string)[],"p_user": string,"p_why"?: string }; Returns: undefined
                           },
"is_active_member":
{ Args: { "c": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_blocked_between":
{ Args: { "a": string,"b": string }; Returns: boolean
                           },
"is_circle_member":
{ Args: { "c": string }; Returns: boolean
                           },
"is_plus":
{ Args: { "p_user": string }; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"leave_circle":
{ Args: { "p_circle": string }; Returns: undefined
                           },
"lift_suspensions":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"mark_notes_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: undefined
                           },
"match_pool_candidates":
{ Args: { "p_city": string }; Returns: Json
                           },
"media_readable":
{ Args: { "obj_name": string }; Returns: boolean
                           },
"meetup_options":
{ Args: { "p_circle": string,"p_week": number,"p_week_start": string }; Returns: Json
                           },
"meters_between":
{ Args: { "lat1": number,"lat2": number,"lng1": number,"lng2": number }; Returns: number
                           },
"mock_purchase":
{ Args: { "p_product": string,"p_season"?: string }; Returns: undefined
                           },
"moderation_screen":
{ Args: { "p_day": number,"p_text": string }; Returns: Record<string, unknown>
                           },
"monthly_ritual_packs":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"my_entitlements":
{ Args: { "p_circle"?: string }; Returns: Json
                           },
"my_files":
{ Args: Record<PropertyKey, never>; Returns: {
              "bucket": string,"path": string
            }[]
                           },
"my_meetup":
{ Args: { "p_id": string }; Returns: {
              "activity_deck": Json | null,
"cafe_id": string | null,
"circle_id": string | null,
"id": string,
"options": Json | null,
"scheduled_at": string | null,
"season_id": string | null,
"slot_votes": NonNullable<Json>,
"status": Database["public"]['Enums']["meetup_status"] | null,
"theme": string | null,
"week_no": number
            }
                          SetofOptions: {
        from: "*"
        to: "meetups"
        isOneToOne: true
        isSetofReturn: false
      } },
"notify_user":
{ Args: { "p_body": string,"p_category": string,"p_data"?: Json,"p_dedupe"?: string,"p_send_at"?: string,"p_title": string,"p_type": string,"p_user": string }; Returns: undefined
                           },
"pause_membership":
{ Args: { "p_circle": string,"p_days": number }; Returns: undefined
                           },
"photo_visible_to_me":
{ Args: { "owner": string }; Returns: boolean
                           },
"post_message":
{ Args: { "p_body"?: string,"p_circle": string,"p_kind"?: string,"p_media_path"?: string,"p_reply_to"?: string }; Returns: Json
                           },
"pricing_for_me":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"process_circle_invites":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"process_milestones":
{ Args: { "p_circle"?: string }; Returns: number
                           },
"process_paused_members":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"record_consent":
{ Args: { "p_terms_version": string }; Returns: undefined
                           },
"register_device_token":
{ Args: { "p_platform": string,"p_token": string }; Returns: undefined
                           },
"remove_memory_item":
{ Args: { "p_id": string }; Returns: undefined
                           },
"report_content":
{ Args: { "p_details"?: string,"p_reason": string,"p_target_id": string,"p_target_type": string,"p_target_user": string }; Returns: string
                           },
"require_user":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"respond_to_circle_invite":
{ Args: { "p_accept": boolean,"p_circle": string }; Returns: Json
                           },
"resume_membership":
{ Args: { "p_circle": string }; Returns: undefined
                           },
"reveal_day":
{ Args: { "p_key": string }; Returns: number
                           },
"rsvp_meetup":
{ Args: { "p_id": string,"p_response": string }; Returns: undefined
                           },
"run_health_check":
{ Args: { "p_circle"?: string }; Returns: number
                           },
"run_maintenance":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"save_onboarding_draft":
{ Args: { "p_data": Json,"p_step": number }; Returns: undefined
                           },
"schedule_prompt_notifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"season_tick":
{ Args: { "p_circle"?: string }; Returns: number
                           },
"send_appreciation":
{ Args: { "p_note": string,"p_response": string }; Returns: Json
                           },
"set_date_of_birth":
{ Args: { "p_dob": string }; Returns: undefined
                           },
"set_memory_consent":
{ Args: { "p_circle": string,"p_include": boolean }; Returns: undefined
                           },
"sos":
{ Args: { "p_meetup"?: string }; Returns: Json
                           },
"start_extra_season":
{ Args: { "p_circle": string }; Returns: undefined
                           },
"submit_onboarding":
{ Args: { "p_embedding"?: (number)[],"p_payload": Json }; Returns: Json
                           },
"submit_reflection":
{ Args: { "p_id": string,"p_mood": number,"p_note"?: string,"p_safety": number }; Returns: undefined
                           },
"submit_response":
{ Args: { "p_body"?: string,"p_duration"?: number,"p_kind": Database["public"]['Enums']["response_kind"],"p_media_path"?: string,"p_prompt": string }; Returns: Json
                           },
"submit_verification":
{ Args: { "p_selfie_path": string }; Returns: string
                           },
"system_message":
{ Args: { "p_body": string,"p_circle": string }; Returns: undefined
                           },
"tick_circle":
{ Args: { "p_circle": string }; Returns: undefined
                           },
"tick_season":
{ Args: { "p_circle": string }; Returns: undefined
                           },
"unblock_user":
{ Args: { "p_user": string }; Returns: undefined
                           },
"unread_notification_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"video_access":
{ Args: { "p_circle": string }; Returns: Json
                           },
"vote_meetup":
{ Args: { "p_id": string,"p_option": string }; Returns: undefined
                           },
"vote_permanent":
{ Args: { "p_circle": string,"p_yes": boolean }; Returns: undefined
                           },
"vote_season":
{ Args: { "p_circle": string,"p_yes": boolean }; Returns: Json
                           },
"week_meetup_theme":
{ Args: { "p_week": number }; Returns: string
                           },
"week_theme":
{ Args: { "p_day": number }; Returns: string
                           }
          }
          Enums: {
            "circle_status": "forming"|"accepting"|"online_phase"|"season"|"permanent"|"paused"|"closed","circle_type": "mixed"|"women_only"|"men_only","meetup_status": "proposed"|"voting"|"confirmed"|"completed"|"cancelled","member_status": "invited"|"active"|"paused"|"left"|"removed","moderation_status": "pending"|"approved"|"flagged"|"removed","report_status": "open"|"reviewing"|"actioned"|"dismissed","response_kind": "text"|"voice"|"photo"|"video","user_role": "user"|"moderator"|"admin"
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
  "public": {
          Enums: {
            "circle_status": ["forming", "accepting", "online_phase", "season", "permanent", "paused", "closed"],"circle_type": ["mixed", "women_only", "men_only"],"meetup_status": ["proposed", "voting", "confirmed", "completed", "cancelled"],"member_status": ["invited", "active", "paused", "left", "removed"],"moderation_status": ["pending", "approved", "flagged", "removed"],"report_status": ["open", "reviewing", "actioned", "dismissed"],"response_kind": ["text", "voice", "photo", "video"],"user_role": ["user", "moderator", "admin"]
          }
        }
} as const
