export const OLD_LEGISLATIONS = [
  { id: "IPC", label: "Indian Penal Code, 1860 (IPC)", actNo: "Act No. 45 of 1860", date: "1860-10-06", status: "Repealed w.e.f. 2024-07-01" },
  { id: "CrPC", label: "Code of Criminal Procedure, 1973 (CrPC)", actNo: "Act No. 2 of 1974", date: "1974-01-25", status: "Repealed w.e.f. 2024-07-01" },
  { id: "IEA", label: "Indian Evidence Act, 1872 (IEA)", actNo: "Act No. 1 of 1872", date: "1872-03-15", status: "Repealed w.e.f. 2024-07-01" },
] as const;

export const NEW_LEGISLATIONS = [
  { id: "BNS", label: "Bharatiya Nyaya Sanhita, 2023 (BNS)", actNo: "Act No. 45 of 2023", date: "2024-07-01", status: "In force w.e.f. 1 July 2024" },
  { id: "BNSS", label: "Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS)", actNo: "Act No. 46 of 2023", date: "2024-07-01", status: "In force w.e.f. 1 July 2024" },
  { id: "BSA", label: "Bharatiya Sakshya Adhiniyam, 2023 (BSA)", actNo: "Act No. 47 of 2023", date: "2024-07-01", status: "In force w.e.f. 1 July 2024" },
] as const;

export type OldLegislationCode = (typeof OLD_LEGISLATIONS)[number]["id"];
export type NewLegislationCode = (typeof NEW_LEGISLATIONS)[number]["id"];

export const MAPPING_CLASSIFICATIONS = [
  "Exact equivalent",
  "Partial equivalent",
  "Modified provision",
  "No direct equivalent",
  "Requires legal verification",
] as const;

export type MappingClassification = (typeof MAPPING_CLASSIFICATIONS)[number];

export const UNAVAILABLE_MAPPING_MESSAGE =
  "Unable to verify this legal mapping from the available authoritative sources.";

export interface VerifiedStatuteMapping {
  id: string;
  oldCode: OldLegislationCode;
  newCode: NewLegislationCode;
  oldSection: string;
  oldTitle: string;
  oldSummary: string;
  oldLegislationDate: string;
  newSection: string | null;
  newTitle: string | null;
  newSummary: string;
  newLegislationDate: string;
  classification: MappingClassification;
  plainLanguageChanges: string;
  transitionalAndSavingsNote: string;
  sourceName: string;
  sourceSectionRef: string;
  sourceUrl: string;
  verificationStatus: "verified" | "pending_review";
  keywords: string[];
}

export const VALID_PAIRS: Record<OldLegislationCode, NewLegislationCode> = {
  IPC: "BNS",
  CrPC: "BNSS",
  IEA: "BSA",
};

const BNS_SAVINGS_NOTE =
  "Under Section 358 of the Bharatiya Nyaya Sanhita, 2023 (Repeal and Savings), the IPC 1860 is repealed w.e.f. July 1, 2024, while offences committed prior to July 1, 2024 and pending investigations/trials continue under the repealed IPC.";

const BNSS_SAVINGS_NOTE =
  "Under Section 531 of the Bharatiya Nagarik Suraksha Sanhita, 2023 (Repeal and Savings), any appeal, application, trial, inquiry, or investigation pending immediately before July 1, 2024 continues under CrPC 1973; proceedings instituted on or after July 1, 2024 follow BNSS.";

const BSA_SAVINGS_NOTE =
  "Under Section 170 of the Bharatiya Sakshya Adhiniyam, 2023 (Repeal and Savings), the Indian Evidence Act, 1872 is repealed w.e.f. July 1, 2024, while applications, trials, inquiries, investigations, or proceedings pending before July 1, 2024 remain governed by the IEA.";

/**
 * Curated verified transition mappings backed by official legislative texts
 * (India Code: https://www.indiacode.nic.in/). Never invent sections or mappings.
 */
