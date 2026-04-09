// @ts-nocheck
import { createServiceRoleClient } from "@/lib/supabase/server";

interface ClauseSeed {
  clause_type: string;
  clause_key: string;
  title: string;
  sort_order: number;
  doc_type: string;
  jurisdiction: string;
  status: string;
  condition_expression: string;
  body_template: string;
}

const CALIFORNIA_REVOCABLE_TRUST_CLAUSES: ClauseSeed[] = [
  {
    clause_type: "recitals",
    clause_key: "recitals",
    title: "Recitals and Declaration of Trust",
    sort_order: 1,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `This Revocable Living Trust Agreement (the "Trust Agreement") is made and entered into on {{execution_date}}, by and between {{grantor_1_full_name}} (hereinafter referred to as "Grantor" and "Trustee"), residing in the State of {{governing_state}}.

The Grantor hereby declares that they have set aside and transferred to the Trustee the property described in Schedule A attached hereto, to be held, administered, and distributed in accordance with the terms and conditions set forth in this Trust Agreement.

This trust shall be known as {{trust_legal_name}} (the "Trust").`,
  },
  {
    clause_type: "revocability",
    clause_key: "revocability",
    title: "Revocability and Amendment",
    sort_order: 2,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `The Grantor, {{grantor_1_full_name}}, reserves the absolute right to revoke, amend, or modify this Trust Agreement in whole or in part at any time during the Grantor's lifetime, without the consent of any beneficiary or other person.

Any amendment or revocation shall be made by a written instrument signed by the Grantor and delivered to the Trustee. Upon revocation, the Trustee shall distribute the trust property to the Grantor or as the Grantor may direct.

This Trust shall become irrevocable upon the death or incapacity of the Grantor.`,
  },
  {
    clause_type: "trustee_powers",
    clause_key: "trustee_powers",
    title: "Trustee Powers and Duties",
    sort_order: 3,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `The Trustee, {{trustee_1_full_name}}, shall have all powers granted to trustees under the California Probate Code, Sections 16200-16249, and the Uniform Prudent Investor Act, including but not limited to the power to:

(a) Invest and reinvest trust assets in any property or securities, including mutual funds, exchange-traded funds, real estate, and alternative investments, without being limited to investments authorized for trustees under applicable law;

(b) Sell, exchange, lease, or otherwise dispose of trust property at public or private sale;

(c) Borrow money, encumber trust property, and guarantee obligations of others when in the best interest of the trust;

(d) Employ attorneys, accountants, investment advisors, and other professionals as deemed necessary;

(e) Make distributions of income and principal as provided in this Trust Agreement;

(f) Execute and deliver all instruments necessary or desirable to carry out the purposes of this Trust.

The Trustee shall exercise these powers in a fiduciary capacity, with the care, skill, and caution of a prudent person.`,
  },
  {
    clause_type: "successor_trustee",
    clause_key: "successor_trustee",
    title: "Successor Trustee",
    sort_order: 4,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `In the event that {{trustee_1_full_name}} is unable or unwilling to serve as Trustee due to death, incapacity, resignation, or any other cause, {{successor_trustee_name}} shall serve as Successor Trustee with all the rights, powers, and duties granted to the original Trustee under this Trust Agreement and applicable California law.

The Successor Trustee shall not be liable for any act or omission of any prior Trustee and shall not be required to audit or investigate the prior administration of this Trust.

If the named Successor Trustee is unable or unwilling to serve, a majority of the adult beneficiaries then entitled to receive distributions from the Trust may appoint a successor trustee by written instrument.`,
  },
  {
    clause_type: "co_trustee",
    clause_key: "co_trustee",
    title: "Co-Trustee Provisions",
    sort_order: 5,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "has_co_trustees === true",
    body_template: `{{grantor_1_full_name}} and {{co_trustee_name}} shall serve as Co-Trustees of this Trust. The Co-Trustees shall act by unanimous agreement in all matters relating to the administration of the Trust.

In the event of disagreement between the Co-Trustees, the matter shall be submitted to mediation before a qualified mediator in {{governing_state}}.

If one Co-Trustee becomes incapacitated or dies, the remaining Co-Trustee shall continue to serve as sole Trustee with full powers. Upon the death or incapacity of both Co-Trustees, {{successor_trustee_name}} shall serve as Successor Trustee.`,
  },
  {
    clause_type: "distribution_lifetime",
    clause_key: "distribution_lifetime",
    title: "Distributions During Grantor's Lifetime",
    sort_order: 6,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `During the lifetime of the Grantor, {{grantor_1_full_name}}, the Trustee shall distribute to or for the benefit of the Grantor so much of the net income and principal of the Trust as the Grantor may request from time to time.

The Grantor shall have the unrestricted right to all income and principal of the Trust during the Grantor's lifetime. No distribution to any other person shall be made during the Grantor's lifetime without the Grantor's written consent.

All income of the Trust not distributed shall be accumulated and added to the principal of the Trust.`,
  },
  {
    clause_type: "distribution_at_death",
    clause_key: "distribution_at_death",
    title: "Distribution Upon Death of Grantor",
    sort_order: 7,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `Upon the death of the Grantor, {{grantor_1_full_name}}, after payment of all debts, taxes, expenses of last illness, funeral costs, and costs of administration, the Trustee shall distribute the remaining trust estate as follows:

{{#each beneficiaries}}
To {{this.party_name}}, {{this.share_percent}}% of the remaining trust estate, subject to the distribution schedule and conditions set forth in subsequent articles of this Trust Agreement.
{{/each}}

If any named beneficiary predeceases the Grantor or fails to survive the Grantor by thirty (30) days, such beneficiary's share shall be distributed equally among the surviving beneficiaries, unless otherwise provided herein.`,
  },
  {
    clause_type: "distribution_schedule",
    clause_key: "distribution_schedule",
    title: "Distribution Schedule and Age-Based Provisions",
    sort_order: 8,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `For any beneficiary who has not yet attained the age of full distribution, the Trustee shall hold such beneficiary's share in a separate subtrust and shall distribute the corpus as follows:

{{#each beneficiaries}}
For {{this.party_name}}: The Trustee shall distribute the beneficiary's share according to the following schedule, with the beneficiary receiving their full remaining share upon reaching age {{this.age_of_distribution}}.
{{/each}}

Prior to full distribution, the Trustee may distribute income and principal for the beneficiary's health, education, maintenance, and support (the "HEMS" standard), giving consideration to other resources available to the beneficiary.

The Trustee shall have discretion to distribute principal for extraordinary expenses including, but not limited to, educational expenses, medical emergencies, and purchase of a primary residence.`,
  },
  {
    clause_type: "income_matching",
    clause_key: "income_matching",
    title: "Income Matching Provisions",
    sort_order: 9,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "income_matching === true",
    body_template: `As an incentive for productive employment, the Trustee shall make additional discretionary distributions to each beneficiary based on the beneficiary's earned income, as follows:

For each dollar of earned income reported by the beneficiary on their federal income tax return, the Trustee may distribute up to {{income_multiplier}} dollar(s) from the beneficiary's share of the Trust, subject to the Trustee's discretion and the overall distribution schedule.

"Earned income" shall mean wages, salaries, tips, net self-employment income, and other compensation for personal services actually rendered, but shall not include investment income, rental income, or distributions from other trusts or retirement accounts.

The beneficiary shall provide the Trustee with copies of their federal income tax returns and such other documentation as the Trustee may reasonably request to verify earned income.`,
  },
  {
    clause_type: "education_trigger",
    clause_key: "education_trigger",
    title: "Education Completion Requirement",
    sort_order: 10,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "education_trigger === true",
    body_template: `As a condition to receiving distributions beyond the HEMS standard, each beneficiary shall be required to complete a bachelor's degree (or equivalent four-year degree) from an accredited college or university.

Until such educational requirement is satisfied, the Trustee shall limit distributions to the beneficiary to amounts necessary for health, education, maintenance, and support under the HEMS standard.

Upon completion of the educational requirement, the beneficiary shall be entitled to distributions under the full distribution schedule set forth in this Trust Agreement.

The Trustee may waive this requirement if the beneficiary demonstrates a physical or mental disability that prevents completion of a college degree, or if the Trustee determines in their sole discretion that enforcement of this requirement would be contrary to the beneficiary's best interests.`,
  },
  {
    clause_type: "spendthrift",
    clause_key: "spendthrift",
    title: "Spendthrift Provisions",
    sort_order: 11,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `To the maximum extent permitted under California Probate Code Section 15300 et seq., no beneficiary shall have the power to anticipate, encumber, or transfer any interest in the Trust, and no interest of any beneficiary shall be subject to the claims of any creditor, spouse, or former spouse of the beneficiary, or to any legal process, bankruptcy proceeding, or other claim.

No part of the trust estate, including income and principal, shall be liable for or charged with any debts, contracts, liabilities, or torts of any beneficiary prior to actual distribution to such beneficiary.

This spendthrift provision shall apply to all beneficiaries' interests in the Trust until actual distribution is made to such beneficiary.`,
  },
  {
    clause_type: "real_estate_powers",
    clause_key: "real_estate_powers",
    title: "Real Estate Powers",
    sort_order: 12,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "has_real_estate === true",
    body_template: `With respect to any real property held in this Trust, the Trustee shall have the following additional powers:

(a) To retain any real property transferred to the Trust, regardless of diversification principles, for such period as the Trustee deems advisable;

(b) To manage, operate, maintain, repair, improve, insure, and protect all real property held in the Trust;

(c) To lease real property for any term, including terms extending beyond the duration of the Trust;

(d) To grant easements, rights of way, and covenants running with the land;

(e) To subdivide, partition, or change the nature of any interest in real property;

(f) To execute, deliver, and record deeds, including grant deeds, quitclaim deeds, and trust transfer deeds, as necessary to transfer real property into or out of the Trust;

(g) To borrow money secured by real property held in the Trust, including refinancing existing obligations;

(h) To pay all taxes, assessments, and other charges applicable to real property held in the Trust from income or principal as the Trustee deems appropriate.

The Grantor's primary residence may be retained in the Trust and used by the Grantor during their lifetime, and thereafter may be retained or sold at the Trustee's discretion.`,
  },
  {
    clause_type: "no_contest",
    clause_key: "no_contest",
    title: "No-Contest Clause",
    sort_order: 13,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `In accordance with California Probate Code Section 21310 et seq., if any beneficiary under this Trust, directly or indirectly, contests or attacks this Trust Agreement or any of its provisions, or seeks to impair or invalidate any of its provisions, or conspires or cooperates with anyone attempting to do any of these things, that beneficiary shall receive from this Trust the sum of one dollar ($1.00) in lieu of any other share or interest in this Trust.

This provision shall be enforced to the fullest extent permitted by California law. A contest shall include, but not be limited to, any proceeding to void, nullify, or set aside the Trust or any provision thereof.

This no-contest provision shall not apply to any action brought with probable cause as determined by the court.`,
  },
  {
    clause_type: "governing_law",
    clause_key: "governing_law",
    title: "Governing Law and Situs",
    sort_order: 14,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `This Trust Agreement shall be governed by and construed in accordance with the laws of the State of {{governing_state}}, including the California Probate Code and the California Uniform Prudent Investor Act.

The situs of this Trust shall be the State of {{governing_state}}, and the courts of {{governing_state}} shall have exclusive jurisdiction over any proceedings relating to this Trust.

If any provision of this Trust Agreement is held to be invalid or unenforceable, the remaining provisions shall continue in full force and effect. The invalidity of any provision shall not affect the validity of the remainder of this Trust Agreement.`,
  },
  {
    clause_type: "execution",
    clause_key: "execution",
    title: "Execution and Signatures",
    sort_order: 15,
    doc_type: "revocable_trust",
    jurisdiction: "CA",
    status: "active",
    condition_expression: "true",
    body_template: `IN WITNESS WHEREOF, the undersigned Grantor and Trustee have executed this Trust Agreement on {{execution_date}}.


_____________________________________
{{grantor_1_full_name}}, Grantor


_____________________________________
{{trustee_1_full_name}}, Trustee


STATE OF CALIFORNIA
COUNTY OF _______________

On {{execution_date}}, before me, ______________________________, a Notary Public in and for said State, personally appeared {{grantor_1_full_name}}, who proved to me on the basis of satisfactory evidence to be the person(s) whose name(s) is/are subscribed to the within instrument and acknowledged to me that he/she/they executed the same in his/her/their authorized capacity(ies), and that by his/her/their signature(s) on the instrument, the person(s) or the entity upon behalf of which the person(s) acted, executed the instrument.

I certify under PENALTY OF PERJURY under the laws of the State of California that the foregoing paragraph is true and correct.

WITNESS my hand and official seal.


_____________________________________
Notary Public`,
  },
];

export async function seedCaliforniaRevocableTrustTemplates() {
  const supabase = createServiceRoleClient();

  // Check if templates already exist
  const { data: existing } = await supabase
    .from("template_clauses")
    .select("id")
    .eq("doc_type", "revocable_trust")
    .eq("jurisdiction", "CA")
    .eq("status", "active")
    .limit(1);

  if (existing && existing.length > 0) {
    console.log("California revocable trust templates already exist. Skipping seed.");
    return { skipped: true, count: 0 };
  }

  const { data, error } = await supabase
    .from("template_clauses")
    .insert(CALIFORNIA_REVOCABLE_TRUST_CLAUSES)
    .select();

  if (error) {
    console.error("Failed to seed template clauses:", error);
    throw error;
  }

  console.log(`Seeded ${data.length} California revocable trust template clauses.`);
  return { skipped: false, count: data.length };
}

export { CALIFORNIA_REVOCABLE_TRUST_CLAUSES };
