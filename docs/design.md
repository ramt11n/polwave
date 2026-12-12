# Polwave design research

December 12, 2026

**Polwave** makes the routing goal legible in both primary languages. *Pol* (پل) means bridge, and *wave* refers to the Wi-Fi connection. The mark uses two offset paths ending in a single point. The dark violet route diagram is an original design. From [Plivvi](https://github.com/ramt11n/plivvi) we took the local-first approach, the discoverability of the main action, and explicit limits around experimental capabilities.

| User’s question | Design decision | How to test the hypothesis |
| --- | --- | --- |
| What will change when I click Start? | Show VPN, computer, and device in one ordered path. Display exact console values before asking for administrator approval. | Ask a first-time user which device settings they will change before they press Start. |
| Where do I find the numbers and can I recover if I get them wrong? | Give one device-specific sequence, retain edited values when going back, allow per-field copying, and give the instructions for returning to the user's previous settings. | Ask a user to complete the setup and restore automatic IP/DNS settings with no coaching. Record errors, interventions, and completion time. |
| Is the console using the VPN? | Show distinct states for tunnel discovery, forwarding, and a public IPv4 match. Keep the console’s NAT and multiplayer checks independent. | After a simulated gateway start, ask which claims the status actually supports. Introduce a mismatch and observe recovery. |
| What if connectivity is restricted? | Core setup uses local inspection. Diagnostics are opt-in, name who will receive the request, and state the small data budget before starting. | Disable internet access while keeping Wi-Fi and see whether the user can still find the setup and restore instructions. |
| Is the app readable in Persian? | Mirror layout using document direction, include Vazirmatn offline, and isolate IPs/interface IDs with left-to-right markup. Accept both Persian and Arabic digit forms in IPv4 fields. | Repeat the tasks in Persian with a native speaker, with keyboard-only input and at high zoom. |

Working-memory capacity research supports reducing the need to hold several unfamiliar values at once. The UI keeps the values on one reference screen and defers route and interface details to Diagnostics. The evidence supports a design hypothesis, not a usability outcome. [Cowan, 2001](https://pubmed.ncbi.nlm.nih.gov/11515286/)

Amershi and colleagues’ human–AI interaction guidelines address capability boundaries, correction, and user control. This app applies those principles to fallible route inference and rollback. The app has no AI dependency. [Microsoft Research, CHI 2019](https://www.microsoft.com/en-us/research/publication/guidelines-for-human-ai-interaction/)

Visible text accompanies every status color. The wizard uses a modal dialog, labels, keyboard focus, and inline feedback. The local automated audit covers a subset of WCAG checks. Manual screen reader and task-based studies are still pending. [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [W3C direction guidance](https://www.w3.org/International/questions/qa-html-dir)
