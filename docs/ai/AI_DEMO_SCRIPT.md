# NOVA demo

Use browser mock mode with a clean replay, no live credentials. This is
simulation, not a claim about food safety or real-world donations.

1. Kitchen: open NOVA, choose “Help plan 200 dinner registrations.” Inspect
   existing fictional history and projected estimate 172; confirm to update
   the shared dashboard. Independent kitchen service does not create donation.
2. Donor: existing “Use sample” and submit 45 separate meals (HOLD).
   NOVA “Show my latest donation”; ask what information is missing. Photo
   analysis in browser mock explicitly does not infer contents.
3. Admin: review original manual evidence/cutoff/use-by and approve only
   using the existing reviewer controls. NOVA “Find eligible destinations.”
   Inspect 0 to A, 30 to B, 15 to C, routes and timing. Confirm reservation.
4. Volunteer V1: accept with existing control, ask “Cancel trip” with reason.
   Confirm. Admin sees the resulting event; ask “Replan” and confirm.
   V2 accepts; V1's revoked claim cannot pick up. V2 asks “Confirm pickup”.
5. Shelter B then C: check physical receipt via demo match controls and
   ask “Confirm delivery receipt,” confirming each separately. Until
   receipts complete, meals are not counted as delivered.
6. Recovery: schedule the separate 8 kg material; NOVA “Collect 8 kg”,
   confirm. Record receipt with manual control. Ask “Process 8 kg” and
   confirm. Admin impact shows 45 meals and 8 kg separately.
7. Minimize/reopen, test selected ID follow-up and switch roles. Reset
   via existing dashboard control (clears fictional state).

Live backend follows its own documented domain transitions. Cancellation
reoffers a trip to eligible volunteers; no invented dispatch API. For live
replay use approved synthetic records with valid timestamps, onboarded roles,
recorded service history and actual provider configuration; do not assume the
production ledger has the demo seed.