export const VERIFIED_LEGAL_MAPPINGS: VerifiedStatuteMapping[] = [
  // ────────── 1. IPC (1860) → BNS (2023) ──────────
  {
    id: "map-ipc-302-bns-103",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 302",
    oldTitle: "Punishment for murder",
    oldSummary: "Whoever commits murder shall be punished with death, or imprisonment for life, and shall also be liable to fine.",
    oldLegislationDate: "1860-10-06",
    newSection: "Section 103",
    newTitle: "Punishment for murder",
    newSummary: "Retains death or life imprisonment plus fine under Section 103(1), and introduces aggravated group/mob lynching murder liability under Section 103(2).",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Core punishment for murder remains identical under Section 103(1) BNS, but Section 103(2) adds an explicit provision punishing murder committed by a group of five or more persons on discriminatory grounds (mob lynching).",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nyaya Sanhita, 2023 (Act No. 45 of 2023) & IPC 1860",
    sourceSectionRef: "IPC § 302 ↔ BNS § 103(1)–(2); Savings: BNS § 358",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["302", "103", "murder", "homicide", "lynching"],
  },
  {
    id: "map-ipc-307-bns-109",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 307",
    oldTitle: "Attempt to murder",
    oldSummary: "Prescribes imprisonment up to 10 years and fine for attempt to murder, extending to life imprisonment if hurt is caused.",
    oldLegislationDate: "1860-10-06",
    newSection: "Section 109",
    newTitle: "Attempt to murder",
    newSummary: "Renumbered as Section 109 BNS with updated statutory phrasing, retaining imprisonment up to 10 years (or life if hurt is caused) and enhanced sentence for life-convicts.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Substantive ingredients and punishment tiers mirror IPC Section 307, while BNS reorganizes the numbering into Section 109 and updates drafting style.",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nyaya Sanhita, 2023 (Act No. 45 of 2023)",
    sourceSectionRef: "IPC § 307 ↔ BNS § 109; Savings: BNS § 358",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["307", "109", "attempt to murder"],
  },
  {
    id: "map-ipc-376-bns-64",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 376",
    oldTitle: "Punishment for rape",
    oldSummary: "Prescribes rigorous imprisonment (minimum 10 years up to life) and fine, with aggravated categories.",
    oldLegislationDate: "1860-10-06",
    newSection: "Section 64",
    newTitle: "Punishment for rape",
    newSummary: "Preserves minimum 10 years rigorous imprisonment up to life imprisonment within Chapter V of BNS, alongside reorganized child/aggravated provisions in Sections 65–70.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Sexual offence punishments move to the front of BNS (Chapter V, Sections 63–70), consolidating age thresholds and victim protections alongside faster BNSS trial timelines.",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nyaya Sanhita, 2023 (Act No. 45 of 2023)",
    sourceSectionRef: "IPC § 376 ↔ BNS § 64 (see also §§ 63–70); Savings: BNS § 358",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["376", "64", "63", "rape", "sexual"],
  },
  {
    id: "map-ipc-379-bns-303",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 379",
    oldTitle: "Punishment for theft",
    oldSummary: "Punishes theft with imprisonment up to 3 years, or fine, or both.",
    oldLegislationDate: "1860-10-06",
    newSection: "Section 303(2)",
    newTitle: "Punishment for theft",
    newSummary: "Retains up to 3 years imprisonment/fine, introduces community service for first-time petty theft below ₹5,000 upon property return, and adds stricter penalties for repeat conviction.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "BNS Section 303 combines the definition of theft (303(1)) and punishment (303(2)), adding community service for minor first-time theft (<₹5,000) and higher repeat-offender penalties. (Note: BNS § 304 separately codifies Snatching).",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nyaya Sanhita, 2023 (Act No. 45 of 2023)",
    sourceSectionRef: "IPC § 379 ↔ BNS § 303(2) (Definition IPC § 378 ↔ BNS § 303(1))",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["379", "378", "303", "theft", "stealing"],
  },
  {
    id: "map-ipc-420-bns-318",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 420",
    oldTitle: "Cheating and dishonestly inducing delivery of property",
    oldSummary: "Punishes aggravated cheating involving delivery or alteration of property/valuable security with imprisonment up to 7 years and fine.",
    oldLegislationDate: "1860-10-06",
    newSection: "Section 318(4)",
    newTitle: "Cheating and dishonestly inducing delivery of property",
    newSummary: "Consolidates cheating definitions and punishments into Section 318; Section 318(4) carries forward aggravated property-delivery cheating with imprisonment up to 7 years and fine.",
    newLegislationDate: "2024-07-01",
    classification: "Exact equivalent",
    plainLanguageChanges:
      "Rather than splitting IPC 415–420 across separate sections, BNS combines them into subsections of Section 318 while keeping the elements and 7-year maximum sentence identical under Section 318(4).",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nyaya Sanhita, 2023 (Act No. 45 of 2023)",
    sourceSectionRef: "IPC § 420 ↔ BNS § 318(4); Savings: BNS § 358",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["420", "318", "cheating", "fraud", "delivery of property"],
  },
  {
    id: "map-ipc-498a-bns-85",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 498A",
    oldTitle: "Husband or relative of husband of a woman subjecting her to cruelty",
    oldSummary: "Combined the penal offence and the statutory explanation defining 'cruelty' within a single section (imprisonment up to 3 years and fine).",
    oldLegislationDate: "1860-10-06",
    newSection: "Sections 85 & 86",
    newTitle: "Cruelty by husband or relative of husband & Definition of cruelty",
    newSummary: "Section 85 prescribes the punishment (up to 3 years and fine), while Section 86 extracts the definition of 'cruelty' into its own standalone section.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Structurally split from one section into two: Section 85 holds the offence and punishment, and Section 86 holds the definition of physical and mental cruelty.",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nyaya Sanhita, 2023 (Act No. 45 of 2023)",
    sourceSectionRef: "IPC § 498A ↔ BNS §§ 85 & 86; Savings: BNS § 358",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["498a", "85", "86", "cruelty", "husband", "dowry", "matrimonial"],
  },
  {
    id: "map-ipc-120b-bns-61",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 120B",
    oldTitle: "Punishment of criminal conspiracy",
    oldSummary: "Prescribes punishment for criminal conspiracy based on whether the object is a serious offence (2+ years) or other criminal conspiracy.",
    oldLegislationDate: "1860-10-06",
    newSection: "Section 61(2)",
    newTitle: "Criminal conspiracy (Punishment)",
    newSummary: "Unifies definition (61(1), old 120A) and punishment (61(2), old 120B) inside Section 61 BNS without altering liability thresholds.",
    newLegislationDate: "2024-07-01",
    classification: "Exact equivalent",
    plainLanguageChanges:
      "IPC Sections 120A and 120B are merged cleanly into Section 61(1) and 61(2) of BNS with the same substantive elements and penalties.",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nyaya Sanhita, 2023 (Act No. 45 of 2023)",
    sourceSectionRef: "IPC § 120B ↔ BNS § 61(2) (Definition IPC § 120A ↔ BNS § 61(1))",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["120b", "120a", "61", "conspiracy"],
  },
  {
    id: "map-ipc-377-none",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 377",
    oldTitle: "Unnatural offences",
    oldSummary: "Colonial provision criminalizing carnal intercourse against the order of nature; read down for consensual adult acts in Navtej Singh Johar v. Union of India (2018).",
    oldLegislationDate: "1860-10-06",
    newSection: null,
    newTitle: "Omitted — No direct equivalent in BNS 2023",
    newSummary: "BNS 2023 drops Section 377 IPC entirely; non-consensual sexual offences involving women or children fall under BNS Chapter V or POCSO Act, leaving no standalone § 377 counterpart.",
    newLegislationDate: "2024-07-01",
    classification: "No direct equivalent",
    plainLanguageChanges:
      "Repealed without an equivalent general section in BNS. Important: non-consensual offences must be examined under specific BNS sexual assault provisions or special statutes such as the POCSO Act, 2012.",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — BNS 2023 & Navtej Singh Johar v. Union of India (2018) 10 SCC 1",
    sourceSectionRef: "IPC § 377 (Omitted in BNS 2023); Savings: BNS § 358",
    sourceUrl: "https://indiankanoon.org/doc/168671544/",
    verificationStatus: "verified",
    keywords: ["377", "unnatural", "omitted", "navtej"],
  },
  {
    id: "map-ipc-124a-bns-152",
    oldCode: "IPC",
    newCode: "BNS",
    oldSection: "Section 124A",
    oldTitle: "Sedition",
    oldSummary: "Penalized bringing hatred, contempt, or disaffection towards the Government established by law in India (kept in abeyance by Supreme Court order prior to BNS).",
    oldLegislationDate: "1860-10-06",
    newSection: "No direct sedition section (compare BNS § 152)",
    newTitle: "Sedition omitted; acts endangering sovereignty codified separately under BNS § 152",
    newSummary: "BNS drops the term 'sedition' (124A IPC) and enacts Section 152 targeting acts exciting secession, armed rebellion, or endangering India's sovereignty, unity, and integrity.",
    newLegislationDate: "2024-07-01",
    classification: "Partial equivalent",
    plainLanguageChanges:
      "Traditional 'sedition' based on government disaffection was omitted; Section 152 BNS creates a narrower/recast offence focused on secession, subversive activities, and sovereignty rather than mere criticism of government.",
    transitionalAndSavingsNote: BNS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nyaya Sanhita, 2023 (Act No. 45 of 2023)",
    sourceSectionRef: "IPC § 124A (Omitted) / Compare BNS § 152; Savings: BNS § 358",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["124a", "152", "sedition", "sovereignty"],
  },

  // ────────── 2. CrPC (1973) → BNSS (2023) ──────────
  {
    id: "map-crpc-41-bnss-35",
    oldCode: "CrPC",
    newCode: "BNSS",
    oldSection: "Sections 41 & 41A",
    oldTitle: "When police may arrest without warrant & Notice of appearance",
    oldSummary: "Separate sections governing warrantless arrest conditions for offences up to 7 years (§ 41) and mandatory written notice of appearance (§ 41A), enforced in Arnesh Kumar (2014).",
    oldLegislationDate: "1974-01-25",
    newSection: "Section 35",
    newTitle: "When police may arrest without warrant & Notice of appearance",
    newSummary: "Merges CrPC §§ 41 and 41A into sub-sections (1)–(6) of Section 35 BNSS, and requires prior DSP/senior approval for arresting infirm or over-60 persons in offences under 3 years (35(7)).",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Combines warrantless arrest checklist and notice of appearance into one unified Section 35 BNSS, while adding an extra senior-officer approval safeguard in sub-section (7) for vulnerable/elderly accused.",
    transitionalAndSavingsNote: BNSS_SAVINGS_NOTE,
    sourceName: "India Code — BNSS 2023 & Arnesh Kumar v. State of Bihar (2014) 8 SCC 273",
    sourceSectionRef: "CrPC §§ 41, 41A ↔ BNSS § 35(1)–(7); Savings: BNSS § 531",
    sourceUrl: "https://indiankanoon.org/doc/787495/",
    verificationStatus: "verified",
    keywords: ["41", "41a", "35", "arrest", "notice", "arnesh"],
  },
  {
    id: "map-crpc-154-bnss-173",
    oldCode: "CrPC",
    newCode: "BNSS",
    oldSection: "Section 154",
    oldTitle: "Information in cognizable cases (FIR)",
    oldSummary: "Required registration of First Information Report at the police station having territorial jurisdiction.",
    oldLegislationDate: "1974-01-25",
    newSection: "Section 173",
    newTitle: "Information in cognizable cases (Zero FIR & e-FIR)",
    newSummary: "Permits oral or electronic reporting (e-FIR signed within 3 days) irrespective of jurisdictional area (Zero FIR), and codifies preliminary inquiry options for 3–7 year offences.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Modernizes FIR registration by writing Zero FIR (any station regardless of place of offence) and e-FIR (electronic reporting with 3-day signature window) directly into Section 173 BNSS.",
    transitionalAndSavingsNote: BNSS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nagarik Suraksha Sanhita, 2023 (Act No. 46 of 2023)",
    sourceSectionRef: "CrPC § 154 ↔ BNSS § 173; Savings: BNSS § 531",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["154", "173", "fir", "zero fir", "efir"],
  },
  {
    id: "map-crpc-167-bnss-187",
    oldCode: "CrPC",
    newCode: "BNSS",
    oldSection: "Section 167",
    oldTitle: "Procedure when investigation cannot be completed in 24 hours (Remand / Default Bail)",
    oldSummary: "Limited police custody strictly to the first 15 days of remand, with 60/90-day statutory default bail caps.",
    oldLegislationDate: "1974-01-25",
    newSection: "Section 187",
    newTitle: "Procedure when investigation cannot be completed in 24 hours",
    newSummary: "Retains 60/90-day default bail outer limits, while allowing the 15-day police custody period to be sought in whole or in parts within the initial 40 or 60 days of judicial custody.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Preserves total 15-day police custody limit and 60/90-day default bail rights, but changes timing: police custody under BNSS § 187 can be staggered within the first 40/60 days instead of only the first 15 days.",
    transitionalAndSavingsNote: BNSS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nagarik Suraksha Sanhita, 2023 (Act No. 46 of 2023)",
    sourceSectionRef: "CrPC § 167 ↔ BNSS § 187; Savings: BNSS § 531",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["167", "187", "remand", "police custody", "default bail"],
  },
  {
    id: "map-crpc-436a-bnss-479",
    oldCode: "CrPC",
    newCode: "BNSS",
    oldSection: "Section 436A",
    oldTitle: "Maximum period for which an undertrial prisoner can be detained",
    oldSummary: "Provided release on personal bond after an undertrial served one-half of the maximum sentence (excluding death-punishable offences).",
    oldLegislationDate: "1974-01-25",
    newSection: "Section 479",
    newTitle: "Maximum period for which undertrial prisoner can be detained",
    newSummary: "Retains the 1/2 maximum sentence cap, adds mandatory bond release at 1/3rd for first-time offenders, and requires jail superintendents to apply to the court; excludes death or life offences.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Expands undertrial bail relief for first-time offenders (1/3rd instead of 1/2), obligates prison superintendents to move the court, and clarifies exclusions for life-imprisonment and multiple-case detainees.",
    transitionalAndSavingsNote: BNSS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nagarik Suraksha Sanhita, 2023 (Act No. 46 of 2023)",
    sourceSectionRef: "CrPC § 436A ↔ BNSS § 479; Savings: BNSS § 531",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["436a", "479", "undertrial", "bail", "detention"],
  },
  {
    id: "map-crpc-437-bnss-480",
    oldCode: "CrPC",
    newCode: "BNSS",
    oldSection: "Section 437",
    oldTitle: "When bail may be taken in case of non-bailable offence",
    oldSummary: "Governs bail powers of courts other than High Court/Session Court in non-bailable offences and special provisos for women, minors, and sick persons.",
    oldLegislationDate: "1974-01-25",
    newSection: "Section 480",
    newTitle: "When bail may be taken in case of non-bailable offence",
    newSummary: "Re-enacts Section 437 CrPC bail criteria and provisos sequentially under Section 480 BNSS with updated cross-references.",
    newLegislationDate: "2024-07-01",
    classification: "Exact equivalent",
    plainLanguageChanges:
      "Renumbered from CrPC § 437 to BNSS § 480; substantive Magistrate-level regular bail criteria and humanitarian provisos remain aligned.",
    transitionalAndSavingsNote: BNSS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nagarik Suraksha Sanhita, 2023 (Act No. 46 of 2023)",
    sourceSectionRef: "CrPC § 437 ↔ BNSS § 480; Savings: BNSS § 531",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["437", "480", "regular bail", "non-bailable"],
  },
  {
    id: "map-crpc-438-bnss-482",
    oldCode: "CrPC",
    newCode: "BNSS",
    oldSection: "Section 438",
    oldTitle: "Direction for grant of bail to person apprehending arrest (Anticipatory Bail)",
    oldSummary: "Empowered Sessions Court or High Court to grant anticipatory bail; State amendments and 2005/2018 bars applied.",
    oldLegislationDate: "1974-01-25",
    newSection: "Section 482",
    newTitle: "Direction for grant of bail to person apprehending arrest (Anticipatory Bail)",
    newSummary: "Codifies anticipatory bail under Section 482 BNSS, streamlining factors and continuing statutory exclusions for specified aggravated sexual offences. Watch: Do not confuse with CrPC § 482!",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Crucial numbering shift: Anticipatory Bail moved from CrPC § 438 to BNSS § 482 (whereas old CrPC § 482 High Court inherent powers moved to BNSS § 528).",
    transitionalAndSavingsNote: BNSS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nagarik Suraksha Sanhita, 2023 (Act No. 46 of 2023)",
    sourceSectionRef: "CrPC § 438 ↔ BNSS § 482; Savings: BNSS § 531",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["438", "482", "anticipatory bail", "pre-arrest"],
  },
  {
    id: "map-crpc-482-bnss-528",
    oldCode: "CrPC",
    newCode: "BNSS",
    oldSection: "Section 482",
    oldTitle: "Saving of inherent powers of High Court",
    oldSummary: "Preserved the High Court's inherent jurisdiction to prevent abuse of court process or secure the ends of justice (e.g., FIR quashing).",
    oldLegislationDate: "1974-01-25",
    newSection: "Section 528",
    newTitle: "Saving of inherent powers of High Court",
    newSummary: "Carries forward the exact saving of High Court inherent powers verbatim under Section 528 BNSS. (Important: BNSS § 482 is now Anticipatory Bail, NOT inherent powers).",
    newLegislationDate: "2024-07-01",
    classification: "Exact equivalent",
    plainLanguageChanges:
      "Text and scope remain identical; only the section number changed from CrPC 482 to BNSS 528. Be careful never to cite BNSS 482 for quashing petitions!",
    transitionalAndSavingsNote: BNSS_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Nagarik Suraksha Sanhita, 2023 (Act No. 46 of 2023)",
    sourceSectionRef: "CrPC § 482 ↔ BNSS § 528; Savings: BNSS § 531",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["482", "528", "inherent powers", "quashing", "high court"],
  },

  // ────────── 3. Indian Evidence Act (1872) → BSA (2023) ──────────
  {
    id: "map-iea-3-bsa-2",
    oldCode: "IEA",
    newCode: "BSA",
    oldSection: "Section 3",
    oldTitle: "Interpretation clause (Definitions)",
    oldSummary: "Defined 'Court', 'Fact', 'Document', 'Evidence', 'Proved', 'India', etc. in narrative paragraph form.",
    oldLegislationDate: "1872-03-15",
    newSection: "Section 2(1)",
    newTitle: "Definitions",
    newSummary: "Reorganizes definitions alphabetically as clauses (a)–(l), expands 'documents' and 'evidence' explicitly to encompass electronic/digital records, and omits the colonial definition of 'India'.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Restructures definitions alphabetically under BSA § 2(1) and modernizes 'document' and 'evidence' to treat electronic/digital records explicitly on par with physical papers.",
    transitionalAndSavingsNote: BSA_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Sakshya Adhiniyam, 2023 (Act No. 47 of 2023)",
    sourceSectionRef: "IEA § 3 ↔ BSA § 2(1); Savings: BSA § 170",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["3", "2", "definition", "evidence", "document"],
  },
  {
    id: "map-iea-25-27-bsa-23",
    oldCode: "IEA",
    newCode: "BSA",
    oldSection: "Sections 25, 26 & 27",
    oldTitle: "Confessions to police & information received from accused leading to discovery",
    oldSummary: "Sections 25 (confession to police inadmissible), 26 (confession in custody), and 27 (discovery proviso) existed as three separate sections.",
    oldLegislationDate: "1872-03-15",
    newSection: "Section 23",
    newTitle: "Confession to police officer (with custody & discovery proviso)",
    newSummary: "Merges IEA §§ 25, 26, and the discovery proviso of § 27 into Section 23(1), 23(2), and the proviso to 23(2) BSA.",
    newLegislationDate: "2024-07-01",
    classification: "Partial equivalent",
    plainLanguageChanges:
      "Three legacy sections (25, 26, 27 IEA) are consolidated into a single Section 23 BSA; while keeping the police-confession bar and discovery rule, courts interpret the consolidated proviso carefully.",
    transitionalAndSavingsNote: BSA_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Sakshya Adhiniyam, 2023 (Act No. 47 of 2023)",
    sourceSectionRef: "IEA §§ 25, 26, 27 ↔ BSA § 23(1)–(2); Savings: BSA § 170",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["25", "26", "27", "23", "confession", "police", "discovery"],
  },
  {
    id: "map-iea-32-bsa-26",
    oldCode: "IEA",
    newCode: "BSA",
    oldSection: "Section 32",
    oldTitle: "Statements by persons who cannot be called as witnesses (Dying Declaration, etc.)",
    oldSummary: "Set out 8 clauses (including cause of death / dying declaration under 32(1)) where statements of deceased or unavailable persons are relevant.",
    oldLegislationDate: "1872-03-15",
    newSection: "Section 26",
    newTitle: "Cases in which statement of relevant fact by person who is dead or cannot be found is relevant",
    newSummary: "Preserves the eight clauses including dying declaration (Section 26(a)) cleanly with updated clause numbering.",
    newLegislationDate: "2024-07-01",
    classification: "Exact equivalent",
    plainLanguageChanges:
      "Renumbered from IEA § 32(1)–(8) to BSA § 26(a)–(h) without narrowing established dying-declaration principles.",
    transitionalAndSavingsNote: BSA_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Sakshya Adhiniyam, 2023 (Act No. 47 of 2023)",
    sourceSectionRef: "IEA § 32 ↔ BSA § 26; Savings: BSA § 170",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["32", "26", "dying declaration", "dead"],
  },
  {
    id: "map-iea-45-bsa-39",
    oldCode: "IEA",
    newCode: "BSA",
    oldSection: "Section 45",
    oldTitle: "Opinions of experts",
    oldSummary: "Permitted expert opinion on foreign law, science, art, handwriting, and finger impressions (plus § 45A on Electronic Evidence Examiner).",
    oldLegislationDate: "1872-03-15",
    newSection: "Section 39",
    newTitle: "Opinions of experts",
    newSummary: "Unifies Section 45 (39(1)) and Section 45A (39(2)) and broadens Section 39(1) to include 'any other field' alongside science, art, handwriting, and digital evidence examiners.",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Renumbered to Section 39 BSA and explicitly expands expert opinion scope beyond enumerated disciplines to 'any other field', absorbing § 45A into 39(2).",
    transitionalAndSavingsNote: BSA_SAVINGS_NOTE,
    sourceName: "India Code — Bharatiya Sakshya Adhiniyam, 2023 (Act No. 47 of 2023)",
    sourceSectionRef: "IEA §§ 45, 45A ↔ BSA § 39(1)–(2); Savings: BSA § 170",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["45", "45a", "39", "expert", "forensic"],
  },
  {
    id: "map-iea-65b-bsa-63",
    oldCode: "IEA",
    newCode: "BSA",
    oldSection: "Section 65B",
    oldTitle: "Admissibility of electronic records",
    oldSummary: "Required a certificate under § 65B(4) from a person occupying a responsible official position for secondary electronic records (Anvar P.V. / Arjun Panditrao).",
    oldLegislationDate: "1872-03-15",
    newSection: "Section 63",
    newTitle: "Admissibility of electronic records",
    newSummary: "Expands scope to semiconductor memory & communication devices, introduces a prescribed Schedule Part A (person in control) & Part B (expert + hash value) certificate format under § 63(4).",
    newLegislationDate: "2024-07-01",
    classification: "Modified provision",
    plainLanguageChanges:
      "Builds upon IEA § 65B by requiring cryptographic hash verification and standardized Schedule Part A/Part B signatures from both custodian and expert under Section 63(4).",
    transitionalAndSavingsNote: BSA_SAVINGS_NOTE,
    sourceName: "India Code — BSA 2023 & Anvar P.V. v. P.K. Basheer (2014) 10 SCC 473",
    sourceSectionRef: "IEA § 65B ↔ BSA § 63 (and IEA § 65A ↔ BSA § 62); Savings: BSA § 170",
    sourceUrl: "https://www.indiacode.nic.in/",
    verificationStatus: "verified",
    keywords: ["65b", "65a", "63", "62", "electronic", "certificate", "hash", "anvar"],
  },
];

