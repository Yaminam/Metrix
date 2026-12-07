<div align="center">

<img src="src/app/icon.svg" width="72" alt="Metrix app icon" />

# metrix

### See how AI sees your brand.
#### (AI thaara brand ne kiyan dekhe, wo dekho sa.)

**AI visibility analytics.** Metrix dekhe ki ChatGPT, Gemini, Claude, Perplexity aur Grok thaara brand ko kitto naam le,<br/>answer mein thaaro number kaunso, thaara baare mein kai bole, aur kaunsa source su baat kare.

![Next.js](https://img.shields.io/badge/Next.js-16.3-171A1F?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.2-171A1F?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-171A1F?logo=typescript&logoColor=3178C6)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-171A1F?logo=tailwindcss&logoColor=38BDF8)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-171A1F?logo=supabase&logoColor=3ECF8E)
![Tests](https://img.shields.io/badge/tests-1174%20pass-F05A36)
![Hisaab](https://img.shields.io/badge/hisaab-ekdum%20pakko-F05A36)

<img src="docs/screenshots/landing-hero.png" alt="Metrix landing page hero: See how AI sees your brand." width="100%" />

🇬🇧 *English mein padhno hove to:* [README.en.md](README.en.md)

</div>

---

## Ram Ram sa 🙏 Metrix kyun?

Pehli ka zamaana mein grahak dukaan pe aato aur seth ji su poochhto, *"sabsu chokho maal kaunso?"*
Aaj grahak ChatGPT su poochhe. Aur AI jaako naam pehlo le, maal usko bike. Baaki saglo dukaan pe makkhi maare. 🪰

> Competitor thaara grahak ne le gyo? Ab rone su kai hosi sa, dashboard kholo. 😏

Purana rank tracker yo sab dekh hi konni sake. Metrix dekhe.

Metrix thaara grahak jo sachcho sawal poochhe, wohi sawal har AI ka **official API** su poochhe (koi scraping konni, imaandaari ko dhando hai sa). Aur har number ke peeche ko pooro sawal aur pooro jawab sambhaal ke rakhe. Marwari jiyan: **ek-ek paisa ko hisaab, ek-ek mention ko hisaab.** 📒

| Kai naape | Matlab kai |
| --- | --- |
| **Visibility score** | Sau answer mein su kitta mein thaaro naam aayo. Bada number sabne pasand hai sa 😉 |
| **Position** | Answer mein thaaro number kaunso. Pehlo aayo to seth, paanchvo aayo to munim 😅 Upar aavno hai to mehnat karni padsi, sirf baatan su konni hove 😏 |
| **Share of voice** | Competitor ke saamne thaaro kitto hissa |
| **Citations** | AI kaunsa website su jaankari layo, domain ke hisaab su |
| **Sentiment** | Naam liyo to liyo, par taarif kari ki buraai? |
| **Query fan-out** | AI jawab dene su pehla peeche kai-kai search kare |
| **Recommendations** | Jathe competitor bazi maar gyo aur tu gayab, wo sawal, ghaata ke hisaab su |

## Ek chakkar lagao 👀

<table>
<tr>
<td width="50%"><img src="docs/screenshots/dashboard-light.png" alt="Overview dashboard, light theme" /><p align="center"><sub><b>Overview</b>: visibility, rank, share of voice, sentiment aur kai badlyo</sub></p></td>
<td width="50%"><img src="docs/screenshots/dashboard-dark.png" alt="Overview dashboard, dark theme" /><p align="center"><sub><b>Dark theme</b>: andhera mein bhi saglo saaf dikhe, jiyan saasu ki nazar 👀</sub></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/share-of-voice.png" alt="Share of voice view" /><p align="center"><sub><b>Share of voice</b>: tu Orange mein, competitor Slate mein</sub></p></td>
<td><img src="docs/screenshots/report.png" alt="Branded PDF report" /><p align="center"><sub><b>Report</b>: print karo, client ne do, bill banao 🧾</sub></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/landing-story.png" alt="Landing page: Follow one AI answer" /><p align="center"><sub><b>Landing</b>: “Follow one AI answer”, scroll karta jaao, kahani khulti jaave</sub></p></td>
<td><img src="docs/screenshots/landing-faq-cta.png" alt="Landing page FAQ and trial call to action" /><p align="center"><sub><b>Landing</b>: agency ka sawal aur pehlo check chalaavan ko button</sub></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/pricing.png" alt="Pricing page" /><p align="center"><sub><b>Pricing</b>: bhaav saaf, koi mol-bhaav konni 😄</sub></p></td>
<td><img src="docs/screenshots/login.png" alt="Login page" /><p align="center"><sub><b>Login</b>: “Your next customer is asking AI.”</sub></p></td>
</tr>
</table>

<p align="center">
<img src="docs/screenshots/landing-mobile.png" alt="Landing page on a phone" width="260" />
&nbsp;&nbsp;
<img src="docs/screenshots/email.png" alt="Transactional email" width="300" />
</p>
<p align="center"><sub>Phone pe landing (glass waalo menu ke saath) · email ko naya design</sub></p>

## Brand 🎨

<img src="docs/screenshots/brand-identity.jpg" alt="Metrix identity sheet: logo, palette, typography and applications" width="100%" />

| | Ink | Orange | White | Cloud | Slate |
| --- | --- | --- | --- | --- | --- |
| **Hex** | `#171A1F` | `#F05A36` | `#FFFFFF` | `#F3F4F6` | `#68717D` |
| **Token** | `ink`, `text` | `signal` | `paper` | `canvas` | `text-faint` |
| **Kathe lage** | likhai, main button, kala hissa | ek hi accent, jiyan daal mein tadka | card | app ko background | halki likhai |

**Font:** heading aur logo mein Manrope (`font-display`), baaki screen pe Inter (`font-sans`), aur landing ka hero aur grahak ka sawal mein Baskervville (`font-serif`).
Saglai rang [`src/app/globals.css`](src/app/globals.css) mein token ban ke rahe, to light aur dark dono theme ek hi jagah su chale. Ek baar badlo, saglai badal jaave, jiyan seth ji ko ek hukum. Logo [`src/components/brand/logo.tsx`](src/components/brand/logo.tsx) mein hai.

> Orange ne zyada mat lagaajo. Yo mirchi hai, sabji konni. 🌶️
>
> Purano naam MentionIndex ki aatma ne shanti mile. 🕯️ Saathe purano lime green bhi gyo, uki bhi baarvi kar di. 💀

<img src="docs/screenshots/og-card.png" alt="Social share card: Your next customer is asking AI." width="100%" />

## Code ki jamaavat 🧱

Code ne aiyan jamayo jiyan seth ji ki tijori: har cheez ki apni daraaz, aur chaabi sahi aadmi ke paas.

```
src/
├─ app/                 Sirf route. Group su koi URL konni badle.
│  ├─ (marketing)/      /, pricing, product, platforms, compare, tools, legal…
│  ├─ (auth)/           login, signup, password reset, invite, terms
│  ├─ (workspace)/      login ke baad ki app: /orgs/**, dashboard, billing, account
│  ├─ (portal)/         client portal aur share kari hui report
│  ├─ (staff)/          control panel (ADMIN_PATH pe) aur usko login
│  ├─ (feeds)/          llms.txt, llms-full.txt, feed.xml, ai/*.json
│  ├─ api/              cron, webhook, public API, MCP
│  └─ blog/             root pe hi rahe (iki OG photo ko URL pakko chahije)
├─ features/<feature>/  ek-ek kaam ki apni screen
│  └─ components/       workspace, dashboard, runs, settings, marketing, auth, billing, reports, staff…
├─ components/          sabki saanjhi UI: ui, brand, charts, theme, analytics
├─ server/<domain>/     sirf server pe chale: engines, runs, analysis, billing/Dodo, supabase, email
├─ lib/                 browser mein bhi chal sake waalo logic: metrics, rules, hisaab-kitaab
├─ config/              setting: site, engine ki list, desh, legal entity
├─ content/             marketing, blog, compare aur legal ki likhai
└─ hooks/ · types/ · assets/
supabase/migrations/    database ko dhaancho, RLS policy aur SQL function
tests/                  Vitest, saath mein architecture ki chaukidaari
```

Import sirf neeche ki taraf jaave: `app → features → components / server → lib / config / content`.
[`tests/architecture.test.ts`](tests/architecture.test.ts) chaukidaar hai: koi galat import karyo to CI fail. Munim ji ki nazar su kuch konni bache. 👀
Nayi file banaavan su pehla [`docs/architecture.md`](docs/architecture.md) padh lejo.

## Kiyan kaam kare ⚙️

1. **Website daalo.** Metrix homepage padhe aur brand ki kundli bana de: naam, category, description, market, bhasha aur dusra naam. Saath mein competitor bhi dhoondh le. (Rishtedaar ki tarah, bina bulaaye aa jaave 😄)
2. **Sawal chuno.** Template su sawal suggest hove, thaara market ke hisaab su (16 desh).
3. **Engine chuno.** Paanch AI tak, plan ke hisaab su model.
4. **Check chalao.** Har sawal har engine pe chale. Naam, position, sentiment, competitor aur citation nikaal ke pooro jawab ke saath save hove.
5. **Dashboard dekho.** Overview, visibility, share of voice, citations, prompts, competitors, fan-out, recommendations, run history aur report. Saglo khaato ek jagah.

> Seth ji ki seekh: dhando ho ki shaadi, dikhno zaroori hai. Nahi to dusro le jaave. 😏
>
> Aur jo brand AI mein ek baar bhi konni dikhe, uki shraddhanjali ko card Metrix free mein chhaap de. 🕯️ (Majak hai sa, trial free hai, shraddhanjali konni.)

## Engine aur model 🤖

| Engine | Trial / Starter | Pro / Advanced |
| --- | --- | --- |
| ChatGPT (OpenAI) | `gpt-4o-mini` | `gpt-4o` |
| Gemini (Google) | `gemini-flash-lite-latest` | `gemini-flash-latest` |
| Claude (Anthropic) | `claude-haiku-4-5` | `claude-sonnet-5` |
| Perplexity | `sonar` | `sonar-pro` |
| Grok (xAI) | `grok-3-mini` | `grok-3` |

Har check mein likho rahe ki kaun se model jawab diyo. Mapping [`src/lib/engines/model-tiers.ts`](src/lib/engines/model-tiers.ts) mein, aur connector [`src/server/engines/`](src/server/engines) mein.

## Chaalu kiyan karan 🚀

**Kai chahije:** Node.js 22 (`.nvmrc` dekho), pnpm, ek Supabase project, aur jin engine ne chalano, unki API key.

```bash
pnpm install
cp .env.local.example .env.local   # neeche waali value bharo
pnpm dev                           # http://localhost:3000
```

| Variable | Kai kaam aave |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project (app sirf apne pakka project su hi baat kare, paraaya su konni) |
| `SUPABASE_SERVICE_ROLE_KEY` | Sirf server ki chaabi, kisi ne mat dijo 🔑 Ghar ki chaabi aur ghar ki baat, dono bahar konni jaave 🤫 |
| `NEXT_PUBLIC_SITE_URL` | Asli domain: redirect, metadata, sitemap aur JSON-LD iku su bane |
| `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`, `PERPLEXITY_API_KEY`, `XAI_API_KEY` | Engine check |
| `CRON_SECRET` | Scheduler aur worker endpoint ko token |

Poori list (billing, email, analytics, Search Console, staff panel) [`.env.local.example`](.env.local.example) aur [`docs/deploy-env.md`](docs/deploy-env.md) mein hai.
`supabase/migrations/` ne filename ke kram su chalao (do file `0017_` su shuru hove, unhe A-B-C ke kram su).

| Command | Kai kare |
| --- | --- |
| `pnpm dev` | Dev server |
| `pnpm build` / `pnpm start` | Production build / usne chalao |
| `pnpm check` | Lint, route type, typecheck aur test, wohi jo CI kare |
| `pnpm test` / `pnpm test:watch` | Vitest |

### Bina database ke design dekho

Dev mein `/reports/dev-preview/*` asli screen dikhave, nakli data ke saath ("Northwind Running", ek kalpanik joota company 👟):
`app?view=overview|visibility|sov|citations|prompts|runs` (dark ke liye `&dark=1`), `report`, `email`, `launchpad`.
Production mein yo route 404 de, to grahak ne nakli maal konni dikhe. Asli maal dikhaavan ke liye asli login chahije 😉

## SEO, AEO aur GEO 🔎

Public site aiyan banayo ki Google bhi padhe aur AI bhi thaaro naam le: poori site ko ek schema.org graph, jathe chahije wathe `FAQPage`, `BreadcrumbList` aur `BlogPosting`, FAQ ka jawab HTML mein hi, `llms.txt` / `llms-full.txt`, aur `robots.txt` mein AI crawler ke liye saaf niyam.

## Seth ji ko gyaan: raat waalo edition 🌙

Dhando ho ki developer ki zindagi, seth ji ka niyam saglai chale:

- **Dark mode** raat ke liye banayo hai. Uke baad kai karno hai, wo thaari marzi. 😏🌙
- **Pehli raat aur pehlo deploy**, dono mein ghabraahat hove. Shuru karan su pehla `pnpm check` chala lejo. 😏
- **Run check** ek baar mein maza konni de, kai baar chalaano padse. Pehli baar mein kisne satisfaction milyo? 😉
- **Trial 7 din ko hai.** Pasand aave to pakko rishto, nahi to "just friends" bana rahjo. 💔
- **Metrix lambo chale**, beech mein thake konni. Performance ki chinta mat karo. 💪😏
- **Ghunghat ke peeche ko chehro** aur API ke peeche ko jawab, Metrix dono dikha de. 👀
- **Cron job** raat ne chupchaap aave, apno kaam kare aur bina awaaz chalyo jaave. Koi ne pato bhi konni chale. 🤫
- **Test fail ho jaave** to rona mat. Rishtaan mein bhi pehli baar mein kuch pass konni hove. 😅
- **Friday ne production pe deploy karyo?** Shok sabha Monday ne 11 baje rakhi hai. 🕯️
- **Bina backup ke migration chalaayo?** Vasiyat likh lejo, aur password bhi usi mein. 💀
- **Competitor AI mein pehlo aave** aur tu konni? Raat ne neend konni aasi. Metrix kholo, kam su kam rona to data ke saath hosi. 📉

## License

Proprietary. Saglo haq surakshit hai. Bina poochhe uthaayo to seth ji naraaz ho jaasi, aur seth ji ko vakil seth ji su bhi tez hai. 💀🙏

---

<div align="center"><sub>Banayo pyaar su, aur hisaab su. 🧡 metrix</sub></div>
