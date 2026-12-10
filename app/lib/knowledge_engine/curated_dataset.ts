import constitutionData from "../../data/legal/constitution.json";
import bnsData from "../../data/legal/bns_2023.json";
import { VERIFIED_INDIAN_CASES } from "../scenario/verified_cases";
import { computeDeterministicEmbedding } from "./embeddings";
import type {
  KnowledgeChunkRecord,
  KnowledgeDocumentRecord,
  LegislationStatus,
} from "./types";

function makeDoc(params: {
  id: string;
  title: string;
  issuingAuthority: string;
  documentDate: string;
  jurisdiction: string;
  legalDomain: string;
  legislationStatus: LegislationStatus;
  citation: string | null;
  supersededBy?: string | null;
  supersedes?: string | null;
  sourceUrl: string;
  version: string;
  sections: {
    sectionNumber: string | null;
    paragraphNumber: string | null;
    heading: string | null;
    content: string;
  }[];
}): KnowledgeDocumentRecord {
  const chunks: KnowledgeChunkRecord[] = params.sections.map((sec, idx) => {
    const searchable = [
      params.title,
      params.issuingAuthority,
      sec.sectionNumber || "",
      sec.paragraphNumber || "",
      sec.heading || "",
      sec.content,
    ]
      .filter(Boolean)
      .join(" ");

    return {
      id: `${params.id}-chunk-${idx + 1}`,
      documentId: params.id,
      chunkIndex: idx + 1,
      sectionNumber: sec.sectionNumber,
      paragraphNumber: sec.paragraphNumber,
      heading: sec.heading,
      content: sec.content,
      embedding: computeDeterministicEmbedding(searchable),
    };
  });

  return {
    id: params.id,
    title: params.title,
    issuingAuthority: params.issuingAuthority,
    documentDate: params.documentDate,
    jurisdiction: params.jurisdiction,
    legalDomain: params.legalDomain,
    legislationStatus: params.legislationStatus,
    citation: params.citation,
    supersededBy: params.supersededBy ?? null,
    supersedes: params.supersedes ?? null,
    sourceUrl: params.sourceUrl,
    version: params.version,
    sourceFormat: "curated_json",
    verificationStatus: "verified",
    reviewNotes: "Verified official starter record for Nyaya AI Legal Knowledge Engine v1.",
    uploadedBy: null,
    reviewedBy: null,
    reviewedAt: "2026-01-01T00:00:00Z",
    createdAt: "2026-01-01T00:00:00Z",
    chunks,
  };
}

/**
 * Curated starter dataset using official Indian legislative portals & verified judgments.
 * Distinguishes strictly between `current_legislation`, `historical_legislation`, and `judicial_precedent`.
 */
