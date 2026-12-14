/**
 * Wallet-Pässe (Phase 3): Apple Generic Pass und Google Wallet Generic.
 * Hier nur Schnittstelle und Feature-Flag; die Implementierung folgt, sobald die Konten da sind
 * (Apple Developer mit Pass Type ID, Google Wallet Issuer).
 */

/** Feature-Flag: Wallet-Buttons auf der Kontaktseite und im Admin. Bis Phase 3 aus. */
export const WALLET_AKTIV = process.env.NEXT_PUBLIC_VISITENKARTEN_WALLET === "1";

export type WalletKarte = {
  slug: string;
  vorname: string;
  nachname: string;
  position: string | null;
  brand: string;
  kartenUrl: string;
};

export interface WalletAnbieter {
  /** .pkpass-Datei (signiert) */
  applePass(karte: WalletKarte): Promise<Uint8Array>;
  /** „Save to Google Wallet“-Link (signiertes JWT) */
  googleLink(karte: WalletKarte): Promise<string>;
}

export const walletAnbieter: WalletAnbieter = {
  async applePass() {
    throw new Error("Apple Wallet ist noch nicht eingerichtet.");
  },
  async googleLink() {
    throw new Error("Google Wallet ist noch nicht eingerichtet.");
  },
};
