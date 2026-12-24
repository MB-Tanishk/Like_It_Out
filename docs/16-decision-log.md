# Architecture and product decision log

| ID | Status | Decision or question |
| --- | --- | --- |
| D-01 | Confirmed by owner | Open project with no cash charges, subscriptions or paid tiers. Members list already-published public posts and earn points from eligible tasks on other members’ posts |
| D-02 | Confirmed by owner | Start each user at 100 coins. Each eligible like or share transfers 2 coins from the post owner to the participant |
| D-03 | Approved for Phase One, 3 December 2026 | Modular monolith with Next.js App Router, React and TypeScript, Supabase PostgreSQL and Supabase Auth, SQL migrations and generated types. Confirm hosting and whether an ORM is needed |
| D-04 | Confirmed by owner, 24 December 2026 | Enable all 11 India-available platforms (`instagram`, `facebook`, `youtube`, `threads`, `linkedin`, `snapchat`, `pinterest`, `reddit`, `x`, `moj`, `sharechat`; hide `tiktok` for India). Hybrid verification: **Owner-Verified 24h Escrow** for external Like/Share on eligible platforms; **In-App Feedback (+2 coins)** only on YouTube & X. OAuth linking for **Instagram (live), Facebook, and YouTube** only in v1 (other platforms added after their OAuth is built). |
| D-05 | Confirmed by owner, 24 December 2026 | All eligible actions (`eligible_like`, `eligible_share`, `in_app_feedback`) pay **+2 coins** once per `(campaign, participant, action)`. **No daily earning cap** in v1. |
| D-06 | Confirmed by owner, 24 December 2026 | **Unlimited Coin Economy (v2):** Publishing, pausing, and removing posts is **FREE (`0 coins` locked)**. Posts receive **unlimited likes/shares/feedback** regardless of the owner's wallet balance. Every eligible action credits **`+2 coins`** to the participant from system issuance with balanced double-entry ledger entries. |
| D-10 | Open | Confirm the license for the open project |
| D-07 | Confirmed by owner, 24 December 2026 | **Unique canonical URL globally.** Pausing/removing refunds unused escrow and cancels pending claims. Fake-claim disputes use the **3-Strike Trust Rule**: revert pending +2 coins to owner; **3 flags → 48h earning cooldown + moderator review**. |
| D-08 | Open | Confirm age policy, privacy and retention before beta enrollment |
| D-09 | Open | Set beta targets for active members, first task completion, repeat listings and moderation workload |

Record the approver, date and rationale for accepted decisions. Update linked product, wallet, API and testing docs together when terms change.

Phase One implementation was approved by the project owner on 3 December 2026. Supabase provides Auth and PostgreSQL for the initial foundation. Hosting and the platform and funding decisions remain open.

Hosting proposal under D-03 is documented in the [Supabase and Oracle Cloud plan](19-hosting-plan.md). The initial identity migration was applied to the hosted Supabase project on 3 December 2026. OCI provisioning remains pending.

On 4 December 2026, the hosted Supabase project was configured for closed signup and brought through the pilot migrations. OCI provisioning, the public origin and delivery configuration remain pending.
