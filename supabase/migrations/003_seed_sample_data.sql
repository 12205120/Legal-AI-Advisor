-- Nyaya AI: 003_seed_sample_data.sql
-- Clearly labelled sample universities, scenarios, and assessments for initial testing/demo reference.

insert into public.universities (name, short_code, city, state, domain)
values
  ('National Law School of India University (NLSIU)', 'NLSIU', 'Bengaluru', 'Karnataka', 'nls.ac.in'),
  ('National Law University, Delhi', 'NLUD', 'New Delhi', 'Delhi', 'nludelhi.ac.in'),
  ('NALSAR University of Law', 'NALSAR', 'Hyderabad', 'Telangana', 'nalsar.ac.in'),
  ('The West Bengal National University of Juridical Sciences', 'NUJS', 'Kolkata', 'West Bengal', 'nujs.edu'),
  ('Symbiosis Law School, Pune', 'SLS-P', 'Pune', 'Maharashtra', 'symlaw.ac.in'),
  ('Faculty of Law, University of Delhi', 'DU-LAW', 'New Delhi', 'Delhi', 'lawfaculty.du.ac.in'),
  ('ILS Law College, Pune', 'ILS', 'Pune', 'Maharashtra', 'ilslaw.edu'),
  ('Gujarat National Law University', 'GNLU', 'Gandhinagar', 'Gujarat', 'gnlu.ac.in')
on conflict (name) do nothing;

insert into public.scenarios (
  law_domain, case_title, case_number, court_name, accused_name, victim_name,
  statutory_sections, summary, prosecution_arguments, defense_arguments,
  key_evidence, charges, is_public, is_sample
)
values (
  'Code of Criminal Procedure (CrPC) / BNSS',
  '[SAMPLE] State of Maharashtra v. Aarav Deshmukh — BNSS Bail & Electronic Evidence Review',
  'SAMPLE-CNR-MHPU01-2025-001',
  'District & Sessions Court, Pune (Sample)',
  'Aarav Deshmukh',
  'State of Maharashtra',
  'BNSS Sections 480 & 482; BSA Section 63',
  '[SAMPLE DATA] The applicant seeks regular bail after 21 days in judicial custody in an alleged commercial breach-of-trust dispute involving digital ledger transfers. Both sides contest compliance with electronic certification under BSA Section 63.',
  '1. Digital transfers occurred prior to dispute notice.\n2. Investigating officer seeks custodial verification of device logs.\n3. Alleged financial loss requires surety safeguards.',
  '1. Investigation relies purely on documentary bank records already seized.\n2. Applicant has deep roots in Pune and cooperated with notices.\n3. Article 21 proportionality favors conditional bail under BNSS Sec. 480.',
  '- Bank Transfer Extracts\n- Device Seizure Panchnama\n- BSA Sec. 63 Certificate (Contested)',
  'Proceedings for Regular Bail under BNSS Chapter XXXV.',
  true,
  true
);

insert into public.assessments (
  law_domain, difficulty, question, options, correct_answer, explanation, is_published, is_sample
)
values (
  'CrPC-BNSS',
  'Intermediate',
  '[SAMPLE] Under Section 479 of the Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023, what special bail relief threshold applies to a first-time offender undertrial prisoner?',
  '["Release on bond after serving one-third of the maximum imprisonment period", "Automatic acquittal after 30 days", "Bail only after full sentence completion", "Mandatory cash deposit equal to maximum fine"]'::jsonb,
  'Release on bond after serving one-third of the maximum imprisonment period',
  'Section 479(1) proviso of BNSS 2023 provides that a first-time offender (never convicted previously) who has undergone detention for up to one-third of the maximum imprisonment specified for that offence (excluding offences punishable by death or life imprisonment) shall be released on bond by the Court.',
  true,
  true
);
