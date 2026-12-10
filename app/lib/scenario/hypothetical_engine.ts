import {
  type DifficultyLevel,
  type LegalDomain,
  type ScenarioRequestInput,
  type ValidatedScenario,
  validateScenarioResponse,
} from "./schema";

const DOMAIN_TEMPLATES: Record<
  LegalDomain,
  {
    statutoryFocus: string[];
    petitionerRole: string;
    respondentRole: string;
    fictionalPairs: [string, string][];
    issueSets: Record<DifficultyLevel, string[]>;
    researchAreas: string[];
  }
> = {
  "Constitutional Law": {
    statutoryFocus: ["Constitution of India — Articles 14, 19, 21, 226 / 32"],
    petitionerRole: "Fictional Citizen Petitioner (Aarav Mehta)",
    respondentRole: "Municipal Authority / State Department (Fictional Respondent)",
    fictionalPairs: [
      ["Meera Deshpande (Fictional Journalist)", "State Licensing Board (Fictional Authority)"],
      ["Aarav Kulkarni (Fictional Researcher)", "Regional Regulatory Authority (Fictional)"],
      ["Kavita Joshi (Fictional Petitioner)", "Municipal Commissioner (Fictional)"],
    ],
    issueSets: {
      Beginner: [
        "Whether an administrative restriction issued without notice violates audi alteram partem and Article 14.",
        "Whether the impugned order satisfies the fairness standard under Article 21.",
      ],
      Intermediate: [
        "Whether the executive notification meets the proportionality test for restricting Article 19(1)(a)/(g) freedoms.",
        "Whether alternative statutory remedies bar maintainability of a writ petition under Article 226.",
      ],
      Advanced: [
        "Whether delegated rulemaking exceeds parent statutory authority (ultra vires) and fails manifest arbitrariness review.",
        "Whether informational privacy safeguards require narrow tailoring when automated surveillance powers are invoked.",
      ],
    },
    researchAreas: [
      "Article 14 manifest arbitrariness and reasonable classification",
      "Proportionality test under Part III Fundamental Rights",
      "Maintainability of writ petitions under Articles 32 and 226",
    ],
  },
  "Criminal Law (IPC / BNS)": {
    statutoryFocus: ["Bharatiya Nyaya Sanhita (BNS), 2023 §§ 101, 103, 303, 318"],
    petitionerRole: "State (Fictional Prosecution)",
    respondentRole: "Vikramaditya Rao (Fictional Accused)",
    fictionalPairs: [
      ["State (Fictional Prosecution)", "Vikramaditya Rao (Fictional Accused)"],
      ["State (Fictional Prosecution)", "Rohan Sawant (Fictional Accused)"],
      ["State (Fictional Prosecution)", "Nikhil Verma (Fictional Accused)"],
    ],
    issueSets: {
      Beginner: [
        "Whether the prosecution's fictional facts establish dishonest intention (mens rea) at the time of taking property.",
        "What statutory offence applies under the Bharatiya Nyaya Sanhita (BNS), 2023.",
      ],
      Intermediate: [
        "Whether sudden provocation or lack of premeditation alters criminal liability under BNS homicide provisions.",
        "Whether common intention (BNS Section 3(5)) is established from circumstantial presence alone.",
      ],
      Advanced: [
        "How criminal breach of trust (BNS § 316) is distinguished from cheating (BNS § 318) in commercial agency relationships.",
        "Whether circumstantial evidence forms a complete chain excluding every hypothesis of innocence.",
      ],
    },
    researchAreas: [
      "BNS 2023 mens rea and statutory exceptions",
      "Distinction between IPC 1860 and BNS 2023 offence definitions",
      "Standard of proof beyond reasonable doubt in circumstantial cases",
    ],
  },
  "Criminal Procedure (CrPC / BNSS)": {
    statutoryFocus: ["Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023 §§ 35, 173, 479, 480, 482"],
    petitionerRole: "Siddharth Bansal (Fictional Applicant)",
    respondentRole: "State Police / Public Prosecutor (Fictional Respondent)",
    fictionalPairs: [
      ["Siddharth Bansal (Fictional Bail Applicant)", "State (Fictional Respondent)"],
      ["Priya Nair (Fictional Applicant)", "State Investigating Agency (Fictional)"],
      ["Devendra Patil (Fictional Accused)", "State (Fictional Respondent)"],
    ],
    issueSets: {
      Beginner: [
        "Whether police compliance with notice-of-appearance requirements under BNSS Section 35 is mandatory prior to arrest.",
        "Whether the applicant satisfies regular bail criteria under BNSS Section 480.",
      ],
      Intermediate: [
        "Whether an undertrial first-time offender qualifies for bond release under BNSS Section 479 thresholds.",
        "Whether anticipatory bail under BNSS Section 482 can be conditioned on electronic cooperation.",
      ],
      Advanced: [
        "Whether non-compliance with BNSS Section 105 audiovisual recording of search and seizure vitiates recovery.",
        "Whether default bail rights accrue when an incomplete chargesheet is filed within statutory timelines.",
      ],
    },
    researchAreas: [
      "BNSS 2023 Section 35 arrest safeguards (replacing CrPC § 41/41A)",
      "Undertrial detention limits under BNSS Section 479",
      "Audiovisual search & seizure mandates under BNSS 2023",
    ],
  },
  "Evidence Law (IEA / BSA)": {
    statutoryFocus: ["Bharatiya Sakshya Adhiniyam (BSA), 2023 §§ 23, 57, 61, 63"],
    petitionerRole: "State / Plaintiff (Fictional Proponent)",
    respondentRole: "Karan Malhotra (Fictional Objecting Party)",
    fictionalPairs: [
      ["State (Fictional Prosecution)", "Karan Malhotra (Fictional Accused)"],
      ["Apex Logistics Pvt. Ltd. (Fictional Plaintiff)", "Horizon Freight (Fictional Defendant)"],
      ["Anjali Sharma (Fictional Complainant)", "Suresh Iyer (Fictional Respondent)"],
    ],
    issueSets: {
      Beginner: [
        "Whether a printout of chat messages is admissible without a certificate under BSA Section 63.",
        "What distinguishes primary electronic evidence from secondary electronic evidence under BSA 2023.",
      ],
      Intermediate: [
        "Whether a hash-value certificate signed by an analyst satisfies BSA Section 63(4) when the original server is abroad.",
        "Whether a statement made while in police custody leading to physical recovery is admissible under BSA Section 23.",
      ],
      Advanced: [
        "How courts evaluate chain-of-custody gaps and metadata tampering objections in digital forensic evidence.",
        "Whether expert forensic opinion under BSA Section 39 outweighs inconsistent eyewitness testimony.",
      ],
    },
    researchAreas: [
      "Bharatiya Sakshya Adhiniyam (BSA) 2023 Section 63 electronic certification",
      "Admissibility of custodial discovery statements under BSA Section 23",
      "Digital chain of custody and hash verification",
    ],
  },
  "Contract & Commercial Law": {
    statutoryFocus: ["Indian Contract Act, 1872 §§ 10, 27, 56, 73, 74", "Specific Relief Act, 1963"],
    petitionerRole: "Vanguard MedTech Pvt. Ltd. (Fictional Claimant)",
    respondentRole: "Kaveri Precision Systems (Fictional Respondent)",
    fictionalPairs: [
      ["Vanguard MedTech Pvt. Ltd. (Fictional Claimant)", "Kaveri Precision Systems (Fictional Respondent)"],
      ["Narmada Agro Exports (Fictional Plaintiff)", "Deccan Cold Chain Ltd. (Fictional Defendant)"],
      ["Veridian Software LLP (Fictional Petitioner)", "Apex Retail Group (Fictional Respondent)"],
    ],
    issueSets: {
      Beginner: [
        "Whether a unilateral price revision after acceptance constitutes a breach of a concluded contract under Section 10.",
        "Whether damages claimed are direct or remote under Section 73 of the Indian Contract Act.",
      ],
      Intermediate: [
        "Whether supply-chain cost escalation triggers frustration of contract under Section 56 or merely commercial hardship.",
        "Whether a liquidated damages clause under Section 74 requires proof of actual loss.",
      ],
      Advanced: [
        "Whether a post-termination non-compete restriction in a commercial supply agreement is void under Section 27.",
        "Whether interim relief under Section 9 of the Arbitration and Conciliation Act, 1996 is warranted alongside specific performance.",
      ],
    },
    researchAreas: [
      "Doctrine of frustration vs. commercial hardship under Section 56 Contract Act",
      "Reasonable compensation and penalty clauses under Section 74",
      "Restraint of trade exceptions under Section 27",
    ],
  },
  "Cyber & IT Law": {
    statutoryFocus: ["Information Technology Act, 2000 §§ 43, 66, 66C, 66D, 79", "DPDP Act, 2023"],
    petitionerRole: "FinBridge Payments Ltd. (Fictional Complainant)",
    respondentRole: "Unknown Credential Actors & Intermediary Platform (Fictional)",
    fictionalPairs: [
      ["FinBridge Payments Ltd. (Fictional Complainant)", "CloudRelay Platform & John Doe (Fictional)"],
      ["Ritu Sen (Fictional Petitioner)", "SocialStream Intermediary (Fictional Respondent)"],
      ["State Cyber Cell (Fictional Prosecution)", "Harshvardhan Roy (Fictional Accused)"],
    ],
    issueSets: {
      Beginner: [
        "Whether unauthorized access to an employee portal triggers civil compensation under Section 43 and criminal liability under Section 66 IT Act.",
        "What obligations an online intermediary holds upon receiving a statutory takedown notice.",
      ],
      Intermediate: [
        "Whether an intermediary loses Section 79 safe-harbour protection due to automated algorithmic promotion of unlawful content.",
        "Whether identity theft via SIM-swapping falls under Section 66C IT Act and BNS cheating provisions.",
      ],
      Advanced: [
        "Whether cross-border cloud data preservation requests conflict with territorial jurisdiction under Section 75 IT Act.",
        "How data fiduciary consent obligations interact with forensic breach disclosure timelines.",
      ],
    },
    researchAreas: [
      "Intermediary safe harbour under Section 79 IT Act & 2021 Rules",
      "Extraterritorial cyber jurisdiction under Section 75 IT Act",
      "Concurrent prosecution under IT Act §§ 66C/66D and BNS § 318",
    ],
  },
  "Family & Personal Law": {
    statutoryFocus: ["Hindu Marriage Act, 1955 §§ 13, 24, 26", "BNSS § 144 (Maintenance)"],
    petitionerRole: "Nandini Rao (Fictional Petitioner)",
    respondentRole: "Pranav Rao (Fictional Respondent)",
    fictionalPairs: [
      ["Nandini Rao (Fictional Petitioner)", "Pranav Rao (Fictional Respondent)"],
      ["Sana Qureshi (Fictional Applicant)", "Imran Qureshi (Fictional Respondent)"],
      ["Kavya Menon (Fictional Appellant)", "Arjun Menon (Fictional Respondent)"],
    ],
    issueSets: {
      Beginner: [
        "What factors a Family Court considers when determining interim maintenance under Section 24 HMA or BNSS Section 144.",
        "How the 'welfare of the child' principle guides interim custody orders.",
      ],
      Intermediate: [
        "Whether prolonged refusal of cohabitation combined with unsubstantiated allegations constitutes mental cruelty.",
        "Whether a spouse's earning capacity defeats a claim for maintenance without proof of actual income.",
      ],
      Advanced: [
        "Whether mandatory six-month cooling-off under Section 13B(2) HMA may be waived when reconciliation has failed.",
        "How foreign matrimonial decrees are evaluated under Section 13 CPC in Indian custody proceedings.",
      ],
    },
    researchAreas: [
      "Standardized income disclosure affidavits in maintenance proceedings",
      "Paramount welfare of the minor child in custody disputes",
      "Waiver of cooling-off period in mutual-consent divorce",
    ],
  },
  "Environmental Law": {
    statutoryFocus: ["Environment (Protection) Act, 1986", "Water Act, 1974", "NGT Act, 2010"],
    petitionerRole: "River Basin Residents Association (Fictional Applicant)",
    respondentRole: "Western DyeWorks Ltd. & State Pollution Board (Fictional)",
    fictionalPairs: [
      ["River Basin Residents Association (Fictional Applicant)", "Western DyeWorks Ltd. (Fictional Respondent)"],
      ["Green Valley Citizens Forum (Fictional Petitioner)", "Regional Quarry Syndicate (Fictional)"],
      ["Coastal Fisherfolk Collective (Fictional Applicant)", "Port Expansion Authority (Fictional)"],
    ],
    issueSets: {
      Beginner: [
        "How the Precautionary Principle and Polluter Pays Principle apply to untreated industrial effluent discharge.",
        "Whether an affected residents' association has standing before the National Green Tribunal / High Court.",
      ],
      Intermediate: [
        "Whether post-facto Environmental Clearance cures procedural failure to hold a public hearing under the EIA Notification.",
        "How Absolute Liability governs compensation when hazardous chemicals contaminate groundwater.",
      ],
      Advanced: [
        "Whether statutory limitation under Section 14(3) NGT Act bars claims alleging a continuing environmental wrong.",
        "Balancing sustainable development against ecological restoration orders under Article 21.",
      ],
    },
    researchAreas: [
      "Absolute Liability vs. Polluter Pays enforcement in India",
      "Public Consultation requirements under EIA Notifications",
      "Continuing cause of action under Section 14 NGT Act, 2010",
    ],
  },
};

