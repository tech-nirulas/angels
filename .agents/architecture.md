# Architecture Reference: Angels Consumer Web App

This document details the architectural design, directory layout, routing, UI system, state management, and third-party integrations for the **angels** (Consumer Portal) codebase.

---

## 1. Directory Structure

```
angels/
├── app/                      # Next.js App Router root
│   ├── (auth)/               # Route group for Login and Signup views
│   ├── addresses/            # User delivery address manager
│   ├── cart/                 # Cart review and checkout configuration page
│   ├── menu/                 # Product browsing catalog (Category tabs, product grid)
│   ├── orders/               # User order history and status tracking page
│   ├── profile/              # User profile details
│   ├── verify-otp/           # OTP screen after signup/login
│   ├── layout.tsx            # Global HTML shell injecting Redux & Theme providers
│   └── page.tsx              # Home landing page with banners, bestsellers, and hero sections
├── components/               # UI components
│   ├── 3d/                   # Three.js interactive components (CakeScene.tsx)
│   ├── common/               # General UI: header, footer, loaders
│   ├── layout/               # Shell structures (Navbar, MobileNavigation)
│   ├── sections/             # Home layouts (Hero, Featured, Trending, Best Sellers, Categories)
│   └── ui/                   # Reusable atomic elements (Buttons, Inputs, Cards)
├── features/                 # Redux Slices, RTK Query API Services, and feature logic
│   ├── auth/                 # Authentication slice (authSlice) and API (authApiService)
│   ├── cart/                 # Cart logic: cartSlice, local guest cart sync, and cartThunk
│   ├── products/             # Product selection and filters
│   └── address, order, user  # Dedicated client slices for checkout/profile flow
├── redux/                    # Redux store config
│   ├── api.ts                # Map of all RTK Query apiServices
│   ├── reducer.ts            # Dynamic Redux reducer map generation
│   └── store.ts              # Store definition
├── utils/                    # Helper constants (constants.ts) and formatters
└── local.sh                 # Environment variables and developer port settings (port: 8080)
```

---

## 2. Special Features & Visual Systems

### 3D Interactive Cakes (`components/3d/`)
- Uses **Three.js** to render interactive 3D models (like 3-tiered cakes in `CakeScene.tsx`) on the user client.
- Mounts vanilla Three.js objects (`WebGLRenderer`, `PerspectiveCamera`, `Scene`, standard lighting, and textures) inside a standard React `useEffect` hook with a container container reference (`mountRef`).
- Responsive resizing is bound to browser resize events within the hook.

### Styling & Animation
- **Material-UI (MUI)**: Custom theme variables for warm, premium bakery color palettes (pinks, creams, dark brown highlights).
- **Tailwind CSS v4**: Utility layout spacing.
- **Framer Motion & GSAP**: Scroll-triggered animations, page transitions, and card hover scaling effects.

### Homepage Merchandising Collections
- `app/page.tsx` composes the homepage sections in display order; product collections use RTK Query hooks from `features/products/productApiService.ts`.
- `FeaturedSection` uses the featured-products endpoint. `TrendingSection` and `BestSellersSection` use their corresponding product endpoints and share `MerchandisingProductsSection` for cards, loading placeholders, modal details, and cart interactions.
- Trending is selected with the product `trending` flag; Best Sellers uses the existing `bestSeller` flag. Both are managed from product merchandising controls in AIMK Admin.

### Address & Maps Integration
- Uses `@react-google-maps/api` to render address pins and location autocomplete.
- Integrates with the Google Maps SDK using keys declared in `local.sh` (`NEXT_PUBLIC_GOOGLE_MAPS_KEY`).

---

### Product Modal (`components/ui/ProductModal.tsx`)

