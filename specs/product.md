# Product

> **Partly out of date.** Constitution 2.0.0 removed Supabase, sign-in and server sync (ADR-029).
> Out of date below: authentication, cloud persistence, the "sign in" journey and offline
> synchronization. Today the notebook is on the phone, with an optional Google Drive backup.

## What nuqta is

Nuqta is a personal social-money ledger mobile app.

## Purpose

Help users remember money exchanged with people during social occasions.

Users can record money:
- **received** from a person
- **paid** to a person

## Typical occasions

- weddings
- engagements
- newborn celebrations
- birthdays
- custom occasions

## Core MVP capabilities

- authentication
- persons
- occasions
- transactions
- person balances
- dashboard
- settings
- cloud persistence
- Arabic and English
- light / dark / system theme

## Product character

- simple personal ledger
- calm
- understandable
- **not** accounting software
- **not** banking software

## Primary platform

- Android-first

## Localization

- Arabic-first
- RTL-first
- English-ready

## Currency

- MVP uses one preferred currency per user/profile, not per-transaction.
- Default product currency is **EGP** for the initial target audience.
- Multi-currency support is explicitly out of scope for MVP (ADR-013).

## Out of scope for MVP (unless later approved)

- custom backend
- Google Drive as primary storage
- offline synchronization beyond the scope approved by spec `004-offline-first` (Constitution IX,
  ADR-022). That spec approves only a per-account local store, a durable outbox, and
  synchronization with Supabase under RLS, for one active device per account. Multi-device
  synchronization, background synchronization, and synchronizing additional entities remain out
  of scope unless separately approved and specified. Transactions available offline with the same
  guarantees as Persons/Occasions (specs 005, 006, ADR-028).
- family/shared accounts
- attachments
- push notifications
- AI features
- advanced analytics
- web app

This mirrors Constitution Principle IX (Scope Discipline). Any of the above requires an explicit
new spec and a constitution/decisions-log update before work begins.

## Primary user journeys

- sign in
- add person
- add occasion
- record received transaction
- record paid transaction
- view person balance/history
- browse/filter transactions
- edit/delete transaction
- view dashboard
- change settings

No journeys beyond these are assumed for MVP. New journeys are added via `/speckit-specify`, not
invented ad hoc during implementation.
