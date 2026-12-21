// Idempotent seeder: load the shoppingmate self-pitch KB directly into
// brand_kb_chunks for the dogfood merchant. Bypasses the upload/R2 flow
// because the demo merchant doesn't need a document trail — we just want
// Sage on shoppingmate.shop to have positioning/pricing/FAQ context.
//
// Run via:
//   pnpm --filter @shoppingmate/api tsx apps/api/scripts/seed-shoppingmate-kb.ts
//
// Or against Railway:
//   railway run --service api tsx apps/api/scripts/seed-shoppingmate-kb.ts
import { db, schema } from '@shoppingmate/db';
import { eq } from 'drizzle-orm';
import { encode } from 'gpt-tokenizer';

const MERCHANT_ID = process.env.SHOPPINGMATE_DEMO_MERCHANT_ID ?? 'SM-XPK2EN';

// One section per chunk. Keeps each well under the 512-token chunk cap and
// lets the prompt builder concatenate them in order. Update sections in place
// — re-running this script wipes existing chunks for this synthetic doc and
// re-inserts.
const SECTIONS: { heading: string; body: string }[] = [
  {
    heading: 'What shoppingmate is',
    body: `shoppingmate puts Olivia — a text and voice assistant — on any business website with a single <script> tag. It works for online stores AND service businesses. On a store, Olivia understands the catalog, answers questions, recommends products, builds carts and guides shoppers to the store's own checkout. On a service business website (clinics, salons, restaurants, agencies and more), Olivia answers questions about services, timings, prices and location, and takes booking requests, quote requests and enquiries that go straight to the owner's dashboard and inbox. Every business also gets customer care: complaints, returns, cancellations, order tracking and feedback become requests the team can act on. It works on Shopify, WooCommerce, Magento, BigCommerce, Wix, Squarespace, WordPress and custom-built sites.`,
  },
  {
    heading: 'Who it is for',
    body: `Any business whose website gets visitors with questions — not only e-commerce. Online stores: growth-stage brands in apparel, beauty, supplements and wellness, home goods, jewelry, electronics, food and pet supplies, especially considered purchases where buyers ask a lot before deciding. Service businesses: clinics and dental practices, salons and spas, restaurants and cafés, gyms and studios, real estate, agencies and consultants, coaches and tutors, repair and home services. If visitors leave a website without booking, enquiring or buying because nobody answered their question, shoppingmate is for them.`,
  },
  {
    heading: 'Service businesses (bookings and enquiries)',
    body: `For a service business, Olivia's goal is a booking or an enquiry, not a cart. She answers questions from the website and the owner's documents (services, menus, treatments, timings, prices, location, policies), then collects what the team needs — name, phone or email, preferred date and time, and what the visitor needs — reads it back, and sends it as a request. Booking and quote requests show up in the dashboard and the owner's inbox; the dashboard home for service businesses leads with bookings and enquiries instead of orders and revenue. Olivia never confirms an appointment herself — the team confirms it. Clinics get extra care: no diagnosis or medical advice, and emergencies are pointed to emergency services. The business type is detected automatically from the website and can be changed in Settings.`,
  },
  {
    heading: 'How install works',
    body: `Install is a one-line script tag the brand pastes before the closing body tag of every page. The tag boots a tiny widget bundle (~35 KB gzip) that lazy-loads voice only if the visitor opts in. After install, the brand visits the shoppingmate dashboard, connects their store platform (OAuth for Shopify/Woo/etc.), and the catalog ingests in minutes. The brand can upload a Knowledge Base PDF or markdown file with brand voice, FAQs, return policy, and shipping rules — Sage uses it for context. End-to-end install to first live conversation is typically under 15 minutes.`,
  },
  {
    heading: 'Pricing tiers',
    body: `Three monthly plans, priced by conversations (1 conversation = 1 credit, text or voice). Every plan includes Olivia by voice and chat on every page, cart, discount-code and checkout help, customer requests (complaints, returns, bookings, feedback) sent to your inbox, a dashboard with every conversation, and training on your products and policies. Starter: 100 conversations a month. Growth (most popular): 350 conversations a month, plus Store Insights — where shoppers get stuck, a weekly list of fixes in plain English, heatmaps by page type and a weekly Insights email, up to 50,000 tracked visits a month. Scale: 1,000 conversations a month, plus detailed shopper journeys, Insights export for the team, twice the page-level history and 250,000 tracked visits a month. Extra conversation packs can be bought any time. Bigger needs: write to hello@shoppingmate.shop for a custom plan. Exact prices are on the pricing page.`,
  },
  {
    heading: 'Voice vs text mode',
    body: `Every visitor session can be text-only or voice-enabled. Voice runs over LiveKit with Google Gemini 2.5 Flash native-audio for low-latency turn-taking. The visitor clicks the mic button to start, and Sage responds with natural speech — the same brain that powers text. Voice and text share session state, so a visitor can switch mid-conversation. Text mode uses Anthropic Claude Sonnet for reasoning. Both paths share tool-calling: products.search, cart.add, coupons.apply, checkout.url.`,
  },
  {
    heading: 'Personas',
    body: `Sage is the default persona — calm, helpful, neutral. Brands can pick from a library of named personas to match their tone: Lumi (witty stylist for apparel/beauty), Kai (direct fitness coach for supplements/sports), Olivia (concierge for luxury/jewelry), Theo (story-driven curator for home/artisanal), Maya (clear guide for electronics), Arjun (subject expert for B2B/auto), Ana (warm host for food/seasonal). Each persona has a matched voice (Gemini Aoede, Leda, Fenrir, Kore, Orus, Puck, Charon, Zephyr). Pro tier customers can author fully custom personas.`,
  },
  {
    heading: 'Brand dashboard',
    body: `Each brand gets a web dashboard at www.shoppingmate.shop/app showing live conversations, conversion analytics, KB document management, persona selection, billing, and team members. Operators can review transcripts, see which products got the most interest, and tune Sage's behavior with KB uploads. The dashboard does not double as Slack — Slack is reserved for shoppingmate's own internal ops. Brand-side notifications go through email or webhook.`,
  },
  {
    heading: 'Privacy and data',
    body: `Visitor messages are processed in-flight and stored only as session transcripts attached to the merchant. shoppingmate does not sell or share visitor data. PII (email, phone, full names) is stripped before LLM calls. The widget runs cookieless by default; it uses a per-session id that expires when the tab closes. SOC 2 audit is in progress; HIPAA and PCI are not in scope today.`,
  },
  {
    heading: 'FAQ — what about competitors',
    body: `Don't compare to specific competitors by name. The shoppingmate angle: we are cross-platform from day one (most chat tools are Shopify-only), we run voice natively (most are text-only), and we charge by conversation rather than seat. If asked "is this like X?", say: "I'd rather show you what shoppingmate does and let you judge — want a quick tour on a sample catalog?"`,
  },
  {
    heading: 'FAQ — how does Sage know my catalog',
    body: `Once the platform connector is authorized, shoppingmate ingests products, variants, prices, inventory, and metadata via the platform's API. Re-sync runs hourly by default and can be triggered manually from the dashboard. For non-supported platforms, the DOM adapter scrapes the storefront on demand. KB uploads add brand-specific knowledge (returns, shipping, sizing, brand voice) on top of the catalog data.`,
  },
  {
    heading: 'FAQ — does it slow my site down',
    body: `The widget bundle is ~35 KB gzip and lazy-loads everything else (LiveKit voice client, persona portraits) only when the visitor engages. First paint of the brand site is unaffected. The widget script is async-deferred and runs after document load. There is no measurable Core Web Vitals impact — INP and CLS budgets are preserved.`,
  },
];