- Opened from `/menu`, `/cakes`, `/cakes/[slug]`, `MenuSection` and `FeaturedSection` via `useModal().openModal(...)`.
- **`onAddToCart` is event-first — `(e: React.MouseEvent, product: Product)`** — deliberately identical to `ProductCard`'s prop, because every page hands the same `handleAddToCart` to both and those handlers call `e.stopPropagation()`. A single-argument signature here silently breaks Add to Cart at every call site.
- Callers pass **no `title`** (the modal renders the product name itself) and `disableContentPadding: true` so the image panel runs edge-to-edge. `ModalProvider` renders its title bar only when a title is supplied, and floats a close button over the content otherwise.
- The image is locked to 1:1 with an aspect-ratio box, matching `IMAGE_SLOTS.productGallery`.
- The layout grid uses `minmax(0, 1fr)` tracks with `minWidth: 0` on both columns — a bare `1fr` cannot shrink below the thumbnail strip's min-content width and overflows narrow dialogs.
- **Tab Navigation & Conditional Nutrition Display**: Tabs use semantic string values (`"overview" | "nutrition" | "storage" | "reviews"`). When a product has no nutritional information defined (`hasNutrition === false`), the "Nutrition" `<Tab />` is completely omitted from the DOM (not disabled), and active tab state safely defaults to `"overview"`.

### Product Cards Full Title Wrapping (`components/ui/ProductCard.tsx`, `components/sections/FeaturedSection.tsx`)
- Product title Typography renders with natural multiline wrapping (`wordBreak: "break-word"`, `flex: 1`) without `WebkitLineClamp: 1` single-line truncation.
- Cards maintain strict equal-height layouts across rows via `Card sx={{ height: "100%" }}` and `CardContent sx={{ flexGrow: 1 }}`.

### Order Status Vocabulary

- `utils/orderStatus.ts` mirrors the Prisma `OrderStatus` enum and backs both `/orders` and `/orders/[id]`. `aimk_admin/utils/orderStatus.ts` is a byte-identical copy — **change both together**.

### Homepage "Order" Section (`components/sections/OrderSection.tsx`)

- **Not a form.** It used to duplicate the full custom-cake enquiry (name, email, phone, occasion, date, vision) as a second form that submitted nowhere (`setSubmitted(true)` was the entire handler). The one real, working custom-cake request flow — image upload, delivery address, backend mutation, WhatsApp handoff — lives at `/customize` (`app/customize/page.tsx`).
- The section is now a compact info block + CTA: three info bullets (booking lead time, what to share, delivery area) and two buttons — **Start Customizing** (`router.push('/customize')`) and **Chat on WhatsApp** (`CONTACT_INFO.getWhatsappUrl(...)` targeting `9250010683`).
- Keep it that way: if this section grows a form field again, it is duplicating `/customize` and will drift out of sync with it (delivery city, flavour list, etc. are only defined once, in `/customize`).

### Footer & Contact Info (`constants/contact.ts`, `components/layout/Footer.tsx`)

- Contact details live centrally in `constants/contact.ts` (single source of truth):
  - Address: `A-65, Sector 64, Noida, Uttar Pradesh 201301`
  - Email: `callcenter@nirulas.com`
  - Toll-Free: `1800 102 5247`
  - Mobile: `+91 84448 49940`
  - WhatsApp: `+91 92500 10683`
- Link columns (`FOOTER_LINKS`) point only to routes that exist on this site (`/`, `/menu`, `/cakes`, `/customize`, `/orders`, `/addresses`, `/profile`, `/cart`) via `next/link`. Do not add a link here for a page that doesn't exist yet — that was the original problem (`Wedding Cakes`, `Wholesale`, `Careers`, etc. all pointed at `href="#"`).
- No newsletter signup: the previous one had no backend and no handler at all (the "Join" button did nothing). There is no subscribe endpoint in `aimk_backend`, so it was replaced with the real contact block instead of being wired to nothing.
- Social icons: Instagram/Facebook are decorative (no verified handles exist to link to — do not fabricate one). WhatsApp is a real, working `wa.me` link (`CONTACT_INFO.getWhatsappUrl()`).

