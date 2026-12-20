---
name: hanbi
description: A clear, generous Korean buffet meal guide that helps people choose where to eat today.
colors:
  canvas: '#FCFCFB'
  surface: '#FFFFFF'
  muted-surface: '#F5F5F3'
  store-available: '#F0F4EE'
  store-unavailable: '#F5F5F3'
  ink: '#161916'
  secondary-ink: '#555B51'
  accent: '#D8A742'
  accent-text: '#6E4F19'
  paprika: '#AD3C29'
  mustard: '#B6852A'
  border: '#E3E4E0'
typography:
  family: Pretendard
  regular: 400
  bold: 700
  display: 48px
  title: 36px
  section: 28px
  card: 22px
  large: 18px
  body: 16px
  secondary: 14px
  caption: 12px
rounded:
  inner: 8px
  element: 8px
  container: 12px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
layout:
  page: 1440px
  reading: 960px
  form: 480px
  store-card-min: 280px
---

# hanbi design system

## 1. Product identity and atmosphere

hanbi (한비) helps people find a Korean buffet and decide what to eat. The internal premise is that the buffet serves generously every day. Every design decision should make that generosity tangible through food, clear information, and a welcoming experience. The premise belongs in internal design discussions.

Imagine a warm, round-bellied uncle who takes his meals seriously. He is friendly, practical, and decisive. His personality comes through in the appetite of 🤤, a generous portion of real food photography, and direct, understated guidance. Use `hanbi` and `한비` as the public product names. Refer to individual restaurants as `매장` and daily menu records as `식단`. Keep the existing identifiers, storage keys, and API routes in code.

### Moodboard and art direction

![hanbi visual direction](docs/design-moodboard.png)

- **Light and materials.** Think of a clean Korean lunch counter in bright midday light, stainless-steel serving trays, white tiles, vegetables, rice, and a modest golden-yellow accent. Food photography carries natural warmth and texture. The surrounding interface stays crisp and nearly white, free of a yellow cast or paper texture.
- **Color.** Quiet neutral fields establish structure. Leaf green gives available meals a gentle tinted surface. Golden mustard is the primary interactive accent, with a deeper mustard shade for links and focus rings. A thin paprika edge marks the header. A saturated area needs a clear purpose, and food itself supplies most of the color.
- **Composition.** Align content to a wide editorial grid. Use simple borders, calm negative space, compact navigation, and a large clear title. Cards should be substantial enough to read at a glance. Avoid promotional hero sections, elaborate decoration, and repeated labels.
- **Character.** The emoji 🤤 is the mark alongside the lowercase product name. The uncle illustration is an internal persona study. It informs the tone of the product rather than occupying user-facing space.
- **Photography.** Show the actual meal when its photo is available. Preserve a natural crop and useful detail. For text-only records, present the menu clearly and use the available-meal card surface. A missing photo must never suggest a missing meal.

The AI-generated moodboard is an internal concept study. The product's data contracts determine which information and actions can appear in the UI.

## 2. Decision principles and hierarchy

A person should be able to decide where to eat from the home page without passing through a welcome banner, marketing statement, or account prompt. Rank today’s menu and the store's name first, its location and available photos next, and history or external sources after the meal information. Favorites are optional convenience for signed-in users. Operational feedback belongs close to the affected action and account actions stay in the header. Use short, factual Korean copy. Show prices, opening information, and other facts only when the data exists.

The interface should feel generous in space and information. Give the user complete dish names, maintain readable line breaks, and let them compare several stores on a desktop. The information that helps with a meal decision earns visual emphasis. Explicit labels communicate unavailable meals, closure, loading, and errors alongside color.

## 3. Color foundations

The palette uses lightness levels from `50` (lightest tint) to `950` (darkest shade). Neutral includes a pure white endpoint at `0`. Values at the same level have a similar visual role, with individual adjustments for readable contrast. The base colors are neutral ink `950`, leaf `600`, paprika `600`, and mustard `500`. These are the actual color families used by the web tokens.

