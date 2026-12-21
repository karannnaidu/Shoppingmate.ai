import { describe, expect, it } from 'vitest';
import { PERSONAS } from './persona-table.js';
import { buildVoiceSystemInstruction } from './voice-instructions.js';

describe('buildVoiceSystemInstruction — Shopify brand', () => {
  it('adds the generic storefront selling + native-checkout voice rule, no Calmosis bespoke rules', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!, {
      name: 'Acme',
      domain: 'acme.myshopify.com',
      platform: 'shopify',
    });
    expect(out).toMatch(/SELLING \+ CHECKOUT/);
    expect(out).toMatch(/CHECKOUT IS NATIVE/);
    expect(out).toMatch(/do NOT ask for their address, phone, email, or card/i);
    expect(out).not.toMatch(/Bliss Club/);
    expect(out).not.toMatch(/Peace Mantra|Dog Mantra/);
  });
});

describe('buildVoiceSystemInstruction', () => {
  it('always includes the no-numeric-prices rule', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!);
    expect(out).toMatch(/never speak numeric prices/i);
    // Regression for 2026-05-24 hallucination: the rule must explicitly tell
    // the model to refer to the on-screen price card instead of "paraphrasing"
    // a number it doesn't know. The old rule's example "a few hundred dollars"
    // was being parroted back as the answer for $30/mo plans.
    expect(out).toMatch(/on screen|price card|card on screen/i);
    expect(out).toMatch(/do not invent|hallucinations/i);
  });

  it('includes the persona voice descriptor verbatim', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.coach!);
    expect(out).toContain(PERSONAS.coach!.voiceDescriptor);
  });

  it('includes a "Voice cadence" line', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.stylist!);
    expect(out).toMatch(/voice cadence/i);
  });

  it('tells the voice model to mirror the visitor\'s language (multilingual)', () => {
    // Regression for 2026-06-08 Calmosis report: native-audio replied in
    // English even when the visitor spoke Hindi/Hinglish because the all-English
    // system prompt biased the model toward English. The instruction must tell
    // the model to detect and reply in the visitor's language and to switch when
    // they switch.
    const out = buildVoiceSystemInstruction(PERSONAS['calmosis-clinician']!, {
      name: 'Calmosis',
      domain: 'calmosis.com',
    });
    expect(out).toMatch(/language/i);
    expect(out).toMatch(/same language|match their language|reply in (that|the same)/i);
    // A lone "hello" once got a Spanish reply (gemini-3.8-live, 2026-10-27).
    expect(out).toMatch(/single word[\s\S]*"hello"[\s\S]*are English/i);
    expect(out).toMatch(/switch/i);
  });

  it('non-demo voice instruction forbids speaking tool / function syntax', () => {
    // Regression for 2026-06-08 Calmosis report: the voice bot spoke literal
    // tool syntax aloud — "products.search(query=...)", "cart.add(sku=...)",
    // "site.navigate(...)" — because the non-demo voice prompt never told it
    // not to. Gemini has no tool channel; a separate Sonnet side-channel drives
    // the page. The prompt must forbid verbalizing tools and explain the split.
    const out = buildVoiceSystemInstruction(PERSONAS['calmosis-clinician']!, {
      name: 'Calmosis',
      domain: 'calmosis.com',
    });
    expect(out).toMatch(/never speak[^.]*\b(function|json|code|programming|technical)/i);
    expect(out).toMatch(/background|automatically|behind the scenes/i);
    // Anti-priming: the rule must NOT contain literal tool-call examples, which
    // prime native-audio to say them (the 2026-06-15 recurring leak).
    expect(out).not.toContain('site.navigate(');
    expect(out).not.toContain('cart.add(');
  });

  it('Calmosis voice instruction introduces itself and drives upsell/conversion', () => {
    const out = buildVoiceSystemInstruction(PERSONAS['calmosis-clinician']!, {
      name: 'Calmosis',
      domain: 'calmosis.com',
    });
    expect(out).toMatch(/introduce yourself/i);
    expect(out).toMatch(/upsell/i);
    expect(out).toMatch(/Bliss Club membership is DISCONTINUED/);
    expect(out).not.toMatch(/10% off everything/);
    // anti-priming: still no literal tool-call examples
    expect(out).not.toContain('coupon.apply(');
  });

  it('demo mode tells the voice model not to recite tool names and to answer pricing in voice', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!, undefined, { demoMode: true });
    expect(out).toContain('VOICE MODE PRICING + TOOLS');
    expect(out).toMatch(/never speak tool names/i);
    expect(out).toMatch(/do not redirect.*chat/i);
    expect(out).not.toContain('site.navigate({');
    expect(out).not.toContain('TOUR TOOLS');
  });

  it('demo mode pitches service businesses too, not e-commerce only', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!, undefined, { demoMode: true });
    expect(out).toContain('WHO SHOPPINGMATE IS FOR');
    expect(out).toMatch(/service business \(a clinic, salon or restaurant\)/);
    expect(out).not.toContain('e-commerce founders');
  });

  it('injects a RETURNING VISITOR section when visitorSummary is provided', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!, undefined, {
      visitorSummary: 'Karan from Mumbai (visit #3).',
    });
    expect(out).toContain('RETURNING VISITOR');
    expect(out).toContain('Karan from Mumbai (visit #3).');
  });

  it('omits the RETURNING VISITOR section for first-time visitors (no summary)', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!);
    expect(out).not.toContain('RETURNING VISITOR');
  });

  it('injects a LIVE SIGNAL section when liveSignal is provided (Phase 4)', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!, undefined, {
      liveSignal: 'intent=ready_to_buy · urgency=high',
    });
    expect(out).toContain('LIVE SIGNAL');
    expect(out).toContain('intent=ready_to_buy · urgency=high');
  });

  it('omits the LIVE SIGNAL section when liveSignal is unset (Phase 4)', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!);
    expect(out).not.toContain('LIVE SIGNAL');
  });

  it("injects a WHAT'S WORKING FOR THIS BRAND section when brandPlaybook is provided", () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!, undefined, {
      brandPlaybook: 'LEAD WITH ready_to_buy.',
    });
    expect(out).toContain("WHAT'S WORKING FOR THIS BRAND");
    expect(out).toContain('LEAD WITH ready_to_buy.');
  });

  it('omits the brand playbook section when brandPlaybook is unset/empty', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!, undefined, { brandPlaybook: '' });
    expect(out).not.toContain("WHAT'S WORKING FOR THIS BRAND");
  });

  it('demo mode also mirrors the visitor language and does not force English-only', () => {
    const out = buildVoiceSystemInstruction(PERSONAS.concierge!, undefined, { demoMode: true });
    expect(out).toMatch(/same language|match their language|reply in (that|the same)/i);
    // A lone "hello" once got a Spanish reply (gemini-3.8-live, 2026-10-27).
    expect(out).toMatch(/single word[\s\S]*"hello"[\s\S]*are English/i);
    expect(out).toMatch(/switch/i);
    // The old "Speak natural conversational English only" line forced English
    // even when the founder spoke another language — must be gone.
    expect(out).not.toMatch(/english only/i);
  });
});

describe('buildVoiceSystemInstruction — service businesses', () => {
  it('a clinic gets a booking role and clinic safety rules, not a shopping/checkout role', () => {
    const out = buildVoiceSystemInstruction(
      PERSONAS.concierge!,
      { name: 'Clove Dental', domain: 'www.clovedental.in', platform: 'shopify' },
      { brandSummary: 'Dental clinic chain offering check-ups and treatments; book appointments online.', brandCategories: ['Dental Clinic', 'Appointments'] },
    );
    expect(out).toMatch(/help them book or send an enquiry/);
    expect(out).toMatch(/NEVER diagnose/);
    expect(out).toMatch(/emergency/);
    expect(out).not.toMatch(/shopping assistant/);
    expect(out).not.toMatch(/SELLING \+ CHECKOUT/);
  });
});
