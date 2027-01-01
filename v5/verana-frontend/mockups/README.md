# Verana Frontend v5: mockups

Static mockups of some screens of the [Verana Frontend v5 Specification](../spec.md). They are **not normative**: they show one way to draw what the specification states, and where a mockup and the specification differ, the specification prevails.

Each file is one self-contained HTML page, with no script. Open [`index.html`](index.html) in a browser, from a clone of this repository: the pages link to each other where a real screen would. They load one font from Google Fonts, and fall back to the font of the system without a network.

## The screens

| # | File | Screen | Rules |
|---|---|---|---|
| 1 | [`01-service-flows.html`](01-service-flows.html) | Service page, Flows tab | [VFE-PAGE-SVC-2], [VFE-PAGE-SVC-9], [VFE-CON-FLOW-2] |
| 2 | [`02-flow-onboarding-review.html`](02-flow-onboarding-review.html) | Flow page: an onboarding to validate | [VFE-CON-FLOW-3], [VFE-CON-TASK-2] |
| 3 | [`03-pending-tasks.html`](03-pending-tasks.html) | Pending Tasks, with the tasks of the services | [VFE-PAGE-PENDING] |
| 4 | [`04-connect.html`](04-connect.html) | Connecting to a service: one wallet signature | [VFE-CON-AUTH-1], [VFE-CON-AUTH-2] |
| 5 | [`05-blocked-flow.html`](05-blocked-flow.html) | A blocked flow and its remedy | [VFE-CON-BLOCK-1] |
| 6 | [`06-providers.html`](06-providers.html) | Providers: finding one, and its catalogue | [VFE-PROV-2], [VFE-PROV-3], [VFE-PROV-5] |
| 7 | [`07-create-hosted-service.html`](07-create-hosted-service.html) | Creating a hosted service | [VFE-PROV-6] |
| 8 | [`08-service-overview.html`](08-service-overview.html) | Overview tab: the service itself, and its first steps | [VFE-CON-SVC-1], [VFE-CON-SVC-3] |
| 9 | [`09-credentials.html`](09-credentials.html) | Credentials tab: what the service holds, and what it issued | [VFE-CON-CRED-1], [VFE-CON-CRED-2], [VFE-CON-ISSUED-1], [VFE-CON-ISSUED-3] |
| 10 | [`10-presentations.html`](10-presentations.html) | Presentations tab: who checked the service, and what it checked | [VFE-CON-PRES-1], [VFE-CON-PRES-3], [VFE-CON-PRES-4], [VFE-CON-PRES-5] |
| 11 | [`11-settings.html`](11-settings.html) | Configuration tab: the settings of the service | [VFE-CON-SET-1], [VFE-CON-SET-2], [VFE-CON-SET-3], [VFE-CON-SET-8], [VFE-CON-SET-9] |

Screens 1 to 5 are the service console: the flows of a service, its tasks, and what blocks them. Screens 6 and 7 are the services hosted by a provider. Screens 8 to 11 are the service itself: what it holds, who checked it, what it issued, and its settings.

## What they do not show

- Every state of a screen: each mockup shows one case. The specification gives the loading, empty and error states of every list ([VFE-GEN-UI-7]).
- Every screen: the pages of the Corporation, of the ecosystems, of the schemas and of the accreditations have no mockup here.
- Every setting: screen 11 draws the claims of the Service credential, the sign-in, the application keys and the keys. The other settings of [VFE-CON-SET] are entries of its list.
- Every step of a wizard: screen 7 shows the registration step of the creation of a hosted service, of the seven steps of [VFE-PROV-6].

## The examples

The names, the identifiers, the addresses and the figures are invented. The organizations shown (a bank, a logistics company, a provider) stand for any Corporation, and every address uses a reserved example domain.
