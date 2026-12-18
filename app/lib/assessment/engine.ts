import { resolveJurisdictionProfile } from "../intelligence/jurisdictions";
import { callServerIntelligenceLlm } from "../intelligence/llm_gateway";
import {
  LEGAL_INFORMATION_DISCLAIMER,
  runNyayaIntelligence,
} from "../intelligence/pipeline";
import { verifyGroundedExplanation } from "../intelligence/verifier";

export const ASSESSMENT_DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"] as const;
export type AssessmentDifficulty = (typeof ASSESSMENT_DIFFICULTIES)[number];

export interface AssessmentLawConfig {
  id: string;
  label: string;
  statuteAnchor: string;
  sourceUrl: string;
}

export const ASSESSMENT_LAWS: AssessmentLawConfig[] = [
  {
    id: "IPC-BNS",
    label: "Indian Penal Code (IPC) / BNS",
    statuteAnchor: "Bharatiya Nyaya Sanhita, 2023 (BNS) & Indian Penal Code, 1860 (IPC)",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/20062",
  },
  {
    id: "CrPC-BNSS",
    label: "Code of Criminal Procedure (CrPC) / BNSS",
    statuteAnchor: "Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS) & CrPC, 1973",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/20099",
  },
  {
    id: "IEA-BSA",
    label: "Indian Evidence Act (IEA) / BSA",
    statuteAnchor: "Bharatiya Sakshya Adhiniyam, 2023 (BSA) & Indian Evidence Act, 1872",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/20063",
  },
  {
    id: "Constitution",
    label: "Constitutional Law of India",
    statuteAnchor: "Constitution of India, 1950",
    sourceUrl: "https://legislative.gov.in/constitution-of-india/",
  },
  {
    id: "Contract Act",
    label: "Indian Contract Act, 1872",
    statuteAnchor: "Indian Contract Act, 1872",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2187",
  },
  {
    id: "Family Law",
    label: "Hindu/Muslim Personal Laws",
    statuteAnchor: "Hindu Marriage Act, 1955 & Muslim Personal Law (Shariat) Application Act, 1937",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1560",
  },
  {
    id: "Transfer of Property",
    label: "Transfer of Property Act, 1882",
    statuteAnchor: "Transfer of Property Act, 1882",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2338",
  },
  {
    id: "Specific Relief",
    label: "Specific Relief Act, 1963",
    statuteAnchor: "Specific Relief Act, 1963 (as amended in 2018)",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1583",
  },
  {
    id: "Negotiable Instruments",
    label: "Negotiable Instruments Act, 1881",
    statuteAnchor: "Negotiable Instruments Act, 1881",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2189",
  },
  {
    id: "Companies Act",
    label: "Companies Act, 2013",
    statuteAnchor: "Companies Act, 2013",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2114",
  },
  {
    id: "Consumer Protection",
    label: "Consumer Protection Act, 2019",
    statuteAnchor: "Consumer Protection Act, 2019",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/15256",
  },
  {
    id: "Motor Vehicles",
    label: "Motor Vehicles Act, 1988",
    statuteAnchor: "Motor Vehicles Act, 1988",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1798",
  },
  {
    id: "Information Technology",
    label: "IT Act, 2000",
    statuteAnchor: "Information Technology Act, 2000",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1999",
  },
  {
    id: "Arbitration",
    label: "Arbitration and Conciliation Act, 1996",
    statuteAnchor: "Arbitration and Conciliation Act, 1996",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1978",
  },
  {
    id: "Limitation Act",
    label: "Limitation Act, 1963",
    statuteAnchor: "Limitation Act, 1963",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1565",
  },
  {
    id: "Insolvency",
    label: "Insolvency and Bankruptcy Code (IBC)",
    statuteAnchor: "Insolvency and Bankruptcy Code, 2016",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/15479",
  },
  {
    id: "Environmental Law",
    label: "Environment Protection Act, 1986",
    statuteAnchor: "Environment (Protection) Act, 1986",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1876",
  },
  {
    id: "Labour Law",
    label: "Industrial Disputes Act, 1947",
    statuteAnchor: "Industrial Disputes Act, 1947",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1712",
  },
  {
    id: "Intellectual Property",
    label: "Trademark/Copyright/Patent Acts",
    statuteAnchor: "Trade Marks Act, 1999, Copyright Act, 1957 & Patents Act, 1970",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1993",
  },
  {
    id: "PoCSO",
    label: "PoCSO Act, 2012",
    statuteAnchor: "Protection of Children from Sexual Offences Act, 2012",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/2079",
  },
  {
    id: "NDPS",
    label: "NDPS Act, 1985",
    statuteAnchor: "Narcotic Drugs and Psychotropic Substances Act, 1985",
    sourceUrl: "https://www.indiacode.nic.in/handle/123456789/1791",
  },
];

