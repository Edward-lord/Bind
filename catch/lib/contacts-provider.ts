// Fournisseur de contacts B2B : interface seule (le choix du fournisseur dépend des Achats et du RGPD, voir plan de la phase 4).
// Aucun fournisseur réel n'est branché : `contactsProvider()` renvoie null tant qu'aucun n'a été choisi et configuré.
// Les contacts renvoyés sont des données non fiables : validées et filtrées dans lib/contacts-find.ts avant toute écriture.
export type ProviderContact = {
  firstName?: string | null; lastName?: string | null; jobTitle?: string | null; email?: string | null; phone?: string | null;
  sourceUrl?: string | null;
};
export type ProviderCompany = { name: string; siren: string | null; website: string | null };

export interface ContactsProvider {
  /** Identifiant court, enregistré comme origine de chaque contact (« fournisseur:<id> »). */
  id: string;
  find(company: ProviderCompany): Promise<ProviderContact[]>;
}

/** Aucun fournisseur choisi pour l'instant. */
export function contactsProvider(): ContactsProvider | null {
  return null;
}

/** Fournisseur de démonstration et de test : renvoie des données fournies à la construction (fictives uniquement). */
export function fakeProvider(data: ProviderContact[], id = "demo"): ContactsProvider {
  return { id, async find() { return data.map((d) => ({ ...d })); } };
}
