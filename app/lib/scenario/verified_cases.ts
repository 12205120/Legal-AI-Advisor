import type {
  DifficultyLevel,
  Jurisdiction,
  LegalDomain,
  ValidatedScenario,
} from "./schema";

export interface VerifiedCaseRecord {
  id: string;
  caseName: string;
  court: string;
  jurisdiction: Jurisdiction;
  legalDomain: LegalDomain;
  difficulty: DifficultyLevel;
  decisionDate: string;
  citations: string[];
  sourceLinks: { label: string; url: string }[];
  parties: {
    petitionerOrProsecution: string;
    respondentOrAccused: string;
    otherParties: string[];
  };
  proceduralBackground: string;
  caseFacts: string;
  legalIssues: string[];
  questions: string[];
  suggestedResearchAreas: string[];
  statutoryFocus: string[];
}

/**
 * Curated database of actual, verified Indian judgments.
 * Historical Case-Based Learning retrieves strictly from verified records
 * (Supabase `verified_legal_cases` or this verified dataset) without LLM fabrication.
 */
export const VERIFIED_INDIAN_CASES: VerifiedCaseRecord[] = [
  {
    id: "hist-kesavananda-1973",
    caseName: "Kesavananda Bharati Sripadagalvaru v. State of Kerala",
    court: "Supreme Court of India (13-Judge Constitution Bench)",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Constitutional Law",
    difficulty: "Advanced",
    decisionDate: "1973-04-24",
    citations: ["AIR 1973 SC 1461", "(1973) 4 SCC 225"],
    sourceLinks: [
      {
        label: "Indian Kanoon Search — Kesavananda Bharati (1973)",
        url: "https://indiankanoon.org/search/?formInput=Kesavananda+Bharati+v.+State+of+Kerala+1973",
      },
      {
        label: "Supreme Court of India — Official Portal",
        url: "https://www.sci.gov.in/",
      },
    ],
    parties: {
      petitionerOrProsecution: "His Holiness Kesavananda Bharati Sripadagalvaru (Edneer Mutt)",
      respondentOrAccused: "State of Kerala & Union of India",
      otherParties: ["Intervening State Governments & Constitutional Petitioners"],
    },
    proceduralBackground:
      "Writ petition under Article 32 challenging Kerala land reform legislation and the 24th, 25th, and 29th Constitutional Amendments before a historic 13-Judge Bench.",
    caseFacts:
      "The head of a religious mutt in Kerala challenged state land reform laws restricting property management, alongside constitutional amendments enacted by Parliament that sought to immunize certain enactments from judicial review under Part III.",
    legalIssues: [
      "Whether Parliament's amending power under Article 368 is unlimited or subject to implied limitations.",
      "Whether constitutional amendments can abrogate the foundational 'basic structure' of the Constitution.",
      "Scope of judicial review over constitutional amendments affecting Fundamental Rights.",
    ],
    questions: [
      "Explain why the majority distinguished ordinary legislative power from constituent power under Article 368.",
      "Identify at least four elements recognized as part of the Constitution's Basic Structure.",
      "How does the Basic Structure doctrine protect judicial independence today?",
    ],
    suggestedResearchAreas: [
      "Article 368 amending procedure vs. Article 13(2)",
      "Minerva Mills Ltd. v. Union of India (1980) on judicial review",
      "Golaknath v. State of Punjab (1967) historical background",
    ],
    statutoryFocus: ["Constitution of India — Article 368", "Article 13", "Articles 14, 19, 25, 26, 31C"],
  },
  {
    id: "hist-maneka-gandhi-1978",
    caseName: "Maneka Gandhi v. Union of India",
    court: "Supreme Court of India (7-Judge Constitution Bench)",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Constitutional Law",
    difficulty: "Beginner",
    decisionDate: "1978-01-25",
    citations: ["AIR 1978 SC 597", "(1978) 1 SCC 248"],
    sourceLinks: [
      {
        label: "Indian Kanoon Search — Maneka Gandhi (1978)",
        url: "https://indiankanoon.org/search/?formInput=Maneka+Gandhi+v.+Union+of+India+1978",
      },
      {
        label: "Supreme Court of India — Official Portal",
        url: "https://www.sci.gov.in/",
      },
    ],
    parties: {
      petitionerOrProsecution: "Maneka Gandhi",
      respondentOrAccused: "Union of India (Ministry of External Affairs)",
      otherParties: ["Regional Passport Office, New Delhi"],
    },
    proceduralBackground:
      "Article 32 writ petition challenging an executive order impounding the petitioner's passport under Section 10(3)(c) of the Passports Act, 1967 without furnishing reasons or a prior hearing.",
    caseFacts:
      "The petitioner received a communication impounding her passport 'in the public interest' and declining to provide reasons. She challenged the action as arbitrary, violative of natural justice, and infringing personal liberty under Article 21 alongside Articles 14 and 19.",
    legalIssues: [
      "Whether 'procedure established by law' under Article 21 must be fair, just, and reasonable rather than merely enacted.",
      "Whether Articles 14, 19, and 21 operate in isolation or as an interconnected 'Golden Triangle'.",
      "Whether audi alteram partem (right to be heard) applies to passport impounding orders.",
    ],
    questions: [
      "Contrast the A.K. Gopalan (1950) view of Article 21 with the standard established in Maneka Gandhi.",
      "How does the 'Golden Triangle' test constrain executive discretion in criminal and administrative law?",
    ],
    suggestedResearchAreas: [
      "Article 21 substantive due process in India",
      "Principles of Natural Justice and post-decisional hearing",
      "Passports Act, 1967 Section 10(3)(c)",
    ],
    statutoryFocus: ["Constitution of India — Articles 14, 19, 21", "Passports Act, 1967 § 10(3)(c)"],
  },
  {
    id: "hist-puttaswamy-2017",
    caseName: "Justice K.S. Puttaswamy (Retd.) v. Union of India",
    court: "Supreme Court of India (9-Judge Constitution Bench)",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Constitutional Law",
    difficulty: "Intermediate",
    decisionDate: "2017-08-24",
    citations: ["(2017) 10 SCC 1", "AIR 2017 SC 4161"],
    sourceLinks: [
      {
        label: "Indian Kanoon Search — K.S. Puttaswamy (2017)",
        url: "https://indiankanoon.org/search/?formInput=Justice+K.S.+Puttaswamy+v.+Union+of+India+2017",
      },
      {
        label: "Supreme Court of India — Official Portal",
        url: "https://www.sci.gov.in/",
      },
    ],
    parties: {
      petitionerOrProsecution: "Justice K.S. Puttaswamy (Retd.) & Co-Petitioners",
      respondentOrAccused: "Union of India & UIDAI",
      otherParties: ["State Respondents & Intervenors"],
    },
    proceduralBackground:
      "Reference to a 9-Judge Constitution Bench arising out of constitutional challenges to the Aadhaar biometric scheme to determine whether privacy is a fundamental right.",
    caseFacts:
      "Petitioners challenged mandatory collection and linking of biometric and demographic data under the Aadhaar project, prompting a 9-Judge Bench to reconsider earlier holdings in M.P. Sharma (1954) and Kharak Singh (1962).",
    legalIssues: [
      "Whether the right to privacy is a constitutionally protected fundamental right under Part III.",
      "What proportionality standard governs state intrusions into informational and bodily privacy.",
    ],
    questions: [
      "State the four-pronged proportionality test articulated in Puttaswamy for valid restrictions on privacy.",
      "Why did the 9-Judge Bench overrule M.P. Sharma and Kharak Singh to the extent they denied privacy as a fundamental right?",
    ],
    suggestedResearchAreas: [
      "Proportionality test in Indian constitutional law",
      "Digital Personal Data Protection Act, 2023 framework",
      "Informational privacy and state surveillance safeguards",
    ],
    statutoryFocus: ["Constitution of India — Article 21", "Part III Fundamental Rights"],
  },
  {
    id: "hist-arnesh-kumar-2014",
    caseName: "Arnesh Kumar v. State of Bihar & Anr.",
    court: "Supreme Court of India",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Criminal Procedure (CrPC / BNSS)",
    difficulty: "Beginner",
    decisionDate: "2014-07-02",
    citations: ["(2014) 8 SCC 273", "AIR 2014 SC 2756"],
    sourceLinks: [
      {
        label: "Indian Kanoon — Arnesh Kumar v. State of Bihar (2014)",
        url: "https://indiankanoon.org/doc/787495/",
      },
    ],
    parties: {
      petitionerOrProsecution: "Arnesh Kumar (Appellant / Accused)",
      respondentOrAccused: "State of Bihar & Sweta Kiran (Complainant)",
      otherParties: ["State Police Authorities & Magistrates"],
    },
    proceduralBackground:
      "Criminal appeal before the Supreme Court after the Patna High Court rejected the appellant's anticipatory bail application in a matrimonial cruelty case under Section 498A IPC and Section 4 of the Dowry Prohibition Act.",
    caseFacts:
      "Following marital discord and allegations of dowry demand, the appellant faced imminent arrest under Section 498A IPC (punishable with imprisonment up to 3 years). The Court examined widespread mechanical arrests by police and routine remand authorizations by Magistrates.",
    legalIssues: [
      "When police may arrest without warrant for offences punishable with imprisonment up to 7 years under Section 41 CrPC (now BNSS Section 35).",
      "Mandatory duties of investigating officers and Magistrates before authorizing detention.",
    ],
    questions: [
      "List the mandatory Section 41(1)(b) CrPC / Section 35 BNSS checklist requirements before arresting an accused for offences up to 7 years.",
      "What consequences did the Supreme Court prescribe for police officers and Magistrates who fail to record reasons?",
    ],
    suggestedResearchAreas: [
      "BNSS 2023 Section 35 (replacing CrPC Section 41 & 41A)",
      "BNS 2023 Section 85 (replacing IPC Section 498A)",
      "Satender Kumar Antil v. CBI (2022) on bail and arrest compliance",
    ],
    statutoryFocus: ["CrPC § 41, § 41A (now BNSS § 35)", "IPC § 498A (now BNS § 85)"],
  },
  {
    id: "hist-navtej-johar-2018",
    caseName: "Navtej Singh Johar v. Union of India",
    court: "Supreme Court of India (5-Judge Constitution Bench)",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Criminal Law (IPC / BNS)",
    difficulty: "Intermediate",
    decisionDate: "2018-09-06",
    citations: ["(2018) 10 SCC 1", "AIR 2018 SC 4321"],
    sourceLinks: [
      {
        label: "Indian Kanoon — Navtej Singh Johar v. Union of India (2018)",
        url: "https://indiankanoon.org/doc/168671544/",
      },
    ],
    parties: {
      petitionerOrProsecution: "Navtej Singh Johar & Co-Petitioners",
      respondentOrAccused: "Union of India (Ministry of Law & Justice)",
      otherParties: ["Voices Against 377 & Intervenors"],
    },
    proceduralBackground:
      "Writ petition under Article 32 challenging the constitutionality of Section 377 IPC insofar as it criminalized consensual sexual acts between adults in private, revisiting Suresh Kumar Koushal (2013).",
    caseFacts:
      "Petitioners from the LGBTQ+ community contended that Section 377 IPC violated dignity, equality, privacy, and non-discrimination under Articles 14, 15, 19, and 21, and had a chilling effect on fundamental freedoms.",
    legalIssues: [
      "Whether Section 377 IPC is unconstitutional under Articles 14, 15, 19(1)(a), and 21 when applied to consensual adult conduct in private.",
      "Role of 'constitutional morality' versus 'social morality' in criminal law.",
    ],
    questions: [
      "Explain how the Court distinguished constitutional morality from majoritarian social morality.",
      "Note how Bharatiya Nyaya Sanhita (BNS) 2023 omitted the colonial Section 377 IPC wording.",
    ],
    suggestedResearchAreas: [
      "Transformative constitutionalism in Indian criminal law",
      "Manifest arbitrariness doctrine under Article 14",
      "Transition from IPC 1860 to BNS 2023",
    ],
    statutoryFocus: ["Constitution Articles 14, 15, 19, 21", "IPC § 377 (omitted in BNS 2023)"],
  },
  {
    id: "hist-shreya-singhal-2015",
    caseName: "Shreya Singhal v. Union of India",
    court: "Supreme Court of India",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Cyber & IT Law",
    difficulty: "Intermediate",
    decisionDate: "2015-03-24",
    citations: ["(2015) 5 SCC 1", "AIR 2015 SC 1523"],
    sourceLinks: [
      {
        label: "Indian Kanoon — Shreya Singhal v. Union of India (2015)",
        url: "https://indiankanoon.org/doc/110813550/",
      },
    ],
    parties: {
      petitionerOrProsecution: "Shreya Singhal & Co-Petitioners",
      respondentOrAccused: "Union of India",
      otherParties: ["Intervening Digital Rights Organizations"],
    },
    proceduralBackground:
      "Batch of Article 32 petitions challenging Section 66A, Section 69A, and Section 79(3)(b) of the Information Technology Act, 2000 following arrests over online social-media posts.",
    caseFacts:
      "Section 66A IT Act criminalized sending 'grossly offensive' or 'menacing' information via computer resources, leading to arrests over political commentary. Petitioners argued its vague phrasing failed Article 19(2) standards.",
    legalIssues: [
      "Whether Section 66A of the IT Act, 2000 is unconstitutionally vague and overbroad under Article 19(1)(a) & 19(2).",
      "Scope of intermediary safe-harbour liability under Section 79(3)(b) ('actual knowledge' requirement).",
    ],
    questions: [
      "Explain the distinction drawn by the Court between 'discussion', 'advocacy', and 'incitement'.",
      "How did the Court read down Section 79(3)(b) regarding intermediary takedown obligations?",
    ],
    suggestedResearchAreas: [
      "Information Technology Act, 2000 § 66A (struck down), § 69A, § 79",
      "IT (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021",
      "Chilling effect doctrine under Article 19(1)(a)",
    ],
    statutoryFocus: ["IT Act, 2000 §§ 66A, 69A, 79", "Constitution of India Article 19(1)(a), 19(2)"],
  },
  {
    id: "hist-anvar-pv-2014",
    caseName: "Anvar P.V. v. P.K. Basheer & Ors.",
    court: "Supreme Court of India (3-Judge Bench)",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Evidence Law (IEA / BSA)",
    difficulty: "Advanced",
    decisionDate: "2014-09-18",
    citations: ["(2014) 10 SCC 473", "AIR 2015 SC 180"],
    sourceLinks: [
      {
        label: "Indian Kanoon Search — Anvar P.V. v. P.K. Basheer (2014)",
        url: "https://indiankanoon.org/search/?formInput=Anvar+P.V.+v.+P.K.+Basheer+2014",
      },
    ],
    parties: {
      petitionerOrProsecution: "Anvar P.V. (Election Petitioner)",
      respondentOrAccused: "P.K. Basheer & Ors.",
      otherParties: ["Election Tribunal / High Court of Kerala"],
    },
    proceduralBackground:
      "Civil appeal from an election petition before the Kerala High Court concerning admissibility of CDs containing recorded speeches without a Section 65B Evidence Act certificate.",
    caseFacts:
      "The appellant relied on compact discs containing alleged speeches as secondary electronic evidence without producing the mandatory certificate required under Section 65B(4) of the Indian Evidence Act, 1872.",
    legalIssues: [
      "Whether secondary electronic records are admissible without complying with the special procedure of Section 65B(4) IEA.",
      "Interplay between general secondary evidence provisions (Sections 63/65) and special electronic evidence provisions (Sections 65A/65B).",
    ],
    questions: [
      "Why did the Supreme Court hold that generalia specialibus non derogant makes Section 65B mandatory for secondary electronic records?",
      "Compare Section 65B IEA with Section 63 of the Bharatiya Sakshya Adhiniyam (BSA), 2023.",
    ],
    suggestedResearchAreas: [
      "Arjun Panditrao Khotkar v. Kailash Kushanrao Gorantyal (2020)",
      "Bharatiya Sakshya Adhiniyam (BSA) 2023 Section 63 certificate format",
      "Primary vs. secondary electronic evidence distinction",
    ],
    statutoryFocus: ["Indian Evidence Act, 1872 §§ 65A, 65B", "BSA 2023 § 63"],
  },
  {
    id: "hist-vishaka-1997",
    caseName: "Vishaka & Ors. v. State of Rajasthan & Ors.",
    court: "Supreme Court of India (3-Judge Bench)",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Family & Personal Law",
    difficulty: "Beginner",
    decisionDate: "1997-08-13",
    citations: ["(1997) 6 SCC 241", "AIR 1997 SC 3011"],
    sourceLinks: [
      {
        label: "Indian Kanoon — Vishaka v. State of Rajasthan (1997)",
        url: "https://indiankanoon.org/doc/1031794/",
      },
    ],
    parties: {
      petitionerOrProsecution: "Vishaka & Women's Rights Organizations",
      respondentOrAccused: "State of Rajasthan & Union of India",
      otherParties: ["Employers & Workplace Institutions"],
    },
    proceduralBackground:
      "Public Interest Litigation (PIL) under Article 32 seeking enforcement of fundamental rights of working women under Articles 14, 19, and 21 following an assault on a social worker in Rajasthan.",
    caseFacts:
      "In the absence of domestic statutory rules specifically addressing workplace sexual harassment, petitioners sought judicial guidelines grounded in constitutional equality and India's obligations under CEDAW.",
    legalIssues: [
      "Whether workplace sexual harassment violates Articles 14, 15, 19(1)(g), and 21 of the Constitution.",
      "Whether international conventions like CEDAW may be read into fundamental rights to fill a legislative vacuum.",
    ],
    questions: [
      "How did the Vishaka Guidelines later become codified in the POSH Act, 2013?",
      "Explain the role of Internal Complaints Committees in safeguarding workplace dignity.",
    ],
    suggestedResearchAreas: [
      "Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013",
      "Article 51(c) & Article 253 on international conventions",
    ],
    statutoryFocus: ["Constitution Articles 14, 15, 19(1)(g), 21", "POSH Act, 2013"],
  },
  {
    id: "hist-mc-mehta-oleum-1987",
    caseName: "M.C. Mehta v. Union of India (Oleum Gas Leak Case)",
    court: "Supreme Court of India (5-Judge Constitution Bench)",
    jurisdiction: "Supreme Court of India",
    legalDomain: "Environmental Law",
    difficulty: "Intermediate",
    decisionDate: "1986-12-20",
    citations: ["(1987) 1 SCC 395", "AIR 1987 SC 1086"],
    sourceLinks: [
      {
        label: "Indian Kanoon Search — M.C. Mehta Oleum Gas Leak (1987)",
        url: "https://indiankanoon.org/search/?formInput=M.C.+Mehta+v.+Union+of+India+1987+SCC+395",
      },
    ],
    parties: {
      petitionerOrProsecution: "M.C. Mehta (Public Interest Petitioner)",
      respondentOrAccused: "Union of India & Shriram Foods and Fertilizer Industries",
      otherParties: ["Delhi Legal Aid & Advice Board"],
    },
    proceduralBackground:
      "Article 32 writ petition concerning closure/relocation and compensation liability after oleum gas leaked from Shriram Foods and Fertilizer Industries in Delhi.",
    caseFacts:
      "Hazardous oleum gas escaped from a caustic chlorine unit in a densely populated part of Delhi, affecting workers and nearby residents while the writ petition regarding the plant's safety was pending.",
    legalIssues: [
      "Whether enterprises engaged in hazardous industries can invoke exceptions under Rylands v. Fletcher (strict liability).",
      "Scope of compensation powers under Article 32 and formulation of 'Absolute Liability'.",
    ],
    questions: [
      "Contrast Strict Liability (Rylands v. Fletcher) with India's Absolute Liability rule.",
      "Why did the Court link compensation quantum to the enterprise's financial capacity?",
    ],
    suggestedResearchAreas: [
      "Environment (Protection) Act, 1986 & National Green Tribunal Act, 2010",
      "Polluter Pays and Precautionary Principles in Indian law",
    ],
    statutoryFocus: ["Constitution of India Article 21, Article 32", "Environment (Protection) Act, 1986"],
  },
  {
    id: "hist-mohori-bibee-1903",
    caseName: "Mohori Bibee v. Dharmodas Ghose",
    court: "Judicial Committee of the Privy Council",
    jurisdiction: "High Court (Maharashtra / Bombay)",
    legalDomain: "Contract & Commercial Law",
    difficulty: "Beginner",
    decisionDate: "1903-03-04",
    citations: ["ILR (1903) 30 Cal 539", "(1903) 30 IA 114"],
    sourceLinks: [
      {
        label: "Indian Kanoon Search — Mohori Bibee v. Dharmodas Ghose",
        url: "https://indiankanoon.org/search/?formInput=Mohori+Bibee+v.+Dharmodas+Ghose",
      },
    ],
    parties: {
      petitionerOrProsecution: "Mohori Bibee & Executors of Brahmo Dutt",
      respondentOrAccused: "Dharmodas Ghose (Minor Mortgagor)",
      otherParties: ["Kedar Nath Mitter (Agent)"],
    },
    proceduralBackground:
      "Appeal from the High Court affirming cancellation of a mortgage deed executed by a minor against a moneylender whose agent had notice of the borrower's minority.",
    caseFacts:
      "While still a minor, Dharmodas Ghose executed a mortgage deed in favor of a moneylender to secure a loan. After reaching majority (through his next friend), he sought a declaration that the mortgage was void for lack of contractual capacity.",
    legalIssues: [
      "Whether an agreement by a minor under Section 11 of the Indian Contract Act, 1872 is voidable or void ab initio.",
      "Whether Sections 64 and 65 of the Contract Act require restitution by a minor.",
    ],
    questions: [
      "Explain why Section 11 Contract Act renders a minor's agreement void ab initio.",
      "When may equitable restitution apply under Section 33 of the Specific Relief Act, 1963?",
    ],
    suggestedResearchAreas: [
      "Indian Contract Act, 1872 Sections 10, 11, 64, 65, 68",
      "Specific Relief Act, 1963 Section 33",
    ],
    statutoryFocus: ["Indian Contract Act, 1872 §§ 10, 11, 65"],
  },
];