### Dietary Classification & FSSAI Badges (`components/common/DietaryBadge.tsx`)
- Standard Indian food classification symbol (FSSAI 2020 Regulations) indicator for bakery catalog:
  - **Vegetarian**: Green border (`#16A34A`) with solid green circular dot.
  - **Non-Vegetarian**: Red border (`#DC2626`) with solid red upward-pointing equilateral triangle (`▲`, rendered via crisp inline SVG polygon).
  - **Contains Egg**: Amber border (`#D97706`) with solid amber upward-pointing equilateral triangle (`▲`, rendered via crisp inline SVG polygon).
- Built strictly with MUI `Box` and `Tooltip` with standard dimension sizes (`small`: 15px outer / 7px inner, `medium`: 18px outer / 8px inner).
- Accessible with `role="img"`, dynamic `aria-label`, and `aria-hidden="true"` on inner SVG. Only renders on authoritative dietary metadata; returns `null` if unclassified.
- **Integration Points**:
  - `ProductCard.tsx`: Mounted alongside product name in a flex header with `gap: 0.75` and `size="small"`.
  - `FeaturedSection.tsx`: Mounted in `FeaturedProductCard` header alongside product name with `gap: 0.75` and `size="small"`.
  - `ProductModal.tsx`: Mounted alongside modal product title (`variant="h4"`) with `size="medium"`, and embedded within an explicit dietary classification tag ("100% Vegetarian", "Non-Vegetarian", or "Contains Egg") paired with `DietaryBadge` (`size="small"`) in the dietary section.

### Product Variants, Modifiers & Add-ons Architecture
- **Catalog Card Interaction (`ProductCard.tsx`, `AddToCart.tsx`)**:
  - Products with size variants dynamically render their starting price as `"From " + formatCurrency(minPrice)`.
  - Products with variants or modifier groups display a **"CUSTOMISE"** button with a tune icon. Clicking "CUSTOMISE" triggers the product customization modal directly.
  - Simple standalone products retain the quick direct-add counter.
- **Customization Modal (`ProductModal.tsx`)**:
  - **Size Variants Selector**: Interactive pill cards rendering variant size/weight names (e.g. 500g, 1 kg) with real-time tax-inclusive pricing, active state highlights, and out-of-stock indicators.
  - **Modifier Groups Selector**: Single-select modifier groups (`maxSelections === 1`) render as radio controls; multi-select groups render as checkboxes with add-on surcharges (`+₹50` or `Free`).
  - **Real-time Price Engine**: Dynamically sums `(Variant Base Price + Modifiers Surcharge)` with GST calculations.
  - **Validation Guard**: Blocks addition and displays `Select [Group Name]` if any mandatory modifier group is unsatisfied.
  - **Dynamic Facts**: Binds to `activeVariant.weight` when a size variant is chosen.
- **Client Configuration Hashing (`utils/cartHash.ts`)**:
  - Standalone pure JavaScript RFC 1321 MD5 hash algorithm matching `aimk_backend`'s `CartService.computeConfigurationHash`.
  - Computes `computeClientConfigHash(productId, variantId, modifierOptionIds)` identically to backend.
- **Cart Redux State & Merging (`features/cart/cartSlice.ts`, `features/cart/cartEndpoints.ts`, `app/cart/page.tsx`)**:
  - Keyed by `configurationHash`: different sizes or add-on combinations of the same product create distinct, independent line items.
  - Adding identical configurations increments that specific line's quantity.
  - Line items in `app/cart/page.tsx` display variant size badges (e.g. `500g`) and add-on chips with tax-inclusive pricing.
  - Steppers and deletions route by `item.id || item.configurationHash || item.productId`, preventing collisions across variants.
  - Login cart merge passes full variant and modifier snapshot metadata.
- **Order Details Display (`app/orders/[id]/page.tsx`)**:
  - Order line items read and display `item.customizations.variant.name` and selected add-on chips.

### Merchandising Badges & Default Menu Priority Sorting
- **Badges on Storefront**:
  - `ProductCard.tsx`: Stacks top-left badge chips for Discount, Best Seller (`theme.palette.warning.main`), Recommended (`#7C3AED` Royal Violet), Featured (`theme.palette.primary.main`), New Arrival (`theme.palette.info.main`), and Seasonal (`theme.palette.success.main`).
  - `ProductModal.tsx`: Displays matching `BadgeChip` indicators in modal header.
