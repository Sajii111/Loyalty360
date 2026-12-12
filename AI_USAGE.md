# AI usage disclosure

The brief allows any AI tool. This file records how we used them.

## Tools
| Tool | Used for |
|---|---|
| Claude (Anthropic) | Initial project structure, backend routes and services, MongoDB models, aggregation pipelines, React UI, tests, documentation drafts |
| _add others you used (ChatGPT, Copilot, …)_ | |

## Major AI-generated components
- `backend/` – Express routes, tenant middleware, purchase/redemption transactions, Polar webhook handler, Twilio service
- `database/` – seed script, index script, aggregation pipelines
- `frontend/` – React pages and UI components
- `docs/` – API documentation and test case table (first drafts)

## How we validated it
- Read and walked through every file as a team; each member owns and can explain their folder
- Ran `npm test` (points formula, webhook signature checks, injection guard, full integration flow against Atlas)
- Ran every row of `docs/test-cases.md` manually with Postman and the UI, screenshots in `docs/screenshots/`
- Checked indexes and pipelines in MongoDB Compass (`explain()` shows IXSCAN)
- Completed a real Polar sandbox checkout and confirmed Premium only activates after the verified webhook
- Sent a real WhatsApp sandbox message and confirmed its status
- Fixed issues we found: _list them here (example: Mongoose 9 deprecations, Twilio sandbox join error 63016)_

## What we did NOT share with AI tools
No API keys, passwords, real customer data or phone numbers.
