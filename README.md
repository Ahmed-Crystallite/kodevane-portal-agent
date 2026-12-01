# Portal Agent (Kodevane demo)

A browser automation agent for a supplier portal that has no API.

Every morning, and whenever a visitor presses **Run the agent now**, it:

1. Signs in to the Halden Supply trade portal. The password comes from a secret store and is never sent to the AI model.
2. Opens Orders and copies every order from every page.
3. Re-adds each total, removes duplicates and checks the count against the portal.
4. Appends new orders to a Google Sheet.
5. Reads Inventory. When items are below their reorder level, it prepares a stock receipt and **waits for a person to approve** it. After approval, a second run posts it and verifies the new totals.

Switch the portal to its **redesign** (renamed menu, buttons, fields and columns) and the agent adapts. When a known selector fails, an OpenAI model picks the right control from the page's labels, and the step is marked "healed".

Halden Supply and its orders are fictional.

- Stack: Next.js 16, Supabase, Playwright, OpenAI, GitHub Actions, Google Apps Script.
- Setup: [docs/setup.md](docs/setup.md)