export interface AssessmentReference {
  title: string;
  sectionOrCitation: string;
  sourceUrl: string;
}

export interface AssessmentQuestionResult {
  law: string;
  difficulty: AssessmentDifficulty;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  verifiedReferences: AssessmentReference[];
  sourceMode: "verified-grounded-ai" | "verified-doctrinal-bank";
  disclaimer: string;
}

interface DoctrinalQuestionTemplate {
  question: string;
  options: [string, string, string, string];
  correctAnswer: string;
  explanation: string;
  sectionRef: string;
}

const DOCTRINAL_BANK: Record<string, DoctrinalQuestionTemplate[]> = {
  "IPC-BNS": [
    {
      question:
        "Under the Bharatiya Nyaya Sanhita, 2023 (BNS), which newly introduced provision codifies Snatching as an aggravated property offence distinct from Theft?",
      options: ["Section 303 BNS", "Section 304 BNS", "Section 309 BNS", "Section 318 BNS"],
      correctAnswer: "Section 304 BNS",
      explanation:
        "Section 304 of the Bharatiya Nyaya Sanhita, 2023 separately defines 'Snatching' where theft is committed by suddenly or forcibly seizing property from a person, punishable up to 3 years imprisonment and fine.",
      sectionRef: "BNS Section 304",
    },
    {
      question:
        "Under the Bharatiya Nyaya Sanhita, 2023 (BNS), what is the maximum imprisonment prescribed under Section 305 for theft in any dwelling house, tent, or vessel?",
      options: [
        "3 years imprisonment",
        "5 years imprisonment",
        "7 years imprisonment",
        "10 years imprisonment",
      ],
      correctAnswer: "7 years imprisonment",
      explanation:
        "BNS Section 305 (corresponding to former IPC Section 380) prescribes imprisonment up to 7 years and fine for theft committed in a building, tent, or vessel used as a human dwelling or for custody of property.",
      sectionRef: "BNS Section 305 (former IPC Section 380)",
    },
  ],
  "CrPC-BNSS": [
    {
      question:
        "Which provision of the Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS) empowers a Court or Magistrate to grant bail in non-bailable offences?",
      options: ["Section 437 BNSS", "Section 478 BNSS", "Section 480 BNSS", "Section 482 BNSS"],
      correctAnswer: "Section 480 BNSS",
      explanation:
        "Section 480 of BNSS, 2023 (corresponding to CrPC Section 437) governs when bail may be granted by a Court other than High Court or Court of Session in cases of non-bailable offences.",
      sectionRef: "BNSS Section 480 (former CrPC Section 437)",
    },
    {
      question:
        "Under Section 479 BNSS (replacing CrPC Section 436A), what maximum detention threshold generally entitles a first-time offender undertrial (for non-death/life offences) to release on bond?",
      options: [
        "One-half of maximum imprisonment",
        "One-third of maximum imprisonment",
        "One-fourth of maximum imprisonment",
        "Two-thirds of maximum imprisonment",
      ],
      correctAnswer: "One-third of maximum imprisonment",
      explanation:
        "The first proviso to Section 479(1) of BNSS, 2023 introduces an enhanced protection for first-time offenders who have undergone detention up to one-third of the maximum period of imprisonment specified for that offence.",
      sectionRef: "BNSS Section 479(1)",
    },
  ],
  "IEA-BSA": [
    {
      question:
        "Under the Bharatiya Sakshya Adhiniyam, 2023 (BSA), which section replaces Section 65B of the Indian Evidence Act, 1872 for admissibility of electronic records?",
      options: ["Section 57 BSA", "Section 61 BSA", "Section 63 BSA", "Section 65 BSA"],
      correctAnswer: "Section 63 BSA",
      explanation:
        "Section 63 of BSA, 2023 (alongside Section 62) governs the admissibility of electronic records and mandates certification in the Schedule format by a person in charge and an expert where applicable.",
      sectionRef: "BSA Section 63 (former IEA Section 65B)",
    },
  ],
  Constitution: [
    {
      question:
        "Under Article 21 of the Constitution of India, what principle requires that any law depriving a person of life or personal liberty must satisfy fairness, non-arbitrariness, and reasonableness?",
      options: [
        "Doctrine of Eclipse",
        "Just, Fair and Reasonable Procedure",
        "Doctrine of Colourable Legislation",
        "Pith and Substance",
      ],
      correctAnswer: "Just, Fair and Reasonable Procedure",
      explanation:
        "Article 21 protects life and personal liberty against arbitrary deprivation; Supreme Court jurisprudence established that 'procedure established by law' must be just, fair, and reasonable, integrating Articles 14, 19, and 21.",
      sectionRef: "Constitution of India, Article 21",
    },
  ],
  "Contract Act": [
    {
      question:
        "Under Section 10 of the Indian Contract Act, 1872, which element is essential for an agreement to become an enforceable contract?",
      options: [
        "Registration before a Sub-Registrar in all cases",
        "Free consent of competent parties for a lawful consideration and lawful object",
        "Presence of two attesting witnesses",
        "Written notarized stamp paper in every transaction",
      ],
      correctAnswer:
        "Free consent of competent parties for a lawful consideration and lawful object",
      explanation:
        "Section 10 of the Indian Contract Act, 1872 states that all agreements are contracts if made by the free consent of parties competent to contract, for a lawful consideration and with a lawful object, and not expressly declared void.",
      sectionRef: "Indian Contract Act, 1872, Section 10",
    },
  ],
  "Family Law": [
    {
      question:
        "Under Section 13B of the Hindu Marriage Act, 1955, what minimum period of separate living immediately preceding presentation of the petition is required for divorce by mutual consent?",
      options: ["Six months", "One year", "Two years", "Three years"],
      correctAnswer: "One year",
      explanation:
        "Section 13B(1) of the Hindu Marriage Act, 1955 requires that both spouses have been living separately for a period of one year or more, have not been able to live together, and mutually agree that the marriage should be dissolved.",
      sectionRef: "Hindu Marriage Act, 1955, Section 13B",
    },
  ],
  "Transfer of Property": [
    {
      question:
        "Under Section 54 of the Transfer of Property Act, 1882, how may a sale of tangible immovable property of the value of Rs. 100 and upwards be made?",
      options: [
        "By oral agreement with delivery of possession",
        "Only by a registered instrument",
        "By an unregistered memorandum signed by witnesses",
        "By notarized affidavit alone",
      ],
      correctAnswer: "Only by a registered instrument",
      explanation:
        "Section 54 of the Transfer of Property Act, 1882 mandates that transfer of ownership in tangible immovable property valued at one hundred rupees or upwards can be made only by a registered instrument.",
      sectionRef: "Transfer of Property Act, 1882, Section 54",
    },
  ],
  "Specific Relief": [
    {
      question:
        "Following the 2018 Amendment to Section 10 of the Specific Relief Act, 1963, how is specific performance of a contract treated by Courts?",
      options: [
        "Discretionary only when damages cannot be calculated",
        "Enforceable subject to Sections 11(2), 14, and 16 as the general rule",
        "Prohibited for all commercial contracts",
        "Permitted only for immovable property",
      ],
      correctAnswer: "Enforceable subject to Sections 11(2), 14, and 16 as the general rule",
      explanation:
        "The Specific Relief (Amendment) Act, 2018 substituted Section 10 to remove pure judicial discretion as a bar, making specific performance mandatory subject to statutory exceptions in Sections 11(2), 14, and 16.",
      sectionRef: "Specific Relief Act, 1963, Section 10 (2018 Amendment)",
    },
  ],
  "Negotiable Instruments": [
    {
      question:
        "Under Section 138 of the Negotiable Instruments Act, 1881, within how many days from receiving information of cheque dishonour must the payee issue a written demand notice to the drawer?",
      options: ["15 days", "30 days", "45 days", "60 days"],
      correctAnswer: "30 days",
      explanation:
        "Proviso (b) to Section 138 of the Negotiable Instruments Act, 1881 requires the payee or holder in due course to make a demand in writing within 30 days of receipt of information from the bank regarding return of the cheque as unpaid.",
      sectionRef: "Negotiable Instruments Act, 1881, Section 138",
    },
  ],
  "Companies Act": [
    {
      question:
        "Under Section 166 of the Companies Act, 2013, which statutory fiduciary duty binds every director of a company?",
      options: [
        "Maximizing dividend payouts regardless of solvency",
        "Acting in good faith to promote objects of the company for benefit of members, employees, community, and environment",
        "Representing only the controlling promoter shareholder",
        "Delegating core statutory board approvals indefinitely",
      ],
      correctAnswer:
        "Acting in good faith to promote objects of the company for benefit of members, employees, community, and environment",
      explanation:
        "Section 166(2) of the Companies Act, 2013 codifies stakeholder fiduciary duties requiring directors to act in good faith in the best interests of the company, its employees, shareholders, community, and protection of the environment.",
      sectionRef: "Companies Act, 2013, Section 166",
    },
  ],
  "Consumer Protection": [
    {
      question:
        "Under the Consumer Protection Act, 2019, which dedicated regulatory authority investigates unfair trade practices and misleading advertisements affecting consumers as a class?",
      options: [
        "Competition Appellate Tribunal",
        "Central Consumer Protection Authority (CCPA)",
        "Lokpal Office",
        "Securities Appellate Tribunal",
      ],
      correctAnswer: "Central Consumer Protection Authority (CCPA)",
      explanation:
        "Section 10 of the Consumer Protection Act, 2019 establishes the Central Consumer Protection Authority (CCPA) to regulate matters relating to violation of rights of consumers, unfair trade practices, and false or misleading advertisements.",
      sectionRef: "Consumer Protection Act, 2019, Section 10",
    },
  ],
  "Motor Vehicles": [
    {
      question:
        "Under Section 166 of the Motor Vehicles Act, 1988, before which forum may an application for compensation arising out of a motor accident be filed?",
      options: [
        "Commercial Court",
        "Motor Accidents Claims Tribunal (MACT)",
        "Debt Recovery Tribunal",
        "Company Law Tribunal",
      ],
      correctAnswer: "Motor Accidents Claims Tribunal (MACT)",
      explanation:
        "Section 165 and Section 166 of the Motor Vehicles Act, 1988 vest jurisdiction in the Motor Accidents Claims Tribunal (MACT) to adjudicate claims for compensation in respect of accidents involving death, bodily injury, or third-party property damage.",
      sectionRef: "Motor Vehicles Act, 1988, Sections 165–166",
    },
  ],
  "Information Technology": [
    {
      question:
        "Under Section 79 of the Information Technology Act, 2000, what safe-harbour condition applies to an intermediary seeking exemption from liability for third-party information?",
      options: [
        "Absolute immunity regardless of knowledge",
        "Observing due diligence and acting expeditiously to remove unlawful content upon receiving actual knowledge",
        "Prior censorship approval from police stations for every user post",
        "Exemption applies only to government portals",
      ],
      correctAnswer:
        "Observing due diligence and acting expeditiously to remove unlawful content upon receiving actual knowledge",
      explanation:
        "Section 79(2) and 79(3) of the IT Act, 2000 condition safe harbour on passive transmission/storage, observance of Central Government due diligence guidelines, and expeditious takedown upon actual knowledge (court order or notified government agency).",
      sectionRef: "Information Technology Act, 2000, Section 79",
    },
  ],
  Arbitration: [
    {
      question:
        "Under Section 11 of the Arbitration and Conciliation Act, 1996, what is the primary scope of judicial scrutiny when a Court considers an application for appointment of an arbitrator?",
      options: [
        "Full trial on the merits of contractual damages",
        "Examination confined essentially to the existence of an arbitration agreement",
        "Automatic stay of all arbitral proceedings",
        "Rewriting commercial price terms",
      ],
      correctAnswer: "Examination confined essentially to the existence of an arbitration agreement",
      explanation:
        "Section 11(6A) of the Arbitration and Conciliation Act, 1996 (reinforced by the doctrine of Kompetenz-Kompetenz under Section 16) restricts referral Courts to examining the prima facie existence of the arbitration agreement.",
      sectionRef: "Arbitration and Conciliation Act, 1996, Sections 11 & 16",
    },
  ],
  "Limitation Act": [
    {
      question:
        "Under Section 5 of the Limitation Act, 1963, for which type of proceedings can a Court condone delay upon showing 'sufficient cause'?",
      options: [
        "Original civil suits in all circumstances",
        "Appeals and applications (other than execution applications under Order XXI CPC)",
        "Election petitions under all special statutes",
        "Extension of substantive title after adverse possession",
      ],
      correctAnswer:
        "Appeals and applications (other than execution applications under Order XXI CPC)",
      explanation:
        "Section 5 of the Limitation Act, 1963 allows condonation of delay for any appeal or application (excluding Order XXI CPC execution applications) if the appellant or applicant satisfies the Court of sufficient cause; Section 5 does not apply to original suits.",
      sectionRef: "Limitation Act, 1963, Section 5",
    },
  ],
  Insolvency: [
    {
      question:
        "Under Section 14 of the Insolvency and Bankruptcy Code, 2016 (IBC), what legal consequence immediately follows the admission of a Corporate Insolvency Resolution Process (CIRP)?",
      options: [
        "Automatic dissolution of the corporate debtor",
        "Declaration of a Moratorium prohibiting institution or continuation of suits and enforcement of security interests",
        "Mandatory criminal prosecution of all operational creditors",
        "Waiver of statutory tax filings forever",
      ],
      correctAnswer:
        "Declaration of a Moratorium prohibiting institution or continuation of suits and enforcement of security interests",
      explanation:
        "Section 14 of the IBC, 2016 directs the Adjudicating Authority (NCLT) on the insolvency commencement date to declare a Moratorium staying suits, execution, recovery of property, and transfer/encumbrance of corporate debtor assets during CIRP.",
      sectionRef: "Insolvency and Bankruptcy Code, 2016, Section 14",
    },
  ],
  "Environmental Law": [
    {
      question:
        "Which statutory umbrella enactment empowered the Central Government to take measures protecting and improving the environment and setting national standards following the Bhopal disaster?",
      options: [
        "Indian Forest Act, 1927",
        "Environment (Protection) Act, 1986",
        "Explosives Act, 1884",
        "Mines Act, 1952",
      ],
      correctAnswer: "Environment (Protection) Act, 1986",
      explanation:
        "Enacted under Article 253 of the Constitution of India, the Environment (Protection) Act, 1986 grants the Central Government broad powers under Section 3 and Section 5 to regulate pollutants, issue closure directions, and protect environmental quality.",
      sectionRef: "Environment (Protection) Act, 1986, Sections 3 & 5",
    },
  ],
  "Labour Law": [
    {
      question:
        "Under Section 25F of the Industrial Disputes Act, 1947, which conditions are mandatory before retrenching a workman who has completed one year of continuous service?",
      options: [
        "Verbal termination without notice or compensation",
        "One month's written notice (or wages in lieu), retrenchment compensation, and notice to the appropriate Government",
        "Prior approval from the High Court in every termination",
        "Transferring the workman to another state",
      ],
      correctAnswer:
        "One month's written notice (or wages in lieu), retrenchment compensation, and notice to the appropriate Government",
      explanation:
        "Section 25F of the Industrial Disputes Act, 1947 prescribes three mandatory conditions precedent for valid retrenchment: one month's notice or pay in lieu, 15 days' average pay per completed year of continuous service, and prescribed notice to the appropriate Government.",
      sectionRef: "Industrial Disputes Act, 1947, Section 25F",
    },
  ],
  "Intellectual Property": [
    {
      question:
        "Under Section 52 of the Copyright Act, 1957, what legal doctrine permits fair dealing with a literary, dramatic, musical, or artistic work for research, review, or reporting?",
      options: [
        "Compulsory Assignment",
        "Statutory Fair Dealing Exceptions (Non-Infringement)",
        "Passing Off Tort",
        "Perpetual Royalties Waiver",
      ],
      correctAnswer: "Statutory Fair Dealing Exceptions (Non-Infringement)",
      explanation:
        "Section 52(1) of the Copyright Act, 1957 enumerates specific acts that do not constitute infringement of copyright, including fair dealing for private or personal use, research, criticism, review, and reporting of current events.",
      sectionRef: "Copyright Act, 1957, Section 52",
    },
  ],
  PoCSO: [
    {
      question:
        "Under Section 29 of the Protection of Children from Sexual Offences (PoCSO) Act, 2012, how does the statutory presumption operate during trial for specified offences?",
      options: [
        "The accused is presumed innocent without any reverse burden regardless of foundational facts",
        "The Special Court shall presume the accused committed the offence unless the contrary is proved (once foundational facts are established)",
        "Only civil compensation may be ordered",
        "Trial is transferred to a Gram Nyayalaya",
      ],
      correctAnswer:
        "The Special Court shall presume the accused committed the offence unless the contrary is proved (once foundational facts are established)",
      explanation:
        "Section 29 of the PoCSO Act, 2012 creates a statutory presumption as to offences under Sections 3, 5, 7, and 9, requiring judicial proof of foundational facts before shifting the evidentiary burden onto the accused.",
      sectionRef: "PoCSO Act, 2012, Section 29",
    },
  ],
  NDPS: [
    {
      question:
        "Under Section 37 of the Narcotic Drugs and Psychotropic Substances (NDPS) Act, 1985, what twin conditions govern bail in offences involving commercial quantities?",
      options: [
        "Personal surety bond alone without prosecutor notice",
        "Opportunity for Public Prosecutor to oppose AND Court satisfaction of reasonable grounds that accused is not guilty and unlikely to commit any offence while on bail",
        "Automatic bail after 7 days in custody",
        "Consent of the investigating officer alone",
      ],
      correctAnswer:
        "Opportunity for Public Prosecutor to oppose AND Court satisfaction of reasonable grounds that accused is not guilty and unlikely to commit any offence while on bail",
      explanation:
        "Section 37(1)(b) of the NDPS Act, 1985 imposes strict statutory limitations in addition to BNSS/CrPC bail rules: the Public Prosecutor must be heard, and the Court must be satisfied there are reasonable grounds to believe the accused is not guilty and will not commit offences on bail.",
      sectionRef: "NDPS Act, 1985, Section 37",
    },
  ],
};

