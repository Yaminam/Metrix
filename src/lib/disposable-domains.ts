/**
 * Well-known throwaway mailbox providers. A trial started from one of these gets
 * no free credits (the account still works). Deliberately short and static: it
 * stops the casual farm, not a determined attacker, and it never blocks signup.
 */
export const DISPOSABLE_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamail.biz",
  "guerrillamail.de", "guerrillamailblock.com", "sharklasers.com", "grr.la", "pokemail.net", "spam4.me",
  "10minutemail.com", "10minutemail.net", "10minutemail.co.uk", "20minutemail.com", "tempmail.com",
  "temp-mail.org", "temp-mail.io", "tempmail.net", "tempmailo.com", "tempail.com", "tempr.email",
  "throwawaymail.com", "trashmail.com", "trashmail.net", "trashmail.de", "trash-mail.com", "yopmail.com",
  "yopmail.net", "yopmail.fr", "cool.fr.nf", "jetable.org", "nospam.ze.tc", "getnada.com", "nada.email",
  "dispostable.com", "maildrop.cc", "mailnesia.com", "mailcatch.com", "mintemail.com", "mytemp.email",
  "fakeinbox.com", "fakemail.net", "fakemailgenerator.com", "emailondeck.com", "burnermail.io",
  "getairmail.com", "anonbox.net", "mohmal.com", "moakt.com", "spamgourmet.com", "spambox.us",
  "spamex.com", "spamfree24.org", "incognitomail.org", "mail-temporaire.fr", "harakirimail.com",
  "mailforspam.com", "mailtemp.info", "mailtothis.com", "mvrht.net", "mt2015.com", "inboxbear.com",
  "inboxkitten.com", "tmail.ws", "tmails.net", "tmpmail.net", "tmpmail.org", "discard.email",
  "discardmail.com", "discardmail.de", "dropmail.me", "emltmp.com", "easytrashmail.com", "eyepaste.com",
  "fivemail.de", "gowikitv.com", "instant-mail.de", "kasmail.com", "linshiyouxiang.net", "luxusmail.org",
  "mailexpire.com", "mailmoat.com", "mailnull.com", "mailscrap.com", "mailzilla.org", "nwytg.net",
  "objectmail.com", "owlymail.com", "rcpt.at", "safetymail.info", "sendspamhere.com", "snakemail.com",
  "sogetthis.com", "soodonims.com", "temporaryemail.net", "temporaryforwarding.com", "thankyou2010.com",
  "throam.com", "tradermail.info", "trbvm.com", "veryrealemail.com", "wegwerfmail.de", "wegwerfmail.net",
  "yepmail.net", "zetmail.com", "zoemail.org", "1secmail.com", "1secmail.net", "1secmail.org",
  "guerrillamail.info", "mailbox52.ga", "vomoto.com", "webmail24.top", "cuvox.de", "armyspy.com",
]);

export function isDisposableDomain(domain: string): boolean {
  const d = domain.trim().toLowerCase();
  if (DISPOSABLE_EMAIL_DOMAINS.has(d)) return true;
  // sub.mailinator.com and the like
  const parts = d.split(".");
  for (let i = 1; i < parts.length - 1; i++) {
    if (DISPOSABLE_EMAIL_DOMAINS.has(parts.slice(i).join("."))) return true;
  }
  return false;
}

/**
 * Large public mailbox providers. Each address there is a separate person, so the per-domain trial
 * limit does not apply to them (the per-person and per-IP checks do). Any other domain is treated as
 * an organisation's own, where a catch-all mailbox can mint unlimited addresses.
 */
export const FREEMAIL_DOMAINS: ReadonlySet<string> = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "yahoo.in", "yahoo.co.uk", "ymail.com", "rocketmail.com",
  "outlook.com", "outlook.in", "hotmail.com", "hotmail.co.uk", "live.com", "live.in", "msn.com", "icloud.com", "me.com",
  "mac.com", "aol.com", "proton.me", "protonmail.com", "pm.me", "zoho.com", "zohomail.com", "zohomail.in", "yandex.com",
  "yandex.ru", "gmx.com", "gmx.net", "gmx.de", "mail.com", "rediffmail.com", "web.de", "tutanota.com", "tuta.io",
  "fastmail.com", "hey.com", "mail.ru", "qq.com", "163.com", "126.com", "naver.com",
]);

export function isFreemailDomain(domain: string): boolean {
  return FREEMAIL_DOMAINS.has(domain.trim().toLowerCase());
}
