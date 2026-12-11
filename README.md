# Divine Intervention: We Collide

The cinematic campaign website for *Divine Intervention: We Collide*, created by Donna “Sachi” Butler. It brings the story, the production's first look, character profiles, and official merchandise together in one experience.

## Website review

[Open the campaign preview](https://divine-intervention-film.merryfly132.chatgpt.site/). The current preview requires authorized access through ChatGPT.

- Home — cinematic opening, time crossing, characters, media, and the signed novel.
- `/archive/` — the story timeline, MAGTA, and character profiles.
- `/production/` — creator profile, verified production photographs, and the Chatsworth scene.
- `/shop/` — official book and merchandise catalog, current Shopify options and prices, shopping bag, and Shopify checkout.

Production photos and footage are distinguished from AI-assisted campaign artwork in the site.

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
npm run check
npm run build
npm run preview
```

This project uses Astro with static HTML output, Tailwind CSS and native browser interactions. The build output is in `dist/`. The store uses Divine Collide's public Shopify Storefront API and hands purchases to the existing Shopify checkout. No private Shopify credentials are required for this source.

## Shopify and the studio website

The long-term public home is `https://divinecollide.com/`. The planned migration adapts this design into an editable Shopify Online Store 2.0 theme, keeping the existing Shopify catalog, inventory and checkout in use. The current Astro preview is a separate review environment.

Out of the Triangle Productions remains the studio's website and production directory. Once the campaign is published to the existing Shopify domain, its Divine Intervention production listing can link to that domain. The film campaign can link back to the approved studio website from its production page. Each site can retain its own visual identity while sharing approved production information, official credits, and a single commerce backend.
