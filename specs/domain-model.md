# Domain Model

> The money rules below are current. "Authenticated User" wording is older than ADR-029: there is no
> account, and the User is the owner of the notebook on the phone.

## Entities

- **User** — the authenticated account owner. All owned data is scoped to a User.
- **Person** — someone the User exchanges money with (not a User of the app themselves).
- **Occasion** — a social event context for one or more transactions (e.g. a wedding). A
  Transaction's link to an Occasion is optional (see below).
- **Transaction** — a single record of money moving between the User and a Person, in one
  direction, on one date.

## Transaction direction

- **RECEIVED** — another person gave money to the current user.
- **PAID** — the current user gave money to another person.

There is no third direction. Direction is one of exactly these two values.

## Transactions are the financial source of truth

Balances are **derived**, never stored as an independently-editable value (Constitution Principle
III). A person's balance is always recomputed (conceptually) from their transaction history.

## Balance formula (authoritative)

```
balance = total_received - total_paid
```

Where `total_received` is the sum of RECEIVED transaction amounts for a Person, and `total_paid` is
the sum of PAID transaction amounts for the same Person.

## Semantic meaning of balance

- **Positive balance** — net money has flowed from the Person to the User; the User has received
  more than they've paid that Person. Colloquially: the Person has given the User more than the
  User has given back.
- **Negative balance** — net money has flowed from the User to the Person; the User has paid more
  than they've received from that Person.
- **Zero balance** — received and paid are equal; nothing outstanding either way.

## Arabic UI wording — presentation, not semantics

Arabic phrasing such as:

- ليك فلوس
- عليك فلوس
- خالص
- عنده
- عليك

may read ambiguously depending on whether it's shown in a list context or a detail context (e.g.
"whose perspective" a phrase implies can shift). **The balance formula above is authoritative.**
Any such wording is a presentation/localization concern (see `specs/localization.md`) and must be
made to consistently express the same underlying sign/magnitude as the formula — wording must
never be allowed to redefine or contradict the financial semantics. Inconsistent wording across
list vs. detail views is a bug to fix in copy, not a reason to reinterpret the formula.

Approved mapping (2026-12-03, `specs/005-transactions/spec.md` FR-030, current authority): positive
balance = the user owes the person (`عليك` / `عليك فلوس`, red `paid` family); negative = the person
owes the user (`عنده` / `ليك فلوس`, green `received` family); zero = `خالص`, neutral.

## Invariants

- `amount` must be positive (a transaction's magnitude is always > 0; direction encodes sign).
- `direction` must be exactly `RECEIVED` or `PAID`.
- A transaction belongs to exactly one authenticated User.
- A transaction references exactly one valid Person (owned by the same User).
- A transaction's Occasion link is **optional** — a transaction MAY exist with no Occasion.
  Users are never forced to create or select an Occasion to record a transaction.
- Balance is never manually edited — it is always computed from transactions.
- Money uses a precision-safe representation (see `specs/data-model.md`) — never raw
  floating-point arithmetic.
- Historical transactions may be edited at any time — there is no editing time window and no
  "closed" Occasion state that blocks editing in MVP (see ADR-015).
- A Person's `name` is not required to be unique — multiple Persons may share the same name.

## Accepted Decisions (formerly Open Questions)

- **Occasion requirement** — optional. A transaction may or may not reference an Occasion. See
  ADR-011.
- **Person uniqueness** — not enforced. Duplicate names are allowed; duplicate detection/merge is
  out of scope for MVP. See ADR-017.
- **Transaction editing window** — none. Transactions remain editable regardless of age, and
  Occasions have no "closed" state in MVP. See ADR-015.
- **Multi-currency** — out of scope. MVP uses one preferred currency per user/profile (default
  EGP); transactions do not carry independent currencies. See ADR-013.
- **Person deletion** — deletes the person's transactions with them. See ADR-033.
- **Transaction audit trail** — none in MVP; `created_at`/`updated_at` are sufficient. See
  ADR-014.
- **Account deletion** — permanent deletion of owned data after explicit confirmation, no
  retention period. See ADR-016 and `specs/security.md`.

These decisions are recorded in detail in `specs/decisions.md` (ADR-011 through ADR-017) and
`specs/data-model.md`/`specs/product.md` where they affect conceptual fields or scope. No further
open questions remain on these topics; new ambiguity should be raised via `/speckit-clarify` on the
relevant feature spec, not resolved silently in code.
