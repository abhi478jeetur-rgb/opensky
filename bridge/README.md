# Elon bridge — server baaki hai

Client taiyaar hai (`app/elon.js`): OpenSky "Elon (Muse) · bridge" connection
chunne par aapki baat + screenshot OpenAI-compatible chat-completions format me
`OPENSKY_ELON_URL` (default `https://elon.talonclip.com/v1/chat/completions`)
par bhejta hai, token Settings se aata hai. Jawab me ya to text aaye, ya
OpenSky ke desktop tool ke steps — woh yahin laptop par turant chalte hain.

Server hissa abhi nahi bana hai. Maujooda Hark relay (harkphone-relay Worker)
Elon-se-device command queue hai (`POST /command`, device poll karke result
deta hai) — usme laptop-se-Elon request rakhkar Elon ke jawab ka intezaar
karne wala mailbox nahi hai, isliye bridge usi se nahi jud sakta. Server
banne par use yahi protocol dena hoga: Bearer token jaanch, request Elon tak
pahunchaana, aur steps/text wapas bhejna.
