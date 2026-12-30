# SecurityFables

Is it safe, or does it only look safe? A daily puzzle on everyday security: spotting phishing, choosing passwords and sign-in methods, reading where a link really goes, keeping devices updated, telling real risks from imagined ones, and, for developers, the basics of the OWASP Top 10. Part of the Fables family's Professional Skills shelf, built on [FablesCore](https://github.com/Collegeville/FablesCore).

> **Spoiler notice:** the puzzles and their answers are open content, and you're welcome to browse them. Reading ahead will spoil your own fun, so play first: [play SecurityFables](https://collegeville.github.io/SecurityFables/).

Most security trouble starts with an everyday moment: a message that looks urgent, a link that looks right, a password chosen in a hurry. AI makes convincing fakes cheap, so the habits that catch them matter more, not less. SecurityFables teaches recognition and defense only. It is for practice and fun, never for grading.

## Status: live

SecurityFables went live on 2026-12-09 with 29 questions Mike had reviewed. As of 2026-12-30 it has **162 reviewed questions**: 53 days of daily puzzles, through 2027-01-30, and 162 Unlimited puzzles. When the daily puzzles run out, FablesCore replays the collection until new reviewed questions add days. Unlimited meets the family standard of 100; the daily puzzles are still short of 13 weeks ahead, so the weekly Family check will list SecurityFables until more are added.

## How it plays

Each day brings three or four short questions, mixed across six types:

| Type | Badge | About |
| --- | --- | --- |
| Phishing | 🎣 | Spot the tell, and know what to do instead of clicking |
| Passwords and Sign-in | 🔑 | Length, password managers, multifactor sign-in and passkeys |
| Links and Addresses | 🔗 | Which site does this address really open? |
| Updates and Devices | 🔄 | Updates, and keeping devices safe |
| Real or Imagined | ⚖️ | Real risks versus common worries |
| For Developers | 🛠️ | The basics of the OWASP Top 10 |

Each question is an **assumption check**, a **scene**, or **spot the flaw**. Afterward, **Why** explains the answer and names its source with a link. Every question is also in Unlimited, where Skills in Stats tracks each type.

## Invented names, checked by code

- **Every address is invented.** The build finds every domain in a question (in its text, its pictures and its links) and stops unless it is one set aside for examples by RFC 2606 and RFC 6761: `example.com`, `example.net`, `example.org`, or a name ending in `.example`, `.test` or `.invalid`.
- **No real brands.** The build stops on the names of real companies and brands, in the text or hidden inside an invented address.
- **Links are checked.** A question's `link_claims` say which site a link really opens; the build parses each address and stops if a claim is wrong. That is how tricks like `https://northbank.example@login-help.example/` are verified.
- **Pictures, not pages.** Emails, text messages and sign-in pages are small, labeled drawings. A sign-in page has gray boxes, never inputs, and links in pictures can't be clicked; their real destinations are printed underneath.

The code is in `tools/security.js`. `tools/content.js` is shared with ResearchFables, ChartFables, EthicsFables and CheckFables: keep the copies the same.

## Reviewing questions (GitHub Desktop)

1. In GitHub Desktop, choose the **SecurityFables** repository and the branch you were told.
2. Choose **Repository > Show in Finder** and double-click **`review.html`**: every question, drafts first, with its picture, the best answer marked, the explanation and its sources.
3. To play them, double-click **`preview.html`**. Add `?date=2026-12-15` to the address for the second day.
4. To edit a question, open its file in `content/questions/`. When a question is right, change `review: draft` to `review: reviewed` and put your initials in `reviewed_by`. Then ask Claude to rebuild the bank, which checks every rule, and commit in GitHub Desktop.

## Sources

[content/sources.yml](content/sources.yml): NIST SP 800-63B-4 (2025), CISA's Secure Our World and MFA pages, the OWASP Top 10:2025, the FIDO Alliance on passkeys, the FTC on public Wi-Fi, and RFC 2606. Each has the date it was checked. The CISA pages were marked "archived content" on 2026-12-08, so they are `verified: partial`. **Security guidance changes: recheck every source at least twice a year.**

## Launching

1. **Enough reviewed questions.** The family standard is 13 weeks of daily puzzles and 100 Unlimited; a smaller start works if Mike agrees.
2. **`LAUNCH_DAY`** in `tools/build-bank.js` is 2026-12-09, the day the game went live. Never change it.
3. **One-time GitHub settings,** on the GitHub website: **Settings > Pages > Build and deployment > Source:** choose **GitHub Actions**; and **Settings > Actions > General > Workflow permissions:** tick **Allow GitHub Actions to create and approve pull requests**.
4. Set `active: true` for SecurityFables in FablesCore's `registry.json`, and add it to the Collegeville site's Professional Skills shelf.

## Publishing and FablesCore

`.github/workflows/publish.yml` tests, then builds `dist/` with only reviewed daily puzzles through today, and deploys to GitHub Pages every day and on every push to `main`, once `tools/ready.js` finds a reviewed daily puzzle. `preview.html`, `review.html`, `puzzles/preview.js` and `content/` are never published. The `fables-core` folder is FablesCore, kept current by the **Update FablesCore** workflow.

## Tests

`npm test` (Node 20 or later): every content rule; real domains and brands stopping the build (including a brand hidden in an invented address); link claims checked by parsing addresses, with tricks like `@` and lookalike prefixes; pictures that are labeled, escaped and never forms; the banks matching the content; and the published site leaving out the preview, the review page and the content.

## License

Code is under the [MIT License](LICENSE). Documents, written content (questions and explanations), images, audio, and video are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [LICENSE-CONTENT](LICENSE-CONTENT). © 2026 Michael A. Heroux.

## Image policy

No photos or likenesses of any real person, living or dead, appear in this repo or on anything built from it. All images, including the icon and every picture of an email, message or page, are created together with Claude, so Michael A. Heroux owns them and they are licensed CC BY 4.0. No real organization's name, logo or page is imitated. The only exception is Michael himself: his standard professional portrait and an occasional informal photo. Any other exception needs Michael's explicit approval for that specific case. Future contributors, including AI coding sessions, must follow this policy.
