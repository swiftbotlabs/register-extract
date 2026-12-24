// What the words of this subject mean, for questions that name nothing to look up.
export const TERMS = [
  ["(?:LEI|legal entity identifier)(?: \\(LEI\\))?(?: (?:code|number))?", "An LEI, or Legal Entity Identifier, is a 20-character code (ISO 17442) that names one legal entity worldwide, used in financial reporting. It is issued by accredited organisations and published by GLEIF, and must be renewed every year."],
  ["(?:lapsed LEI|LEI (?:lapsed|to be lapsed))", "A lapsed LEI was not renewed on time. The company may still exist: only its record is no longer checked every year, so details such as the address can be out of date."],
  ["SIREN(?: number)?", "A SIREN is the nine-digit number that identifies a company in the French Sirene register. Adding five digits for one site gives the SIRET."],
  ["(?:SIREN) (?:and|vs\\.?|versus|or) (?:SIRET)|(?:SIRET) (?:and|vs\\.?|versus|or) (?:SIREN)", "The SIREN has nine digits and identifies the French company. The SIRET has fourteen, the SIREN plus five digits, and identifies one of its sites."],
  ["GLEIF", "GLEIF, the Global Legal Entity Identifier Foundation in Basel, runs the worldwide LEI system and publishes all LEI records free of charge."],
  ["(?:parent(?: company)?) (?:and|vs\\.?|versus|or) (?:subsidiary)|(?:subsidiary) (?:and|vs\\.?|versus|or) (?:parent(?: company)?)", "A parent company controls another company, usually by holding more than half of its votes. The company it controls is its subsidiary, which remains a separate legal entity."],
];