async function main() {
  // Find or create a synthetic "self-pitch" document row to anchor the chunks.
  const filename = 'shoppingmate-self-pitch.md';
  let [doc] = await db
    .select()
    .from(schema.brandKbDocuments)
    .where(eq(schema.brandKbDocuments.merchantId, MERCHANT_ID))
    .limit(1);

  if (doc) {
    // Wipe existing chunks so re-running picks up edits without dupes.
    await db
      .delete(schema.brandKbChunks)
      .where(eq(schema.brandKbChunks.documentId, doc.id));
    console.log(`cleared existing chunks for doc ${doc.id}`);
  } else {
    const inserted = await db
      .insert(schema.brandKbDocuments)
      .values({
        merchantId: MERCHANT_ID,
        filename,
        mimeType: 'text/markdown',
        sizeBytes: 0,
        storageUrl: 'inline://seed-shoppingmate-kb',
        status: 'ready',
        readyAt: new Date(),
      })
      .returning();
    doc = inserted[0];
    if (!doc) throw new Error('failed to insert kb document row');
    console.log(`inserted kb document ${doc.id}`);
  }

  const rows = SECTIONS.map((s, i) => {
    const text = `## ${s.heading}\n${s.body}`;
    return {
      documentId: doc.id,
      merchantId: MERCHANT_ID,
      chunkIndex: i,
      text,
      tokenCount: encode(text).length,
    };
  });

  if (rows.length > 0) {
    await db.insert(schema.brandKbChunks).values(rows);
  }

  await db
    .update(schema.brandKbDocuments)
    .set({ status: 'ready', readyAt: new Date(), sizeBytes: rows.reduce((n, r) => n + r.text.length, 0) })
    .where(eq(schema.brandKbDocuments.id, doc.id));

  await db
    .update(schema.merchants)
    .set({ knowledgeBaseStatus: 'ready' })
    .where(eq(schema.merchants.id, MERCHANT_ID));

  console.log(
    `seeded ${rows.length} chunks (~${rows.reduce((n, r) => n + r.tokenCount, 0)} tokens) for ${MERCHANT_ID}`,
  );
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