export interface LookupResult {
  found: boolean;
  verificationPending: boolean;
  mapping: VerifiedStatuteMapping | null;
  relatedMatches: VerifiedStatuteMapping[];
  errorMessage?: string;
}

function normalizeSectionToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b(section|sec\.?|article|art\.?|ipc|bns|crpc|bnss|iea|bsa)\b/g, " ")
    .replace(/[^a-z0-9()]+/g, " ")
    .trim();
}

export function isAuthoritativeVerifiedMapping(
  m: VerifiedStatuteMapping | null | undefined
): boolean {
  if (!m) return false;
  if (m.verificationStatus !== "verified") return false;
  if (!m.sourceName.trim() || !m.sourceSectionRef.trim()) return false;
  if (!m.sourceUrl.trim() || !/^https?:\/\//i.test(m.sourceUrl.trim())) return false;
  return true;
}

export function lookupVerifiedMapping(params: {
  oldCode: OldLegislationCode;
  newCode: NewLegislationCode;
  sectionQuery: string;
  customPool?: VerifiedStatuteMapping[];
}): LookupResult {
  const expectedNew = VALID_PAIRS[params.oldCode];
  if (expectedNew !== params.newCode) {
    return {
      found: false,
      verificationPending: false,
      mapping: null,
      relatedMatches: [],
      errorMessage: `${params.oldCode} corresponds to ${expectedNew}, not ${params.newCode}. Select the paired transition act (${params.oldCode} → ${expectedNew}).`,
    };
  }

  const rawTrimmed = params.sectionQuery.trim().toLowerCase();
  const token = normalizeSectionToken(params.sectionQuery);
  const sourcePool = params.customPool ?? VERIFIED_LEGAL_MAPPINGS;
  const pool = sourcePool.filter(
    (m) => m.oldCode === params.oldCode && m.newCode === params.newCode
  );

  // Never surface non-verified records or records missing authoritative source metadata
  const verifiedPool = pool.filter((m) => isAuthoritativeVerifiedMapping(m));
  const rejectedMatch = pool.find(
    (m) =>
      !isAuthoritativeVerifiedMapping(m) &&
      (m.oldSection.toLowerCase().includes(token) || m.keywords.some((k) => token.includes(k)))
  );

  if (rejectedMatch) {
    return {
      found: false,
      verificationPending: true,
      mapping: null,
      relatedMatches: [],
      errorMessage: UNAVAILABLE_MAPPING_MESSAGE,
    };
  }

  // Exact section number match: prioritize Old Legislation section numbers first, then New Legislation
  const exactNum = token.split(/\s+/)[0] || rawTrimmed;
  const oldExactMatch = verifiedPool.find((m) => {
    const oldTokens: string[] = m.oldSection.toLowerCase().match(/\d+[a-z]?/g) || [];
    return exactNum.length > 0 && oldTokens.includes(exactNum);
  });
  const newExactMatch = !oldExactMatch
    ? verifiedPool.find((m) => {
        const newTokens: string[] = (m.newSection || "").toLowerCase().match(/\d+[a-z]?/g) || [];
        return exactNum.length > 0 && newTokens.includes(exactNum);
      })
    : undefined;
  const exactMatch = oldExactMatch || newExactMatch;

  if (exactMatch) {
    return {
      found: true,
      verificationPending: false,
      mapping: exactMatch,
      relatedMatches: verifiedPool.filter((m) => m.id !== exactMatch.id).slice(0, 3),
    };
  }

  // Keyword / title search only when non-numeric terms clearly match verified record
  const queryTerms = token.split(/\s+/).filter((t) => t.length >= 3);
  if (queryTerms.length > 0) {
    const scored = verifiedPool
      .map((m) => {
        const hay = `${m.oldTitle} ${m.newTitle || ""} ${m.keywords.join(" ")}`.toLowerCase();
        const hits = queryTerms.filter((t) => hay.includes(t)).length;
        return { m, hits };
      })
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits);

    if (scored.length > 0) {
      return {
        found: true,
        verificationPending: false,
        mapping: scored[0].m,
        relatedMatches: scored.slice(1, 4).map((s) => s.m),
      };
    }
  }

  return {
    found: false,
    verificationPending: false,
    mapping: null,
    relatedMatches: [],
    errorMessage: UNAVAILABLE_MAPPING_MESSAGE,
  };
}
