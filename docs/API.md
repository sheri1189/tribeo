# Server API (v1)

The app talks to Supabase only. Reads use table `SELECT` under row level security (see `DATABASE_SCHEMA.md`); every write is one of the functions below, called with `supabase.rpc(name, args)`. Sign-up, sign-in, email codes, password reset and sessions are Supabase Auth.

## Errors
A failed call returns a stable code in `message` and, where it applies, the form field in `details`. The app translates the code; it never shows raw database text.

| Code | Meaning |
|---|---|
| `not_signed_in` | No session |
| `account_inactive` | Account is deactivated, pending deletion, suspended or banned |
| `invalid` | The named field failed server validation |
| `taken` | Username already used |
| `under_18` | Date of birth is under 18 |
| `required` | The named field is missing |
| `min_photos` / `max_photos` | 2 to 6 photos |
| `min_interests` | At least 3 interests |
| `incomplete` | Onboarding cannot finish; `details` lists the missing steps |
| `not_found` | Nothing with that id, or you may not see it |

## Account
| Function | Arguments | Result |
|---|---|---|
| `get_my_state` | | `{status, consented, onboarding_done, onboarding_step, first_name, username}` |
| `accept_consents` | `p_version` (`YYYY-MM`) | |
| `deactivate_account` | `p_reason` (`break`, `privacy`, `not_useful`, `safety`, `other`), `p_note?` | |
| `request_account_deletion` | | Erased after 30 days unless reactivated |
| `reactivate_account` | | Undoes deactivation or a pending deletion |

## Onboarding and profile
| Function | Arguments | Result |
|---|---|---|
| `get_my_onboarding` | | Everything you entered, to resume and prefill |
| `check_username` | `p_username` | `true` if valid and free |
| `save_basics` | `p`: `first_name`, `last_name`, `username`, `date_of_birth`, `gender`, `pronouns?`, `bio?`, `occupation?`, `education?`, `relationship_status?`, `show_relationship?`, `hometown?` | |
| `add_photo` | `p_path`, `p_thumb_path` (already uploaded to `photos/<uid>/`) | photo id |
| `delete_photo` | `p_id` | storage paths to remove |
| `reorder_photos` | `p_ids` (all your photos; first is the main one) | |
| `finish_photos` | | |
| `submit_verification` | `p_path` (in `selfies/<uid>/`) | |
| `save_location` | `p`: `country_code`, `city_id`, `latitude?`, `longitude?`, `area?`, `address?`, `max_distance_km` | |
| `save_interests` | `p_ids`, `p_custom` | |
| `save_lifestyle` | `p`: `languages` `[{code, proficiency}]`, `activities`, `indoor_outdoor`, `weekend`, `weekend_text`, `meetup_types`, `availability`, `professional`, `professional_text`, `social_energy`, `smoking`, `drinking` | |
| `save_preferences` | `p`: `age_min`, `age_max`, `max_distance_km`, `show_me`, `preferred_interest_ids`, `who_can_request`, `discoverable`, `distance_visibility`, `profile_visibility`, `who_can_message`, `who_can_follow`, `show_online`, `show_last_seen` | |
| `complete_onboarding` | | |

## Profiles and Discover
| Function | Arguments | Result |
|---|---|---|
| `get_profile` | `p_user` | Public profile as the caller may see it |
| `discover` | `p_filters` (`section`, `age_min`, `age_max`, `max_distance_km`, `gender`, `country_code`, `city_id`, `verified_only`, `active_within_hours`, `interest_ids`, `activities`, `languages`, `days`), `p_limit` (1-20), `p_exclude` | Scored profile cards |
| `record_interaction` | `p_target`, `p_action` (`shown`, `skipped`, `saved`, `not_interested`), `p_reason?` | |
| `undo_skip` | | The restored card, or null |
| `saved_people` / `remove_saved` | `p_target` | People saved for later |
| `save_discovery_filters` | `p` (filter object) | |
| `touch_activity` | | Marks the caller active now |

## Friends, follows and safety
| Function | Arguments | Result |
|---|---|---|
| `send_friend_request` | `p_user`, `p_message?` (200) | request id; `already_friends`, `request_exists`, `not_allowed`, `rate_limited` |
| `respond_friend_request` | `p_id`, `p_accept` | |
| `cancel_friend_request` / `remove_friend` | id | |
| `my_friends` | `p_search?`, `p_mutual_with?` | people with `mutual_friends` |
| `my_friend_requests` | | `{incoming, outgoing}` |
| `follow_user` / `unfollow_user` | `p_user` | `active` or `pending` |
| `respond_follow` | `p_follower`, `p_accept` (false also removes a follower) | |
| `follow_list` | `p_user`, `p_kind` (`followers`, `following`, `requests`) | people |
| `block_user` / `unblock_user` / `blocked_list` | `p_user` | |
| `submit_report` | `p`: `target_type`, `target_id`, `target_user_id?`, `reason`, `details?`, `screenshot_path?` (in `reports/<uid>/`), `also_block?` | report id |

## Invitations and contacts
| Function | Arguments | Result |
|---|---|---|
| `create_invitation` | `p`: `channel`, `recipient_name?`, `recipient_hint?`, `message?` | `{id, token, expires_at}`; the token is not stored |
| `my_invitations` / `revoke_invitation` | `p_id` | |
| `invitation_preview` | `p_token` (works signed out) | `{inviter_name, message, state, own}` |
| `respond_invitation` | `p_token`, `p_accept` | accepting makes you friends; `expired` |
| `match_contacts` | `p_hashes` (SHA-256 of lower-case emails, at most 2000) | members who allow contact discovery |
| `delete_contacts` | | |