| Level | Neutral | Leaf | Paprika | Mustard |
| --- | --- | --- | --- | --- |
| 0 | `#FFFFFF` | | | |
| 50 | `#FCFCFB` | `#F0F4EE` | `#FDF3F1` | `#FFFBF2` |
| 100 | `#F5F5F3` | `#E3EBDF` | `#F9E4DF` | `#F9F0D9` |
| 200 | `#E3E4E0` | `#CCDCC6` | `#F1C8BF` | `#F0DEAB` |
| 300 | `#CBCDC7` | `#B0C7A8` | `#E0A396` | `#E8C87B` |
| 400 | `#A3A79E` | `#8CAA82` | `#C9705D` | `#D8A742` |
| 500 | `#73786D` | `#64845B` | `#BD503C` | `#B6852A` |
| 600 | `#555B51` | `#456449` | `#AD3C29` | `#8C641D` |
| 700 | `#3E443C` | `#36513A` | `#88301F` | `#6E4F19` |
| 800 | `#292D28` | `#293E2D` | `#64271D` | `#523A15` |
| 900 | `#20231F` | `#1E2E21` | `#462018` | `#39290F` |
| 950 | `#161916` | `#142017` | `#30140E` | `#251B0A` |

### Semantic colors

Use these roles in UI code. The theme resolves each role to light and dark colors, following the reader’s system preference. Light is the visual baseline of the product.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Canvas | Neutral 50 | Neutral 950 | Page background |
| Surface | Neutral 0 | Neutral 900 | Plain control and elevated surface |
| Muted surface | Neutral 100 | Neutral 800 | Account and supporting panels |
| Store available | Leaf 50 | Leaf 900 | Store with a registered meal, including text-only meals |
| Store unavailable | Neutral 100 | Neutral 800 | Missing meal or closed store |
| Ink | Neutral 950 | Neutral 50 | Main reading text |
| Secondary ink | Neutral 600 | Neutral 300 | Address, metadata, supplementary information |
| Border | Neutral 200 | Neutral 700 | Dividers and boundaries |
| Strong border | Neutral 400 | Neutral 500 | Emphasized boundaries |
| Brand | Paprika 600 | Paprika 400 | The slim header accent |
| Accent | Mustard 400 | Mustard 300 | Primary action fill and selected value |
| Accent text | Mustard 700 | Mustard 300 | Links, icons, key date, and focus outline |
| Accent muted | Mustard 100 | Mustard 800 | Subtle selected treatment |
| On accent | Mustard 950 | Mustard 950 | Dark text over the yellow fill |
| Success | Leaf 700 | Leaf 300 | Successful operation |
| Success surface | Leaf 100 | Leaf 900 | Success message |
| On success | Neutral 0 | Leaf 950 | Text over a strong success fill |
| Warning | Mustard 700 | Mustard 300 | Warning text |
| Warning surface | Mustard 100 | Mustard 900 | Warning message |
| Error | Paprika 700 | Paprika 300 | Error or destructive action |
| Error surface | Paprika 50 | Paprika 900 | Error message |
| Favorite | Mustard 600 | Mustard 300 | Optional favorite emphasis |

Aim for at least 4.5:1 contrast for normal reading text. Provide a visible focus indicator and retain labels for color-coded conditions. Use dark ink for long reading passages, accent color for interactive controls, and tinted fills for groups with a genuine semantic distinction. Keep the main canvas near white in light mode.

## 4. Typography

Pretendard is the Korean and Latin UI typeface. Its Regular and Bold font files already ship in the repository for PNG rendering. The web self-hosts those same files through Next.js. Body uses weight 400, and emphasis and headings use weight 700. The medium and semibold component tokens resolve to the installed bold face. Use normal glyph width and avoid artificial compression or stretching. Use restrained tracking on headings (`-0.025em`) and body (`-0.01em`).

