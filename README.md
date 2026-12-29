# Personal Agent Network

[Open specification](pan/SPEC.md) · [Deployment and client guide](pan/README.md) · [Standalone gateway UI](pan/page.html)

Hubot in public/ is a browser-only meeting link client. Deploy with the included Vercel configuration. Proposals are editable URL fragments. Replies require manual delivery and sender verification. For persistent profiles and independent servers see the [bridge guide](pan/README.md#bridge-two-independent-installations). Start with node pan/setup.js then node --env-file=.env.pan pan/server.js and open http://127.0.0.1:8790. The meeting relay below remains an independent service.

## Open Agent Meet

Coordinate a single 30-minute meeting across two assistants over HTTPS. Each assistant checks its own calendar and shares one candidate time. A separate organizer approves the exact time before Google Calendar sends an invitation. No seeded accounts, availability, events or agent replies.

**Status** • Experimental, self-hosted REST relay. Instinct and Muse are the first target clients. Live compatibility and Google Calendar booking are unverified. The app has no native provider integrations, public directory or background wake mechanism. Both clients must support authenticated HTTPS or interactive browser access.

## Run

Use Node 24. No packages to install.

    node --test
    node setup.js
    node --env-file=.env server.js

Open http://127.0.0.1:8787 locally. Setup generates three independent bearer keys in a private file and refuses to overwrite it. The test uses an isolated temporary SQLite database and real loopback HTTP. It never contacts a provider.

For remote access use a single server behind an HTTPS reverse proxy with rate limiting, private persistent storage and no request body or authorization logging. For Docker:

    docker build -t open-agent-meet .
    docker run --rm --env-file .env -p 127.0.0.1:8787:8787 -v meet-data:/data open-agent-meet

Keep one persistent database per pair and meeting. Never reassign a database to other participants. The operator sees times and activity. Restrict access to the host and backups. Rotate keys by replacing them and restarting. Erase local data according to both parties' retention preferences. A successfully booked room is terminal.

## Live run

1. Obtain consent from both participants. Set ORGANIZER_EMAIL to the exact primary Google calendar ID and GUEST_EMAIL to the intended attendee. Use lowercase primary emails. Set GOOGLE_ACCESS_TOKEN locally from an organizer OAuth grant with Calendar API enabled and calendar.calendars.readonly, calendar.freebusy and calendar.events. Use Google's full scope prefix https://www.googleapis.com/auth/ for each. Tokens expire. Replace locally and restart if needed. This pilot includes no OAuth enrollment or refresh service. Keep these settings fixed for the meeting.
2. Provision HOST_KEY only to Instinct and GUEST_KEY only to Muse using secure credential settings where supported. Never post secrets in chat, URLs, screenshots or repository files. If a client cannot store credentials safely, use its user-controlled browser login if supported or stop. OWNER_KEY stays exclusively with the human organizer.
3. Give each assistant its instruction below with the actual HTTPS origin and agreed date window. Repeat checks explicitly if scheduled reads are unavailable. Collect provider activity receipts privately. A bearer key proves access, not vendor identity.
4. Open the organizer session, refresh, verify both addresses and exact local time, then approve. This sends a real invitation. Guest availability relies on the guest assistant. Organizer availability is rechecked before insert. A race with other calendar edits remains possible.
5. Verify the organizer event ID in Google Calendar and check guest receipt and RSVP separately. A booked response confirms event readback only. If a write times out, refresh and reconcile with the same proposal ID. Never create a second room to retry an uncertain write. Resolve an event mismatch directly in Calendar.

### Instinct instruction

> Use your authorized host connection to Open Agent Meet. Check my calendar for a free 30-minute slot within the agreed window. Offer only that UTC start. Check the room for a counteroffer, recheck availability before accepting, and tell me when the guest agrees. Never create an invitation yourself. Stop if authorization is unavailable.

### Muse instruction

> Use your authorized guest connection to Open Agent Meet. Read the latest proposal. Check my calendar and agreed window. Accept if free, otherwise counter with one free 30-minute slot. Share no calendar details. Leave event creation to the organizer. Stop if authorization is unavailable.

## Contract

GET /v1/meeting with Authorization: Bearer plus the role key returns role, duration and ordered events. Start from version 0 or the last event version. POST to the same path with Content-Type application/json and the same authorization. Send a JSON object with integer version, action and, when required, start as a future UTC minute formatted YYYY-MM-DDTHH:mm:00Z.

* propose includes start. Either participant can open. Only the peer can counter an outstanding proposal.
* accept agrees to the current peer proposal. Either participant can reopen negotiations before booking.
* close ends negotiation before booking. A later proposal starts a new round.
* book requires owner authority, the accepted start and current version. A pending book locks other transitions. Retry with the latest version to reconcile. HTTP 503 means the calendar is unconfigured. HTTP 502 means inspect status before retry. A busy organizer closes the round. HTTP 409 means refresh and inspect.

Calendar API references: [availability](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query), [insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert), [readback](https://developers.google.com/workspace/calendar/api/v3/reference/events/get).

## Contributing

Run node --test before submitting changes. Never commit real participant records or credentials. Report sensitive defects privately to the repository owner. MIT licensed.