function isValidDifficulty(val: string): val is AssessmentDifficulty {
  return (ASSESSMENT_DIFFICULTIES as readonly string[]).includes(val);
}

export async function generateAssessmentQuestion(params: {
  law: string;
  difficulty: string;
}): Promise<AssessmentQuestionResult> {
  const lawConfig = ASSESSMENT_LAWS.find((l) => l.id === params.law);
  if (!lawConfig) {
    throw new Error(`Unsupported legal domain: ${params.law}`);
  }
  const difficulty: AssessmentDifficulty = isValidDifficulty(params.difficulty)
    ? params.difficulty
    : "Intermediate";

  const templates = DOCTRINAL_BANK[lawConfig.id] || DOCTRINAL_BANK["IPC-BNS"];
  const fallbackItem = templates[0];

  const intelligence = await runNyayaIntelligence({
    query: `${lawConfig.statuteAnchor} ${fallbackItem.sectionRef} ${difficulty}`,
    module: "trainer",
    jurisdiction: "India",
    legalDomain: lawConfig.id,
    includeHistorical: true,
    enableAiExplanation: false,
    maxAuthorities: 4,
  });

  const verifiedReferences: AssessmentReference[] = [];
  const seenUrls = new Set<string>();

  for (const auth of intelligence.retrieval.authorities) {
    if (seenUrls.has(auth.sourceUrl)) continue;
    seenUrls.add(auth.sourceUrl);
    verifiedReferences.push({
      title: auth.title,
      sectionOrCitation: auth.sectionNumber || auth.citation || lawConfig.statuteAnchor,
      sourceUrl: auth.sourceUrl,
    });
  }

  if (!seenUrls.has(lawConfig.sourceUrl)) {
    verifiedReferences.push({
      title: lawConfig.statuteAnchor,
      sectionOrCitation: fallbackItem.sectionRef,
      sourceUrl: lawConfig.sourceUrl,
    });
  }

  const authorityContext = intelligence.retrieval.authorities
    .slice(0, 3)
    .map(
      (a, idx) =>
        `[${idx + 1}] ${a.title} (${a.sectionNumber || a.citation || "Verified"}) — ${a.excerpt.slice(0, 360)}`
    )
    .join("\n");

  const llmRes = await callServerIntelligenceLlm({
    temperature: 0.25,
    jsonMode: true,
    timeoutMs: 12000,
    systemPrompt: `You are Nyaya AI's Indian Judicial Doctrinal Examiner.
Generate ONE ${difficulty}-level multiple choice question strictly about: ${lawConfig.statuteAnchor}.
CRITICAL ANTI-HALLUCINATION RULES:
1. Do NOT invent judgment citations, case names, or unverified section numbers. Rely ONLY on settled statutory text in ${lawConfig.statuteAnchor} or the retrieved verified authorities below.
2. Return strictly valid JSON with keys:
   - "question": string
   - "options": array of exactly 4 concise distinct strings
   - "correctAnswer": exact string matching one element of "options"
   - "explanation": 2-3 sentence statutory reasoning explanation.`,
    userPrompt: `Legal Domain: ${lawConfig.label} (${lawConfig.statuteAnchor})
Difficulty: ${difficulty}
Statutory Anchor: ${fallbackItem.sectionRef}
Retrieved Verified Authorities:
${authorityContext || "(No extra DB chunks returned; restrict strictly to settled text of " + lawConfig.statuteAnchor + ".)"}`,
  });

  if (llmRes.text) {
    try {
      const parsed = JSON.parse(llmRes.text) as Record<string, unknown>;
      const q = typeof parsed.question === "string" ? parsed.question.trim() : "";
      const opts = Array.isArray(parsed.options)
        ? parsed.options.filter((o): o is string => typeof o === "string" && o.trim().length > 0)
        : [];
      const correct = typeof parsed.correctAnswer === "string" ? parsed.correctAnswer.trim() : "";
      const exp = typeof parsed.explanation === "string" ? parsed.explanation.trim() : "";

      const uniqueOpts = Array.from(new Set(opts));
      const { profile } = resolveJurisdictionProfile("India");
      if (q.length >= 20 && uniqueOpts.length === 4 && uniqueOpts.includes(correct) && exp.length >= 25) {
        const verification = verifyGroundedExplanation({
          explanationText: `${q} ${exp}`,
          retrievedAuthorities: intelligence.retrieval.authorities,
          jurisdictionProfile: profile,
          allowedExtraText: [
            lawConfig.statuteAnchor,
            lawConfig.label,
            fallbackItem.sectionRef,
            fallbackItem.explanation,
          ],
        });

        if (verification.passed) {
          return {
            law: lawConfig.id,
            difficulty,
            question: q,
            options: uniqueOpts,
            correctAnswer: correct,
            explanation: exp,
            verifiedReferences,
            sourceMode: "verified-grounded-ai",
            disclaimer: LEGAL_INFORMATION_DISCLAIMER,
          };
        }
      }
    } catch {
      // Deterministic verified doctrinal question bank used cleanly if JSON fails.
    }
  }

  return {
    law: lawConfig.id,
    difficulty,
    question: fallbackItem.question,
    options: [...fallbackItem.options],
    correctAnswer: fallbackItem.correctAnswer,
    explanation: fallbackItem.explanation,
    verifiedReferences,
    sourceMode: "verified-doctrinal-bank",
    disclaimer: LEGAL_INFORMATION_DISCLAIMER,
  };
}