export function findVerifiedHistoricalCase(params: {
  jurisdiction: Jurisdiction;
  legalDomain: LegalDomain;
  difficulty: DifficultyLevel;
  focusTopic?: string;
  excludeIds?: string[];
}): { match: VerifiedCaseRecord | null; note?: string } {
  const excluded = new Set(params.excludeIds || []);
  const pool = VERIFIED_INDIAN_CASES.filter((c) => !excluded.has(c.id));

  // 1. Exact domain + difficulty + jurisdiction
  let candidates = pool.filter(
    (c) =>
      c.legalDomain === params.legalDomain &&
      c.difficulty === params.difficulty &&
      c.jurisdiction === params.jurisdiction
  );

  // 2. Same legal domain + difficulty (any verified court level, clearly noted)
  let note: string | undefined;
  if (candidates.length === 0) {
    candidates = pool.filter(
      (c) => c.legalDomain === params.legalDomain && c.difficulty === params.difficulty
    );
    if (candidates.length > 0) {
      note = `Exact verified precedent shown from ${candidates[0].court} for ${params.legalDomain}.`;
    }
  }

  // 3. Same legal domain (any difficulty)
  if (candidates.length === 0) {
    candidates = pool.filter((c) => c.legalDomain === params.legalDomain);
    if (candidates.length > 0) {
      note = `Showing verified ${params.legalDomain} precedent from ${candidates[0].court} (${candidates[0].difficulty} tier).`;
    }
  }

  // If user excluded the only matching record on Regenerate, allow cycling back cleanly
  if (candidates.length === 0 && excluded.size > 0) {
    const fallbackPool = VERIFIED_INDIAN_CASES.filter((c) => c.legalDomain === params.legalDomain);
    if (fallbackPool.length > 0) {
      return {
        match: fallbackPool[0],
        note: "Cycled back to the verified precedent matching this legal domain.",
      };
    }
  }

  if (candidates.length === 0) {
    return { match: null };
  }

  if (params.focusTopic) {
    const q = params.focusTopic.toLowerCase();
    const topicMatch = candidates.find(
      (c) =>
        c.caseName.toLowerCase().includes(q) ||
        c.caseFacts.toLowerCase().includes(q) ||
        c.legalIssues.some((i) => i.toLowerCase().includes(q)) ||
        c.statutoryFocus.some((s) => s.toLowerCase().includes(q))
    );
    if (topicMatch) return { match: topicMatch, note };
  }

  return { match: candidates[0], note };
}

export function toValidatedHistoricalScenario(record: VerifiedCaseRecord): ValidatedScenario {
  return {
    id: record.id,
    scenarioType: "historical",
    isHypothetical: false,
    disclaimerLabel:
      "VERIFIED HISTORICAL JUDGMENT — PRESERVED FROM KNOWLEDGE DATABASE (CITATIONS & DATES UNALTERED)",
    jurisdiction: record.jurisdiction,
    legalDomain: record.legalDomain,
    difficulty: record.difficulty,
    title: record.caseName,
    caseName: record.caseName,
    court: record.court,
    decisionDate: record.decisionDate,
    citations: record.citations,
    sourceLinks: record.sourceLinks,
    parties: record.parties,
    proceduralBackground: record.proceduralBackground,
    caseFacts: record.caseFacts,
    legalIssues: record.legalIssues,
    questions: record.questions,
    suggestedResearchAreas: record.suggestedResearchAreas,
    statutoryFocus: record.statutoryFocus,
    sourceMode: "verified-database",
  };
}
