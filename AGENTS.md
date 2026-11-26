<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Patron suggestions use a browser-safe, sourced fixed-date municipality registry and terminal address matching; persistence remains an explicit per-location confirmation so suggestions never overwrite saved configuration.
- Access rules live in the database (RLS + security definer functions), never only in the UI: the lead role must be blocked server-side.
- Location config (service-window hours, role offsets) is stored per `location_config_versions` row; shifts store concrete instants, so editing config never rewrites past shifts.
- Edits to shifts in confirmed weeks go through the `apply_shift_change` RPC, which sets the required reason; direct updates are rejected by trigger.
- Wizard presets live in `src/lib/presets.ts`; each wizard step writes directly to the database so the wizard can resume anywhere.
- Location templates are stored as a JSON snapshot per tenant and applied additively (only missing departments/windows are created). Why: reuse across locations without overwriting existing setup.
- Calendar rotation rules are a per-location `locations.schedule_rules` JSON merged with defaults in `src/lib/autoassign.ts`; assignment stays a pure function tested in autoassign.test.ts. Why: rules differ per restaurant and must be testable without the database.
- Employee roles carry a level (1 principale, 2 supporto, 3 estrema necessità); level-3 roles are used by autoassign only when no one else can cover. Key-role evenings are scheduled first and split in proportion to contract hours. Why: fair rotation and late re-entry after closing.
- Autoassign balances fixed contracts by % of plannable hours done (shift-count leveling only for flexible kinds); employees.split_days_target steers how many full days (lunch+dinner) a person gets. Why: fixed hours are paid anyway, and people trade split days for more days off.
- Flexible contracts (chiamata, collaboratori; tirocinanti and stagisti count as fixed-hour) are candidates only when no fixed-contract employee can take the shift in that pass. Why: contract hours already paid always come first.
- The close→open rule only vetoes when real rest is below minRestHours minus a 30-min tolerance (otherwise a score penalty); fixed contracts far from their hours bypass the key-role anti-waste veto. Why: end times vary and paid contract hours come before collaborators.
- Staff access is granted only through `tenant_invitations` + the `accept_invitation` RPC (email must match the signed-in user); the token is carried via /invito → /auth in sessionStorage. Why: membership and roles stay server-side.
- Time clock: punches are written only by security-definer RPCs (`clock_scan` for the rotating QR shown by a registered kiosk device, `kiosk_pin_punch` for the PIN fallback); kiosk devices authenticate with a hashed device token, never a staff session. Why: an unattended tablet must hold no privileges.
- Kiosk mode is an app-level lock (localStorage flag enforced by KioskGuard in __root) unlocked with the per-location kiosk PIN; it never locks the rest of the device. Per-location clock rules live in `locations.clock_settings`.
- Users with the `employee` role land on /me and only see their own data (RLS on time_entries, leave, employee_documents, hr-docs storage); invitations are created from the person's card in Anagrafica.