function extractJsonObject(raw: string): Record<string, unknown> {
  let cleaned = raw.trim();
  if (cleaned.includes("```json")) {
    cleaned = cleaned.split("```json", 1)[1].split("```", 1)[0];
  } else if (cleaned.includes("```")) {
    cleaned = cleaned.split("```", 1)[1].split("```", 1)[0];
  }
  cleaned = cleaned.trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error("Could not parse structured JSON from AI provider.");
  }
}

async function callServerSideLLM(prompt: string): Promise<string | null> {
  // 1. Server-only Groq (Llama 3)
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    try {
      const model = process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "You are an Indian legal education author. Return ONLY valid JSON matching the requested schema. Never invent real case citations or URLs for hypothetical exercises.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.6,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (res.ok) {
        const json = await res.json();
        const content = json?.choices?.[0]?.message?.content;
        if (typeof content === "string" && content.trim()) return content;
      }
    } catch {
      // Fall through to next configured provider
    }
  }

  // 2. Server-only OpenAI-compatible API
  const llmKey = process.env.LLM_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (llmKey) {
    try {
      const url = process.env.LLM_API_URL?.trim() || "https://api.openai.com/v1/chat/completions";
      const model = process.env.LLM_MODEL?.trim() || "gpt-4o-mini";
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${llmKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "You are an Indian legal education author. Return ONLY valid JSON. Never fabricate real court citations.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.6,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (res.ok) {
        const json = await res.json();
        const content = json?.choices?.[0]?.message?.content;
        if (typeof content === "string" && content.trim()) return content;
      }
    } catch {
      // Fall through
    }
  }

  // 3. Server-only Gemini API
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
          signal: AbortSignal.timeout(25000),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const content = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof content === "string" && content.trim()) return content;
      }
    } catch {
      // Fall through
    }
  }

  return null;
}

