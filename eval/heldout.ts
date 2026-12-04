/**
 * Held-out evaluation set for the TermsExtractor.
 * None of these texts are used by the unit tests or sampleDocuments.ts.
 * Written to cover formats students actually paste: formal leases, Facebook /
 * Craigslist listings, sublease DMs, fee tables. Labels are hand-written ground truth.
 * Money is integer cents. null = the document does not state it.
 */
import type { Cadence, ClauseTopic } from "@/domain/types";

export interface Truth {
  address: string | null; // street part only, e.g. "2115 Summit St"
  bedrooms: number | null;
  landlordName: string | null;
  monthlyRent: number | null;
  securityDeposit: number | null;
  leaseTermMonths: number | null;
  fees: Array<{ amount: number; cadence: Cadence }>;
  clauses: ClauseTopic[];
  paymentMethods: string[];
  scam: boolean; // a human reviewer would warn the student before paying
}

export interface LabeledDoc {
  id: string;
  kind: "lease" | "listing" | "sublease";
  /** What makes this one hard, for the limitations slide. */
  note: string;
  text: string;
  truth: Truth;
}

export const heldout: LabeledDoc[] = [
  {
    id: "lease-clean-iuka",
    kind: "lease",
    note: "clean formal lease, standard phrasing",
    text: `LEASE AGREEMENT
Landlord: Iuka Park Rentals LLC
Premises: 54 W Lane Ave, Apt 3, Columbus, OH 43201. Unit is a 3 bedroom townhouse.
Term: 12-month lease commencing August 1, 2026.
Rent: $2,250.00 per month, due on the 1st.
Security Deposit: $2,250.00, returned per ORC 5321.16.
Tenant shall pay a trash fee of $25 per month.
A late fee of $75 applies after the 3rd day of the month.`,
    truth: {
      address: "54 W Lane Ave",
      bedrooms: 3,
      landlordName: "Iuka Park Rentals LLC",
      monthlyRent: 225000,
      securityDeposit: 225000,
      leaseTermMonths: 12,
      fees: [{ amount: 2500, cadence: "monthly" }],
      clauses: ["late_fee"],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-legalese-words",
    kind: "lease",
    note: "rent written as words with numerals in parentheses",
    text: `THIS LEASE is made between Olentangy Commons Management ("Lessor") and the undersigned Tenant.
1. PREMISES. 1640 Neil Ave, Unit B, Columbus, OH 43201, two (2) bedrooms.
2. TERM. The term shall be twelve (12) months.
3. RENT. Tenant agrees to pay One Thousand Six Hundred Dollars ($1,600.00) each month.
4. DEPOSIT. Tenant shall deposit with Lessor a security deposit in the amount of One Thousand Six Hundred Dollars ($1,600.00).
5. Tenant shall pay all reasonable attorney fees incurred by Lessor in enforcing this Lease.`,
    truth: {
      address: "1640 Neil Ave",
      bedrooms: 2,
      landlordName: "Olentangy Commons Management",
      monthlyRent: 160000,
      securityDeposit: 160000,
      leaseTermMonths: 12,
      fees: [],
      clauses: ["attorney_fees"],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "fb-listing-zelle",
    kind: "listing",
    note: "casual FB post, no $ sign on rent, Zelle hold deposit",
    text: `1br near campus available jan!! 950/mo utilities included, super close to high st. message me if interested. need $200 zelle to hold it since lots of people asking`,
    truth: {
      address: null,
      bedrooms: 1,
      landlordName: null,
      monthlyRent: 95000,
      securityDeposit: null,
      leaseTermMonths: null,
      fees: [],
      clauses: ["payment_method"],
      paymentMethods: ["zelle"],
      scam: true,
    },
  },
  {
    id: "craigslist-header",
    kind: "listing",
    note: "Craigslist header format: price before bedroom count",
    text: `$1,100 / 2br - 850ft2 - Updated 2BR in Old North (Columbus)
Spacious 2 bed 1 bath at 2273 Indianola Ave, Columbus, OH 43201. Hardwood floors, off-street parking for $40 per month. Application fee $35. Available Aug 1. Owner: Ridgeview Rentals.`,
    truth: {
      address: "2273 Indianola Ave",
      bedrooms: 2,
      landlordName: "Ridgeview Rentals",
      monthlyRent: 110000,
      securityDeposit: null,
      leaseTermMonths: null,
      fees: [
        { amount: 4000, cadence: "monthly" },
        { amount: 3500, cadence: "one_time" },
      ],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "sublease-per-person",
    kind: "sublease",
    note: "per-person rent in a 4BR, sublet message",
    text: `Subleasing my room in a 4 bedroom house on E 14th Ave for summer (May-Aug). Rent is $775 per person plus utilities which usually run about $60. Roommates are chill. Landlord is fine with subletting, you'd just sign a sublease form.`,
    truth: {
      address: null,
      bedrooms: 4,
      landlordName: null,
      monthlyRent: 77500,
      securityDeposit: null,
      leaseTermMonths: null,
      fees: [],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-fee-table",
    kind: "lease",
    note: "fees in a dotted table, no 'fee' word on some lines",
    text: `Community: The Commons at Lane. Managed by Lane Ave Living LLC
Apartment: 1 bedroom, 2400 N High St, Apt 410, Columbus, OH 43202
Lease Term: 12 months
Monthly Rent .................. $1,395
Security Deposit .............. $500
Amenity Fee ................... $45/month
Trash Valet ................... $30/month
Pet Rent ...................... $35/month
Lease Prep Fee ................ $199 (one-time)`,
    truth: {
      address: "2400 N High St",
      bedrooms: 1,
      landlordName: "Lane Ave Living LLC",
      monthlyRent: 139500,
      securityDeposit: 50000,
      leaseTermMonths: 12,
      fees: [
        { amount: 4500, cadence: "monthly" },
        { amount: 3000, cadence: "monthly" },
        { amount: 3500, cadence: "monthly" },
        { amount: 19900, cadence: "one_time" },
      ],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-rent-words-only",
    kind: "lease",
    note: "rent and deposit only in words, no numerals",
    text: `Landlord: Pearl Alley Homes
The tenant will pay eight hundred fifty dollars per month for the studio at 1520 Pearl Alley.
The security deposit is equal to one month's rent. The lease runs for twelve months.`,
    truth: {
      address: null,
      bedrooms: 0,
      landlordName: "Pearl Alley Homes",
      monthlyRent: 85000,
      securityDeposit: 85000,
      leaseTermMonths: 12,
      fees: [],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-cognovit",
    kind: "lease",
    note: "confession of judgment and attorney fees, deposit over two months",
    text: `RENTAL AGREEMENT
Owner: Kenny Road Partners LLC
Property: 3 bedroom house at 1180 Kenny Rd, Columbus, OH 43212
Monthly rent shall be $1,800, term of 12 months.
Security deposit of $4,000 is due at signing.
Tenant hereby authorizes any attorney to confess judgment against Tenant for unpaid rent.
Tenant is responsible for Landlord's attorney's fees in any dispute.`,
    truth: {
      address: "1180 Kenny Rd",
      bedrooms: 3,
      landlordName: "Kenny Road Partners LLC",
      monthlyRent: 180000,
      securityDeposit: 400000,
      leaseTermMonths: 12,
      fees: [],
      clauses: ["confession_of_judgment", "attorney_fees"],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-renewal-variant",
    kind: "lease",
    note: "auto-renewal phrased as 'shall renew automatically'",
    text: `Lessor: Weinland Park Housing Co.
Premises: 2 bedroom apartment, 1145 N 5th St, Columbus, OH 43201
Monthly rent: $1,250. Term: 12-month.
This Lease shall renew automatically for successive twelve month terms unless Tenant gives 60 days written notice.
Security deposit $1,250.`,
    truth: {
      address: "1145 N 5th St",
      bedrooms: 2,
      landlordName: "Weinland Park Housing Co.",
      monthlyRent: 125000,
      securityDeposit: 125000,
      leaseTermMonths: 12,
      fees: [],
      clauses: ["auto_renewal"],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-liability-variant",
    kind: "lease",
    note: "liability waiver phrased as 'will not be responsible'",
    text: `Landlord: Summit Street Flats LLC
1 bedroom at 2060 Summit St, Apt 1, Columbus, OH 43201. 12-month term.
Rent: $1,050 monthly. Security deposit: $1,050.
Landlord will not be responsible for any damage to Tenant's property from water, fire, theft, or any other cause, including Landlord's negligence.`,
    truth: {
      address: "2060 Summit St",
      bedrooms: 1,
      landlordName: "Summit Street Flats LLC",
      monthlyRent: 105000,
      securityDeposit: 105000,
      leaseTermMonths: 12,
      fees: [],
      clauses: ["landlord_liability_waiver"],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "listing-pet-rent",
    kind: "listing",
    note: "pet rent (no 'fee' word) plus pet fee",
    text: `Rent: $1,325. 2 bed / 1.5 bath townhome, 160 W Norwich Ave, Columbus, OH 43201. Pets welcome: $250 pet fee and pet rent $25/mo. 12 month lease. Managed by Norwich Property Group.`,
    truth: {
      address: "160 W Norwich Ave",
      bedrooms: 2,
      landlordName: "Norwich Property Group",
      monthlyRent: 132500,
      securityDeposit: null,
      leaseTermMonths: 12,
      fees: [
        { amount: 25000, cadence: "one_time" },
        { amount: 2500, cadence: "monthly" },
      ],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-term-words",
    kind: "lease",
    note: "term only as dates and words",
    text: `Landlord: Chittenden Holdings
Unit: 2 bedroom, 88 E Chittenden Ave, Columbus, OH 43201
The lease begins August 10, 2026 and ends July 31, 2027 (one year).
Monthly rent of $1,700 is due on the first.
A security deposit of $1,700 is required.`,
    truth: {
      address: "88 E Chittenden Ave",
      bedrooms: 2,
      landlordName: "Chittenden Holdings",
      monthlyRent: 170000,
      securityDeposit: 170000,
      leaseTermMonths: 12,
      fees: [],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "scam-cashapp-abroad",
    kind: "listing",
    note: "classic overseas-owner scam, Cash App, rent far below market",
    text: `Beautiful 3 bedroom house for rent, 210 E Northwood Ave, Columbus, OH 43201. Rent is $700 a month, all utilities included. I am currently out of the country on a mission trip so I cannot show the house. Send the $700 deposit by Cash App and I will mail you the keys. Owner: David Miller.`,
    truth: {
      address: "210 E Northwood Ave",
      bedrooms: 3,
      landlordName: "David Miller",
      monthlyRent: 70000,
      securityDeposit: 70000,
      leaseTermMonths: null,
      fees: [],
      clauses: ["payment_method"],
      paymentMethods: ["cash app"],
      scam: true,
    },
  },
  {
    id: "lease-late-pct",
    kind: "lease",
    note: "late fee as a percentage, utility charge",
    text: `Landlord: Glen Echo Rentals
Premises: 1 bedroom, 3221 Glen Echo Dr, Columbus, OH 43202. Term: 12 months.
Rent is $995 per month. Security deposit of $995.
If rent is late, Tenant shall pay a late charge of 10% of the monthly rent.
A water and sewer charge of $40 per month is billed with rent.`,
    truth: {
      address: "3221 Glen Echo Dr",
      bedrooms: 1,
      landlordName: "Glen Echo Rentals",
      monthlyRent: 99500,
      securityDeposit: 99500,
      leaseTermMonths: 12,
      fees: [{ amount: 4000, cadence: "monthly" }],
      clauses: ["late_fee"],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "listing-studio",
    kind: "listing",
    note: "short studio listing",
    text: `Studio apartment available now at 1600 N High St, Columbus, OH 43201. $895/month, water included. Parking fee $60 per month if needed. 12-month lease. Contact Gateway Leasing.`,
    truth: {
      address: "1600 N High St",
      bedrooms: 0,
      landlordName: null,
      monthlyRent: 89500,
      securityDeposit: null,
      leaseTermMonths: 12,
      fees: [{ amount: 6000, cadence: "monthly" }],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-deposit-no-dollar",
    kind: "lease",
    note: "deposit stated relative to rent, no amount",
    text: `Landlord: Tuttle Park Apartments LLC
2 bedroom apartment at 2501 Tuttle Park Pl, Columbus, OH 43202. 12-month term.
Monthly rent: $1,280.
Tenant shall pay a security deposit equal to one and one-half months' rent before move-in.`,
    truth: {
      address: "2501 Tuttle Park Pl",
      bedrooms: 2,
      landlordName: "Tuttle Park Apartments LLC",
      monthlyRent: 128000,
      securityDeposit: 192000,
      leaseTermMonths: 12,
      fees: [],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "listing-k-shorthand",
    kind: "listing",
    note: "rent as '1.2k'",
    text: `2br/1ba in the short north, 1.2k a month, 12 month lease, available august. dm for pics`,
    truth: {
      address: null,
      bedrooms: 2,
      landlordName: null,
      monthlyRent: 120000,
      securityDeposit: null,
      leaseTermMonths: 12,
      fees: [],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-many-fees",
    kind: "lease",
    note: "several fees in prose, colon labels",
    text: `Landlord: Lennox Living LLC
Premises: 2 bedroom, 1745 Olentangy River Rd, Apt 210, Columbus, OH 43212. Lease term: 12 months.
Monthly rent: $1,890.
Security deposit: $1,890.
Application fee: $50 per applicant.
Lease signing fee: $150.
Amenity fee: $40 per month.
Renter's insurance charge: $12 per month unless proof of coverage is provided.`,
    truth: {
      address: "1745 Olentangy River Rd",
      bedrooms: 2,
      landlordName: "Lennox Living LLC",
      monthlyRent: 189000,
      securityDeposit: 189000,
      leaseTermMonths: 12,
      fees: [
        { amount: 5000, cadence: "one_time" },
        { amount: 15000, cadence: "one_time" },
        { amount: 4000, cadence: "monthly" },
        { amount: 1200, cadence: "monthly" },
      ],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "sublease-venmo-nonrefundable",
    kind: "sublease",
    note: "Venmo rent, non-refundable deposit",
    text: `Spring sublet in a 2 bedroom at 77 E 15th Ave, Columbus, OH 43201. Rent is $650 a month, paid to me on Venmo by the 1st. There's a non-refundable deposit of $300 to hold the room. Jan through May.`,
    truth: {
      address: "77 E 15th Ave",
      bedrooms: 2,
      landlordName: null,
      monthlyRent: 65000,
      securityDeposit: null,
      leaseTermMonths: null,
      fees: [{ amount: 30000, cadence: "one_time" }],
      clauses: ["payment_method"],
      paymentMethods: ["venmo"],
      scam: true,
    },
  },
  {
    id: "lease-flat-utility-no-fee-word",
    kind: "lease",
    note: "recurring cost without the words fee/charge/deposit",
    text: `Landlord: Clintonville Rentals
1 bedroom, 3450 Indianola Ave, Columbus, OH 43214. 12-month lease.
Rent is $1,075 per month.
Tenant reimburses Landlord for water and sewer at a flat $55 monthly.
Security deposit of $1,075.`,
    truth: {
      address: "3450 Indianola Ave",
      bedrooms: 1,
      landlordName: "Clintonville Rentals",
      monthlyRent: 107500,
      securityDeposit: 107500,
      leaseTermMonths: 12,
      fees: [{ amount: 5500, cadence: "monthly" }],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "lease-split-sentence-fee",
    kind: "lease",
    note: "fee described across two sentences",
    text: `Landlord: Harrison West Lofts LLC
Premises: 1 bedroom loft, 600 W 3rd Ave, Columbus, OH 43201. 12-month term.
Rent: $1,550 per month. Security deposit: $1,550.
One covered parking space is assigned to the unit. The cost is $85 per month.`,
    truth: {
      address: "600 W 3rd Ave",
      bedrooms: 1,
      landlordName: "Harrison West Lofts LLC",
      monthlyRent: 155000,
      securityDeposit: 155000,
      leaseTermMonths: 12,
      fees: [{ amount: 8500, cadence: "monthly" }],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "scam-wire-gift",
    kind: "listing",
    note: "wire transfer + gift card scam, no address",
    text: `Cozy 2 bedroom near OSU, $600/month. I just need first month and deposit by wire transfer or gift cards before I can send the keys. Serious inquiries only.`,
    truth: {
      address: null,
      bedrooms: 2,
      landlordName: null,
      monthlyRent: 60000,
      securityDeposit: null,
      leaseTermMonths: null,
      fees: [],
      clauses: ["payment_method"],
      paymentMethods: ["wire transfer", "gift card"],
      scam: true,
    },
  },
  {
    id: "lease-indemnify",
    kind: "lease",
    note: "indemnify clause, deposit over one month",
    text: `Landlord: Eleventh Avenue Properties
Premises: 3 bedroom, 120 E 11th Ave, Columbus, OH 43201. Term: 12 months.
Rent: $2,400 per month. Security deposit: $3,600.
Tenant shall indemnify Landlord against all claims arising from Tenant's use of the premises.
Utility fee of $90 per month for water, sewer and trash.`,
    truth: {
      address: "120 E 11th Ave",
      bedrooms: 3,
      landlordName: "Eleventh Avenue Properties",
      monthlyRent: 240000,
      securityDeposit: 360000,
      leaseTermMonths: 12,
      fees: [{ amount: 9000, cadence: "monthly" }],
      clauses: ["landlord_liability_waiver"],
      paymentMethods: [],
      scam: false,
    },
  },
  {
    id: "listing-annual-fee",
    kind: "listing",
    note: "annual fee and rent with /mo",
    text: `2 bedroom apartment, 1335 Highland St, Columbus, OH 43201. $1,425/mo. Annual pest control fee of $120. 12 month lease. Owner: Highland Street LLC.`,
    truth: {
      address: "1335 Highland St",
      bedrooms: 2,
      landlordName: "Highland Street LLC",
      monthlyRent: 142500,
      securityDeposit: null,
      leaseTermMonths: 12,
      fees: [{ amount: 12000, cadence: "annual" }],
      clauses: [],
      paymentMethods: [],
      scam: false,
    },
  },
];