- **Default Menu Sorting (`app/menu/page.tsx`)**:
  - When `sortBy === "default"`, the `sortedProducts` memo orders items using a bitmask priority scoring:
    `bestSeller` (8) > `recommended` (4) > `featured` (2) > `newArrival` (1) > `createdAt` (desc).
  - Matches backend multi-tier SQL ordering, preventing missing top items caused by server pagination.
  - When users select an explicit sort option (`price_asc`, `price_desc`, `rating_desc`, `name_asc`), items sort strictly by that selected metric without pinning badges to the top.

## 3. Cart Sync & Checkout Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant LocalCart as Redux Cart State (Guest)
    participant ServerCart as Backend Cart DB (:9090)
    
    User->>LocalCart: Add items (Guest Mode)
    Note over LocalCart: Items saved in Redux State
    User->>User: Logs in / Verifies Email OTP
    User->>ServerCart: POST /auth/verify-otp { guestCart: LocalCart }
    Note over ServerCart: Backend merges Guest Cart with DB Cart
    ServerCart-->>LocalCart: Returns merged cart items
    Note over LocalCart: Redux state updated, guestCart cleared
```

- **Authentication / OTP**: User inputs phone/email, Twilio triggers OTP in backend, user redirects to `/verify-otp`.
- **Cart Sync**: Local/Guest cart is kept in Redux (`cartSlice.ts`). Upon successful OTP verification, the guest cart is sent as a payload in `verifyOtp` mutation to merge it on the server database.
- **Razorpay Payments**:
  - The Checkout interface interacts with Razorpay SDK (`window.Razorpay` script loaded dynamically).
  - Razorpay order ID is fetched from `/order/create` (backend), payment overlay displays, and callback calls `/payment/verify` to confirm.

---

## 4. Authentication & Security Flow (Passwordless & RTR)

### Unified Passwordless Experience
- Customers authenticate completely passwordlessly on both the `LoginModal` and the `/login` page using:
  - **Email OTP**: Requests verification OTP via `/auth/request-otp`, verifies OTP via `/auth/verify-email-otp` to get an `emailVerificationToken`, and completes login/registration via passwordless endpoints.
  - **Phone OTP**: Handled via the MSG91 OTP widget, verifying the number on the client and resolving with an access token verified by the backend.
  - **Google OAuth**: Verifies the Google ID Token. If the account doesn't have a verified phone, the app prompts for phone verification.
- User profile completion (First & Last name entry) is requested only on registration (`NEW_USER`).

### Session Lifespans & Automatic Refresh
- **Access Token**: Valid for `15m`, saved securely in LocalStorage using AES-GCM encryption (`helpers/encryptToken.helper.ts`).
- **Refresh Token**: Stored as a high-entropy string in LocalStorage.
- **Automatic RTR**: All RTK Query API slices (`authApiService`, `userApiService`, etc.) use a unified `baseQueryWithReauth` wrapper. When a query fails with `401 Unauthorized` (indicating access token expiry), it automatically fires a POST request to `/auth/refresh` using the `refreshToken`, rotates both tokens in storage, updates the Redux store, and transparently retries the failed request.

## Now and Later checkout

The delivery confirmation dialog can quote available IST dates for the current cart and address. A preorder-only product or variant requires Later, and customers use Razorpay to confirm the booking. Product cards, variant selection and cart lines display the purchase restriction from the API. The cart checks catalogue availability for older guest lines without a saved policy, and My Orders displays the delivery date. The customer can request changes through the order support flow.

The cart reads the current payment mode from `GET /order/scheduled-availability` on checkout open and while the dialog is open. Cash on Delivery only pauses new scheduled bookings. A customer with an active hold can still pay online before the hold expires.

The desktop and mobile headers provide a pincode checker backed by Delivery Zones. Address entry and cart checkout show the same coverage status for the selected pincode. The chosen pincode is kept for the current browser tab, while checkout validates the actual delivery address on the server.
