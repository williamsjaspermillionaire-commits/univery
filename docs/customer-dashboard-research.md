# Customer dashboard: research and implementation

Base: main `9e7b2a9301b18b1bd04159bfa88b6e1a011b3160`.

## Sources reviewed

Public pages were fetched directly; this is a review of their published product structure, not a claim of logged-in app access or a usability study.

| Source | Observed pattern | UNIVERY decision |
| --- | --- | --- |
| [Chowdeck](https://chowdeck.com/) | Explore categories, place an order, live order updates and customer support; food plus groceries and local markets | Keep category discovery tied to actual catalogue categories, with stores and available products prominent. Surface a current order above browsing. |
| [DoorDash](https://www.doordash.com/) | Restaurants and grocery/convenience categories, saved/current location, order history and help | Put a real saved delivery location at the start of the customer dashboard and give orders and saved favourites direct entry points. The public response included a connection-security message, so no claims are made about its authenticated app. |
| [Glovo](https://glovoapp.com/en) | Enter an address to see what is nearby; explore local stores; track orders in real time | Make the location choice explicit. Preserve checkout coverage checks and real order status rather than inventing delivery times or claiming address-filtered availability before the backend verifies it. |
| [USWDS pagination](https://designsystem.digital.gov/components/pagination/) | Previous/next, current-page indication, first/last destinations and ellipses for long collections | Use bounded page controls with accessible labels, `aria-current`, item ranges and keyboard focus at the updated section heading. |

Baymard's pagination article returned HTTP 403; it was not used as evidence. No access challenge was bypassed. Competitor wording, artwork and layouts were not copied.

## Problems addressed

The customer home previously placed a large map before the shopping lists and used a decorative marketing hero. Explore appended more cards indefinitely. Some legacy mobile rules hid cards after the second position. Store menus rendered every item at once. Orders were limited to the most recent 50 rows and treated rejected orders as active.

## Delivered behavior

- A compact customer welcome, real delivery-location selector, order/favourites shortcuts and an actual active-order summary. No invented ratings, ETA or new offers.
- Six stores and eight products per page on Home and Explore, with independent page state, available sorting by name/fee or name/price, clear ranges and clamped boundaries. Search/category changes reset the relevant pages.
- Twelve menu items per page, local search/category resets and preserved menu page when returning from a product detail.
- Separate active and past order pages, six per page, fetched from Supabase with exact owner-scoped counts, stable `created_at,id` ordering and server ranges. All history remains reachable beyond 50 orders. Rejected orders belong in history. Selected-order lookup is independently owner-scoped and survives page boundaries.
- Map rendering is opt-in using an expanded/collapsed control after the shopping lists. Existing landmarks, directions and fallback map behavior remain available. Closing the map removes it and runs the existing cleanup.
- New scoped responsive rules ensure every card in the current page remains visible. Page changes focus the updated heading; reduced motion uses immediate scrolling.
- A prepared lime U icon based on the user's supplied logo replaces the wordmark favicon and generic install icons: 32px favicon, 180px Apple icon, and 192/512px install icons. The prepared source is retained under `public/brand`; `qa/render_brand_icons.py` reproduces raster sizes. The existing public wordmark assets are preserved. New icon URLs avoid stale branding without changing the existing service worker. Icons declare `purpose:any` rather than promising safe maskable cropping.

Catalogue and menu pagination operate on the existing loaded catalogue snapshot; backend catalogue query limits have not changed. Order pagination is server-side. Fees displayed on cards are store catalogue fees; final eligibility and totals still come from the checkout quote. This increment does not add delivery zones, payment methods, provider credentials or migrations.

See [QA evidence](../qa/customer-dashboard/README.md) for fixture boundaries and commands. Production remains unchanged until this feature is reviewed and merged.

The initial service-worker cache-version edit was removed after automatic review rejected uploading its pre-existing Firebase configuration. App icons use new filenames instead. The unchanged worker continues to fetch/cache assets normally; no key or provider configuration is added.