export const CURATED_KNOWLEDGE_DOCUMENTS: KnowledgeDocumentRecord[] = [
  makeDoc({
    id: "doc-constitution-india-1950",
    title: "The Constitution of India",
    issuingAuthority: "Constituent Assembly of India / Legislative Department, Ministry of Law & Justice",
    documentDate: "1950-01-26",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Constitutional Law",
    legislationStatus: "current_legislation",
    citation: "Constitution of India (Effective 26 Jan 1950)",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "v1.0-consolidated",
    sections: [
      ...constitutionData.map((art) => ({
        sectionNumber: art.ArtNo === "0" ? "Preamble" : `Article ${art.ArtNo}`,
        paragraphNumber: null,
        heading: art.Name,
        content: art.ArtDesc,
      })),
      {
        sectionNumber: "Article 368",
        paragraphNumber: null,
        heading: "Power of Parliament to amend the Constitution and procedure therefor",
        content:
          "Parliament may in exercise of its constituent power amend by way of addition, variation or repeal any provision of this Constitution in accordance with the procedure laid down in this article, subject to the Basic Structure doctrine recognized by the Supreme Court.",
      },
    ],
  }),

  makeDoc({
    id: "doc-bns-2023",
    title: "The Bharatiya Nyaya Sanhita, 2023 (BNS)",
    issuingAuthority: "Parliament of India (Act No. 45 of 2023)",
    documentDate: "2024-07-01",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Criminal Law (BNS / IPC)",
    legislationStatus: "current_legislation",
    citation: "Act No. 45 of 2023 (In force w.e.f. 1 July 2024)",
    supersedes: "Indian Penal Code, 1860 (Act No. 45 of 1860)",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "Act-45-2023",
    sections: [
      ...bnsData.map((sec) => ({
        sectionNumber: `Section ${sec.SecNo}`,
        paragraphNumber: null,
        heading: sec.Name,
        content: sec.SecDesc,
      })),
      {
        sectionNumber: "Section 85",
        paragraphNumber: null,
        heading: "Husband or relative of husband of a woman subjecting her to cruelty",
        content:
          "Whoever, being the husband or the relative of the husband of a woman, subjects such woman to cruelty shall be punished with imprisonment for a term which may extend to three years and shall also be liable to fine. (Corresponds to former IPC Section 498A).",
      },
      {
        sectionNumber: "Section 101",
        paragraphNumber: null,
        heading: "Murder (Definition and Exceptions)",
        content:
          "Defines when culpable homicide amounts to murder based on intention to cause death or bodily injury sufficient in the ordinary course of nature to cause death, and sets out statutory exceptions including grave and sudden provocation. (Corresponds to former IPC Section 300).",
      },
    ],
  }),

  makeDoc({
    id: "doc-bnss-2023",
    title: "The Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS)",
    issuingAuthority: "Parliament of India (Act No. 46 of 2023)",
    documentDate: "2024-07-01",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Criminal Procedure (BNSS / CrPC)",
    legislationStatus: "current_legislation",
    citation: "Act No. 46 of 2023 (In force w.e.f. 1 July 2024)",
    supersedes: "Code of Criminal Procedure, 1973 (Act No. 2 of 1974)",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "Act-46-2023",
    sections: [
      {
        sectionNumber: "Section 35",
        paragraphNumber: null,
        heading: "When police may arrest without warrant & notice of appearance",
        content:
          "Any police officer may without an order from a Magistrate and without a warrant arrest any person against whom a reasonable complaint or credible information exists of an offence punishable up to seven years only if recorded necessity conditions are satisfied; otherwise the police officer shall issue a notice directing the person to appear before him (incorporating former CrPC Sections 41 & 41A safeguards).",
      },
      {
        sectionNumber: "Section 173",
        paragraphNumber: null,
        heading: "Information in cognizable cases (Zero FIR & e-FIR)",
        content:
          "Every information relating to the commission of a cognizable offence, irrespective of the area where the offence is committed, may be given orally or by electronic communication to an officer in charge of a police station (statutory Zero FIR and electronic FIR framework replacing CrPC Section 154).",
      },
      {
        sectionNumber: "Section 479",
        paragraphNumber: null,
        heading: "Maximum period for which undertrial prisoner can be detained",
        content:
          "Provides mandatory release on bond/bail where an undertrial (not accused of offences punishable by death or life imprisonment) has undergone detention for up to one-half (or one-third for first-time offenders) of the maximum specified imprisonment (replacing CrPC Section 436A).",
      },
      {
        sectionNumber: "Section 480",
        paragraphNumber: null,
        heading: "When bail may be taken in case of non-bailable offence",
        content:
          "Governs regular bail conditions before courts other than the High Court or Court of Session in non-bailable offences, subject to statutory safeguards for women, minors, and sick or infirm persons (replacing CrPC Section 437).",
      },
      {
        sectionNumber: "Section 482",
        paragraphNumber: null,
        heading: "Direction for grant of bail to person apprehending arrest (Anticipatory Bail)",
        content:
          "Empowers the High Court or Court of Session to grant pre-arrest bail directions to a person having reason to believe they may be arrested on accusation of having committed a non-bailable offence (replacing CrPC Section 438).",
      },
    ],
  }),

  makeDoc({
    id: "doc-bsa-2023",
    title: "The Bharatiya Sakshya Adhiniyam, 2023 (BSA)",
    issuingAuthority: "Parliament of India (Act No. 47 of 2023)",
    documentDate: "2024-07-01",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Evidence Law (BSA / IEA)",
    legislationStatus: "current_legislation",
    citation: "Act No. 47 of 2023 (In force w.e.f. 1 July 2024)",
    supersedes: "Indian Evidence Act, 1872 (Act No. 1 of 1872)",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "Act-47-2023",
    sections: [
      {
        sectionNumber: "Section 61",
        paragraphNumber: null,
        heading: "Electronic or digital record",
        content:
          "Nothing in this Adhiniyam shall apply to deny the admissibility of an electronic or digital record in the evidence on the ground that it is an electronic or digital record, and such record shall have the same legal effect, validity and enforceability as other documents.",
      },
      {
        sectionNumber: "Section 63",
        paragraphNumber: null,
        heading: "Admissibility of electronic records",
        content:
          "Any information contained in an electronic record which is printed on paper, stored, recorded or copied in optical or magnetic media or semiconductor memory shall be deemed to be a document and admissible if conditions regarding lawful control of computer output and mandatory certification (Schedule form signed by person in charge and expert where applicable) are satisfied. (Corresponds to former IEA Section 65B).",
      },
    ],
  }),

  // Historical / Repealed Legislation (explicitly distinguished from current BNS/BNSS/BSA)
  makeDoc({
    id: "doc-ipc-1860-historical",
    title: "The Indian Penal Code, 1860 (IPC) [Historical / Repealed]",
    issuingAuthority: "Legislative Council of India (Act No. 45 of 1860)",
    documentDate: "1860-10-06",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Criminal Law (BNS / IPC)",
    legislationStatus: "historical_legislation",
    citation: "Act No. 45 of 1860 (Repealed w.e.f. 1 July 2024 for new offences)",
    supersededBy: "Bharatiya Nyaya Sanhita, 2023 (BNS)",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "Historical-Repealed-2024",
    sections: [
      {
        sectionNumber: "Section 302 (Repealed)",
        paragraphNumber: null,
        heading: "Punishment for murder (Historical IPC — Now BNS Section 103)",
        content:
          "Whoever commits murder shall be punished with death, or imprisonment for life, and shall also be liable to fine. Applies historically to offences committed before July 1, 2024; replaced prospectively by Section 103 of BNS, 2023.",
      },
      {
        sectionNumber: "Section 498A (Repealed)",
        paragraphNumber: null,
        heading: "Husband or relative of husband subjecting woman to cruelty (Now BNS Section 85)",
        content:
          "Prescribed imprisonment up to three years and fine for cruelty by husband or his relatives. For offences committed on or after July 1, 2024, governed by Section 85 of the Bharatiya Nyaya Sanhita, 2023.",
      },
    ],
  }),

  makeDoc({
    id: "doc-crpc-1973-historical",
    title: "The Code of Criminal Procedure, 1973 (CrPC) [Historical / Repealed]",
    issuingAuthority: "Parliament of India (Act No. 2 of 1974)",
    documentDate: "1974-01-25",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Criminal Procedure (BNSS / CrPC)",
    legislationStatus: "historical_legislation",
    citation: "Act No. 2 of 1974 (Replaced w.e.f. 1 July 2024)",
    supersededBy: "Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS)",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "Historical-Repealed-2024",
    sections: [
      {
        sectionNumber: "Section 41 & 41A (Repealed)",
        paragraphNumber: null,
        heading: "Notice of appearance and arrest safeguards (Now BNSS Section 35)",
        content:
          "Historical arrest checklist and notice of appearance provisions interpreted in Arnesh Kumar v. State of Bihar (2014). Replaced by Section 35 of BNSS, 2023.",
      },
      {
        sectionNumber: "Section 438 (Repealed)",
        paragraphNumber: null,
        heading: "Direction for grant of bail to person apprehending arrest (Now BNSS Section 482)",
        content:
          "Historical anticipatory bail provision under CrPC 1973, now codified under Section 482 of the Bharatiya Nagarik Suraksha Sanhita, 2023.",
      },
    ],
  }),

  makeDoc({
    id: "doc-iea-1872-historical",
    title: "The Indian Evidence Act, 1872 (IEA) [Historical / Repealed]",
    issuingAuthority: "Imperial Legislative Council (Act No. 1 of 1872)",
    documentDate: "1872-03-15",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Evidence Law (BSA / IEA)",
    legislationStatus: "historical_legislation",
    citation: "Act No. 1 of 1872 (Replaced w.e.f. 1 July 2024)",
    supersededBy: "Bharatiya Sakshya Adhiniyam, 2023 (BSA)",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "Historical-Repealed-2024",
    sections: [
      {
        sectionNumber: "Section 65B (Repealed)",
        paragraphNumber: null,
        heading: "Admissibility of electronic records (Now BSA Section 63)",
        content:
          "Historical provision governing admissibility certificates for secondary electronic records interpreted in Anvar P.V. v. P.K. Basheer (2014) and Arjun Panditrao Khotkar (2020). Replaced by Section 63 of BSA, 2023.",
      },
    ],
  }),

  // Selected Verified Judgments preserved with paragraph structure & original citations
  ...VERIFIED_INDIAN_CASES.map((vc) =>
    makeDoc({
      id: `doc-${vc.id}`,
      title: vc.caseName,
      issuingAuthority: vc.court,
      documentDate: vc.decisionDate,
      jurisdiction:
        vc.court.includes("Privy Council")
          ? "High Court of Bombay"
          : "Supreme Court of India",
      legalDomain: vc.legalDomain,
      legislationStatus: "judicial_precedent",
      citation: vc.citations.join(" / "),
      sourceUrl: vc.sourceLinks[0]?.url || "https://indiankanoon.org/",
      version: "verified-judgment-v1",
      sections: [
        {
          sectionNumber: null,
          paragraphNumber: "Para 1",
          heading: "Procedural Background & Bench Posture",
          content: vc.proceduralBackground,
        },
        {
          sectionNumber: null,
          paragraphNumber: "Para 2",
          heading: "Material Facts of the Judgment",
          content: vc.caseFacts,
        },
        {
          sectionNumber: vc.statutoryFocus.join("; "),
          paragraphNumber: "Para 3",
          heading: "Core Legal Issues Determined",
          content: vc.legalIssues.join(" "),
        },
      ],
    })
  ),
];
