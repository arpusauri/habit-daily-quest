# Limited banners

Deploy the server and client together. The existing `limited_banners` table stores admin events. Automatic slots are calculated on request and need no migration, scheduled job or generated rows. Clients opened before this update need a refresh before making a limited pull.

## Schedule

The [rotation](bannerRotation.js) starts at midnight WIB on 14 December 2026. Matrix runs for 14 days, pauses for seven days while it is the only limited theme, and returns on 4 January 2027. With multiple themes, each gets 14 consecutive days in catalog order, then the lineup repeats without a gap. The clock runs even while an admin event is active.

An enabled admin banner takes priority from its start instant up to, but excluding, its end instant. The latest start wins an overlap, with higher ID breaking ties. An interrupted event can resume. Disabled rows and items outside the eligible SSR pool are ignored. Use ISO timestamps with an explicit offset when scheduling events. The admin list shows stored events. Check `GET /api/banner/limited-status` for the effective current and next slots.

## Adding a limited theme

1. Add the theme to `COSMETIC_POOL` in [server.js](server.js) with its unique ID, item name, `rarity: "SSR"`, `limited: true` and a `bannerName`. Shop-only items cannot rotate. Standard items stay in the standard pool.
2. Register the theme's equipment slot, styles, name, Inventory and Item Index entries. Test equipping it and check that it cannot drop in standard pulls or the shard shop.
3. Check the schedule before publishing. The lineup uses elapsed slots from the fixed epoch. Changing its size or order can change the current item immediately. Use an admin event for a specific launch window.

## Pull safety

Send `currentBanner.key` as `bannerKey` with `bannerType: "limited"`. The API resolves the schedule after acquiring the player lock. A missing or outdated key returns HTTP 409 before any deduction. Refresh status and let the player choose again. Limited pity and the featured guarantee carry across events. Standard pity remains separate.

Run `node server/tests/achievements.cjs` from the repository root to exercise the schedule, event overrides, expired keys and guaranteed pulls in the isolated database.