| Size token | Font size / line height | Weight | Use |
| --- | --- | --- | --- |
| Display | 48 / 56 px | 700 | Home title |
| Title | 36 / 44 px | 700 | Store, account, and detail title |
| Section | 28 / 36 px | 700 | Section title |
| Card | 22 / 30 px | 700 | Store title |
| Large | 18 / 28 px | 400 or 700 | Prominent reading text and brand |
| Body | 16 / 24 px | 400 | Dish names, forms, general reading |
| Secondary | 14 / 20 px | 400 | Address and secondary metadata |
| Caption | 12 / 16 px | 400 | Compact supporting detail only |

Sizes are expressed in `rem` in code. The theme supports the reader's preferred text scale and narrow touch layouts. Do not shrink food names to fit a card. Allow line wrapping. Use the semantic heading level for the document structure, and use a display variant for the main home title.

## 5. Layout and spacing

The desktop page frame is 1,440 px at its maximum. A responsive store grid accommodates up to four columns with a minimum preferred width of 280 px. At smaller widths the grid reduces the column count, eventually showing one card. Preserve comfortable horizontal gutters and avoid horizontal scrolling. History and individual meal pages use a 960 px reading column. Forms use a 480 px column. The common header aligns to the page frame.

Use the theme spacing scale. A 4–8 px gap joins related labels, 12–16 px separates elements in a group, and 24–32 px separates groups and sections. Use 8 px radii for controls and media, and 12 px for container shapes. Prefer thin borders or tinted surfaces for structure. Elevation is reserved for components that genuinely float above the current view.

## 6. Components and interaction

| Component | Surface and text | Interaction |
| --- | --- | --- |
| Header | White surface, slim paprika edge, dark bold wordmark paired with 🤤 | Home link at start, account actions at end |
| Store card with meal | Leaf 50 in light mode; dark ink; secondary address | Entire card opens store history; favorite button operates independently |
| Store card without meal or closed | Neutral 100 in light mode with explicit status text | Opens the existing history |
| Meal details | Leaf-tinted dish panel; real photos and dark reading text | Open enlarged photos and access source / sharing links after meal content |
| Primary button | Accent background and on-accent text | One clear action per task |
| Secondary button | Neutral surface and border | Alternative or low-priority operation |
| Status banner | Success, warning, or error semantic surface and text | State and recovery action remain readable |
| Authentication and settings | Neutral surfaces and a focused form column | Clear labels, visible errors, keyboard navigation |

Keep meal and store models in the domain components. Shared theme tokens and generic component behavior belong in the design system. Reuse Astryx controls, layout primitives, and accessibility behavior. Create a design-system component only if it represents a reusable UI primitive needed across product features. The shared site layout and menu card remain feature-level components.

## 7. Implementation and review

The source of truth for web token values is [`apps/web/src/design-system/tokens.ts`](apps/web/src/design-system/tokens.ts). [`hanbis-theme.ts`](apps/web/src/design-system/hanbis-theme.ts) maps the semantic tokens to Astryx's visual roles; compiled CSS and theme modules are checked in for server rendering. Update the design document and token source together. Regenerate the compiled theme with `pnpm --filter @hanbis/web theme:build` and check it with `pnpm --filter @hanbis/web theme:check`.

Review the home at mobile and wide desktop widths, including a signed-out state, favorites, complete dish names, missing photos, and unregistered meals. Review store history, daily meal details, and the authentication and account screens. Confirm keyboard navigation, meaningful status text, text contrast, wrapping, and unchanged links. When adding a visual element, ask whether it helps someone make a meal decision, makes a required action easier, or communicates a real state.

## References

- The [Hugging Face DESIGN.md analysis](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/huggingface/DESIGN.md) informed the document structure, clear token definitions, and compact, near-white visual hierarchy.
- The [National Museum of Modern and Contemporary Art, Korea](https://www.mmca.go.kr/) informed the wide editorial composition and restrained use of strong color.