export function buildDeterministicHypotheticalScenario(
  input: ScenarioRequestInput
): ValidatedScenario {
  const tmpl = DOMAIN_TEMPLATES[input.legalDomain];
  const pairIndex =
    (input.excludeIds?.length || 0) % tmpl.fictionalPairs.length;
  const [petitioner, respondent] = tmpl.fictionalPairs[pairIndex];
  const focusSuffix = input.focusTopic ? ` (Focus: ${input.focusTopic})` : "";

  const difficultyContext: Record<DifficultyLevel, string> = {
    Beginner:
      "The matter focuses on foundational statutory elements, threshold maintainability, and clear factual sequencing suitable for early legal study.",
    Intermediate:
      "The record presents competing statutory interpretations, evidentiary objections, and procedural compliance disputes.",
    Advanced:
      "The dispute raises multi-statute intersections, constitutional proportionality questions, and complex appellate standards.",
  };

  const id = `hyp-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
  const candidate: ValidatedScenario = {
    id,
    scenarioType: "hypothetical",
    isHypothetical: true,
    disclaimerLabel:
      "HYPOTHETICAL SCENARIO — FICTIONAL PARTIES, FACTS & PROCEDURAL RECORD FOR LEGAL TRAINING (NOT A REAL JUDGMENT)",
    jurisdiction: input.jurisdiction,
    legalDomain: input.legalDomain,
    difficulty: input.difficulty,
    title: `[Hypothetical] ${petitioner.split("(")[0].trim()} v. ${respondent.split("(")[0].trim()}${focusSuffix}`,
    caseName: `Fictional Matter: ${petitioner} v. ${respondent}`,
    court: `${input.jurisdiction} (Hypothetical Simulation Forum)`,
    decisionDate: "N/A — Hypothetical Training Exercise",
    citations: [],
    sourceLinks: [],
    parties: {
      petitionerOrProsecution: petitioner,
      respondentOrAccused: respondent,
      otherParties: ["Fictional Witness / Regulatory Record"],
    },
    proceduralBackground: `Hypothetical proceeding instituted before the ${input.jurisdiction} concerning ${input.legalDomain}${focusSuffix}. ${difficultyContext[input.difficulty]}`,
    caseFacts: `In this fictional training scenario set in India, ${petitioner} initiated proceedings against ${respondent} arising out of a disputed sequence of written notices, digital logs, and statutory compliance records${
      input.focusTopic ? ` centered on ${input.focusTopic}` : ""
    }. Preliminary documents placed on record reveal disagreement over statutory notice compliance, evidentiary certification, and proportionality of relief sought before the ${input.jurisdiction}.`,
    legalIssues: tmpl.issueSets[input.difficulty],
    questions: [
      `Identify the controlling statutory provisions under ${input.legalDomain} and explain how each element applies to these hypothetical facts.`,
      `Advise ${petitioner.split("(")[0].trim()} on the strongest procedural and substantive argument before the ${input.jurisdiction}, anticipating the primary objection from ${respondent.split("(")[0].trim()}.`,
      ...(input.difficulty === "Advanced"
        ? [
            "Evaluate any constitutional or evidentiary admissibility hurdles (such as BSA Section 63 or Article 21 fairness) that could alter the outcome.",
          ]
        : []),
    ],
    suggestedResearchAreas: tmpl.researchAreas,
    statutoryFocus: tmpl.statutoryFocus,
    sourceMode: "deterministic-hypothetical",
  };

  return candidate;
}

export async function generateServerHypotheticalScenario(
  input: ScenarioRequestInput
): Promise<ValidatedScenario> {
  const prompt = `Create ONE original, realistic FICTIONAL Indian legal training scenario.
PARAMETERS:
- Jurisdiction / Forum: ${input.jurisdiction}
- Legal Domain: ${input.legalDomain}
- Difficulty Level: ${input.difficulty}
- Focus Topic: ${input.focusTopic || "General Indian statutory & procedural practice"}

STRICT RULES:
1. All names, organizations, dates, and facts MUST be clearly fictional/hypothetical.
2. NEVER invent or fabricate real court citations, case numbers, reporter citations (AIR/SCC), or URLs. Leave citations and sourceLinks empty.
3. Align statutes with Indian law (BNS/BNSS/BSA 2023, Constitution of India, Contract Act, IT Act, etc.).
4. Return ONLY valid JSON matching these exact keys:
{
  "title": "[Hypothetical] Short Descriptive Title",
  "caseName": "Fictional Petitioner v. Fictional Respondent",
  "parties": {
    "petitionerOrProsecution": "Fictional party name and role",
    "respondentOrAccused": "Fictional party name and role",
    "otherParties": ["Fictional witness or authority"]
  },
  "proceduralBackground": "2-3 sentences on how this fictional matter reached ${input.jurisdiction}.",
  "caseFacts": "5-7 sentences of realistic fictional facts specific to ${input.legalDomain} and ${input.difficulty} complexity.",
  "legalIssues": ["Issue 1", "Issue 2", "Issue 3"],
  "questions": ["Discussion question 1", "Discussion question 2", "Discussion question 3"],
  "suggestedResearchAreas": ["Research area 1", "Research area 2", "Research area 3"],
  "statutoryFocus": ["Relevant Indian Act & Section 1", "Relevant Indian Act & Section 2"]
}`;

  const raw = await callServerSideLLM(prompt);
  if (raw) {
    try {
      const parsed = extractJsonObject(raw);
      const id = `hyp-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
      const candidate: Record<string, unknown> = {
        ...parsed,
        id,
        scenarioType: "hypothetical",
        isHypothetical: true,
        disclaimerLabel:
          "HYPOTHETICAL SCENARIO — FICTIONAL PARTIES, FACTS & PROCEDURAL RECORD FOR LEGAL TRAINING (NOT A REAL JUDGMENT)",
        jurisdiction: input.jurisdiction,
        legalDomain: input.legalDomain,
        difficulty: input.difficulty,
        court: `${input.jurisdiction} (Hypothetical Simulation Forum)`,
        decisionDate: "N/A — Hypothetical Training Exercise",
        citations: [],
        sourceLinks: [],
        sourceMode: "ai-server",
      };

      const validated = validateScenarioResponse(candidate);
      if (validated.ok) {
        return validated.data;
      }
    } catch {
      // Fall back to deterministic validated hypothetical builder
    }
  }

  return buildDeterministicHypotheticalScenario(input);
}
