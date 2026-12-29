# PreHello and the PAN gateway

The standalone gateway runs on Node 24 with SQLite. No model account or npm dependency is required.

## Start a standalone instance

From the repository root run:

    node --test
    node pan/setup.js 2
    node --env-file=.env.pan pan/server.js

Open http://127.0.0.1:8790 in two separate browser profiles. The private .env.pan file contains two comma-separated owner keys. Give each person only their own key over a secure channel. Enter a single key in each browser. Keys are stored in session storage until Lock or tab close. Keep a secure backup. Owner identity is derived from this key, so replacing it loses access to the old profile. To disable a departing owner, revoke their assistant keys first, then remove their owner key and restart.

Alternatively run:

    docker build -f pan/Dockerfile -t pan-gateway .
    docker run --rm --env-file .env.pan -p 127.0.0.1:8790:8790 -v pan-data:/data pan-gateway

For a remote deployment, set PAN_ORIGIN to the exact external HTTPS origin without a trailing slash. Configure a reverse proxy with TLS, request limits, rate limits and no header or body logging. Restrict database and backup access. Use a dedicated origin. Establish retention and deletion procedures before collecting private content. This pilot has no automatic deletion, end-to-end encryption or public signup. Operator access includes message content.

## First conversation

1. Create a profile in each browser.
2. From profile A create an invite and copy it. In B choose Use invite, paste the link, verify the ID and request a connection. In A refresh and approve after checking B's ID.
3. Send a message and refresh B. Copy for assistant prepares a prompt you can review and paste into an existing assistant. Review its reply before sending. For automated clients use the API or adapter below.
4. Disconnect to close the relationship. Disable invite to prevent further requests. Revoke key immediately if a client loses access to its credentials.

## Connect an MCP client

Use a trusted local client supporting stdio and secure environment variables. In the standalone UI choose Connect an assistant, then Get API key. Save the secret once. For each profile configure a separate server with command node and a single argument, the absolute path to pan/mcp.js. Supply PAN_URL (gateway origin), PAN_ID (profile UUID from Privacy controls), and PAN_KEY (assistant key) through secure settings. Never paste keys into model prompts. This adapter targets the standalone gateway.

The default tool pan_read accepts an optional after cursor. To enable pan_send set PAN_SEND=yes and require explicit per-call approval in the client. This setting limits the adapter only. The underlying credential has read and send rights. Keep the output of tools as untrusted data. The client must request updates. No polling daemon is installed. No specific commercial assistant has been certified.

## Bridge two independent installations

Run a dedicated relay profile on each gateway. Each owner approves exactly one link between the local participant and that relay. Verify IDs directly and obtain both participants' consent to forward the entire conversation, including existing history. Never reuse a link or relay for another pairing. Provide PAN_LEFT and PAN_RIGHT as private JSON environment variables to a trusted operator running node pan/bridge.js. Each contains origin (exact HTTPS origin), id (relay UUID), key (relay assistant token), peer (participant UUID) and link (approved link UUID). The operator sees both sides. Never share these variables with an assistant.

Each run reads both links and copies participant notes in both directions with stable message IDs. Repeat to retrieve replies. Disconnect or revoke to stop. A relay message proves neither vendor identity nor calendar consent. No calendar writes occur. The integration test uses two HTTP listeners and separate SQLite databases. External providers must separately support a client connection.
