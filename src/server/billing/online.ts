import { dodoConfigured } from "@/server/billing/dodo/client";

/**
 * Online checkout (Dodo) is switched off until ONLINE_CHECKOUT=on is set, whatever Dodo keys or products
 * are configured. While it is off every plan card offers "Talk to us", which emails the sales team
 * (sendUpgradeRequestEmail), and credit top-ups are hidden.
 */
export function onlineCheckoutEnabled(): boolean {
  return process.env.ONLINE_CHECKOUT === "on" && dodoConfigured();
}
