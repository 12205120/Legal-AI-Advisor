-- Nyaya AI: 004_scenario_generator.sql
-- Adds verified_legal_cases knowledge table and extends scenarios & student_answers

create table if not exists public.verified_legal_cases (
  id text primary key,
  case_name text not null,
  court text not null,
  jurisdiction text not null,
  legal_domain text not null,
  difficulty text not null check (difficulty in ('Beginner', 'Intermediate', 'Advanced')),
  decision_date text not null,
  citations jsonb not null,
  source_links jsonb not null,
  parties jsonb not null,
  procedural_background text not null,
  case_facts text not null,
  legal_issues jsonb not null,
  questions jsonb not null,
  suggested_research_areas jsonb not null,
  statutory_focus jsonb not null,
  is_verified boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.verified_legal_cases enable row level security;

drop policy if exists "verified_cases_public_read" on public.verified_legal_cases;
create policy "verified_cases_public_read"
  on public.verified_legal_cases for select
  to anon, authenticated
  using (is_verified = true);

drop policy if exists "verified_cases_admin_write" on public.verified_legal_cases;
create policy "verified_cases_admin_write"
  on public.verified_legal_cases for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Extend scenarios with structured trainer fields
alter table public.scenarios
  add column if not exists scenario_type text not null default 'hypothetical',
  add column if not exists jurisdiction text,
  add column if not exists difficulty text,
  add column if not exists procedural_background text,
  add column if not exists legal_issues jsonb not null default '[]'::jsonb,
  add column if not exists questions jsonb not null default '[]'::jsonb,
  add column if not exists suggested_research_areas jsonb not null default '[]'::jsonb,
  add column if not exists citations jsonb not null default '[]'::jsonb,
  add column if not exists source_links jsonb not null default '[]'::jsonb,
  add column if not exists is_hypothetical boolean not null default true;

-- Extend student_answers so students can submit written analysis for scenarios
alter table public.student_answers
  add column if not exists scenario_id uuid references public.scenarios(id) on delete set null,
  add column if not exists scenario_title text,
  add column if not exists written_response text;

create index if not exists idx_verified_cases_domain on public.verified_legal_cases(legal_domain, difficulty);

-- Seed verified historical Indian judgments (idempotent)
insert into public.verified_legal_cases (
  id,
  case_name,
  court,
  jurisdiction,
  legal_domain,
  difficulty,
  decision_date,
  citations,
  source_links,
  parties,
  procedural_background,
  case_facts,
  legal_issues,
  questions,
  suggested_research_areas,
  statutory_focus,
  is_verified
)
values
  (
    'hist-kesavananda-1973',
    'Kesavananda Bharati Sripadagalvaru v. State of Kerala',
    'Supreme Court of India (13-Judge Constitution Bench)',
    'Supreme Court of India',
    'Constitutional Law',
    'Advanced',
    '1973-04-24',
    '["AIR 1973 SC 1461", "(1973) 4 SCC 225"]'::jsonb,
    '[{"label":"Indian Kanoon Search — Kesavananda Bharati (1973)","url":"https://indiankanoon.org/search/?formInput=Kesavananda+Bharati+v.+State+of+Kerala+1973"},{"label":"Supreme Court of India — Official Portal","url":"https://www.sci.gov.in/"}]'::jsonb,
    '{"petitionerOrProsecution":"His Holiness Kesavananda Bharati Sripadagalvaru (Edneer Mutt)","respondentOrAccused":"State of Kerala & Union of India","otherParties":["Intervening State Governments & Constitutional Petitioners"]}'::jsonb,
    'Writ petition under Article 32 challenging Kerala land reform legislation and the 24th, 25th, and 29th Constitutional Amendments before a historic 13-Judge Bench.',
    'The head of a religious mutt in Kerala challenged state land reform laws restricting property management, alongside constitutional amendments enacted by Parliament that sought to immunize certain enactments from judicial review under Part III.',
    '["Whether Parliament''s amending power under Article 368 is unlimited or subject to implied limitations.","Whether constitutional amendments can abrogate the foundational ''basic structure'' of the Constitution.","Scope of judicial review over constitutional amendments affecting Fundamental Rights."]'::jsonb,
    '["Explain why the majority distinguished ordinary legislative power from constituent power under Article 368.","Identify at least four elements recognized as part of the Constitution''s Basic Structure.","How does the Basic Structure doctrine protect judicial independence today?"]'::jsonb,
    '["Article 368 amending procedure vs. Article 13(2)","Minerva Mills Ltd. v. Union of India (1980) on judicial review","Golaknath v. State of Punjab (1967) historical background"]'::jsonb,
    '["Constitution of India — Article 368","Article 13","Articles 14, 19, 25, 26, 31C"]'::jsonb,
    true
  ),
  (
    'hist-maneka-gandhi-1978',
    'Maneka Gandhi v. Union of India',
    'Supreme Court of India (7-Judge Constitution Bench)',
    'Supreme Court of India',
    'Constitutional Law',
    'Beginner',
    '1978-01-25',
    '["AIR 1978 SC 597", "(1978) 1 SCC 248"]'::jsonb,
    '[{"label":"Indian Kanoon Search — Maneka Gandhi (1978)","url":"https://indiankanoon.org/search/?formInput=Maneka+Gandhi+v.+Union+of+India+1978"},{"label":"Supreme Court of India — Official Portal","url":"https://www.sci.gov.in/"}]'::jsonb,
    '{"petitionerOrProsecution":"Maneka Gandhi","respondentOrAccused":"Union of India (Ministry of External Affairs)","otherParties":["Regional Passport Office, New Delhi"]}'::jsonb,
    'Article 32 writ petition challenging an executive order impounding the petitioner''s passport under Section 10(3)(c) of the Passports Act, 1967 without furnishing reasons or a prior hearing.',
    'The petitioner received a communication impounding her passport ''in the public interest'' and declining to provide reasons. She challenged the action as arbitrary, violative of natural justice, and infringing personal liberty under Article 21 alongside Articles 14 and 19.',
    '["Whether ''procedure established by law'' under Article 21 must be fair, just, and reasonable rather than merely enacted.","Whether Articles 14, 19, and 21 operate in isolation or as an interconnected ''Golden Triangle''.","Whether audi alteram partem (right to be heard) applies to passport impounding orders."]'::jsonb,
    '["Contrast the A.K. Gopalan (1950) view of Article 21 with the standard established in Maneka Gandhi.","How does the ''Golden Triangle'' test constrain executive discretion in criminal and administrative law?"]'::jsonb,
    '["Article 21 substantive due process in India","Principles of Natural Justice and post-decisional hearing","Passports Act, 1967 Section 10(3)(c)"]'::jsonb,
    '["Constitution of India — Articles 14, 19, 21","Passports Act, 1967 § 10(3)(c)"]'::jsonb,
    true
  ),
  (
    'hist-puttaswamy-2017',
    'Justice K.S. Puttaswamy (Retd.) v. Union of India',
    'Supreme Court of India (9-Judge Constitution Bench)',
    'Supreme Court of India',
    'Constitutional Law',
    'Intermediate',
    '2017-08-24',
    '["(2017) 10 SCC 1", "AIR 2017 SC 4161"]'::jsonb,
    '[{"label":"Indian Kanoon Search — K.S. Puttaswamy (2017)","url":"https://indiankanoon.org/search/?formInput=Justice+K.S.+Puttaswamy+v.+Union+of+India+2017"},{"label":"Supreme Court of India — Official Portal","url":"https://www.sci.gov.in/"}]'::jsonb,
    '{"petitionerOrProsecution":"Justice K.S. Puttaswamy (Retd.) & Co-Petitioners","respondentOrAccused":"Union of India & UIDAI","otherParties":["State Respondents & Intervenors"]}'::jsonb,
    'Reference to a 9-Judge Constitution Bench arising out of constitutional challenges to the Aadhaar biometric scheme to determine whether privacy is a fundamental right.',
    'Petitioners challenged mandatory collection and linking of biometric and demographic data under the Aadhaar project, prompting a 9-Judge Bench to reconsider earlier holdings in M.P. Sharma (1954) and Kharak Singh (1962).',
    '["Whether the right to privacy is a constitutionally protected fundamental right under Part III.","What proportionality standard governs state intrusions into informational and bodily privacy."]'::jsonb,
    '["State the four-pronged proportionality test articulated in Puttaswamy for valid restrictions on privacy.","Why did the 9-Judge Bench overrule M.P. Sharma and Kharak Singh to the extent they denied privacy as a fundamental right?"]'::jsonb,
    '["Proportionality test in Indian constitutional law","Digital Personal Data Protection Act, 2023 framework","Informational privacy and state surveillance safeguards"]'::jsonb,
    '["Constitution of India — Article 21","Part III Fundamental Rights"]'::jsonb,
    true
  ),
  (
    'hist-arnesh-kumar-2014',
    'Arnesh Kumar v. State of Bihar & Anr.',
    'Supreme Court of India',
    'Supreme Court of India',
    'Criminal Procedure (CrPC / BNSS)',
    'Beginner',
    '2014-07-02',
    '["(2014) 8 SCC 273", "AIR 2014 SC 2756"]'::jsonb,
    '[{"label":"Indian Kanoon — Arnesh Kumar v. State of Bihar (2014)","url":"https://indiankanoon.org/doc/787495/"}]'::jsonb,
    '{"petitionerOrProsecution":"Arnesh Kumar (Appellant / Accused)","respondentOrAccused":"State of Bihar & Sweta Kiran (Complainant)","otherParties":["State Police Authorities & Magistrates"]}'::jsonb,
    'Criminal appeal before the Supreme Court after the Patna High Court rejected the appellant''s anticipatory bail application in a matrimonial cruelty case under Section 498A IPC and Section 4 of the Dowry Prohibition Act.',
    'Following marital discord and allegations of dowry demand, the appellant faced imminent arrest under Section 498A IPC (punishable with imprisonment up to 3 years). The Court examined widespread mechanical arrests by police and routine remand authorizations by Magistrates.',
    '["When police may arrest without warrant for offences punishable with imprisonment up to 7 years under Section 41 CrPC (now BNSS Section 35).","Mandatory duties of investigating officers and Magistrates before authorizing detention."]'::jsonb,
    '["List the mandatory Section 41(1)(b) CrPC / Section 35 BNSS checklist requirements before arresting an accused for offences up to 7 years.","What consequences did the Supreme Court prescribe for police officers and Magistrates who fail to record reasons?"]'::jsonb,
    '["BNSS 2023 Section 35 (replacing CrPC Section 41 & 41A)","BNS 2023 Section 85 (replacing IPC Section 498A)","Satender Kumar Antil v. CBI (2022) on bail and arrest compliance"]'::jsonb,
    '["CrPC § 41, § 41A (now BNSS § 35)","IPC § 498A (now BNS § 85)"]'::jsonb,
    true
  ),
  (
    'hist-navtej-johar-2018',
    'Navtej Singh Johar v. Union of India',
    'Supreme Court of India (5-Judge Constitution Bench)',
    'Supreme Court of India',
    'Criminal Law (IPC / BNS)',
    'Intermediate',
    '2018-09-06',
    '["(2018) 10 SCC 1", "AIR 2018 SC 4321"]'::jsonb,
    '[{"label":"Indian Kanoon — Navtej Singh Johar v. Union of India (2018)","url":"https://indiankanoon.org/doc/168671544/"}]'::jsonb,
    '{"petitionerOrProsecution":"Navtej Singh Johar & Co-Petitioners","respondentOrAccused":"Union of India (Ministry of Law & Justice)","otherParties":["Voices Against 377 & Intervenors"]}'::jsonb,
    'Writ petition under Article 32 challenging the constitutionality of Section 377 IPC insofar as it criminalized consensual sexual acts between adults in private, revisiting Suresh Kumar Koushal (2013).',
    'Petitioners from the LGBTQ+ community contended that Section 377 IPC violated dignity, equality, privacy, and non-discrimination under Articles 14, 15, 19, and 21, and had a chilling effect on fundamental freedoms.',
    '["Whether Section 377 IPC is unconstitutional under Articles 14, 15, 19(1)(a), and 21 when applied to consensual adult conduct in private.","Role of ''constitutional morality'' versus ''social morality'' in criminal law."]'::jsonb,
    '["Explain how the Court distinguished constitutional morality from majoritarian social morality.","Note how Bharatiya Nyaya Sanhita (BNS) 2023 omitted the colonial Section 377 IPC wording."]'::jsonb,
    '["Transformative constitutionalism in Indian criminal law","Manifest arbitrariness doctrine under Article 14","Transition from IPC 1860 to BNS 2023"]'::jsonb,
    '["Constitution Articles 14, 15, 19, 21","IPC § 377 (omitted in BNS 2023)"]'::jsonb,
    true
  ),
  (
    'hist-shreya-singhal-2015',
    'Shreya Singhal v. Union of India',
    'Supreme Court of India',
    'Supreme Court of India',
    'Cyber & IT Law',
    'Intermediate',
    '2015-03-24',
    '["(2015) 5 SCC 1", "AIR 2015 SC 1523"]'::jsonb,
    '[{"label":"Indian Kanoon — Shreya Singhal v. Union of India (2015)","url":"https://indiankanoon.org/doc/110813550/"}]'::jsonb,
    '{"petitionerOrProsecution":"Shreya Singhal & Co-Petitioners","respondentOrAccused":"Union of India","otherParties":["Intervening Digital Rights Organizations"]}'::jsonb,
    'Batch of Article 32 petitions challenging Section 66A, Section 69A, and Section 79(3)(b) of the Information Technology Act, 2000 following arrests over online social-media posts.',
    'Section 66A IT Act criminalized sending ''grossly offensive'' or ''menacing'' information via computer resources, leading to arrests over political commentary. Petitioners argued its vague phrasing failed Article 19(2) standards.',
    '["Whether Section 66A of the IT Act, 2000 is unconstitutionally vague and overbroad under Article 19(1)(a) & 19(2).","Scope of intermediary safe-harbour liability under Section 79(3)(b) (''actual knowledge'' requirement)."]'::jsonb,
    '["Explain the distinction drawn by the Court between ''discussion'', ''advocacy'', and ''incitement''.","How did the Court read down Section 79(3)(b) regarding intermediary takedown obligations?"]'::jsonb,
    '["Information Technology Act, 2000 § 66A (struck down), § 69A, § 79","IT (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021","Chilling effect doctrine under Article 19(1)(a)"]'::jsonb,
    '["IT Act, 2000 §§ 66A, 69A, 79","Constitution of India Article 19(1)(a), 19(2)"]'::jsonb,
    true
  ),
  (
    'hist-anvar-pv-2014',
    'Anvar P.V. v. P.K. Basheer & Ors.',
    'Supreme Court of India (3-Judge Bench)',
    'Supreme Court of India',
    'Evidence Law (IEA / BSA)',
    'Advanced',
    '2014-09-18',
    '["(2014) 10 SCC 473", "AIR 2015 SC 180"]'::jsonb,
    '[{"label":"Indian Kanoon Search — Anvar P.V. v. P.K. Basheer (2014)","url":"https://indiankanoon.org/search/?formInput=Anvar+P.V.+v.+P.K.+Basheer+2014"}]'::jsonb,
    '{"petitionerOrProsecution":"Anvar P.V. (Election Petitioner)","respondentOrAccused":"P.K. Basheer & Ors.","otherParties":["Election Tribunal / High Court of Kerala"]}'::jsonb,
    'Civil appeal from an election petition before the Kerala High Court concerning admissibility of CDs containing recorded speeches without a Section 65B Evidence Act certificate.',
    'The appellant relied on compact discs containing alleged speeches as secondary electronic evidence without producing the mandatory certificate required under Section 65B(4) of the Indian Evidence Act, 1872.',
    '["Whether secondary electronic records are admissible without complying with the special procedure of Section 65B(4) IEA.","Interplay between general secondary evidence provisions (Sections 63/65) and special electronic evidence provisions (Sections 65A/65B)."]'::jsonb,
    '["Why did the Supreme Court hold that generalia specialibus non derogant makes Section 65B mandatory for secondary electronic records?","Compare Section 65B IEA with Section 63 of the Bharatiya Sakshya Adhiniyam (BSA), 2023."]'::jsonb,
    '["Arjun Panditrao Khotkar v. Kailash Kushanrao Gorantyal (2020)","Bharatiya Sakshya Adhiniyam (BSA) 2023 Section 63 certificate format","Primary vs. secondary electronic evidence distinction"]'::jsonb,
    '["Indian Evidence Act, 1872 §§ 65A, 65B","BSA 2023 § 63"]'::jsonb,
    true
  ),
  (
    'hist-vishaka-1997',
    'Vishaka & Ors. v. State of Rajasthan & Ors.',
    'Supreme Court of India (3-Judge Bench)',
    'Supreme Court of India',
    'Family & Personal Law',
    'Beginner',
    '1997-08-13',
    '["(1997) 6 SCC 241", "AIR 1997 SC 3011"]'::jsonb,
    '[{"label":"Indian Kanoon — Vishaka v. State of Rajasthan (1997)","url":"https://indiankanoon.org/doc/1031794/"}]'::jsonb,
    '{"petitionerOrProsecution":"Vishaka & Women''s Rights Organizations","respondentOrAccused":"State of Rajasthan & Union of India","otherParties":["Employers & Workplace Institutions"]}'::jsonb,
    'Public Interest Litigation (PIL) under Article 32 seeking enforcement of fundamental rights of working women under Articles 14, 19, and 21 following an assault on a social worker in Rajasthan.',
    'In the absence of domestic statutory rules specifically addressing workplace sexual harassment, petitioners sought judicial guidelines grounded in constitutional equality and India''s obligations under CEDAW.',
    '["Whether workplace sexual harassment violates Articles 14, 15, 19(1)(g), and 21 of the Constitution.","Whether international conventions like CEDAW may be read into fundamental rights to fill a legislative vacuum."]'::jsonb,
    '["How did the Vishaka Guidelines later become codified in the POSH Act, 2013?","Explain the role of Internal Complaints Committees in safeguarding workplace dignity."]'::jsonb,
    '["Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013","Article 51(c) & Article 253 on international conventions"]'::jsonb,
    '["Constitution Articles 14, 15, 19(1)(g), 21","POSH Act, 2013"]'::jsonb,
    true
  ),
  (
    'hist-mc-mehta-oleum-1987',
    'M.C. Mehta v. Union of India (Oleum Gas Leak Case)',
    'Supreme Court of India (5-Judge Constitution Bench)',
    'Supreme Court of India',
    'Environmental Law',
    'Intermediate',
    '1986-12-20',
    '["(1987) 1 SCC 395", "AIR 1987 SC 1086"]'::jsonb,
    '[{"label":"Indian Kanoon Search — M.C. Mehta Oleum Gas Leak (1987)","url":"https://indiankanoon.org/search/?formInput=M.C.+Mehta+v.+Union+of+India+1987+SCC+395"}]'::jsonb,
    '{"petitionerOrProsecution":"M.C. Mehta (Public Interest Petitioner)","respondentOrAccused":"Union of India & Shriram Foods and Fertilizer Industries","otherParties":["Delhi Legal Aid & Advice Board"]}'::jsonb,
    'Article 32 writ petition concerning closure/relocation and compensation liability after oleum gas leaked from Shriram Foods and Fertilizer Industries in Delhi.',
    'Hazardous oleum gas escaped from a caustic chlorine unit in a densely populated part of Delhi, affecting workers and nearby residents while the writ petition regarding the plant''s safety was pending.',
    '["Whether enterprises engaged in hazardous industries can invoke exceptions under Rylands v. Fletcher (strict liability).","Scope of compensation powers under Article 32 and formulation of ''Absolute Liability''."]'::jsonb,
    '["Contrast Strict Liability (Rylands v. Fletcher) with India''s Absolute Liability rule.","Why did the Court link compensation quantum to the enterprise''s financial capacity?"]'::jsonb,
    '["Environment (Protection) Act, 1986 & National Green Tribunal Act, 2010","Polluter Pays and Precautionary Principles in Indian law"]'::jsonb,
    '["Constitution of India Article 21, Article 32","Environment (Protection) Act, 1986"]'::jsonb,
    true
  ),
  (
    'hist-mohori-bibee-1903',
    'Mohori Bibee v. Dharmodas Ghose',
    'Judicial Committee of the Privy Council',
    'High Court (Maharashtra / Bombay)',
    'Contract & Commercial Law',
    'Beginner',
    '1903-03-04',
    '["ILR (1903) 30 Cal 539", "(1903) 30 IA 114"]'::jsonb,
    '[{"label":"Indian Kanoon Search — Mohori Bibee v. Dharmodas Ghose","url":"https://indiankanoon.org/search/?formInput=Mohori+Bibee+v.+Dharmodas+Ghose"}]'::jsonb,
    '{"petitionerOrProsecution":"Mohori Bibee & Executors of Brahmo Dutt","respondentOrAccused":"Dharmodas Ghose (Minor Mortgagor)","otherParties":["Kedar Nath Mitter (Agent)"]}'::jsonb,
    'Appeal from the High Court affirming cancellation of a mortgage deed executed by a minor against a moneylender whose agent had notice of the borrower''s minority.',
    'While still a minor, Dharmodas Ghose executed a mortgage deed in favor of a moneylender to secure a loan. After reaching majority (through his next friend), he sought a declaration that the mortgage was void for lack of contractual capacity.',
    '["Whether an agreement by a minor under Section 11 of the Indian Contract Act, 1872 is voidable or void ab initio.","Whether Sections 64 and 65 of the Contract Act require restitution by a minor."]'::jsonb,
    '["Explain why Section 11 Contract Act renders a minor''s agreement void ab initio.","When may equitable restitution apply under Section 33 of the Specific Relief Act, 1963?"]'::jsonb,
    '["Indian Contract Act, 1872 Sections 10, 11, 64, 65, 68","Specific Relief Act, 1963 Section 33"]'::jsonb,
    '["Indian Contract Act, 1872 §§ 10, 11, 65"]'::jsonb,
    true
  )
on conflict (id) do nothing;
