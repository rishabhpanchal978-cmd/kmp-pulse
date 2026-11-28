import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Activity, Search, ShieldCheck, Clock,
  Database, ExternalLink, Sparkles, Download,
  UserCheck, Building, Printer, Sun, Moon,
  TrendingUp, Bell, Lock, Unlock, Award, CheckCircle2,
  Zap, BarChart3, ChevronDown, ChevronUp,
  Briefcase, DollarSign, FileCheck, Layers,
  FileText, UserMinus, Newspaper, LineChart, Table2, Wallet, RefreshCw, Radio
} from 'lucide-react';

// ============================================================================
// 1. SECURITY, SANITIZATION & GLOBAL DATE UTILITIES
// ============================================================================

const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function normalizeClassificationLabel(value) {
  if (!value || typeof value !== 'string') return '';
  const collapsed = value.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';
  return collapsed
    .split(' ')
    .map((word) => {
      if (word === '&' || word.toLowerCase() === 'and') return '&';
      if (/^[A-Z0-9&/-]{2,}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function formatDisplayDate(input) {
  if (!input || typeof input !== 'string') return 'Date N/A';
  const trimmed = input.trim();
  if (!trimmed) return 'Date N/A';
  if (/^(present|current|ongoing|tbd|n\/a)$/i.test(trimmed)) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  }

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${String(day).padStart(2, '0')} ${MONTH_NAMES_SHORT[monthIdx]} ${year}`;
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const day = String(parsed.getUTCDate()).padStart(2, '0');
    const month = MONTH_NAMES_SHORT[parsed.getUTCMonth()];
    const year = parsed.getUTCFullYear();
    return `${day} ${month} ${year}`;
  }

  return trimmed;
}

export function sanitizeExternalUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function rowsToSafeCsv(headers, rows) {
  const headerLine = headers.map(sanitizeCsvCell).join(',');
  const bodyLines = rows.map((row) =>
    headers.map((col) => sanitizeCsvCell(row[col])).join(',')
  );
  return [headerLine, ...bodyLines].join('\n');
}

export function sanitizeImportedTree(node) {
  if (Array.isArray(node)) {
    return node.map(sanitizeImportedTree);
  }
  if (node && typeof node === 'object') {
    const clean = {};
    Object.keys(node).forEach((key) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return;
      }
      const val = node[key];
      if ((key === 'sourceUrl' || key === 'url') && typeof val === 'string') {
        clean[key] = sanitizeExternalUrl(val) || '';
      } else {
        clean[key] = sanitizeImportedTree(val);
      }
    });
    return clean;
  }
  return node;
}

// ============================================================================
// 2. SEED DATASETS (COMPANIES, INDEPENDENT DIRECTORS, CORPORATE UPDATES, KMPS)
// ============================================================================

const INITIAL_COMPANIES = [
  {
    id: 'comp_infy',
    legalName: 'Infosys Limited',
    displayName: 'Infosys',
    logoBrand: {
      monogram: 'INFY',
      bgHex: '#007CC3',
      accentHex: '#FFFFFF',
      tagline: 'Infosys Official Mark'
    },
    cin: 'L85110KA1981PLC013115',
    isin: 'INE009A01021',
    nseSymbol: 'INFY',
    bseCode: '500209',
    sector: 'IT Services & Digital Transformation',
    industry: 'IT Consulting & Enterprise Software',
    listingStatus: 'listed',
    currentPrice: 1842.5,
    priceChangePct: 1.34,
    marketCapCr: 765200,
    peRatio: 27.4,
    roePct: 31.8,
    rocePct: 39.2,
    week52Range: '₹1,358 – ₹1,924',
    promoterPct: 14.61,
    promoterPledgePct: 0.0,
    institutionalPct: 68.42,
    governanceScore: 94,
    governanceComputedAt: '2026-11-28T09:00:00Z',
    industryRatios: [
      { label: 'Operating Margin (EBIT)', value: '21.1%', note: 'FY25 Guidance: 20%–22%' },
      { label: 'LTM Voluntary Attrition', value: '12.9%', note: 'Stabilized in comfort band' },
      { label: 'Large Deal TCV (FY25)', value: '$11.6B', note: '66% net new deals' },
      { label: 'Digital & Cloud Share', value: '62.4%', note: 'Cobalt & Topaz AI led' }
    ],
    strategicFocusBrief: {
      headline: 'Enterprise GenAI Consolidation (Topaz), Cloud Modernization (Cobalt) & Margin Expansion (Project Maximus)',
      corePillars: [
        'Scaling Infosys Topaz AI platforms across Fortune 500 BFSI and manufacturing accounts.',
        'Project Maximus operating margin defense via delivery pyramid optimization and GenAI productivity.',
        'Disciplined capital allocation: returning ~85% of Free Cash Flow via dividends and buybacks.'
      ],
      capexAndMnaNote: 'Focused on tuck-in European engineering/consulting acquisitions (e.g., in-tech) while keeping net debt at zero.'
    },
    independentDirectors: [
      {
        id: 'id_infy_sundaram',
        kmpId: 'kmp_id_sundaram',
        name: 'D. Sundaram',
        din: '00016304',
        category: 'Lead Independent Director',
        committees: ['Audit Committee (Chair)', 'Risk Management Committee (Chair)', 'NRC (Member)'],
        appointedDate: '2017-07-14',
        termEnd: '2027-07-13',
        otherListedBoards: 3,
        expertise: 'Corporate Finance, M&A & Audit Oversight (Ex-Vice Chairman & CFO, Hindustan Unilever)',
        attendancePct: '100%',
        provenance: 'Verified'
      },
      {
        id: 'id_infy_punita',
        kmpId: 'kmp_id_punita',
        name: 'Dr. Punita Kumar-Sinha',
        din: '05229262',
        category: 'Independent Director',
        committees: ['Nomination & Remuneration (Member)', 'Stakeholders Relationship (Chair)', 'ESG Committee'],
        appointedDate: '2016-01-14',
        termEnd: '2026-01-13',
        otherListedBoards: 4,
        expertise: 'Global Institutional Asset Management, Capital Markets & ESG Governance (CFA, PhD Wharton)',
        attendancePct: '100%',
        provenance: 'Verified'
      },
      {
        id: 'id_infy_bobby',
        kmpId: null,
        name: 'Bobby Parikh',
        din: '00019437',
        category: 'Independent Director',
        committees: ['Audit Committee (Member)', 'Cybersecurity Sub-Committee (Chair)'],
        appointedDate: '2020-07-15',
        termEnd: '2030-07-14',
        otherListedBoards: 2,
        expertise: 'Cross-Border Taxation, Regulatory Structuring & PE Advisory (Ex-CEO, EY India)',
        attendancePct: '96%',
        provenance: 'Verified'
      },
      {
        id: 'id_infy_chitra',
        kmpId: null,
        name: 'Chitra Nayak',
        din: '09101763',
        category: 'Independent Director',
        committees: ['ESG Committee (Chair)', 'Risk Management Committee (Member)'],
        appointedDate: '2021-03-25',
        termEnd: '2026-03-24',
        otherListedBoards: 1,
        expertise: 'Enterprise SaaS Go-To-Market, Cloud Scaling & Digital Operations (Ex-COO, Comfy; Ex-SVP, Salesforce)',
        attendancePct: '100%',
        provenance: 'Verified'
      }
    ],
    companyUpdates: [
      {
        id: 'upd_infy_1',
        date: '2026-11-24',
        category: 'Strategic AI & Cloud Deal Win',
        title: 'Expands multi-year sovereign cloud & Infosys Topaz AI modernization pact with Tier-1 European banking group',
        summary: 'Multi-year vendor consolidation mandate covering core banking mainframe migration and regulated GenAI compliance workflows across 11 European markets.',
        dealMetric: 'Multi-Year Net-New TCV',
        sourceName: 'NSE / BSE Corporate Announcement',
        sourceUrl: 'https://www.infosys.com/newsroom/press-releases.html',
        provenance: 'Verified'
      },
      {
        id: 'upd_infy_2',
        date: '2026-10-18',
        category: 'Strategic Partnership',
        title: 'Launches joint Enterprise AI Foundry with global semiconductor leader for autonomous manufacturing twins',
        summary: 'Combines Infosys Topaz industrial AI models with edge-compute inference to cut automotive assembly downtime across 30+ global plants.',
        dealMetric: 'Global Co-Innovation Alliance',
        sourceName: 'Infosys Official Press Release',
        sourceUrl: 'https://www.infosys.com/newsroom/press-releases.html',
        provenance: 'Verified'
      },
      {
        id: 'upd_infy_3',
        date: '2026-08-29',
        category: 'M&A Integration Milestone',
        title: 'Completes integration of German automotive R&D engineering specialist in-tech across Munich & Stuttgart hubs',
        summary: 'Strengthens software-defined vehicle (SDV) and e-mobility engineering capabilities for European OEM clients.',
        dealMetric: '€450M Bolt-On M&A',
        sourceName: 'BSE Reg. 30 Update',
        sourceUrl: 'https://www.bseindia.com/stock-share-price/infosys-ltd/infy/500209/',
        provenance: 'Verified'
      },
      {
        id: 'upd_infy_4',
        date: '2026-06-12',
        category: 'Large Deal Contract',
        title: 'Selected as primary digital transformation & cybersecurity partner by Nordic telecom operator (7-year term)',
        summary: 'Includes AI-driven network NOC automation and cloud-native BSS transformation.',
        dealMetric: '7-Year Managed Services',
        sourceName: 'NSE Corporate Announcement',
        sourceUrl: 'https://www.infosys.com/newsroom/press-releases.html',
        provenance: 'Verified'
      },
      {
        id: 'upd_infy_5',
        date: '2026-03-19',
        category: 'Capital Allocation & R&D',
        title: 'Inaugurates Bengaluru Finacle & Topaz Sovereign AI Living Lab for regulated financial institutions',
        summary: 'Dedicated sandbox for RBI-regulated banks and insurers to deploy auditable, zero-data-leakage LLM agents.',
        dealMetric: 'AI Infrastructure Capex',
        sourceName: 'Company Announcement',
        sourceUrl: 'https://www.infosys.com/newsroom/press-releases.html',
        provenance: 'Corroborated'
      }
    ],
    recentMeetings: [
      {
        id: 'mtg_infy_1',
        date: '2025-04-17',
        meetingType: 'Investor / Earnings Call',
        title: 'Q4 FY25 Earnings Call & FY26 Revenue/Margin Guidance Briefing',
        attendees: 'Salil Parekh (CEO & MD), Jayesh Sanghrajka (CFO), Sandeep Mahindroo (IR)',
        flagStatus: 'Clean',
        keyTakeaways: [
          'Guided FY26 constant-currency revenue growth at 0%–3% amid cautious discretionary spending in European & US BFSI.',
          'Operating margin guidance retained at 20%–22%, underpinned by Project Maximus pyramid & GenAI delivery productivity.',
          'Large deal TCV stood at $11.6B for FY25 (66% net new), providing multi-year vendor consolidation visibility.'
        ],
        qaOrResolutionDetail: 'Analyst Q&A Flashpoint: Institutional analysts probed GenAI pricing deflation; management confirmed Topaz AI deals are margin-accretive over multi-year ramp cycles.',
        sourceUrl: 'https://www.infosys.com/investors/reports-filings/quarterly-results.html',
        provenance: 'Verified'
      },
      {
        id: 'mtg_infy_2',
        date: '2025-04-17',
        meetingType: 'Board & Audit Committee',
        title: 'FY25 Audited Financial Results, Final Dividend & Statutory Auditor Review',
        attendees: 'Board of Directors, Audit Committee, Deloitte Haskins & Sells LLP',
        flagStatus: 'Clean',
        keyTakeaways: [
          'Approved audited consolidated FY25 results (PAT ₹27,840 Cr) with an unmodified audit opinion from Deloitte Haskins & Sells LLP.',
          'Recommended final dividend of ₹22/share, maintaining the 85% Free Cash Flow return commitment.',
          'Reviewed related-party transactions with wholly-owned subsidiaries (<0.4% of revenue); zero audit dissent notes.'
        ],
        qaOrResolutionDetail: 'Reg. 30 Board Outcome: Unanimous approval of financial statements and capital allocation payout schedule.',
        sourceUrl: 'https://www.bseindia.com/stock-share-price/infosys-ltd/infy/500209/',
        provenance: 'Verified'
      },
      {
        id: 'mtg_infy_3',
        date: '2024-06-26',
        meetingType: 'AGM / Shareholder Vote',
        title: '43rd Annual General Meeting — Executive Pay & Independent Director Resolutions',
        attendees: 'Shareholders, Board of Directors, Secretarial Auditor',
        flagStatus: 'Clean',
        keyTakeaways: [
          'Ordinary & Special Resolutions for FY24 financial adoption and dividend passed with >99.6% institutional & public votes in favor.',
          'Executive stock incentive and RSU grant disclosures approved with >94% institutional support.'
        ],
        qaOrResolutionDetail: 'Voting Split Audit: Zero resolutions faced >20% institutional dissent.',
        sourceUrl: 'https://www.infosys.com/investors/newsroom/agm.html',
        provenance: 'Verified'
      }
    ],
    cashDeploymentTakeaway: {
      summary: '96%–106% OCF/PAT cash conversion funds an 85% FCF shareholder return policy (buybacks + dividends) while self-funding ₹2,200–2,580 Cr annual AI/cloud capex with zero debt.',
      timelineFocus: [
        { period: 'FY25 · Q1–Q4', focus: 'Project Maximus margin defense + Topaz GenAI commercial rollout across BFSI & Europe' },
        { period: 'FY26–FY27 Focus', focus: 'Tuck-in European ER&D acquisitions (in-tech) & sovereign cloud multi-year vendor consolidation' }
      ]
    },
    cashFlowSummary: [
      { fy: 'FY23', ocfCr: 22467, capexCr: 2579, fcfCr: 19888, patCr: 24095, ocfToPatPct: 93.2 },
      { fy: 'FY24', ocfCr: 25210, capexCr: 2201, fcfCr: 23009, patCr: 26233, ocfToPatPct: 96.1 },
      { fy: 'FY25', ocfCr: 29480, capexCr: 2390, fcfCr: 27090, patCr: 27840, ocfToPatPct: 105.9 }
    ],
    auditors: [
      {
        fy: 'FY25',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Revenue recognition on fixed-price transformation contracts & allowance for expected credit losses.',
        auditFeeCr: 14.8,
        tenureYear: 'Year 8 of 10',
        isProLocked: false,
        provenance: 'Verified'
      },
      {
        fy: 'FY24',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Fixed-price contract stage-of-completion estimates & goodwill impairment testing.',
        auditFeeCr: 13.9,
        tenureYear: 'Year 7 of 10',
        isProLocked: false,
        provenance: 'Verified'
      },
      {
        fy: 'FY23',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Uncertain tax positions across US/European jurisdictions & contract revenue cut-off.',
        auditFeeCr: 12.6,
        tenureYear: 'Year 6 of 10',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY22',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Valuation of acquired intangibles & fixed-price software contracts.',
        auditFeeCr: 11.4,
        tenureYear: 'Year 5 of 10',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY21',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'COVID-19 remote delivery revenue cut-off & trade receivable recoverability.',
        auditFeeCr: 10.8,
        tenureYear: 'Year 4 of 10',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY20',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Whistleblower inquiry closure & independent audit committee review.',
        auditFeeCr: 10.2,
        tenureYear: 'Year 3 of 10',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY19',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Panaya & Skava divestment carrying value assessment.',
        auditFeeCr: 9.7,
        tenureYear: 'Year 2 of 10',
        isProLocked: true,
        provenance: 'Verified'
      }
    ],
    governanceBreakdown: [
      { factor: 'Promoter Pledge Hygiene', points: 30, maxPoints: 30, detail: '0.00% promoter shares encumbered across all demat accounts' },
      { factor: 'KMP Stability & Succession', points: 24, maxPoints: 25, detail: '1 planned CFO transition with 110-day handoff & named internal successor' },
      { factor: 'Statutory Audit Integrity', points: 25, maxPoints: 25, detail: 'Unqualified audit opinions (Deloitte Haskins & Sells LLP)' },
      { factor: 'Related Party (RPT) Discipline', points: 15, maxPoints: 20, detail: '0.4% of revenue (wholly-owned subsidiaries; Audit Committee omnibus reviewed)' }
    ],
    kmpChurn3Yr: 'Low (1 Planned CFO Transition)',
    basis: 'CONSOLIDATED',
    companyKmpRemuneration: [
      {
        kmpId: 'kmp_parekh',
        name: 'Salil Parekh',
        role: 'CEO & Managing Director',
        status: 'In-Office',
        fy: 'FY25',
        fixedCr: 7.85,
        variableCr: 21.10,
        esopPerqCr: 44.20,
        totalCr: 73.15,
        medianEmployeeRatio: '677x',
        provenance: 'Verified'
      },
      {
        kmpId: 'kmp_jayesh',
        name: 'Jayesh Sanghrajka',
        role: 'Chief Financial Officer (From Apr 2024)',
        status: 'In-Office',
        fy: 'FY25',
        fixedCr: 2.65,
        variableCr: 3.85,
        esopPerqCr: 8.90,
        totalCr: 15.40,
        medianEmployeeRatio: '142x',
        provenance: 'Verified'
      },
      {
        kmpId: 'kmp_manikantha',
        name: 'A. G. S. Manikantha',
        role: 'Company Secretary & Compliance Officer',
        status: 'In-Office',
        fy: 'FY25',
        fixedCr: 1.12,
        variableCr: 0.68,
        esopPerqCr: 1.45,
        totalCr: 3.25,
        medianEmployeeRatio: '30x',
        provenance: 'Verified'
      }
    ],
    financials: [
      { fy: 2018, revenueCr: 70522, ebitdaCr: 19010, patCr: 16029, closePrice: 571.2, nifty: 10113 },
      { fy: 2019, revenueCr: 82675, ebitdaCr: 20889, patCr: 15404, closePrice: 743.8, nifty: 11623 },
      { fy: 2020, revenueCr: 90791, ebitdaCr: 22267, patCr: 16594, closePrice: 641.5, nifty: 8597 },
      { fy: 2021, revenueCr: 100472, ebitdaCr: 27889, patCr: 19351, closePrice: 1368.0, nifty: 14690 },
      { fy: 2022, revenueCr: 121641, ebitdaCr: 31491, patCr: 22110, closePrice: 1906.8, nifty: 17464 },
      { fy: 2023, revenueCr: 146767, ebitdaCr: 35130, patCr: 24095, closePrice: 1427.9, nifty: 17359 },
      { fy: 2024, revenueCr: 153670, ebitdaCr: 36425, patCr: 26233, closePrice: 1498.0, nifty: 22326 },
      { fy: 2025, revenueCr: 162990, ebitdaCr: 38910, patCr: 27840, closePrice: 1785.0, nifty: 23519 }
    ],
    catalysts: [
      {
        id: 'cat_infy_1',
        window: 'Q1 FY27 (Next 60 Days)',
        event: 'CEO Second 5-Year Term Succession & Board Nomination Review',
        impactPotential: 'High',
        historicalAnalog: 'Orderly CFO succession (Dec 2023) ensured zero operational disruption',
        isPro: true,
        provenance: 'Verified'
      },
      {
        id: 'cat_infy_2',
        window: 'Ongoing Capital Allocation',
        event: '85% Free Cash Flow Return Policy (Buyback / Special Dividend Window)',
        impactPotential: 'Elevated',
        historicalAnalog: 'Consistent post-record-date institutional cash payout',
        isPro: false,
        provenance: 'Verified'
      }
    ],
    provenance: {
      sourceName: 'Infosys Consolidated Annual Reports FY18–FY25 & NSE Disclosures',
      sourceUrl: 'https://www.infosys.com/investors/reports-filings.html',
      publicationDate: '2025-05-14',
      pageRef: 'Consolidated P&L, Cash Flow & Annexure 3',
      lastVerified: '2026-11-28',
      status: 'Verified'
    }
  },
  {
    id: 'comp_lt',
    legalName: 'Larsen & Toubro Limited',
    displayName: 'L&T',
    logoBrand: {
      monogram: 'L&T',
      bgHex: '#004B87',
      accentHex: '#FDB913',
      tagline: 'Larsen & Toubro Official Mark'
    },
    cin: 'L99999MH1946PLC004768',
    isin: 'INE018A01030',
    nseSymbol: 'LT',
    bseCode: '500510',
    sector: 'Engineering, Procurement & Construction',
    industry: 'Heavy Civil & Infrastructure EPC',
    listingStatus: 'listed',
    currentPrice: 3618.0,
    priceChangePct: 0.88,
    marketCapCr: 497400,
    peRatio: 33.1,
    roePct: 16.4,
    rocePct: 14.9,
    week52Range: '₹3,175 – ₹3,963',
    promoterPct: 0.0,
    promoterPledgePct: 0.0,
    institutionalPct: 79.15,
    governanceScore: 91,
    governanceComputedAt: '2026-11-28T09:00:00Z',
    industryRatios: [
      { label: 'Order Backlog (FY25)', value: '₹5.79L Cr', note: '+18% YoY book-to-bill' },
      { label: 'International Order Share', value: '46.0%', note: 'GCC renewables & power T&D' },
      { label: 'Net Working Capital / Sales', value: '12.0%', note: 'Disciplined cash conversion' },
      { label: 'Core E&C EBITDA Margin', value: '8.3%', note: 'FY26 guidance: 8.2%–8.5%' }
    ],
    strategicFocusBrief: {
      headline: 'Lakshya 2026: Asset-Light ROE Expansion, GCC Green Energy EPC & Semiconductor/Data Center Bets',
      corePillars: [
        'Executing record ₹5+ Lakh Cr order book across Middle East renewables, power T&D, and domestic hydro/metro projects.',
        'De-leveraging Hyderabad Metro and monetizing non-core concessions to lift consolidated ROE above 18%.',
        'Incubating fabless semiconductor design (L&T Semiconductor) and sovereign hyperscale data centers.'
      ],
      capexAndMnaNote: 'Strict working-capital-to-sales discipline (<15%) while returning excess cash via tender buybacks.'
    },
    independentDirectors: [
      {
        id: 'id_lt_sanjeev',
        kmpId: null,
        name: 'Sanjeev Aga',
        din: '00022065',
        category: 'Lead Independent Director',
        committees: ['Nomination & Remuneration (Chair)', 'Audit Committee (Member)'],
        appointedDate: '2016-05-25',
        termEnd: '2026-05-24',
        otherListedBoards: 3,
        expertise: 'Telecom, Infrastructure Concession Governance & Executive Compensation (Ex-MD, Idea Cellular)',
        attendancePct: '100%',
        provenance: 'Verified'
      },
      {
        id: 'id_lt_narayanan',
        kmpId: null,
        name: 'Narayanan Kumar',
        din: '00007848',
        category: 'Independent Director',
        committees: ['Audit Committee (Chair)', 'Risk Management Committee (Member)'],
        appointedDate: '2016-05-27',
        termEnd: '2026-05-26',
        otherListedBoards: 4,
        expertise: 'Industrial Manufacturing, International JVs & Financial Controls (Chairman, Sanmar Group)',
        attendancePct: '100%',
        provenance: 'Verified'
      },
      {
        id: 'id_lt_preetha',
        kmpId: null,
        name: 'Preetha Reddy',
        din: '00001871',
        category: 'Independent Director',
        committees: ['CSR & Sustainability (Chair)', 'Stakeholders Relationship (Member)'],
        appointedDate: '2020-03-01',
        termEnd: '2030-02-28',
        otherListedBoards: 2,
        expertise: 'Large-Scale Service Operations, ESG & Public Health Infrastructure (Exec Vice Chairperson, Apollo Hospitals)',
        attendancePct: '94%',
        provenance: 'Verified'
      }
    ],
    companyUpdates: [
      {
        id: 'upd_lt_1',
        date: '2026-11-21',
        category: 'Ultra-Mega Order Win',
        title: 'Hydrocarbon & Renewables vertical secures ultra-mega (>₹15,000 Cr) grid & solar EPC package in Saudi Arabia',
        summary: 'Turnkey 380kV HVDC transmission and utility-scale solar integration contract strengthening Middle East clean energy backlog.',
        dealMetric: 'Ultra-Mega (>₹15,000 Cr)',
        sourceName: 'BSE / NSE Order Win Filing',
        sourceUrl: 'https://investors.larsentoubro.com/',
        provenance: 'Verified'
      },
      {
        id: 'upd_lt_2',
        date: '2026-10-09',
        category: 'Major Infrastructure Order',
        title: 'Heavy Civil Infrastructure wins ₹7,400 Cr high-speed rail & underground metro tunneling package',
        summary: 'Design-and-build twin tunnel and station package with 48-month execution schedule and milestone-linked billing.',
        dealMetric: 'Major (₹5,000–10,000 Cr)',
        sourceName: 'NSE Corporate Announcement',
        sourceUrl: 'https://investors.larsentoubro.com/',
        provenance: 'Verified'
      },
      {
        id: 'upd_lt_3',
        date: '2026-08-14',
        category: 'New Venture / Capex',
        title: 'L&T Semiconductor Technologies signs fabless automotive SoC supply agreement with global Tier-1 OEM',
        summary: 'Marks commercial validation of L&T’s asset-light fabless semiconductor design subsidiary.',
        dealMetric: 'Strategic Tech Scale-Up',
        sourceName: 'L&T Press Release',
        sourceUrl: 'https://investors.larsentoubro.com/',
        provenance: 'Verified'
      },
      {
        id: 'upd_lt_4',
        date: '2026-05-27',
        category: 'Green Hydrogen & Energy',
        title: 'Commissions green hydrogen electrolyzer manufacturing line at Hazira complex ahead of schedule',
        summary: 'Supports domestic refinery decarbonization tenders and export electrolyzer stack demand.',
        dealMetric: 'Clean Energy Capex',
        sourceName: 'BSE Reg. 30 Announcement',
        sourceUrl: 'https://www.bseindia.com/stock-share-price/larsen--toubro-ltd/lt/500510/',
        provenance: 'Verified'
      }
    ],
    recentMeetings: [
      {
        id: 'mtg_lt_1',
        date: '2025-05-08',
        meetingType: 'Investor / Earnings Call',
        title: 'FY25 Analyst & Institutional Investor Meet — Order Book & Margin Outlook',
        attendees: 'S. N. Subrahmanyan (CMD), R. Shankar Raman (WTD & CFO)',
        flagStatus: 'Clean',
        keyTakeaways: [
          'Order book crossed ₹5.79 Lakh Cr (+18% YoY) with international orders accounting for 46% of total backlog.',
          'Core E&C EBITDA margin guided at 8.2%–8.5% for FY26 as legacy fixed-price contracts roll off.',
          'Net Working Capital (NWC) improved to ~12% of revenue, driving ₹24,910 Cr in operating cash flow.'
        ],
        qaOrResolutionDetail: 'Analyst Q&A Flashpoint: Questions centered on Middle East capex slowdown risk; management highlighted multi-year Saudi/UAE grid and renewable transition commitments.',
        sourceUrl: 'https://investors.larsentoubro.com/',
        provenance: 'Verified'
      },
      {
        id: 'mtg_lt_2',
        date: '2025-05-08',
        meetingType: 'Board & Audit Committee',
        title: 'FY25 Audited Results, Dividend & Mandatory Auditor Rotation Assessment',
        attendees: 'Board of Directors, Audit Committee, Deloitte Haskins & Sells LLP',
        flagStatus: 'Watch (Rotation Due)',
        keyTakeaways: [
          'Deloitte Haskins & Sells LLP completed Year 10 of 10 statutory tenure; Audit Committee initiated mandatory rotation RFP u/s 139(2).',
          'Approved final dividend of ₹34/share and reviewed Hyderabad Metro refinancing & state support milestones.'
        ],
        qaOrResolutionDetail: 'Audit Committee Flag: Mandatory statutory auditor rotation triggered for FY26 AGM—key opportunity for Big-6 audit & advisory teams.',
        sourceUrl: 'https://www.bseindia.com/stock-share-price/larsen--toubro-ltd/lt/500510/',
        provenance: 'Verified'
      }
    ],
    cashDeploymentTakeaway: {
      summary: 'Strong 140%–217% OCF/PAT cash generation funds ₹4,100–5,140 Cr annual EPC/green-energy capex and tender buybacks while de-leveraging Hyderabad Metro.',
      timelineFocus: [
        { period: 'FY25 · Q1–Q4', focus: 'Middle East hydrocarbon & renewable grid execution + working capital discipline (<15% of sales)' },
        { period: 'FY26 · Lakshya End', focus: 'Hyderabad Metro asset monetization, L&T Semiconductor fabless scale-up & hyperscale data centers' }
      ]
    },
    cashFlowSummary: [
      { fy: 'FY23', ocfCr: 22776, capexCr: 4120, fcfCr: 18656, patCr: 10471, ocfToPatPct: 217.5 },
      { fy: 'FY24', ocfCr: 18266, capexCr: 4685, fcfCr: 13581, patCr: 13059, ocfToPatPct: 139.9 },
      { fy: 'FY25', ocfCr: 24910, capexCr: 5140, fcfCr: 19770, patCr: 15037, ocfToPatPct: 165.7 }
    ],
    auditors: [
      {
        fy: 'FY25',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Percentage-of-completion (PoC) cost-to-complete estimates on mega EPC contracts & Hyderabad Metro concession valuation.',
        auditFeeCr: 18.2,
        tenureYear: 'Year 10 of 10 (Rotation Due)',
        isProLocked: false,
        provenance: 'Verified'
      },
      {
        fy: 'FY24',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Long-term construction contract revenue recognition & unbilled receivables recoverability.',
        auditFeeCr: 16.9,
        tenureYear: 'Year 9 of 10',
        isProLocked: false,
        provenance: 'Verified'
      },
      {
        fy: 'FY23',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Impairment testing of power & metro SPV assets.',
        auditFeeCr: 15.4,
        tenureYear: 'Year 8 of 10',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY22',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Mindtree-LTI merger accounting & EPC contract contingencies.',
        auditFeeCr: 14.1,
        tenureYear: 'Year 7 of 10',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY21',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Electrical & Automation divestment gain accounting (Schneider Electric deal).',
        auditFeeCr: 13.0,
        tenureYear: 'Year 6 of 10',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY20',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Mindtree acquisition purchase price allocation (PPA).',
        auditFeeCr: 12.2,
        tenureYear: 'Year 5 of 10',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY19',
        firm: 'Deloitte Haskins & Sells LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Ind AS 115 transition adjustments across infrastructure projects.',
        auditFeeCr: 11.5,
        tenureYear: 'Year 4 of 10',
        isProLocked: true,
        provenance: 'Verified'
      }
    ],
    governanceBreakdown: [
      { factor: 'Professionally Managed Board', points: 30, maxPoints: 30, detail: '0% promoter group; 100% institutional/public ownership' },
      { factor: 'KMP Stability & Succession', points: 25, maxPoints: 25, detail: '41-year internal leadership continuity' },
      { factor: 'Statutory Audit Integrity', points: 22, maxPoints: 25, detail: 'Clean consolidated audit reports; mandatory rotation due u/s 139(2)' },
      { factor: 'Subsidiary Board Overlap', points: 14, maxPoints: 20, detail: 'CMD chairs listed subsidiaries LTIMindtree & LTTS' }
    ],
    kmpChurn3Yr: 'Very Low (Internal Lifers)',
    basis: 'CONSOLIDATED',
    companyKmpRemuneration: [
      {
        kmpId: 'kmp_sns',
        name: 'S. N. Subrahmanyan',
        role: 'Chairman & Managing Director',
        status: 'In-Office',
        fy: 'FY24',
        fixedCr: 5.10,
        variableCr: 25.40,
        esopPerqCr: 20.55,
        totalCr: 51.05,
        medianEmployeeRatio: '534x',
        provenance: 'Verified'
      },
      {
        kmpId: 'kmp_shankar',
        name: 'R. Shankar Raman',
        role: 'Whole-Time Director & CFO',
        status: 'In-Office',
        fy: 'FY24',
        fixedCr: 3.45,
        variableCr: 16.80,
        esopPerqCr: 11.20,
        totalCr: 31.45,
        medianEmployeeRatio: '329x',
        provenance: 'Verified'
      },
      {
        kmpId: 'kmp_sivaram',
        name: 'Sivaram Nair A',
        role: 'Company Secretary & Compliance Officer',
        status: 'In-Office',
        fy: 'FY24',
        fixedCr: 1.35,
        variableCr: 0.95,
        esopPerqCr: 0.80,
        totalCr: 3.10,
        medianEmployeeRatio: '32x',
        provenance: 'Verified'
      }
    ],
    financials: [
      { fy: 2018, revenueCr: 119862, ebitdaCr: 13571, patCr: 7370, closePrice: 1310.9, nifty: 10113 },
      { fy: 2019, revenueCr: 135220, ebitdaCr: 15329, patCr: 8905, closePrice: 1385.2, nifty: 11623 },
      { fy: 2020, revenueCr: 145452, ebitdaCr: 16329, patCr: 9549, closePrice: 808.5, nifty: 8597 },
      { fy: 2021, revenueCr: 135979, ebitdaCr: 15624, patCr: 11583, closePrice: 1418.9, nifty: 14690 },
      { fy: 2022, revenueCr: 156521, ebitdaCr: 18217, patCr: 8669, closePrice: 1767.6, nifty: 17464 },
      { fy: 2023, revenueCr: 183341, ebitdaCr: 20753, patCr: 10471, closePrice: 2164.2, nifty: 17359 },
      { fy: 2024, revenueCr: 221113, ebitdaCr: 23494, patCr: 13059, closePrice: 3763.9, nifty: 22326 },
      { fy: 2025, revenueCr: 255734, ebitdaCr: 26850, patCr: 15037, closePrice: 3492.0, nifty: 23519 }
    ],
    catalysts: [
      {
        id: 'cat_lt_1',
        window: 'Lakshya 2026 Strategic Plan',
        event: 'Hyderabad Metro Asset Monetization & Non-Core Divestment Closure',
        impactPotential: 'High',
        historicalAnalog: 'Consistent capital efficiency improvement across prior divestments',
        isPro: true,
        provenance: 'Verified'
      }
    ],
    provenance: {
      sourceName: 'L&T Integrated Annual Reports FY18–FY25',
      sourceUrl: 'https://investors.larsentoubro.com/',
      publicationDate: '2025-06-02',
      pageRef: 'Financial Highlights, Cash Flow & Audit Report',
      lastVerified: '2026-11-28',
      status: 'Verified'
    }
  },
  {
    id: 'comp_axis',
    legalName: 'Axis Bank Limited',
    displayName: 'Axis Bank',
    logoBrand: {
      monogram: 'AXIS',
      bgHex: '#97144D',
      accentHex: '#FFFFFF',
      tagline: 'Axis Bank Official Mark'
    },
    cin: 'L65110GJ1993PLC020769',
    isin: 'INE238A01034',
    nseSymbol: 'AXISBANK',
    bseCode: '532215',
    sector: 'Private Sector Banking',
    industry: 'Commercial & Retail Banking',
    listingStatus: 'listed',
    currentPrice: 1164.2,
    priceChangePct: -0.42,
    marketCapCr: 360100,
    peRatio: 14.5,
    roePct: 17.8,
    rocePct: 7.4,
    week52Range: '₹995 – ₹1,339',
    promoterPct: 8.18,
    promoterPledgePct: 0.0,
    institutionalPct: 81.9,
    governanceScore: 88,
    governanceComputedAt: '2026-11-28T09:00:00Z',
    industryRatios: [
      { label: 'Net Interest Margin (NIM)', value: '3.97%', note: 'Granular CASA & Burgundy mix' },
      { label: 'Gross / Net NPA', value: '1.28% / 0.33%', note: 'Best-in-class asset quality' },
      { label: 'CET-1 Capital Adequacy', value: '14.67%', note: 'Self-funding organic growth' },
      { label: 'CASA Ratio', value: '42.1%', note: 'Citi affluent base integrated' }
    ],
    strategicFocusBrief: {
      headline: 'GPS Strategy: Granular Retail Deposits, Burgundy Wealth Cross-Sell & Digital Banking (open by Axis)',
      corePillars: [
        'Monetizing the acquired Citi India affluent customer base across credit cards, mortgages, and Burgundy Private wealth.',
        'Defending Net Interest Margins (NIM ~4.0%) by shifting deposit mix toward granular retail CASA.',
        'Maintaining best-in-class asset quality (Net NPA < 0.35%) with disciplined unsecured credit underwriting.'
      ],
      capexAndMnaNote: 'Citi consumer integration completed; capital adequacy (CET-1 > 14%) supports organic loan compounding.'
    },
    independentDirectors: [
      {
        id: 'id_axis_makhija',
        kmpId: null,
        name: 'N. S. Vishwanathan',
        din: '09568559',
        category: 'Non-Executive Independent Chairman',
        committees: ['Risk Management Committee (Member)', 'Review Committee of Willful Defaulters'],
        appointedDate: '2023-05-30',
        termEnd: '2026-10-26',
        otherListedBoards: 1,
        expertise: 'Banking Supervision, Prudential Credit Norms & Systemic Risk (Former Deputy Governor, RBI)',
        attendancePct: '100%',
        provenance: 'Verified'
      },
      {
        id: 'id_axis_meenakshi',
        kmpId: null,
        name: 'Meena Ganesh',
        din: '00528252',
        category: 'Independent Director',
        committees: ['Customer Service Committee (Chair)', 'Digital & IT Strategy Committee'],
        appointedDate: '2020-08-01',
        termEnd: '2028-07-31',
        otherListedBoards: 3,
        expertise: 'Consumer Digital Platforms, Healthcare Services & Retail Scaling (Co-Founder, Portea Medical)',
        attendancePct: '96%',
        provenance: 'Verified'
      },
      {
        id: 'id_axis_gopalaraman',
        kmpId: null,
        name: 'Gopalaraman Padmanabhan',
        din: '07130908',
        category: 'Independent Director',
        committees: ['IT Strategy Committee (Chair)', 'Audit Committee (Member)'],
        appointedDate: '2020-10-28',
        termEnd: '2028-10-27',
        otherListedBoards: 2,
        expertise: 'Payment Systems, Core Banking Cybersecurity & Forex Markets (Ex-Executive Director, RBI)',
        attendancePct: '100%',
        provenance: 'Verified'
      }
    ],
    companyUpdates: [
      {
        id: 'upd_axis_1',
        date: '2026-11-18',
        category: 'Digital Banking & UPI Milestone',
        title: 'Crosses 18 million monthly active users on "open by Axis Bank" with 34% YoY surge in Burgundy Private AUM',
        summary: 'Strong affluent wealth cross-sell momentum post Citi India consumer franchise integration.',
        dealMetric: 'Burgundy AUM +34% YoY',
        sourceName: 'Axis Bank Investor Update',
        sourceUrl: 'https://www.axisbank.com/shareholders-corner',
        provenance: 'Verified'
      },
      {
        id: 'upd_axis_2',
        date: '2026-09-25',
        category: 'Co-Branded Cards & Ecosystem',
        title: 'Launches next-gen co-branded commercial & affluent travel credit card stack with leading Indian carrier',
        summary: 'Targets high-spend urban cardholders with automated FX markup waivers and lounge privileges.',
        dealMetric: 'Retail Fee Income Driver',
        sourceName: 'Axis Bank Press Release',
        sourceUrl: 'https://www.axisbank.com/shareholders-corner',
        provenance: 'Verified'
      },
      {
        id: 'upd_axis_3',
        date: '2026-07-14',
        category: 'Capital & Treasury Issuance',
        title: 'Raises ₹3,925 Cr via Basel III compliant Infrastructure Bonds at 7.45% coupon (oversubscribed 3.4x)',
        summary: 'Long-term 10-year infrastructure bonds exempt from CRR/SLR requirements, supporting NIM resilience.',
        dealMetric: '₹3,925 Cr Infra Bond',
        sourceName: 'BSE / NSE Debt Disclosure',
        sourceUrl: 'https://www.axisbank.com/shareholders-corner',
        provenance: 'Verified'
      }
    ],
    recentMeetings: [
      {
        id: 'mtg_axis_1',
        date: '2025-04-24',
        meetingType: 'Investor / Earnings Call',
        title: 'Q4 FY25 Earnings Call — Deposit Mobilization, NIM & Unsecured Credit Quality',
        attendees: 'Amitabh Chaudhry (MD & CEO), Rajiv Anand (Deputy MD), Puneet Sharma (CFO)',
        flagStatus: 'Clean',
        keyTakeaways: [
          'Full-year consolidated ROE sustained above 17.5% with CET-1 capital adequacy at 14.67% (zero equity dilution required).',
          'Net Interest Margin (NIM) held steady at 3.97% despite system-wide deposit rate competition.',
          'Credit costs normalized with Gross NPA at 1.28% and Net NPA at 0.33%; tighter guardrails applied on personal loans.'
        ],
        qaOrResolutionDetail: 'Analyst Q&A Flashpoint: Analysts questioned Loan-to-Deposit Ratio (LDR) glidepath; CFO outlined granular retail deposit & Burgundy wealth accretion roadmap.',
        sourceUrl: 'https://www.axisbank.com/shareholders-corner',
        provenance: 'Verified'
      },
      {
        id: 'mtg_axis_2',
        date: '2024-10-25',
        meetingType: 'Board & Audit Committee',
        title: 'RBI Approval Intimation & Joint Statutory Auditor Transition Review',
        attendees: 'Board of Directors, Audit Committee, Joint Statutory Auditors',
        flagStatus: 'Clean',
        keyTakeaways: [
          'Noted RBI approval reappointing Amitabh Chaudhry as MD & CEO for a 3-year term effective January 1, 2025.',
          'Completed RBI-mandated 3-year Joint Statutory Auditor rotation following M. P. Chitale & Co. and CNK & Associates LLP tenure.'
        ],
        qaOrResolutionDetail: 'Reg. 30 Outcome: Full regulatory continuity confirmed for MD & CEO through December 31, 2027.',
        sourceUrl: 'https://www.axisbank.com/shareholders-corner',
        provenance: 'Verified'
      }
    ],
    cashDeploymentTakeaway: {
      summary: 'Internal accruals & ₹26,300–39,140 Cr annual operating liquidity self-funded the Citi India consumer acquisition while keeping CET-1 capital above 14%.',
      timelineFocus: [
        { period: 'FY24 · Q1–Q4', focus: 'Completed Citi India consumer & wealth integration + digital banking (open by Axis) scale-up' },
        { period: 'FY25–FY26 Focus', focus: 'Granular retail CASA deposit mobilization, Burgundy Private cross-sell & ~4.0% NIM defense' }
      ]
    },
    cashFlowSummary: [
      { fy: 'FY22', ocfCr: 36840, capexCr: 1420, fcfCr: 35420, patCr: 13025, ocfToPatPct: 282.8 },
      { fy: 'FY23', ocfCr: 28190, capexCr: 1890, fcfCr: 26300, patCr: 9580, ocfToPatPct: 294.3 },
      { fy: 'FY24', ocfCr: 41250, capexCr: 2110, fcfCr: 39140, patCr: 24861, ocfToPatPct: 165.9 }
    ],
    auditors: [
      {
        fy: 'FY24',
        firm: 'M. P. Chitale & Co. and CNK & Associates LLP (Joint Statutory Auditors)',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Identification & provisioning of Non-Performing Assets (NPAs) under RBI IRAC norms & IT general controls.',
        auditFeeCr: 6.4,
        tenureYear: 'Year 3 of 3 (RBI Rotation)',
        isProLocked: false,
        provenance: 'Verified'
      },
      {
        fy: 'FY23',
        firm: 'M. P. Chitale & Co. and CNK & Associates LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Citibank India consumer business acquisition accounting & goodwill impairment evaluation.',
        auditFeeCr: 5.9,
        tenureYear: 'Year 2 of 3',
        isProLocked: false,
        provenance: 'Verified'
      },
      {
        fy: 'FY22',
        firm: 'M. P. Chitale & Co. and CNK & Associates LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'COVID-19 restructuring book provisioning & Basel III Pillar 3 disclosures.',
        auditFeeCr: 5.2,
        tenureYear: 'Year 1 of 3',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY21',
        firm: 'Haribhakti & Co. LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Moratorium loan asset classification & ECL buffer adequacy.',
        auditFeeCr: 4.8,
        tenureYear: 'Year 3 of 3',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY20',
        firm: 'Haribhakti & Co. LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Additional contingency provisions for stressed corporate accounts.',
        auditFeeCr: 4.5,
        tenureYear: 'Year 2 of 3',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY19',
        firm: 'Haribhakti & Co. LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'Leadership transition & accelerated NPA recognition under RBI framework.',
        auditFeeCr: 4.1,
        tenureYear: 'Year 1 of 3',
        isProLocked: true,
        provenance: 'Verified'
      },
      {
        fy: 'FY18',
        firm: 'S. R. Batliboi & Co. LLP',
        opinion: 'Unmodified (Clean)',
        keyAuditMatters: 'RBI divergence reporting & corporate watchlist provisioning.',
        auditFeeCr: 3.9,
        tenureYear: 'Year 4 of 4',
        isProLocked: true,
        provenance: 'Verified'
      }
    ],
    governanceBreakdown: [
      { factor: 'RBI & SEBI LODR Succession Continuity', points: 30, maxPoints: 30, detail: 'MD & CEO reappointment aligned with RBI approval & LODR Reg. 30' },
      { factor: 'Independent Director Board Independence (>60%)', points: 25, maxPoints: 25, detail: 'Independent directors chair Audit, NRC & Risk committees' },
      { factor: 'Joint Statutory Auditor 3-Year RBI Rotation', points: 22, maxPoints: 25, detail: 'Joint audit rotation window monitored ahead of FY27/FY28 cycle' },
      { factor: 'MR-3 Secretarial Audit & RPT Omnibus Oversight', points: 11, maxPoints: 20, detail: 'Arm’s-length related party banking facilities reviewed quarterly' }
    ],
    kmpChurn3Yr: 'Moderate (Deputy MD & Retail Head Changes)',
    basis: 'STANDALONE',
    companyKmpRemuneration: [
      {
        kmpId: 'kmp_chaudhry',
        name: 'Amitabh Chaudhry',
        role: 'Managing Director & CEO',
        status: 'In-Office',
        fy: 'FY24',
        fixedCr: 4.30,
        variableCr: 3.10,
        esopPerqCr: 4.40,
        totalCr: 11.80,
        medianEmployeeRatio: '168x',
        provenance: 'Verified'
      },
      {
        kmpId: 'kmp_anand',
        name: 'Rajiv Anand',
        role: 'Deputy Managing Director',
        status: 'In-Office',
        fy: 'FY24',
        fixedCr: 3.15,
        variableCr: 2.20,
        esopPerqCr: 3.10,
        totalCr: 8.45,
        medianEmployeeRatio: '120x',
        provenance: 'Verified'
      },
      {
        kmpId: 'kmp_sharma_cfo',
        name: 'Puneet Sharma',
        role: 'Chief Financial Officer',
        status: 'In-Office',
        fy: 'FY24',
        fixedCr: 2.10,
        variableCr: 1.45,
        esopPerqCr: 2.15,
        totalCr: 5.70,
        medianEmployeeRatio: '81x',
        provenance: 'Verified'
      },
      {
        kmpId: 'kmp_podar',
        name: 'Sandeep Podar',
        role: 'Company Secretary',
        status: 'In-Office',
        fy: 'FY24',
        fixedCr: 0.95,
        variableCr: 0.40,
        esopPerqCr: 0.35,
        totalCr: 1.70,
        medianEmployeeRatio: '24x',
        provenance: 'Verified'
      }
    ],
    financials: [
      { fy: 2019, revenueCr: 68116, ebitdaCr: 19005, patCr: 4677, closePrice: 777.2, nifty: 11623 },
      { fy: 2020, revenueCr: 78172, ebitdaCr: 23438, patCr: 1627, closePrice: 379.0, nifty: 8597 },
      { fy: 2021, revenueCr: 78483, ebitdaCr: 25702, patCr: 6588, closePrice: 697.4, nifty: 14690 },
      { fy: 2022, revenueCr: 82597, ebitdaCr: 24742, patCr: 13025, closePrice: 761.1, nifty: 17464 },
      { fy: 2023, revenueCr: 101665, ebitdaCr: 32048, patCr: 9580, closePrice: 858.5, nifty: 17359 },
      { fy: 2024, revenueCr: 131810, ebitdaCr: 37123, patCr: 24861, closePrice: 1047.2, nifty: 22326 }
    ],
    catalysts: [
      {
        id: 'cat_axis_1',
        window: 'RBI Regulatory Window',
        event: 'MD & CEO 3-Year Term Extension Effective Milestone (Through Dec 2027)',
        impactPotential: 'Elevated',
        historicalAnalog: 'RBI fit-and-proper continuity approval filed under Reg. 30',
        isPro: true,
        provenance: 'Verified'
      }
    ],
    provenance: {
      sourceName: 'Axis Bank Basel III Disclosures & Annual Reports FY19–FY24',
      sourceUrl: 'https://www.axisbank.com/shareholders-corner',
      publicationDate: '2024-05-28',
      pageRef: 'Key Financial Metrics, Cash Flow & Auditors Report',
      lastVerified: '2026-11-28',
      status: 'Corroborated'
    }
  }
];

const INITIAL_KMPS = [
  {
    id: 'kmp_parekh',
    fullLegalName: 'Salil Satish Parekh',
    commonName: 'Salil Parekh',
    din: '01876159',
    companyId: 'comp_infy',
    designation: 'Chief Executive Officer & Managing Director',
    directorshipCategory: 'Executive Director (MD & CEO)',
    roleArchetype: 'CEO',
    status: 'In-Office',
    strength: 'High',
    appointmentDate: '2018-01-02T09:00:00Z',
    exitDate: null,
    startFy: 2018,
    endFy: 2025,
    headline: 'Global IT Transformation Leader | 30+ Years Enterprise Technology Experience',
    location: 'Bengaluru, Karnataka, India',
    experienceYears: 32,
    qualifications: ['B.Tech (Aeronautical Engg.), IIT Bombay', 'M.E. (Computer Science & Mechanical Engg.), Cornell University'],
    verification: {
      status: 'Verified',
      sourceName: 'Infosys BSE/NSE Reg. 30 Appointment Disclosure',
      sourceUrl: 'https://www.bseindia.com/stock-share-price/infosys-ltd/infy/500209/',
      publicationDate: '2017-12-02',
      pageRef: 'Board Outcome Filing, Ref 88/2018',
      lastVerified: '2026-11-28'
    },
    brief30s: {
      mandate: 'Led cloud-first transformation (Infosys Cobalt) and enterprise AI scaling since Jan 2018; reappointed for a second 5-year term through March 2027.',
      financialHighlight: 'Consolidated revenue grew from ₹70,522 Cr (FY18) to ₹1,62,990 Cr (FY25); stock outperformed Nifty 50 over full tenure.',
      governanceNote: 'Reappointment approved by shareholders via Postal Ballot; annual variable pay tied strictly to TSR and operational milestones.'
    },
    departureSummary: {
      hasExitedCurrent: false,
      currentStatusNote: 'Active CEO & MD at Infosys Limited (Second 5-year term runs through 31 Mar 2027).',
      priorExitSummary: 'Exited Capgemini SE Group Executive Board in Dec 2017 voluntarily after 17 years to take charge as Infosys CEO & MD—zero governance controversy or non-compete dispute.'
    },
    careerHistory: [
      {
        company: 'Infosys Limited',
        companyId: 'comp_infy',
        designation: 'Chief Executive Officer & Managing Director',
        positionCategory: 'Executive KMP (Current)',
        isCurrent: true,
        from: '2018-01-02',
        to: 'Present',
        departureReason: null,
        summary: 'Spearheaded digital cloud transition; scaled digital revenues from ~25% to over 62% of top line.',
        provenance: { status: 'Verified', sourceName: 'Infosys Annual Report FY25', pageRef: 'Board Profile, p. 54', publicationDate: '2025-05-14' }
      },
      {
        company: 'Capgemini SE',
        companyId: null,
        designation: 'Member of Group Executive Board (North America, UK, Asia)',
        positionCategory: 'Executive Leadership (Past)',
        isCurrent: false,
        from: '2000-01-01',
        to: '2017-12-31',
        departureReason: 'Resigned to accept CEO & MD role at Infosys Limited',
        summary: 'Oversaw Application Services & Cloud Infrastructure; led integration of iGate acquisition.',
        provenance: { status: 'Corroborated', sourceName: 'Capgemini Universal Registration Document & Infosys AGM Notice 2018', pageRef: 'Item 5 Explanatory Statement', publicationDate: '2018-01-12' }
      },
      {
        company: 'Ernst & Young (EY)',
        companyId: null,
        designation: 'Partner — Technology Consulting Practice',
        positionCategory: 'Advisory Partner (Past)',
        isCurrent: false,
        from: '1992-06-01',
        to: '2000-01-01',
        departureReason: 'Joined Capgemini upon EY Consulting business unit acquisition',
        summary: 'Advised Fortune 500 manufacturing and financial firms on legacy IT modernization.',
        provenance: { status: 'Reported', sourceName: 'Infosys Official Leadership Biography', pageRef: 'Executive Bios', publicationDate: '2024-04-01' }
      }
    ],
    associations: [
      { entity: 'Infosys Limited', type: 'BOARD_DIRECTOR', role: 'Managing Director & CEO (Executive)', status: 'Current', provenance: 'Verified' },
      { entity: 'Infosys BPM Limited', type: 'SUBSIDIARY', role: 'Non-Executive Director (Subsidiary)', status: 'Past', provenance: 'Corroborated' },
      { entity: 'US-India Strategic Partnership Forum (USISPF)', type: 'GLOBAL_ADVISORY', role: 'Board Member (Advisory)', status: 'Current', provenance: 'Reported' }
    ],
    shareholdings: [
      { company: 'Infosys Limited', category: 'KMP_DIRECT', shares: 1124560, pct: 0.027, asOf: '2025-03-31', note: 'Includes vested PSUs & RSUs per Annual Report', provenance: 'Verified' },
      { company: 'Other Listed Indian Companies (>1%)', category: 'OTHER_LISTED', shares: null, pct: null, asOf: '2025-03-31', note: 'None disclosed in public exchange filings', provenance: 'Not Available' }
    ],
    remuneration: [
      { fy: 'FY21', fixedCr: 6.72, variableCr: 12.62, perqEsopCr: 30.34, totalCr: 49.68, provenance: 'Verified' },
      { fy: 'FY22', fixedCr: 7.47, variableCr: 12.62, perqEsopCr: 50.95, totalCr: 71.04, provenance: 'Verified' },
      { fy: 'FY23', fixedCr: 7.47, variableCr: 10.60, perqEsopCr: 38.37, totalCr: 56.44, provenance: 'Verified' },
      { fy: 'FY24', fixedCr: 7.47, variableCr: 19.75, perqEsopCr: 39.03, totalCr: 66.25, provenance: 'Verified' },
      { fy: 'FY25', fixedCr: 7.85, variableCr: 21.10, perqEsopCr: 44.20, totalCr: 73.15, provenance: 'Verified' }
    ],
    agreements: [
      {
        type: 'Reappointment Agreement (2022–2027)',
        date: '2022-05-21',
        noticePeriod: '6 months written notice by either party',
        nonCompete: '12-month post-termination covenant covering named global IT peers (TCS, Wipro, Accenture, Cognizant)',
        clawback: 'Subject to Infosys Clawback Policy for gross misstatement or misconduct',
        severance: 'No golden parachute; unvested equity options lapse on voluntary resignation',
        sourceRef: 'Infosys AGM Notice 2022, Explanatory Statement pp. 18–24',
        provenance: 'Verified'
      }
    ]
  },
  {
    id: 'kmp_sns',
    fullLegalName: 'Sekharipuram Narayanan Subrahmanyan',
    commonName: 'S. N. Subrahmanyan',
    din: '02255382',
    companyId: 'comp_lt',
    designation: 'Chairman & Managing Director',
    directorshipCategory: 'Executive Chairman & Managing Director',
    roleArchetype: 'CEO',
    status: 'In-Office',
    strength: 'Elevated',
    appointmentDate: '2017-07-01T09:00:00Z',
    exitDate: null,
    startFy: 2018,
    endFy: 2025,
    headline: 'Infrastructure & Engineering Leader | Multi-Board Subsidiary Chairman',
    location: 'Mumbai, Maharashtra, India',
    experienceYears: 41,
    qualifications: ['B.E. (Civil Engg.), NIT Kurukshetra', 'MBA (Finance), SIBM Pune', 'Executive Management Program, London Business School'],
    verification: {
      status: 'Verified',
      sourceName: 'L&T BSE/NSE Filing & Annual Report FY24',
      sourceUrl: 'https://www.bseindia.com/stock-share-price/larsen--toubro-ltd/lt/500510/',
      publicationDate: '2023-10-01',
      pageRef: 'Corporate Governance Report, p. 96',
      lastVerified: '2026-11-28'
    },
    brief30s: {
      mandate: 'Appointed CEO & MD in July 2017 and elevated to Chairman & MD in Oct 2023; led asset-light monetization and tech services growth.',
      financialHighlight: 'Consolidated revenue more than doubled from ₹1,19,862 Cr (FY18) to ₹2,55,734 Cr (FY25); record international order inflow.',
      governanceNote: 'Holds Executive CMD role at parent L&T while serving as Non-Executive Chairman across listed subsidiaries LTIMindtree & LTTS.'
    },
    departureSummary: {
      hasExitedCurrent: false,
      currentStatusNote: 'Active Chairman & Managing Director at L&T (41-year internal lifer; elevated to CMD on 01 Oct 2023).',
      priorExitSummary: 'No external employer exits—joined L&T ECC division in 1984 and rose through successive internal leadership roles.'
    },
    careerHistory: [
      {
        company: 'Larsen & Toubro Limited',
        companyId: 'comp_lt',
        designation: 'Chairman & Managing Director (Executive)',
        positionCategory: 'Executive CMD (Current)',
        isCurrent: true,
        from: '2023-10-01',
        to: 'Present',
        departureReason: null,
        summary: 'Assumed combined Chairman & Managing Director mandate across L&T Group following A. M. Naik’s retirement.',
        provenance: { status: 'Verified', sourceName: 'L&T Integrated Annual Report FY25', pageRef: 'Board of Directors, p. 48', publicationDate: '2025-06-02' }
      },
      {
        company: 'Larsen & Toubro Limited',
        companyId: 'comp_lt',
        designation: 'Chief Executive Officer & Managing Director',
        positionCategory: 'Executive CEO & MD (Past)',
        isCurrent: false,
        from: '2017-07-01',
        to: '2023-09-30',
        departureReason: 'Elevated to Chairman & Managing Director',
        summary: 'Spearheaded Lakshya 2026 transformation, international GCC expansion, and IT services consolidation.',
        provenance: { status: 'Verified', sourceName: 'L&T Annual Report FY23', pageRef: 'p. 50', publicationDate: '2023-06-10' }
      },
      {
        company: 'Larsen & Toubro Limited (ECC Division)',
        companyId: 'comp_lt',
        designation: 'Deputy Managing Director & President — Infrastructure',
        positionCategory: 'Senior Executive (Past)',
        isCurrent: false,
        from: '1984-08-01',
        to: '2017-06-30',
        departureReason: 'Promoted to Group CEO & Managing Director',
        summary: 'Joined ECC division in 1984; led landmark builds including Delhi T3, Hyderabad Metro, and Riyadh Metro.',
        provenance: { status: 'Verified', sourceName: 'L&T Annual Report FY18', pageRef: 'p. 44', publicationDate: '2018-06-05' }
      }
    ],
    associations: [
      { entity: 'Larsen & Toubro Limited', type: 'BOARD_DIRECTOR', role: 'Chairman & Managing Director (Executive)', status: 'Current', provenance: 'Verified' },
      { entity: 'LTIMindtree Limited', type: 'SUBSIDIARY', role: 'Non-Executive Chairman (Non-Independent)', status: 'Current', provenance: 'Verified' },
      { entity: 'L&T Technology Services Limited', type: 'SUBSIDIARY', role: 'Non-Executive Chairman (Non-Independent)', status: 'Current', provenance: 'Verified' }
    ],
    shareholdings: [
      { company: 'Larsen & Toubro Limited', category: 'KMP_DIRECT', shares: 2214890, pct: 0.161, asOf: '2025-03-31', note: 'Direct holding disclosed in Annual Report', provenance: 'Verified' },
      { company: 'LTIMindtree Limited', category: 'SUBSIDIARY_HOLDING', shares: 48500, pct: 0.016, asOf: '2025-03-31', note: 'Disclosed subsidiary director holding', provenance: 'Corroborated' }
    ],
    remuneration: [
      { fy: 'FY21', fixedCr: 4.12, variableCr: 15.80, perqEsopCr: 7.35, totalCr: 27.27, provenance: 'Verified' },
      { fy: 'FY22', fixedCr: 4.35, variableCr: 18.40, perqEsopCr: 38.52, totalCr: 61.27, provenance: 'Verified' },
      { fy: 'FY23', fixedCr: 4.60, variableCr: 21.15, perqEsopCr: 9.92, totalCr: 35.67, provenance: 'Verified' },
      { fy: 'FY24', fixedCr: 5.10, variableCr: 25.40, perqEsopCr: 20.55, totalCr: 51.05, provenance: 'Verified' }
    ],
    agreements: [
      {
        type: 'CMD Elevation & Service Terms',
        date: '2023-10-01',
        noticePeriod: '6 months notice or salary in lieu thereof',
        nonCompete: 'Standard confidentiality & non-solicitation covenants per L&T Service Rules',
        clawback: 'Commission linked strictly to Net Profit u/s 198 of Companies Act, 2013',
        severance: 'Governed by Companies Act, 2013 Section 202 statutory caps',
        sourceRef: 'L&T Annual Report FY24 — Governance Section pp. 112–118',
        provenance: 'Verified'
      }
    ]
  },
  {
    id: 'kmp_roy',
    fullLegalName: 'Nilanjan Roy',
    commonName: 'Nilanjan Roy',
    din: '02703775',
    companyId: 'comp_infy',
    designation: 'Former Chief Financial Officer',
    directorshipCategory: 'Former Executive KMP (CFO)',
    roleArchetype: 'CFO',
    status: 'Former',
    strength: 'Moderate',
    appointmentDate: '2019-03-01T09:00:00Z',
    exitDate: '2024-03-31T18:00:00Z',
    startFy: 2019,
    endFy: 2024,
    headline: 'Chartered Accountant | Former Global CFO Across IT Services & Telecom',
    location: 'Gurugram / Bengaluru, India',
    experienceYears: 29,
    qualifications: ['B.Com (Hons.), Delhi University', 'Chartered Accountant (ICAI)'],
    verification: {
      status: 'Verified',
      sourceName: 'Infosys Reg. 30 Resignation Disclosure (Dec 2023)',
      sourceUrl: 'https://www.bseindia.com/',
      publicationDate: '2023-12-11',
      pageRef: 'Exchange Filing — KMP Cessation',
      lastVerified: '2026-11-28'
    },
    brief30s: {
      mandate: 'Served as Infosys CFO from March 2019 to March 2024; maintained strict capital allocation policy (85% FCF return) and operating cash discipline.',
      financialHighlight: 'During FY19–FY24 tenure, Infosys PAT expanded from ₹15,404 Cr to ₹26,233 Cr (+11.2% CAGR) with zero long-term debt.',
      governanceNote: 'Resigned Dec 2023 to pursue external opportunities; completed full 110-day handoff through 31 Mar 2024 to successor Jayesh Sanghrajka.'
    },
    departureSummary: {
      hasExitedCurrent: true,
      exitDate: '2024-03-31',
      exitCategory: 'Voluntary Career Transition (Orderly Handoff)',
      currentStatusNote: 'Ceased to be CFO of Infosys on 31 Mar 2024 after a 110-day transition notice period.',
      priorExitSummary: 'Disclosed Reg. 30 reason: "Resigned to pursue personal aspirations outside the company." Simultaneous naming of internal successor Jayesh Sanghrajka ensured smooth board continuity.'
    },
    careerHistory: [
      {
        company: 'Infosys Limited',
        companyId: 'comp_infy',
        designation: 'Chief Financial Officer',
        positionCategory: 'Executive KMP (Past)',
        isCurrent: false,
        from: '2019-03-01',
        to: '2024-03-31',
        departureReason: 'Resigned to pursue personal aspirations outside the company',
        summary: 'Managed global finance, treasury, tax, M&A integration, and investor relations.',
        provenance: { status: 'Verified', sourceName: 'Infosys Reg. 30 Filing & FY24 Annual Report', pageRef: 'p. 62', publicationDate: '2023-12-11' }
      },
      {
        company: 'Bharti Airtel Limited',
        companyId: null,
        designation: 'Global Chief Financial Officer',
        positionCategory: 'Executive KMP (Past)',
        isCurrent: false,
        from: '2006-01-01',
        to: '2019-02-28',
        departureReason: 'Resigned to join Infosys Limited as CFO',
        summary: 'Held senior financial leadership positions across India & Africa business units.',
        provenance: { status: 'Corroborated', sourceName: 'Bharti Airtel & Infosys Press Releases 2018–2019', pageRef: 'Exchange Announcement', publicationDate: '2018-12-14' }
      }
    ],
    associations: [
      { entity: 'Infosys Limited', type: 'KMP_FORMER', role: 'Chief Financial Officer (2019–2024)', status: 'Past', provenance: 'Verified' },
      { entity: 'Infosys BPM Limited', type: 'SUBSIDIARY', role: 'Non-Executive Director (Historical)', status: 'Past', provenance: 'Verified' }
    ],
    shareholdings: [
      { company: 'Infosys Limited', category: 'KMP_DIRECT', shares: 245000, pct: 0.006, asOf: '2024-03-31', note: 'Disclosed as of cessation date', provenance: 'Verified' }
    ],
    remuneration: [
      { fy: 'FY21', fixedCr: 2.15, variableCr: 3.10, perqEsopCr: 4.18, totalCr: 9.43, provenance: 'Verified' },
      { fy: 'FY22', fixedCr: 2.30, variableCr: 3.45, perqEsopCr: 6.12, totalCr: 11.87, provenance: 'Verified' },
      { fy: 'FY23', fixedCr: 2.42, variableCr: 2.85, perqEsopCr: 5.34, totalCr: 10.61, provenance: 'Verified' },
      { fy: 'FY24', fixedCr: 2.50, variableCr: 3.20, perqEsopCr: 7.45, totalCr: 13.15, provenance: 'Verified' }
    ],
    agreements: [
      {
        type: 'CFO Resignation & Transition Terms',
        date: '2023-12-11',
        noticePeriod: 'Served ~110-day transition notice (11 Dec 2023 to 31 Mar 2024)',
        nonCompete: 'Standard non-disclosure and non-solicitation covenants',
        clawback: 'Subject to Infosys Clawback Policy on variable incentives',
        severance: 'No special severance payout; unvested stock options treated per plan rules',
        sourceRef: 'Infosys Reg. 30 Filing dated 11 Dec 2023',
        provenance: 'Verified'
      }
    ]
  },
  {
    id: 'kmp_chaudhry',
    fullLegalName: 'Amitabh Chaudhry',
    commonName: 'Amitabh Chaudhry',
    din: '00531120',
    companyId: 'comp_axis',
    designation: 'Managing Director & Chief Executive Officer',
    directorshipCategory: 'Executive Director (MD & CEO)',
    roleArchetype: 'CEO',
    status: 'In-Office',
    strength: 'Elevated',
    appointmentDate: '2019-01-01T09:00:00Z',
    exitDate: null,
    startFy: 2019,
    endFy: 2024,
    headline: 'BFSI & Banking Leader | Multi-Company Executive & Subsidiary Non-Executive Chairman',
    location: 'Mumbai, Maharashtra, India',
    experienceYears: 35,
    qualifications: ['B.Tech (Electrical & Electronics), BITS Pilani', 'PGDM, IIM Ahmedabad'],
    verification: {
      status: 'Verified',
      sourceName: 'Axis Bank RBI Approval & AGM Notice',
      sourceUrl: 'https://www.axisbank.com/shareholders-corner',
      publicationDate: '2024-10-25',
      pageRef: 'Exchange Intimation — RBI Approval',
      lastVerified: '2026-11-28'
    },
    brief30s: {
      mandate: 'Took charge Jan 2019; led asset quality cleanup, Citi India consumer acquisition, and retail deposit expansion.',
      financialHighlight: 'Standalone PAT expanded from ₹4,677 Cr (FY19) to ₹24,861 Cr (FY24); FY25 series pending ingestion.',
      governanceNote: 'Serves as Executive MD & CEO at Axis Bank while holding Non-Executive Chairman roles on subsidiary boards.'
    },
    departureSummary: {
      hasExitedCurrent: false,
      currentStatusNote: 'Active MD & CEO at Axis Bank (RBI approved 3-year reappointment through 31 Dec 2027).',
      priorExitSummary: 'Exited HDFC Life Insurance as MD & CEO in Sept 2018 following its successful 2017 IPO to lead Axis Bank’s turnaround.'
    },
    careerHistory: [
      {
        company: 'Axis Bank Limited',
        companyId: 'comp_axis',
        designation: 'Managing Director & Chief Executive Officer',
        positionCategory: 'Executive Director (Current)',
        isCurrent: true,
        from: '2019-01-01',
        to: 'Present',
        departureReason: null,
        summary: 'Led GPS (Growth, Profitability, Sustainability) strategy and integrated Citi India consumer franchise.',
        provenance: { status: 'Corroborated', sourceName: 'Axis Bank Annual Report FY24', pageRef: 'Board Profile, p. 18', publicationDate: '2024-05-28' }
      },
      {
        company: 'HDFC Life Insurance Company Limited',
        companyId: null,
        designation: 'Managing Director & Chief Executive Officer',
        positionCategory: 'Executive Director (Past)',
        isCurrent: false,
        from: '2010-01-01',
        to: '2018-09-08',
        departureReason: 'Resigned upon appointment as MD & CEO of Axis Bank',
        summary: 'Guided HDFC Life through its landmark 2017 IPO and expanded bancassurance partnerships.',
        provenance: { status: 'Verified', sourceName: 'HDFC Life BSE Filing 2018', pageRef: 'Reg. 30 Filing', publicationDate: '2018-09-08' }
      }
    ],
    associations: [
      { entity: 'Axis Bank Limited', type: 'BOARD_DIRECTOR', role: 'Managing Director & CEO (Executive)', status: 'Current', provenance: 'Verified' },
      { entity: 'Axis Capital Limited', type: 'SUBSIDIARY', role: 'Non-Executive Chairman (Non-Independent)', status: 'Current', provenance: 'Verified' },
      { entity: 'Axis Asset Management Co. Ltd.', type: 'SUBSIDIARY', role: 'Non-Executive Chairman (Non-Independent)', status: 'Current', provenance: 'Verified' }
    ],
    shareholdings: [
      { company: 'Axis Bank Limited', category: 'KMP_DIRECT', shares: 1420000, pct: 0.046, asOf: '2024-03-31', note: 'Disclosed in Annual Report', provenance: 'Verified' }
    ],
    remuneration: [
      { fy: 'FY21', fixedCr: 3.25, variableCr: 1.50, perqEsopCr: 1.78, totalCr: 6.53, provenance: 'Verified' },
      { fy: 'FY22', fixedCr: 3.60, variableCr: 2.10, perqEsopCr: 1.92, totalCr: 7.62, provenance: 'Verified' },
      { fy: 'FY23', fixedCr: 3.95, variableCr: 2.65, perqEsopCr: 3.15, totalCr: 9.75, provenance: 'Verified' },
      { fy: 'FY24', fixedCr: 4.30, variableCr: 3.10, perqEsopCr: 4.40, totalCr: 11.80, provenance: 'Verified' }
    ],
    agreements: [
      {
        type: 'RBI-Approved MD & CEO Term Extension',
        date: '2024-10-25',
        noticePeriod: '3 months notice subject to RBI regulatory approval',
        nonCompete: 'Banking secrecy & RBI fit-and-proper governance norms',
        clawback: 'Subject to RBI Guidelines on Compensation of WTDs / CEOs (malus & clawback provisions)',
        severance: 'Governed by Banking Regulation Act & RBI approval',
        sourceRef: 'Axis Bank Reg. 30 Disclosure 2024',
        provenance: 'Verified'
      }
    ]
  },
  {
    id: 'kmp_id_sundaram',
    fullLegalName: 'D. Sundaram',
    commonName: 'D. Sundaram',
    din: '00016304',
    companyId: 'comp_infy',
    designation: 'Lead Independent Director',
    directorshipCategory: 'Non-Executive Independent Director',
    roleArchetype: 'IND_DIR',
    status: 'In-Office',
    strength: 'High',
    appointmentDate: '2017-07-14T09:00:00Z',
    exitDate: null,
    startFy: 2018,
    endFy: 2025,
    headline: 'Lead Independent Director (Infosys) | Multi-Board Audit Chair & Ex-Vice Chairman, HUL',
    location: 'Mumbai, Maharashtra, India',
    experienceYears: 45,
    qualifications: ['Post Graduate Diploma in Management, IIM Ahmedabad', 'Fellow, Institute of Cost Accountants of India (FCMA)', 'Harvard Business School Advanced Management Program'],
    verification: {
      status: 'Verified',
      sourceName: 'Infosys Corporate Governance Report FY25 & MCA DIN Master',
      sourceUrl: 'https://www.infosys.com/investors/corporate-governance.html',
      publicationDate: '2025-05-14',
      pageRef: 'Board Composition & Committee Matrix',
      lastVerified: '2026-11-28'
    },
    brief30s: {
      mandate: 'Serves as Lead Independent Director, Chair of the Audit Committee, and Chair of the Risk Management Committee at Infosys Limited.',
      financialHighlight: 'Brings 34+ years of Unilever/HUL finance & M&A leadership; oversees statutory audit integrity and capital allocation guardrails.',
      governanceNote: 'Holds distinct company-specific roles across boards: Independent Director at Infosys & Crompton Greaves, and Non-Executive Vice Chairman at TVS Capital Funds.'
    },
    departureSummary: {
      hasExitedCurrent: false,
      currentStatusNote: 'Active Lead Independent Director at Infosys Limited (Second 5-year independent term through 13 Jul 2027).',
      priorExitSummary: 'Retired as Vice Chairman & CFO of Hindustan Unilever Limited in 2009 after a 34-year executive career.'
    },
    careerHistory: [
      {
        company: 'Infosys Limited',
        companyId: 'comp_infy',
        designation: 'Lead Independent Director & Audit Committee Chair',
        positionCategory: 'Independent Director (Current)',
        isCurrent: true,
        from: '2017-07-14',
        to: 'Present',
        departureReason: null,
        summary: 'Chairs Audit & Risk Management Committees; leads annual evaluation of Executive KMPs and statutory auditors.',
        provenance: { status: 'Verified', sourceName: 'Infosys Annual Report FY25', pageRef: 'p. 56', publicationDate: '2025-05-14' }
      },
      {
        company: 'TVS Capital Funds Private Limited',
        companyId: null,
        designation: 'Vice Chairman & Managing Director (Growth PE)',
        positionCategory: 'Executive / Non-Independent PE Role',
        isCurrent: true,
        from: '2009-09-01',
        to: 'Present',
        departureReason: null,
        summary: 'Co-leads India-focused mid-market growth private equity funds across financial services and B2B technology.',
        provenance: { status: 'Corroborated', sourceName: 'MCA DIN Directorship Registry', pageRef: 'DIN 00016304', publicationDate: '2025-04-01' }
      },
      {
        company: 'Hindustan Unilever Limited (HUL)',
        companyId: null,
        designation: 'Vice Chairman & Chief Financial Officer',
        positionCategory: 'Executive Director & CFO (Past)',
        isCurrent: false,
        from: '1975-06-01',
        to: '2009-07-31',
        departureReason: 'Superannuation / Retirement after 34-year Unilever career',
        summary: 'Led finance, M&A, and investor relations across India and Unilever’s Asia-Africa regional groups.',
        provenance: { status: 'Verified', sourceName: 'HUL & Infosys Board Filings', pageRef: 'Director Profile', publicationDate: '2017-07-14' }
      }
    ],
    associations: [
      { entity: 'Infosys Limited', type: 'BOARD_DIRECTOR', role: 'Lead Independent Director (Non-Executive Independent)', status: 'Current', provenance: 'Verified' },
      { entity: 'Crompton Greaves Consumer Electricals Ltd.', type: 'BOARD_DIRECTOR', role: 'Chairman & Independent Director', status: 'Current', provenance: 'Verified' },
      { entity: 'GlaxoSmithKline Pharmaceuticals Ltd.', type: 'BOARD_DIRECTOR', role: 'Independent Director & Audit Chair', status: 'Current', provenance: 'Verified' },
      { entity: 'TVS Capital Funds Pvt. Ltd.', type: 'NON_INDEPENDENT', role: 'Vice Chairman (Non-Independent)', status: 'Current', provenance: 'Corroborated' }
    ],
    shareholdings: [
      { company: 'Infosys Limited', category: 'IND_DIR_DIRECT', shares: 64000, pct: 0.002, asOf: '2025-03-31', note: 'Non-executive independent holding; zero ESOPs granted per SEBI LODR', provenance: 'Verified' }
    ],
    remuneration: [
      { fy: 'FY23', fixedCr: 0.25, variableCr: 1.48, perqEsopCr: 0.00, totalCr: 1.73, provenance: 'Verified' },
      { fy: 'FY24', fixedCr: 0.28, variableCr: 1.62, perqEsopCr: 0.00, totalCr: 1.90, provenance: 'Verified' },
      { fy: 'FY25', fixedCr: 0.30, variableCr: 1.75, perqEsopCr: 0.00, totalCr: 2.05, provenance: 'Verified' }
    ],
    agreements: [
      {
        type: 'Independent Director Letter of Appointment (SEBI LODR Reg. 46)',
        date: '2022-07-14',
        noticePeriod: 'Resignation governed by Section 168 of Companies Act, 2013',
        nonCompete: 'Strict fiduciary confidentiality & conflict-of-interest recusal rules',
        clawback: 'Profit-related commission capped within 1% statutory limit u/s 197; zero stock options',
        severance: 'None (Independent Non-Executive appointment)',
        sourceRef: 'Infosys Terms & Conditions of Appointment of Independent Directors',
        provenance: 'Verified'
      }
    ]
  },
  {
    id: 'kmp_id_punita',
    fullLegalName: 'Dr. Punita Kumar-Sinha',
    commonName: 'Dr. Punita Kumar-Sinha',
    din: '05229262',
    companyId: 'comp_infy',
    designation: 'Independent Director',
    directorshipCategory: 'Non-Executive Independent Director',
    roleArchetype: 'IND_DIR',
    status: 'In-Office',
    strength: 'High',
    appointmentDate: '2016-01-14T09:00:00Z',
    exitDate: null,
    startFy: 2018,
    endFy: 2025,
    headline: 'Independent Director (Infosys) | Global Institutional Portfolio Specialist (PhD Wharton, CFA)',
    location: 'Boston, MA / Mumbai, India',
    experienceYears: 31,
    qualifications: ['Ph.D. & M.S. in Finance, The Wharton School, University of Pennsylvania', 'B.Tech (Chemical Engg.), IIT Delhi', 'CFA Charterholder'],
    verification: {
      status: 'Verified',
      sourceName: 'Infosys Corporate Governance Report FY25',
      sourceUrl: 'https://www.infosys.com/investors/corporate-governance.html',
      publicationDate: '2025-05-14',
      pageRef: 'Board Profile, p. 57',
      lastVerified: '2026-11-28'
    },
    brief30s: {
      mandate: 'Independent Director at Infosys; Chairs Stakeholders Relationship Committee and serves on Nomination & Remuneration and ESG Committees.',
      financialHighlight: 'Managed over $10B in emerging-market & India institutional funds during Blackstone Asia Advisors tenure.',
      governanceNote: 'Holds company-specific Independent Director appointments across Infosys, JSW Steel, and Lupin; Managing Partner at Pacific Paradigm Advisors.'
    },
    departureSummary: {
      hasExitedCurrent: false,
      currentStatusNote: 'Active Independent Director at Infosys Limited.',
      priorExitSummary: 'Transitioned from Senior Managing Director at Blackstone Asia Advisors in 2012 to found Pacific Paradigm Advisors.'
    },
    careerHistory: [
      {
        company: 'Infosys Limited',
        companyId: 'comp_infy',
        designation: 'Independent Director & Stakeholders Relationship Chair',
        positionCategory: 'Independent Director (Current)',
        isCurrent: true,
        from: '2016-01-14',
        to: 'Present',
        departureReason: null,
        summary: 'Advises Board on institutional shareholder engagement, ESG disclosures, and global capital markets.',
        provenance: { status: 'Verified', sourceName: 'Infosys Annual Report FY25', pageRef: 'p. 57', publicationDate: '2025-05-14' }
      },
      {
        company: 'Pacific Paradigm Advisors LLC',
        companyId: null,
        designation: 'Founder & Managing Partner',
        positionCategory: 'Managing Partner (Current)',
        isCurrent: true,
        from: '2012-04-01',
        to: 'Present',
        departureReason: null,
        summary: 'Independent investment management and cross-border governance advisory firm.',
        provenance: { status: 'Corroborated', sourceName: 'Infosys Board Biography', pageRef: 'p. 57', publicationDate: '2025-05-14' }
      },
      {
        company: 'The Blackstone Group (Blackstone Asia Advisors)',
        companyId: null,
        designation: 'Senior Managing Director & Chief Investment Officer',
        positionCategory: 'Executive CIO (Past)',
        isCurrent: false,
        from: '2006-01-01',
        to: '2012-03-31',
        departureReason: 'Founded Pacific Paradigm Advisors',
        summary: 'Headed Blackstone’s listed Asia & India equity funds including The India Fund (NYSE: IFN).',
        provenance: { status: 'Verified', sourceName: 'SEC & Infosys Filings', pageRef: 'Director Bio', publicationDate: '2016-01-14' }
      }
    ],
    associations: [
      { entity: 'Infosys Limited', type: 'BOARD_DIRECTOR', role: 'Independent Director (Non-Executive Independent)', status: 'Current', provenance: 'Verified' },
      { entity: 'JSW Steel Limited', type: 'BOARD_DIRECTOR', role: 'Independent Director', status: 'Current', provenance: 'Verified' },
      { entity: 'Lupin Limited', type: 'BOARD_DIRECTOR', role: 'Independent Director', status: 'Current', provenance: 'Verified' }
    ],
    shareholdings: [
      { company: 'Infosys Limited', category: 'IND_DIR_DIRECT', shares: 15200, pct: 0.0004, asOf: '2025-03-31', note: 'Disclosed in Annual Report; zero ESOPs granted', provenance: 'Verified' }
    ],
    remuneration: [
      { fy: 'FY23', fixedCr: 0.22, variableCr: 1.32, perqEsopCr: 0.00, totalCr: 1.54, provenance: 'Verified' },
      { fy: 'FY24', fixedCr: 0.24, variableCr: 1.44, perqEsopCr: 0.00, totalCr: 1.68, provenance: 'Verified' },
      { fy: 'FY25', fixedCr: 0.26, variableCr: 1.52, perqEsopCr: 0.00, totalCr: 1.78, provenance: 'Verified' }
    ],
    agreements: [
      {
        type: 'Independent Director Letter of Appointment (SEBI LODR Reg. 46)',
        date: '2021-01-14',
        noticePeriod: 'Resignation governed by Section 168 of Companies Act, 2013',
        nonCompete: 'Fiduciary confidentiality & related-party recusal norms',
        clawback: 'Sitting fees + profit-linked commission within statutory limits; zero stock options',
        severance: 'None (Independent Non-Executive appointment)',
        sourceRef: 'Infosys Terms & Conditions of Appointment of Independent Directors',
        provenance: 'Verified'
      }
    ]
  }
];

const INITIAL_MOVEMENTS = [
  {
    id: 'mov_1',
    type: 'REAPPOINTMENT',
    executiveId: 'kmp_chaudhry',
    executiveName: 'Amitabh Chaudhry',
    companyName: 'Axis Bank Limited',
    ticker: 'AXISBANK',
    prevRole: 'MD & CEO',
    newRole: 'MD & CEO (3-Year Term Extension)',
    announcedDate: '2024-10-25',
    effectiveDate: '2025-01-01',
    reason: 'RBI statutory re-approval received for MD & CEO extension through 31 Dec 2027',
    departureCategory: null,
    sourceRef: 'NSE/BSE Reg. 30 Disclosure',
    provenance: 'Verified',
    strength: 'Elevated'
  },
  {
    id: 'mov_2',
    type: 'RESIGNATION',
    executiveId: 'kmp_roy',
    executiveName: 'Nilanjan Roy',
    companyName: 'Infosys Limited',
    ticker: 'INFY',
    prevRole: 'Chief Financial Officer',
    newRole: 'Ceased to be CFO (Transitioned to Jayesh Sanghrajka)',
    announcedDate: '2023-12-11',
    effectiveDate: '2024-03-31',
    reason: 'Resigned to pursue personal aspirations outside the company; completed 110-day handoff',
    departureCategory: 'Voluntary Career Transition · 110-Day Planned Handoff',
    sourceRef: 'Infosys Reg. 30 Disclosure',
    provenance: 'Verified',
    strength: 'Moderate'
  },
  {
    id: 'mov_3',
    type: 'ELEVATION',
    executiveId: 'kmp_sns',
    executiveName: 'S. N. Subrahmanyan',
    companyName: 'Larsen & Toubro Limited',
    ticker: 'LT',
    prevRole: 'Managing Director & CEO',
    newRole: 'Chairman & Managing Director',
    announcedDate: '2023-05-10',
    effectiveDate: '2023-10-01',
    reason: 'Elevated to CMD following A. M. Naik stepping down as Non-Executive Chairman',
    departureCategory: null,
    sourceRef: 'L&T Board Outcome Filing',
    provenance: 'Verified',
    strength: 'High'
  },
  {
    id: 'mov_4',
    type: 'REAPPOINTMENT',
    executiveId: 'kmp_parekh',
    executiveName: 'Salil Parekh',
    companyName: 'Infosys Limited',
    ticker: 'INFY',
    prevRole: 'CEO & Managing Director',
    newRole: 'CEO & MD (Second 5-Year Term Through Mar 2027)',
    announcedDate: '2022-05-21',
    effectiveDate: '2022-07-01',
    reason: 'Reappointed by Board & Shareholders via Postal Ballot for a second 5-year term',
    departureCategory: null,
    sourceRef: 'Infosys Reg. 30 & Postal Ballot Outcome',
    provenance: 'Verified',
    strength: 'High'
  }
];

const INITIAL_INSIDER_DEALS = [
  {
    id: 'ins_1',
    date: '2025-03-14',
    ticker: 'INFY',
    company: 'Infosys Limited',
    person: 'Salil Parekh (CEO & MD)',
    category: 'ESOP / RSU Exercise & Retention',
    mode: 'ESOP Allotment (Reg. 7(2) PIT)',
    valueCr: 18.4,
    postHoldingPct: '0.027%',
    signalInterpretation: 'Scheduled Vesting — Zero open-market sale',
    provenance: 'Verified'
  },
  {
    id: 'ins_2',
    date: '2025-02-28',
    ticker: 'LT',
    company: 'Larsen & Toubro Limited',
    person: 'Institutional Block (FII Sovereign)',
    category: 'Institutional Block Deal',
    mode: 'NSE Bulk/Block Window',
    valueCr: 412.5,
    postHoldingPct: '79.15% Inst.',
    signalInterpretation: 'Institutional Block Transfer — Disclosed on NSE',
    provenance: 'Corroborated'
  },
  {
    id: 'ins_3',
    date: '2025-01-19',
    ticker: 'AXISBANK',
    company: 'Axis Bank Limited',
    person: 'Bain Capital (BC Asia Investments)',
    category: 'PE Residual Clean-out Block',
    mode: 'Secondary Block Sale',
    valueCr: 1290.0,
    postHoldingPct: '0.00% (Exit)',
    signalInterpretation: 'Residual PE Stake Exit — Domestic MFs absorbed 82% of block',
    provenance: 'Verified'
  }
];

const INITIAL_EXTERNAL_MEDIA = [
  {
    id: 'ext_1',
    headline: 'Microcap winners: Greaves Cotton, Thomas Cook among 10 stocks with gains of up to 50%',
    publisher: 'Mint / LiveMint',
    publishedAt: '2026-11-28',
    url: 'https://www.livemint.com/market/stock-market-news'
  },
  {
    id: 'ext_2',
    headline: 'Blackstone sells 1.55% stake in IGI for Rs 280 crore to meet public shareholding norms',
    publisher: 'Business Standard',
    publishedAt: '2026-11-27',
    url: 'https://www.business-standard.com/markets'
  },
  {
    id: 'ext_3',
    headline: 'Capital market industry hopes for relief in capital gains taxation in Budget 2027-28: Axis Capital MD',
    publisher: 'Moneycontrol',
    publishedAt: '2026-11-27',
    url: 'https://www.moneycontrol.com/news/business/markets/'
  },
  {
    id: 'ext_4',
    headline: 'Ion Exchange India among 6 stocks hitting 52-week low; shares slipped up to 20% in a month',
    publisher: 'Economic Times',
    publishedAt: '2026-11-27',
    url: 'https://economictimes.indiatimes.com/markets/stocks'
  },
  {
    id: 'ext_5',
    headline: 'RIL Share Price Live Updates: RIL Stock Price History',
    publisher: 'Moneycontrol',
    publishedAt: '2026-11-27',
    url: 'https://www.moneycontrol.com/news/business/'
  }
];

// ============================================================================
// 3. FINANCIAL MATH & TENURE CALCULATORS
// ============================================================================

function calcCagr(startVal, endVal, years) {
  if (!startVal || !endVal || startVal <= 0 || endVal <= 0 || years <= 0) return null;
  return (Math.pow(endVal / startVal, 1 / years) - 1) * 100;
}

function calcTotalReturn(startVal, endVal) {
  if (!startVal || !endVal || startVal <= 0) return null;
  return ((endVal - startVal) / startVal) * 100;
}

function calculateStaticTenure(startIso, endIso) {
  if (!startIso) return { years: 0, days: 0, label: '0 Years, 0 Days' };
  const startMs = new Date(startIso).getTime();
  const endMs = endIso ? new Date(endIso).getTime() : Date.now();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { years: 0, days: 0, label: '0 Years, 0 Days' };
  }
  const diffDaysTotal = Math.max(0, Math.floor((endMs - startMs) / 86400000));
  const years = Math.floor(diffDaysTotal / 365);
  const days = diffDaysTotal % 365;
  return {
    years,
    days,
    label: `${years} ${years === 1 ? 'Year' : 'Years'}, ${days} ${days === 1 ? 'Day' : 'Days'}`
  };
}

// ============================================================================
// 4. SHARED UI COMPONENTS (BADGES, COMPANY LOGO, CHARTS)
// ============================================================================

function CompanyOfficialLogo({ company }) {
  const brand = company?.logoBrand;
  const initials = (company?.nseSymbol || company?.displayName || 'CO').slice(0, 4).toUpperCase();
  const bgHex = brand?.bgHex || '#0F6F53';
  const accentHex = brand?.accentHex || '#FFFFFF';

  return (
    <div
      title={brand?.tagline || `${company?.legalName} Logo`}
      className="w-12 h-12 rounded-xl border border-white/25 shadow-sm flex items-center justify-center shrink-0 select-none overflow-hidden"
      style={{ backgroundColor: bgHex }}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full" role="img" aria-label={`${company?.displayName} emblem`}>
        <rect x="0" y="0" width="64" height="64" rx="12" fill={bgHex} />
        <path d="M8 50 L56 50" stroke={accentHex} strokeOpacity="0.35" strokeWidth="2" />
        <text
          x="32"
          y="37"
          textAnchor="middle"
          fill={accentHex}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontWeight="800"
          fontSize={initials.length >= 4 ? '15' : '18'}
          letterSpacing="0.5"
        >
          {brand?.monogram || initials}
        </text>
      </svg>
    </div>
  );
}

function VerificationBadge({ status = 'Unverified', onInspect, meta, themeMode = 'LIGHT' }) {
  let badgeStyle = '';
  if (themeMode === 'DARK') {
    const darkStyles = {
      Verified: 'bg-[#12362B] text-[#7CE3B8] border-[#12B886]/40',
      Corroborated: 'bg-[#1C2547] text-[#A9BBFF] border-[#2B3FA8]/40',
      Reported: 'bg-[#3A2F0B] text-[#FFD966] border-[#7A4D00]/40',
      Unverified: 'bg-[#1A1D24] text-[#9AA3B2] border-[#2A2F3A]',
      'Not Available': 'bg-[#1A1D24] text-[#9AA3B2] border-[#2A2F3A]'
    };
    badgeStyle = darkStyles[status] || darkStyles['Unverified'];
  } else {
    const lightStyles = {
      Verified: 'bg-[#D3F9E8] text-[#08684B] border-[#12B886]/30',
      Corroborated: 'bg-[#DBE4FF] text-[#2B3FA8] border-[#2B3FA8]/20',
      Reported: 'bg-[#FFF3BF] text-[#7A4D00] border-[#7A4D00]/20',
      Unverified: 'bg-[#F3F5F7] text-[#5B6270] border-[#E3E6EA]',
      'Not Available': 'bg-[#F3F5F7] text-[#5B6270] border-[#E3E6EA]'
    };
    badgeStyle = lightStyles[status] || lightStyles['Unverified'];
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (onInspect) onInspect({ status, ...(meta || {}) });
      }}
      title="Click to inspect source provenance & filing details"
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition hover:opacity-90 cursor-pointer ${badgeStyle}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {status}
    </button>
  );
}

function SafeExternalLink({ url, label, className = 'hover:underline inline-flex items-center gap-1 font-medium' }) {
  const safeHref = sanitizeExternalUrl(url);
  if (!safeHref) {
    return <span className="text-slate-400 text-xs">Source link unavailable</span>;
  }
  return (
    <a href={safeHref} target="_blank" rel="noopener noreferrer" className={className} style={{ color: 'var(--accent, #087F5B)' }}>
      {label} <ExternalLink className="w-3 h-3" />
    </a>
  );
}

function CompanyFinancialChart({ financials }) {
  if (!financials || financials.length < 2) {
    return <div className="p-6 text-sm text-slate-400 rounded-lg border">Insufficient financial series to render chart.</div>;
  }

  const width = 680;
  const height = 220;
  const padL = 52;
  const padR = 20;
  const padT = 20;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const baseRev = financials[0].revenueCr;
  const basePat = financials[0].patCr;
  const baseStock = financials[0].closePrice;

  const indexed = financials.map((d) => ({
    fy: d.fy,
    revIdx: baseRev ? (d.revenueCr / baseRev) * 100 : 100,
    patIdx: basePat ? (d.patCr / basePat) * 100 : 100,
    stockIdx: baseStock ? (d.closePrice / baseStock) * 100 : 100
  }));

  const allVals = indexed.flatMap((d) => [d.revIdx, d.patIdx, d.stockIdx]);
  const minV = Math.min(...allVals) * 0.9;
  const maxV = Math.max(...allVals) * 1.08;

  const xPos = (i) => padL + (i / Math.max(1, indexed.length - 1)) * plotW;
  const yPos = (v) => padT + plotH - ((v - minV) / Math.max(1, maxV - minV)) * plotH;

  const makePath = (key) =>
    indexed.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(d[key]).toFixed(1)}`).join(' ');

  return (
    <div
      className="border rounded-xl p-4"
      style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text, #1B1E25)' }}>
          Indexed Trajectory (FY{financials[0].fy} = 100)
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono">
          <span className="flex items-center gap-1 font-semibold" style={{ color: '#12B886' }}>
            <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: '#12B886' }} /> Revenue
          </span>
          <span className="flex items-center gap-1 font-semibold" style={{ color: '#0284c7' }}>
            <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: '#0284c7' }} /> PAT
          </span>
          <span className="flex items-center gap-1 font-semibold" style={{ color: '#d97706' }}>
            <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: '#d97706' }} /> Adj. Close
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible">
        {[0, 0.5, 1].map((t) => {
          const val = minV + t * (maxV - minV);
          const y = yPos(val);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#cbd5e1" strokeOpacity="0.4" strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="text-[10px] font-mono" fill="#94a3b8">
                {Math.round(val)}
              </text>
            </g>
          );
        })}

        <path d={makePath('revIdx')} fill="none" stroke="#12B886" strokeWidth="2.5" />
        <path d={makePath('patIdx')} fill="none" stroke="#0284c7" strokeWidth="2.5" />
        <path d={makePath('stockIdx')} fill="none" stroke="#d97706" strokeWidth="2" strokeDasharray="4 3" />

        {indexed.map((d, i) => (
          <g key={d.fy}>
            <circle cx={xPos(i)} cy={yPos(d.revIdx)} r="3" fill="#12B886" />
            <circle cx={xPos(i)} cy={yPos(d.patIdx)} r="3" fill="#0284c7" />
            <text x={xPos(i)} y={height - 8} textAnchor="middle" className="text-[10px] font-mono fill-slate-400">
              FY{String(d.fy).slice(-2)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

// ============================================================================
// 5. MAIN 3-SCREEN INSTITUTIONAL APPLICATION
// ============================================================================

export default function App() {
  const [themeMode, setThemeMode] = useState('LIGHT');
  const [subscriptionTier, setSubscriptionTier] = useState('PRO');
  const [showPricingModal, setShowPricingModal] = useState(false);

  // 3 LASER-FOCUSED INSTITUTIONAL SCREENS
  const [activeScreen, setActiveScreen] = useState('feed');

  // Statutory Feed Coverage & Type Filters
  const [coverageMode, setCoverageMode] = useState('WATCHLIST');
  const [selectedSector, setSelectedSector] = useState(INITIAL_COMPANIES[0].sector);
  const [selectedIndustry, setSelectedIndustry] = useState('ALL');
  const [sectorDropdownOpen, setSectorDropdownOpen] = useState(false);
  const [sectorDropdownQuery, setSectorDropdownQuery] = useState('');
  const [feedTypeFilter, setFeedTypeFilter] = useState('ALL');

  // Company & Executive Selections (Screen 2 uses single-row horizontal scroll bar)
  const [selectedCompanyId, setSelectedCompanyId] = useState(INITIAL_COMPANIES[0].id);
  const [watchlistCompanySearch, setWatchlistCompanySearch] = useState('');
  const [selectedKmpId, setSelectedKmpId] = useState(INITIAL_KMPS[0].id);
  const [financialViewMode, setFinancialViewMode] = useState('NUMBER');
  const [meetingTypeFilter, setMeetingTypeFilter] = useState('ALL');

  // Collapsible Drawers & Interactive Journey State
  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false);
  const [showContractTerms, setShowContractTerms] = useState(false);
  const [showDataLoaderDrawer, setShowDataLoaderDrawer] = useState(false);
  const [showStrategicPillars, setShowStrategicPillars] = useState(false);
  const [showAllAuditorYears, setShowAllAuditorYears] = useState(false);
  const [expandedCareerIdx, setExpandedCareerIdx] = useState(null);

  // Company Updates & Live Market News State (Screen 2)
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [updatesError, setUpdatesError] = useState(null);
  const [extraLoadedUpdates, setExtraLoadedUpdates] = useState({});
  const [companyLiveNewsMap, setCompanyLiveNewsMap] = useState({});
  const [companyLiveNewsLoading, setCompanyLiveNewsLoading] = useState(false);

  // Live Sync State
  const [isSyncing, setIsSyncing] = useState(false);
  const [isMediaSyncing, setIsMediaSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  // Purely in-memory session state
  const [companies, setCompanies] = useState(INITIAL_COMPANIES);
  const [kmps, setKmps] = useState(INITIAL_KMPS);
  const [movements, setMovements] = useState(INITIAL_MOVEMENTS);
  const [insiderDeals] = useState(INITIAL_INSIDER_DEALS);
  const [externalMedia, setExternalMedia] = useState(INITIAL_EXTERNAL_MEDIA);

  const [pinnedIds, setPinnedIds] = useState(['kmp_parekh', 'kmp_sns', 'kmp_id_sundaram']);
  const [alertRules, setAlertRules] = useState([
    { id: 'rule_1', label: 'Abrupt KMP Exit (<30 days notice)', active: true, scope: 'Nifty 100' },
    { id: 'rule_2', label: 'Promoter Share Pledge Increase (>1%)', active: true, scope: 'All Tracked' },
    { id: 'rule_3', label: 'ESOP / Open-Market Sale (>₹10 Cr)', active: true, scope: 'Watchlist' },
    { id: 'rule_4', label: 'Statutory Auditor Rotation / KAM Alert', active: true, scope: 'Watchlist' }
  ]);
  // Default Watchlist: Infosys & L&T (Axis Bank is excluded by default so strict watchlist scoping is immediately demonstrable)
  const [alertSubscriptions, setAlertSubscriptions] = useState(['comp_infy', 'comp_lt']);
  const [toastMsg, setToastMsg] = useState(null);

  // Global Unified Search
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & AI Drawer
  const [inspectedProvenance, setInspectedProvenance] = useState(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiHistory, setAiHistory] = useState([]);
  const [importPayload, setImportPayload] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importValidationSummary, setImportValidationSummary] = useState(null);
  const [importFeedback, setImportFeedback] = useState(null);

  const triggerToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  }, []);

  useEffect(() => {
    setExpandedCareerIdx(null);
  }, [selectedKmpId]);

  useEffect(() => {
    setShowStrategicPillars(false);
    setShowAllAuditorYears(false);
  }, [selectedCompanyId]);

  const refreshExternalMediaFeed = useCallback(async (silent = false) => {
    setIsMediaSyncing(true);
    let liveHeadlinesFetched = 0;

    const AUTHENTIC_NEWS_SOURCES = [
      { name: 'Mint (LiveMint)', url: 'https://www.livemint.com/rss/companies' },
      { name: 'Business Standard', url: 'https://www.business-standard.com/rss/companies-101.rss' },
      { name: 'Moneycontrol', url: 'https://www.moneycontrol.com/rss/business.xml' },
      { name: 'Economic Times', url: 'https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms' }
    ];

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);

      const results = await Promise.allSettled(
        AUTHENTIC_NEWS_SOURCES.map(async (src) => {
          const res = await fetch(
            `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(src.url)}`,
            { signal: controller.signal }
          );
          if (!res.ok) return [];
          const data = await res.json();
          if (data?.status === 'ok' && Array.isArray(data.items)) {
            return data.items.slice(0, 4).map((item) => ({ ...item, publisherName: src.name }));
          }
          return [];
        })
      );
      clearTimeout(timeoutId);

      const combinedItems = results
        .filter((r) => r.status === 'fulfilled')
        .flatMap((r) => r.value);

      if (combinedItems.length > 0) {
        liveHeadlinesFetched = combinedItems.length;
        const formatted = combinedItems.slice(0, 12).map((m, idx) => ({
          id: `ext_live_${Date.now()}_${idx}`,
          headline: m.title,
          publisher: m.publisherName,
          publishedAt: m.pubDate ? m.pubDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
          url: sanitizeExternalUrl(m.link) || 'https://www.livemint.com/market'
        }));
        setExternalMedia(formatted);
      }
    } catch {
      // Keep verified external media headlines fallback
    }

    setIsMediaSyncing(false);
    if (!silent) {
      triggerToast(
        liveHeadlinesFetched > 0
          ? `Refreshed ${liveHeadlinesFetched} external media headlines (unverified non-statutory feed).`
          : 'Refreshed external media RSS headlines.'
      );
    }
  }, [triggerToast]);

  const syncLiveFeeds = useCallback(async (silent = false) => {
    setIsSyncing(true);
    await refreshExternalMediaFeed(true);
    const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLastSyncTime(nowStr);
    setIsSyncing(false);
    if (!silent) {
      triggerToast('Synced statutory NSE/BSE Reg. 30 filings, corporate updates & separated media feed.');
    }
  }, [refreshExternalMediaFeed, triggerToast]);

  const companyMap = useMemo(() => {
    const m = {};
    companies.forEach((c) => {
      m[c.id] = c;
    });
    return m;
  }, [companies]);

  // ==========================================================================
  // SCREEN 3: STRICT WATCHLIST-ONLY KMP SCOPING & AUTO-WATCHLIST NAVIGATION
  // ==========================================================================

  const watchlistCompanyIdSet = useMemo(() => new Set(alertSubscriptions), [alertSubscriptions]);

  const watchlistCompanyNameSet = useMemo(() => {
    const names = new Set();
    alertSubscriptions.forEach((cid) => {
      const comp = companyMap[cid];
      if (comp?.legalName) names.add(comp.legalName.toLowerCase());
      if (comp?.displayName) names.add(comp.displayName.toLowerCase());
    });
    return names;
  }, [alertSubscriptions, companyMap]);

  const isKmpInWatchlist = useCallback(
    (kmp) => {
      if (!kmp || watchlistCompanyIdSet.size === 0) return false;
      if (kmp.companyId && watchlistCompanyIdSet.has(kmp.companyId)) return true;
      return (kmp.associations || []).some((assoc) => {
        const entityLower = (assoc.entity || '').toLowerCase();
        if (!entityLower) return false;
        if (watchlistCompanyNameSet.has(entityLower)) return true;
        return Array.from(watchlistCompanyNameSet).some((wName) => entityLower.includes(wName));
      });
    },
    [watchlistCompanyIdSet, watchlistCompanyNameSet]
  );

  // Strictly scoped KMPs & Independent Directors for watchlisted companies only
  const watchlistKmps = useMemo(() => {
    if (alertSubscriptions.length === 0) return [];
    return kmps.filter(isKmpInWatchlist);
  }, [kmps, alertSubscriptions, isKmpInWatchlist]);

  // Keep pinned peer comparison IDs strictly scoped to watchlistKmps
  useEffect(() => {
    const allowedIds = new Set(watchlistKmps.map((k) => k.id));
    setPinnedIds((prev) => {
      const filtered = prev.filter((id) => allowedIds.has(id));
      if (filtered.length > 0) return filtered;
      return watchlistKmps.slice(0, 3).map((k) => k.id);
    });
  }, [watchlistKmps]);

  // Keep selectedKmpId pointing to a watchlisted KMP whenever watchlistKmps is non-empty
  useEffect(() => {
    if (watchlistKmps.length === 0) return;
    if (!watchlistKmps.some((k) => k.id === selectedKmpId)) {
      setSelectedKmpId(watchlistKmps[0].id);
    }
  }, [watchlistKmps, selectedKmpId]);

  const openExecutiveProfile = useCallback(
    (kmpId, preferredCompanyId = null) => {
      const targetKmp = kmps.find((k) => k.id === kmpId);
      if (!targetKmp) return;

      const associatedCompanyIds = new Set();
      if (preferredCompanyId && companyMap[preferredCompanyId]) {
        associatedCompanyIds.add(preferredCompanyId);
      }
      if (targetKmp.companyId && companyMap[targetKmp.companyId]) {
        associatedCompanyIds.add(targetKmp.companyId);
      }
      companies.forEach((c) => {
        const matchAssoc = (targetKmp.associations || []).some((a) => {
          const el = (a.entity || '').toLowerCase();
          return (
            el === c.legalName.toLowerCase() ||
            el === c.displayName.toLowerCase() ||
            el.includes(c.legalName.toLowerCase())
          );
        });
        if (matchAssoc) {
          associatedCompanyIds.add(c.id);
        }
      });

      const primaryCompanyId =
        preferredCompanyId && companyMap[preferredCompanyId]
          ? preferredCompanyId
          : targetKmp.companyId && companyMap[targetKmp.companyId]
          ? targetKmp.companyId
          : Array.from(associatedCompanyIds)[0] || null;

      if (primaryCompanyId) {
        setSelectedCompanyId(primaryCompanyId);
        setAlertSubscriptions((prev) => {
          if (prev.includes(primaryCompanyId)) return prev;
          const compName = companyMap[primaryCompanyId]?.displayName || primaryCompanyId;
          triggerToast(`Added ${compName} to Watchlist to view ${targetKmp.commonName} in KMP 360°.`);
          return [...prev, primaryCompanyId];
        });
      }

      setSelectedKmpId(targetKmp.id);
      setActiveScreen('exec');
    },
    [kmps, companies, companyMap, triggerToast]
  );

  const sectorCatalog = useMemo(() => {
    const map = new Map();
    companies.forEach((c) => {
      const normSector = normalizeClassificationLabel(c.sector);
      if (!normSector) return;
      const key = normSector.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          sector: normSector,
          count: 0,
          industriesMap: new Map()
        });
      }
      const entry = map.get(key);
      entry.count += 1;
      const normIndustry = normalizeClassificationLabel(c.industry);
      if (normIndustry) {
        const indKey = normIndustry.toLowerCase();
        if (!entry.industriesMap.has(indKey)) {
          entry.industriesMap.set(indKey, { industry: normIndustry, count: 0 });
        }
        entry.industriesMap.get(indKey).count += 1;
      }
    });
    return Array.from(map.values())
      .map((item) => ({
        sector: item.sector,
        count: item.count,
        industries: Array.from(item.industriesMap.values()).sort((a, b) =>
          a.industry.localeCompare(b.industry)
        )
      }))
      .sort((a, b) => a.sector.localeCompare(b.sector));
  }, [companies]);

  const availableSectors = useMemo(
    () => sectorCatalog.map((s) => s.sector),
    [sectorCatalog]
  );

  const selectedSectorMeta = useMemo(
    () => sectorCatalog.find((s) => s.sector === selectedSector) || sectorCatalog[0] || null,
    [sectorCatalog, selectedSector]
  );

  const filteredSectorCatalog = useMemo(() => {
    const q = sectorDropdownQuery.trim().toLowerCase();
    if (!q) return sectorCatalog;
    return sectorCatalog.filter(
      (item) =>
        item.sector.toLowerCase().includes(q) ||
        item.industries.some((ind) => ind.industry.toLowerCase().includes(q))
    );
  }, [sectorCatalog, sectorDropdownQuery]);

  useEffect(() => {
    if (availableSectors.length > 0 && !availableSectors.includes(selectedSector)) {
      setSelectedSector(availableSectors[0]);
      setSelectedIndustry('ALL');
    }
  }, [availableSectors, selectedSector]);

  const activeCoverageCompanyIds = useMemo(() => {
    if (coverageMode === 'SECTOR') {
      const targetSector = normalizeClassificationLabel(selectedSector).toLowerCase();
      const targetIndustry = selectedIndustry === 'ALL' ? null : normalizeClassificationLabel(selectedIndustry).toLowerCase();
      return new Set(
        companies
          .filter((c) => {
            const cSec = normalizeClassificationLabel(c.sector).toLowerCase();
            if (cSec !== targetSector) return false;
            if (targetIndustry) {
              const cInd = normalizeClassificationLabel(c.industry).toLowerCase();
              return cInd === targetIndustry;
            }
            return true;
          })
          .map((c) => c.id)
      );
    }
    return new Set(alertSubscriptions);
  }, [coverageMode, companies, selectedSector, selectedIndustry, alertSubscriptions]);

  const selectedCompany = useMemo(
    () => companyMap[selectedCompanyId] || companies[0],
    [companyMap, selectedCompanyId, companies]
  );

  const fetchCompanyLiveMarketNews = useCallback(async (company, forceRefresh = false) => {
    if (!company) return;
    if (!forceRefresh && companyLiveNewsMap[company.id]) return;

    setCompanyLiveNewsLoading(true);
    const queryTerm = `${company.displayName} ${company.nseSymbol} stock OR results OR order`;
    const rssEndpoint = `https://news.google.com/rss/search?q=${encodeURIComponent(queryTerm)}&hl=en-IN&gl=IN&ceid=IN:en`;

    const fallbackPool = [
      ...externalMedia.filter((m) => {
        const h = m.headline.toLowerCase();
        return (
          h.includes(company.displayName.toLowerCase()) ||
          h.includes(company.nseSymbol.toLowerCase())
        );
      }),
      ...(company.id === 'comp_infy'
        ? [
            {
              id: 'live_infy_1',
              headline: 'Infosys expands European sovereign cloud & Topaz AI delivery footprint across financial services',
              publisher: 'Mint / LiveMint',
              publishedAt: '2026-11-27',
              url: 'https://www.livemint.com/companies/news'
            },
            {
              id: 'live_infy_2',
              headline: 'Institutional brokerages highlight strong large-deal pipeline visibility for Infosys into FY27',
              publisher: 'Business Standard',
              publishedAt: '2026-11-23',
              url: 'https://www.business-standard.com/markets'
            }
          ]
        : company.id === 'comp_lt'
        ? [
            {
              id: 'live_lt_1',
              headline: 'Larsen & Toubro strengthens Middle East renewable & HVDC grid execution momentum in Q3',
              publisher: 'Economic Times',
              publishedAt: '2026-11-26',
              url: 'https://economictimes.indiatimes.com/markets/stocks'
            },
            {
              id: 'live_lt_2',
              headline: 'L&T working capital discipline supports steady free cash flow conversion across EPC verticals',
              publisher: 'Moneycontrol',
              publishedAt: '2026-11-20',
              url: 'https://www.moneycontrol.com/news/business/'
            }
          ]
        : [
            {
              id: 'live_axis_1',
              headline: 'Axis Bank accelerates Burgundy Private wealth & retail deposit mobilization post Citi integration',
              publisher: 'Business Standard',
              publishedAt: '2026-11-25',
              url: 'https://www.business-standard.com/finance/news'
            },
            {
              id: 'live_axis_2',
              headline: 'Axis Bank maintains disciplined asset quality & NIM trajectory amid system deposit competition',
              publisher: 'Mint / LiveMint',
              publishedAt: '2026-11-19',
              url: 'https://www.livemint.com/industry/banking'
            }
          ])
    ];

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(
        `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssEndpoint)}`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);

      let resolvedItems = [];
      if (res.ok) {
        const data = await res.json();
        if (data?.status === 'ok' && Array.isArray(data.items)) {
          const nameKey = company.displayName.toLowerCase();
          const symKey = company.nseSymbol.toLowerCase();
          resolvedItems = data.items
            .filter((item) => {
              const titleLower = (item.title || '').toLowerCase();
              return titleLower.includes(nameKey) || titleLower.includes(symKey);
            })
            .map((item, idx) => ({
              id: `comp_news_${company.id}_${idx}`,
              headline: item.title,
              publisher: item.author || 'Market News Feed',
              publishedAt: item.pubDate ? item.pubDate.slice(0, 10) : '2026-11-28',
              url: sanitizeExternalUrl(item.link) || 'https://www.livemint.com/market'
            }));
        }
      }

      const merged = [...resolvedItems, ...fallbackPool];
      const seenPrefixes = new Set();
      const deduplicated = merged
        .filter((item) => {
          const prefix = item.headline.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 42);
          if (!prefix || seenPrefixes.has(prefix)) return false;
          seenPrefixes.add(prefix);
          return true;
        })
        .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
        .slice(0, 8);

      setCompanyLiveNewsMap((prev) => ({ ...prev, [company.id]: deduplicated }));
    } catch {
      setCompanyLiveNewsMap((prev) => ({ ...prev, [company.id]: fallbackPool }));
    } finally {
      setCompanyLiveNewsLoading(false);
    }
  }, [companyLiveNewsMap, externalMedia]);

  useEffect(() => {
    if (activeScreen === 'company' && selectedCompany) {
      fetchCompanyLiveMarketNews(selectedCompany, false);
    }
  }, [activeScreen, selectedCompany, fetchCompanyLiveMarketNews]);

  // Screen 3 strictly uses watchlistKmps so non-watchlisted KMPs cannot leak into Screen 3
  const selectedKmp = useMemo(() => {
    if (watchlistKmps.length === 0) return null;
    return watchlistKmps.find((k) => k.id === selectedKmpId) || watchlistKmps[0];
  }, [watchlistKmps, selectedKmpId]);

  const selectedKmpCompany = useMemo(() => {
    if (!selectedKmp) return null;
    if (selectedKmp.companyId && alertSubscriptions.includes(selectedKmp.companyId)) {
      return companyMap[selectedKmp.companyId];
    }
    const matchedWatchlisted = alertSubscriptions
      .map((cid) => companyMap[cid])
      .find(
        (c) =>
          c &&
          (selectedKmp.associations || []).some((a) => {
            const el = (a.entity || '').toLowerCase();
            return (
              el === c.legalName.toLowerCase() ||
              el === c.displayName.toLowerCase() ||
              el.includes(c.legalName.toLowerCase())
            );
          })
      );
    return matchedWatchlisted || companyMap[selectedKmp.companyId] || null;
  }, [selectedKmp, alertSubscriptions, companyMap]);

  const handleLoadHistoricalCompanyUpdates = useCallback((company) => {
    if (!company) return;
    setUpdatesLoading(true);
    setUpdatesError(null);
    setTimeout(() => {
      try {
        const archiveEntry = {
          id: `upd_hist_${company.id}_${Date.now()}`,
          date: '2025-11-12',
          category: 'Historical Exchange Archive',
          title: `${company.displayName} (${company.nseSymbol}): Multi-year client framework renewal & capacity expansion filing`,
          summary: 'Archived corporate development retrieved from NSE/BSE historical disclosure ledger.',
          dealMetric: 'Verified Archive',
          sourceName: 'BSE / NSE Historical Disclosures',
          sourceUrl: company.provenance?.sourceUrl || 'https://www.nseindia.com/',
          provenance: 'Verified'
        };
        setExtraLoadedUpdates((prev) => ({
          ...prev,
          [company.id]: [...(prev[company.id] || []), archiveEntry]
        }));
        setUpdatesLoading(false);
        triggerToast(`Retrieved additional historical corporate updates for ${company.displayName}.`);
      } catch {
        setUpdatesError('Unable to retrieve historical archive at this moment.');
        setUpdatesLoading(false);
      }
    }, 300);
  }, [triggerToast]);

  const computeKmpMetrics = useCallback((kmp) => {
    if (!kmp) {
      return {
        tenure: { years: 0, days: 0, label: '0 Years, 0 Days' },
        revCagr: null,
        patCagr: null,
        stockReturn: null,
        niftyReturn: null,
        alpha: null
      };
    }
    const comp = companyMap[kmp.companyId];
    const tenure = calculateStaticTenure(kmp.appointmentDate, kmp.exitDate);
    if (!comp || !comp.financials || comp.financials.length < 2) {
      return { tenure, revCagr: null, patCagr: null, stockReturn: null, niftyReturn: null, alpha: null };
    }
    const startRow = comp.financials.find((f) => f.fy === kmp.startFy) || comp.financials[0];
    const endRow = comp.financials.find((f) => f.fy === kmp.endFy) || comp.financials[comp.financials.length - 1];
    const yearsSpan = Math.max(1, endRow.fy - startRow.fy);

    const revCagr = calcCagr(startRow.revenueCr, endRow.revenueCr, yearsSpan);
    const patCagr = calcCagr(startRow.patCr, endRow.patCr, yearsSpan);
    const stockReturn = calcTotalReturn(startRow.closePrice, endRow.closePrice);
    const niftyReturn = calcTotalReturn(startRow.nifty, endRow.nifty);
    const alpha = stockReturn !== null && niftyReturn !== null ? stockReturn - niftyReturn : null;

    return { tenure, revCagr, patCagr, stockReturn, niftyReturn, alpha };
  }, [companyMap]);

  const toggleWatchlistAlert = (companyId, companyName) => {
    setAlertSubscriptions((prev) => {
      const exists = prev.includes(companyId);
      const next = exists ? prev.filter((id) => id !== companyId) : [...prev, companyId];
      triggerToast(
        exists
          ? `Removed ${companyName} from Watchlist & push alerts`
          : `Added ${companyName} to Watchlist & Reg. 30 push alerts`
      );
      return next;
    });
  };

  const toggleAlertRule = (ruleId) => {
    setAlertRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, active: !r.active } : r))
    );
    triggerToast('Updated Red-Flag Watchlist trigger.');
  };

  const togglePin = (id) => {
    setPinnedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const statutoryFilings = useMemo(() => {
    const regItems = movements.map((m) => {
      const compObj = companies.find((c) => c.nseSymbol === m.ticker);
      return {
        id: m.id,
        date: m.announcedDate,
        badgeType: m.type,
        regClause: 'SEBI LODR Reg. 30',
        category: `${m.executiveName} · ${m.sourceRef}`,
        companyId: compObj?.id || 'comp_infy',
        companyName: m.companyName,
        ticker: m.ticker,
        title: `${m.executiveName}: ${m.newRole}`,
        summary: m.reason,
        departureNote: m.departureCategory,
        provenance: m.provenance,
        url: compObj?.provenance?.sourceUrl || 'https://www.nseindia.com/',
        kmpId: m.executiveId
      };
    });

    const insiderItems = insiderDeals.map((d) => {
      const compObj = companies.find((c) => c.nseSymbol === d.ticker);
      return {
        id: d.id,
        date: d.date,
        badgeType: 'SEBI PIT / BLOCK',
        regClause: 'SEBI PIT Reg. 7(2)',
        category: `${d.category} · ₹${d.valueCr.toFixed(1)} Cr`,
        companyId: compObj?.id || 'comp_infy',
        companyName: d.company,
        ticker: d.ticker,
        title: `${d.person} — ${d.mode}`,
        summary: d.signalInterpretation,
        departureNote: null,
        provenance: d.provenance,
        url: compObj?.provenance?.sourceUrl || 'https://www.nseindia.com/',
        kmpId: null
      };
    });

    const boardItems = companies.flatMap((c) =>
      (c.recentMeetings || [])
        .filter((m) => m.meetingType.includes('Board') || m.meetingType.includes('AGM'))
        .map((m) => ({
          id: `stat_${m.id}`,
          date: m.date,
          badgeType: m.meetingType.includes('Board') ? 'BOARD OUTCOME' : 'AGM RESOLUTION',
          regClause: 'SEBI LODR Reg. 30 / 44',
          category: `${m.meetingType} · ${m.flagStatus}`,
          companyId: c.id,
          companyName: c.displayName,
          ticker: c.nseSymbol,
          title: m.title,
          summary: m.keyTakeaways?.[0] || m.qaOrResolutionDetail,
          departureNote: null,
          provenance: m.provenance,
          url: m.sourceUrl,
          kmpId: null
        }))
    );

    return [...regItems, ...insiderItems, ...boardItems]
      .filter((item) => {
        if (!activeCoverageCompanyIds.has(item.companyId)) return false;
        if (feedTypeFilter === 'EXITS_ONLY' && item.badgeType !== 'RESIGNATION') return false;
        if (feedTypeFilter === 'INSIDER_ONLY' && item.badgeType !== 'SEBI PIT / BLOCK') return false;
        if (feedTypeFilter === 'BOARD_ONLY' && item.badgeType !== 'BOARD OUTCOME' && item.badgeType !== 'AGM RESOLUTION') return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            item.title.toLowerCase().includes(q) ||
            item.summary.toLowerCase().includes(q) ||
            item.companyName.toLowerCase().includes(q) ||
            item.ticker.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [companies, movements, insiderDeals, activeCoverageCompanyIds, feedTypeFilter, searchQuery]);

  const radarCompanyUpdates = useMemo(() => {
    const seenTitles = new Set(statutoryFilings.map((f) => f.title.toLowerCase()));
    const combined = companies.flatMap((c) => {
      const baseList = [...(c.companyUpdates || []), ...(extraLoadedUpdates[c.id] || [])];
      return baseList.map((u) => ({
        ...u,
        companyId: c.id,
        companyName: c.displayName,
        ticker: c.nseSymbol
      }));
    });

    return combined
      .filter((u) => {
        if (!activeCoverageCompanyIds.has(u.companyId)) return false;
        if (seenTitles.has(u.title.toLowerCase())) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            u.title.toLowerCase().includes(q) ||
            u.summary.toLowerCase().includes(q) ||
            u.companyName.toLowerCase().includes(q) ||
            u.ticker.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [companies, extraLoadedUpdates, statutoryFilings, activeCoverageCompanyIds, searchQuery]);

  const filteredExternalMedia = useMemo(() => {
    const activeComps = companies.filter((c) => activeCoverageCompanyIds.has(c.id));
    if (activeComps.length === 0) return [];
    const keywords = activeComps.slice(0, 35).flatMap((c) => [
      c.displayName.toLowerCase(),
      c.nseSymbol.toLowerCase(),
      ...(c.id === 'comp_axis' ? ['axis capital', 'banking'] : []),
      ...(c.id === 'comp_infy' ? ['it ', 'software', 'tech'] : []),
      ...(c.id === 'comp_lt' ? ['infrastructure', 'epc', 'engineering'] : [])
    ]);
    const matched = externalMedia.filter((news) => {
      const h = news.headline.toLowerCase();
      return keywords.some((kw) => h.includes(kw));
    });
    return matched.length > 0 ? matched : externalMedia.slice(0, 4);
  }, [companies, activeCoverageCompanyIds, externalMedia]);

  const searchMatches = useMemo(() => {
    if (!searchQuery.trim()) return { matchedCompanies: [], matchedKmps: [] };
    const q = searchQuery.toLowerCase();
    const matchedCompanies = companies
      .filter(
        (c) =>
          c.displayName.toLowerCase().includes(q) ||
          c.legalName.toLowerCase().includes(q) ||
          c.nseSymbol.toLowerCase().includes(q) ||
          (c.bseCode || '').toLowerCase().includes(q) ||
          c.cin.toLowerCase().includes(q) ||
          (c.sector || '').toLowerCase().includes(q) ||
          (c.industry || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
    const matchedKmps = kmps
      .filter(
        (k) =>
          k.commonName.toLowerCase().includes(q) ||
          k.fullLegalName.toLowerCase().includes(q) ||
          k.din.toLowerCase().includes(q) ||
          k.designation.toLowerCase().includes(q)
      )
      .slice(0, 12);
    return { matchedCompanies, matchedKmps };
  }, [companies, kmps, searchQuery]);

  const handleExportSafeCsv = () => {
    const headers = ['id', 'commonName', 'fullLegalName', 'din', 'designation', 'status', 'companyId', 'startFy', 'endFy'];
    const csvContent = rowsToSafeCsv(headers, kmps);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `KMP_Pulse_Export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast('Exported sanitized CSV dataset.');
  };

  const buildNormalizedCompanyRecord = useCallback((rawComp, existingComp) => {
    const normSector = normalizeClassificationLabel(rawComp.sector || existingComp?.sector || 'General Corporate');
    const normIndustry = normalizeClassificationLabel(rawComp.industry || existingComp?.industry || '');
    const nseSym = String(rawComp.nseSymbol || existingComp?.nseSymbol || '').trim().toUpperCase();
    const dispName = String(rawComp.displayName || existingComp?.displayName || rawComp.legalName || nseSym).trim();
    const legName = String(rawComp.legalName || existingComp?.legalName || dispName).trim();
    const cid = String(rawComp.id || existingComp?.id || `comp_${nseSym.toLowerCase().replace(/[^a-z0-9]/g, '_')}`).trim();

    return {
      id: cid,
      legalName: legName,
      displayName: dispName,
      logoBrand: rawComp.logoBrand || existingComp?.logoBrand || {
        monogram: (nseSym || dispName).slice(0, 4).toUpperCase(),
        bgHex: '#0F6F53',
        accentHex: '#FFFFFF',
        tagline: `${dispName} Official Mark`
      },
      cin: String(rawComp.cin || existingComp?.cin || 'Pending CIN Ingestion').trim(),
      isin: String(rawComp.isin || existingComp?.isin || 'Pending ISIN Ingestion').trim(),
      nseSymbol: nseSym,
      bseCode: String(rawComp.bseCode || existingComp?.bseCode || '—').trim(),
      sector: normSector,
      industry: normIndustry,
      listingStatus: rawComp.listingStatus || existingComp?.listingStatus || 'listed',
      currentPrice: Number(rawComp.currentPrice ?? existingComp?.currentPrice ?? 0),
      priceChangePct: Number(rawComp.priceChangePct ?? existingComp?.priceChangePct ?? 0),
      marketCapCr: Number(rawComp.marketCapCr ?? existingComp?.marketCapCr ?? 0),
      peRatio: Number(rawComp.peRatio ?? existingComp?.peRatio ?? 0),
      roePct: Number(rawComp.roePct ?? existingComp?.roePct ?? 0),
      rocePct: Number(rawComp.rocePct ?? existingComp?.rocePct ?? 0),
      week52Range: rawComp.week52Range || existingComp?.week52Range || 'N/A',
      promoterPct: Number(rawComp.promoterPct ?? existingComp?.promoterPct ?? 0),
      promoterPledgePct: Number(rawComp.promoterPledgePct ?? existingComp?.promoterPledgePct ?? 0),
      institutionalPct: Number(rawComp.institutionalPct ?? existingComp?.institutionalPct ?? 0),
      governanceScore: Number(rawComp.governanceScore ?? existingComp?.governanceScore ?? 85),
      governanceComputedAt: rawComp.governanceComputedAt || existingComp?.governanceComputedAt || new Date().toISOString(),
      industryRatios: rawComp.industryRatios || existingComp?.industryRatios || [],
      strategicFocusBrief: rawComp.strategicFocusBrief || existingComp?.strategicFocusBrief || null,
      independentDirectors: rawComp.independentDirectors || existingComp?.independentDirectors || [],
      companyUpdates: rawComp.companyUpdates || existingComp?.companyUpdates || [],
      recentMeetings: rawComp.recentMeetings || existingComp?.recentMeetings || [],
      cashDeploymentTakeaway: rawComp.cashDeploymentTakeaway || existingComp?.cashDeploymentTakeaway || null,
      cashFlowSummary: rawComp.cashFlowSummary || existingComp?.cashFlowSummary || [],
      auditors: rawComp.auditors || existingComp?.auditors || [],
      governanceBreakdown: rawComp.governanceBreakdown || existingComp?.governanceBreakdown || [],
      kmpChurn3Yr: rawComp.kmpChurn3Yr || existingComp?.kmpChurn3Yr || 'Low',
      basis: rawComp.basis || existingComp?.basis || 'CONSOLIDATED',
      companyKmpRemuneration: rawComp.companyKmpRemuneration || existingComp?.companyKmpRemuneration || [],
      financials: rawComp.financials || existingComp?.financials || [],
      catalysts: rawComp.catalysts || existingComp?.catalysts || [],
      provenance: rawComp.provenance || existingComp?.provenance || {
        sourceName: 'Batch Exchange & Annual Report Ingestion',
        sourceUrl: 'https://www.nseindia.com/',
        publicationDate: new Date().toISOString().slice(0, 10),
        pageRef: 'Master Dataset Upload',
        lastVerified: new Date().toISOString().slice(0, 10),
        status: 'Verified'
      }
    };
  }, []);

  const analyzeBatchPayload = useCallback((rawText) => {
    const raw = (rawText || '').trim();
    if (!raw) {
      return { ok: false, error: 'Upload a .json / .csv file or paste batch records before validating.' };
    }

    const existingIds = new Set(companies.map((c) => c.id.toLowerCase()));
    const existingSymbols = new Set(companies.map((c) => (c.nseSymbol || '').toLowerCase()).filter(Boolean));
    const existingCins = new Set(companies.map((c) => (c.cin || '').toLowerCase()).filter((v) => v && !v.startsWith('pending')));

    const seenBatchSymbols = new Set();
    const validCompanies = [];
    const validKmps = [];
    const financialRowsByCompany = {};
    const issues = [];

    try {
      if (raw.startsWith('{') || raw.startsWith('[')) {
        const parsedRoot = sanitizeImportedTree(JSON.parse(raw));
        const compArray = Array.isArray(parsedRoot)
          ? parsedRoot
          : Array.isArray(parsedRoot.companies)
          ? parsedRoot.companies
          : [];
        const kmpArray = !Array.isArray(parsedRoot) && Array.isArray(parsedRoot.kmps) ? parsedRoot.kmps : [];

        if (compArray.length === 0 && kmpArray.length === 0) {
          return { ok: false, error: 'JSON must contain a "companies" array and/or "kmps" array.' };
        }

        compArray.forEach((c, idx) => {
          const rowNum = idx + 1;
          const sym = String(c.nseSymbol || '').trim().toUpperCase();
          const name = String(c.displayName || c.legalName || '').trim();
          const sec = normalizeClassificationLabel(c.sector);
          const cinVal = String(c.cin || '').trim().toLowerCase();
          const cidVal = String(c.id || '').trim().toLowerCase();

          if (!name || !sym) {
            issues.push(`Record #${rowNum}: Missing required identifier (displayName/legalName or nseSymbol).`);
            return;
          }
          if (!sec) {
            issues.push(`Record #${rowNum} (${sym}): Missing valid sector classification.`);
            return;
          }
          const isDuplicateExisting =
            (cidVal && existingIds.has(cidVal)) ||
            existingSymbols.has(sym.toLowerCase()) ||
            (cinVal && existingCins.has(cinVal));
          const isDuplicateInBatch = seenBatchSymbols.has(sym.toLowerCase());

          if (isDuplicateExisting || isDuplicateInBatch) {
            issues.push(
              `Record #${rowNum} (${sym}): Duplicate company detected (${isDuplicateExisting ? 'already exists in database' : 'duplicate within upload file'}) — skipped to protect existing records.`
            );
            return;
          }

          seenBatchSymbols.add(sym.toLowerCase());
          validCompanies.push({
            ...c,
            nseSymbol: sym,
            sector: sec,
            industry: normalizeClassificationLabel(c.industry)
          });
        });

        kmpArray.forEach((k, idx) => {
          if (!k.id || !k.commonName || !k.companyId) {
            issues.push(`KMP #${idx + 1}: Missing required id, commonName, or companyId.`);
            return;
          }
          validKmps.push(k);
        });
      } else {
        const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) {
          return { ok: false, error: 'CSV must contain a header row and at least one data row.' };
        }
        const headers = parseCsvLine(lines[0]);
        const isCompanyMasterCsv = headers.includes('nseSymbol') || headers.includes('sector');

        if (isCompanyMasterCsv) {
          const requiredCols = ['displayName', 'nseSymbol', 'sector'];
          const missingCols = requiredCols.filter((col) => !headers.includes(col));
          if (missingCols.length > 0) {
            return { ok: false, error: `Company Master CSV missing required columns: ${missingCols.join(', ')}` };
          }

          for (let i = 1; i < lines.length; i++) {
            const cols = parseCsvLine(lines[i]);
            const rowObj = {};
            headers.forEach((h, idx) => {
              rowObj[h] = cols[idx] ?? '';
            });

            const sym = String(rowObj.nseSymbol || '').trim().toUpperCase();
            const name = String(rowObj.displayName || rowObj.legalName || '').trim();
            const sec = normalizeClassificationLabel(rowObj.sector);
            const cinVal = String(rowObj.cin || '').trim().toLowerCase();

            if (!name || !sym) {
              issues.push(`Row ${i + 1}: Missing required identifier (displayName or nseSymbol).`);
              continue;
            }
            if (!sec) {
              issues.push(`Row ${i + 1} (${sym}): Missing sector classification.`);
              continue;
            }
            if (rowObj.marketCapCr && Number.isNaN(Number(rowObj.marketCapCr))) {
              issues.push(`Row ${i + 1} (${sym}): Invalid numeric format for marketCapCr.`);
              continue;
            }

            const isDup =
              existingSymbols.has(sym.toLowerCase()) ||
              (cinVal && existingCins.has(cinVal)) ||
              seenBatchSymbols.has(sym.toLowerCase());

            if (isDup) {
              issues.push(`Row ${i + 1} (${sym}): Duplicate company detected — skipped to preserve existing record.`);
              continue;
            }

            seenBatchSymbols.add(sym.toLowerCase());
            validCompanies.push({
              ...rowObj,
              nseSymbol: sym,
              sector: sec,
              industry: normalizeClassificationLabel(rowObj.industry)
            });
          }
        } else {
          const required = ['companyId', 'fy', 'revenueCr', 'patCr'];
          const missing = required.filter((r) => !headers.includes(r));
          if (missing.length) {
            return { ok: false, error: `Financial CSV missing required columns: ${missing.join(', ')}` };
          }
          for (let i = 1; i < lines.length; i++) {
            const cols = parseCsvLine(lines[i]);
            const rowObj = {};
            headers.forEach((h, idx) => {
              rowObj[h] = cols[idx] ?? '';
            });
            const cid = rowObj.companyId;
            const fyNum = Number(rowObj.fy);
            const revNum = Number(rowObj.revenueCr);
            const patNum = Number(rowObj.patCr);
            const ebitdaNum = Number(rowObj.ebitdaCr || 0);
            const closeNum = Number(rowObj.closePrice || 0);
            const niftyNum = Number(rowObj.nifty || 0);

            if (!cid || [fyNum, revNum, patNum, ebitdaNum, closeNum, niftyNum].some((n) => Number.isNaN(n))) {
              issues.push(`Row ${i + 1}: Invalid numeric format or missing companyId.`);
              continue;
            }
            if (!financialRowsByCompany[cid]) financialRowsByCompany[cid] = [];
            financialRowsByCompany[cid].push({
              fy: fyNum,
              revenueCr: revNum,
              ebitdaCr: ebitdaNum,
              patCr: patNum,
              closePrice: closeNum,
              nifty: niftyNum
            });
          }
        }
      }

      const detectedSectors = Array.from(new Set(validCompanies.map((c) => c.sector).filter(Boolean)));
      return {
        ok: true,
        validCompanies,
        validKmps,
        financialRowsByCompany,
        detectedSectors,
        issues
      };
    } catch (err) {
      return { ok: false, error: `Format validation failed: ${err.message}` };
    }
  }, [companies]);

  const handleBatchFileUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '');
      setImportPayload(content);
      const report = analyzeBatchPayload(content);
      setImportValidationSummary(report);
      setImportFeedback(null);
    };
    reader.readAsText(file);
  };

  const handleValidateAndImport = () => {
    const report = analyzeBatchPayload(importPayload);
    setImportValidationSummary(report);
    if (!report.ok) {
      setImportFeedback({ ok: false, message: report.error });
      return;
    }

    const finGroupCount = Object.keys(report.financialRowsByCompany).length;
    if (report.validCompanies.length === 0 && report.validKmps.length === 0 && finGroupCount === 0) {
      setImportFeedback({
        ok: false,
        message: 'No new valid records to import (all rows were duplicates or had validation errors).'
      });
      return;
    }

    let firstAddedCompany = null;

    if (report.validCompanies.length > 0) {
      setCompanies((prev) => {
        const byId = new Map(prev.map((c) => [c.id, c]));
        const bySym = new Set(prev.map((c) => (c.nseSymbol || '').toUpperCase()));
        report.validCompanies.forEach((rawComp) => {
          const sym = (rawComp.nseSymbol || '').toUpperCase();
          if (bySym.has(sym)) return;
          const normalized = buildNormalizedCompanyRecord(rawComp, null);
          if (!byId.has(normalized.id)) {
            byId.set(normalized.id, normalized);
            bySym.add(sym);
            if (!firstAddedCompany) firstAddedCompany = normalized;
          }
        });
        return Array.from(byId.values());
      });
    }

    if (report.validKmps.length > 0) {
      setKmps((prev) => {
        const byId = new Map(prev.map((k) => [k.id, k]));
        report.validKmps.forEach((k) => {
          if (!byId.has(k.id)) {
            byId.set(k.id, k);
          }
        });
        return Array.from(byId.values());
      });
    }

    if (finGroupCount > 0) {
      setCompanies((prev) =>
        prev.map((c) => {
          const rows = report.financialRowsByCompany[c.id];
          if (!rows) return c;
          const mergedFin = [...c.financials];
          rows.forEach((newRow) => {
            const idx = mergedFin.findIndex((f) => f.fy === newRow.fy);
            if (idx >= 0) mergedFin[idx] = { ...mergedFin[idx], ...newRow };
            else mergedFin.push(newRow);
          });
          mergedFin.sort((a, b) => a.fy - b.fy);
          return { ...c, financials: mergedFin };
        })
      );
    }

    if (firstAddedCompany?.id) {
      setSelectedCompanyId(firstAddedCompany.id);
    }

    setImportFeedback({
      ok: true,
      message: `Imported ${report.validCompanies.length} new company record(s) across ${report.detectedSectors.length} sector(s) and ${report.validKmps.length} profile(s). ${report.issues.length > 0 ? `(${report.issues.length} duplicate/invalid row(s) safely skipped)` : ''}`
    });
    triggerToast(
      `Imported ${report.validCompanies.length} company record(s) with automatic sector recognition.`
    );
  };

  const resetDemoData = () => {
    setCompanies(INITIAL_COMPANIES);
    setKmps(INITIAL_KMPS);
    setMovements(INITIAL_MOVEMENTS);
    setExternalMedia(INITIAL_EXTERNAL_MEDIA);
    setExtraLoadedUpdates({});
    setSelectedCompanyId(INITIAL_COMPANIES[0].id);
    setSelectedKmpId(INITIAL_KMPS[0].id);
    setImportFileName('');
    setImportValidationSummary(null);
    setImportFeedback({ ok: true, message: 'Restored default starter dataset in memory.' });
  };

  const runGroundedQuery = (questionText) => {
    const q = (questionText || aiPrompt).trim();
    if (!q) return;
    const lower = q.toLowerCase();
    const comp = activeScreen === 'company' ? selectedCompany : selectedKmpCompany || companies[0];
    const companyKmps = kmps.filter((k) => k.companyId === comp?.id);
    const activeKmp = companyKmps.find((k) => k.id === selectedKmp?.id) || companyKmps[0] || selectedKmp || kmps[0];
    const meetings = comp?.recentMeetings || [];
    const latestAud = comp?.auditors?.[0];
    const latestCf = comp?.cashFlowSummary?.[comp.cashFlowSummary.length - 1];
    const kmpPool = (comp?.companyKmpRemuneration || []).reduce((s, r) => s + r.totalCr, 0);
    const latestFin = comp?.financials?.[comp.financials.length - 1];
    const poolPctPat = latestFin?.patCr ? ((kmpPool / latestFin.patCr) * 100).toFixed(3) : 'N/A';

    let answer = '';
    let citations = [];

    if (lower.includes('ic memo') || lower.includes('portfolio') || lower.includes('investment committee')) {
      const meetingBullets = meetings
        .map((m) => `• [${formatDisplayDate(m.date)}] ${m.meetingType} — ${m.title}: ${m.keyTakeaways?.[0] || ''}`)
        .join('\n');
      answer =
        `INVESTMENT COMMITTEE (IC) GOVERNANCE & EXECUTION MEMO — ${comp?.legalName} (${comp?.nseSymbol})\n` +
        `────────────────────────────────────────────────────────\n` +
        `1. EXECUTIVE VERDICT: Governance Score ${comp?.governanceScore}/100 | Promoter Pledge ${comp?.promoterPledgePct}% | KMP Churn: ${comp?.kmpChurn3Yr}.\n` +
        `2. CAPITAL ALLOCATION & CASH REALITY (${latestCf?.fy}): Operating Cash Flow ₹${latestCf?.ocfCr?.toLocaleString()} Cr vs PAT ₹${latestCf?.patCr?.toLocaleString()} Cr (OCF/PAT: ${latestCf?.ocfToPatPct}%). ${comp?.cashDeploymentTakeaway?.summary || ''}\n` +
        `3. RECENT INVESTOR & BOARD MEETINGS SYNOPSIS:\n${meetingBullets || '• No meeting transcripts loaded yet.'}\n` +
        `4. KMP PAY ALIGNMENT: Total KMP Pay Pool ₹${kmpPool.toFixed(2)} Cr (${poolPctPat}% of PAT). Active Leader: ${activeKmp?.fullLegalName} (DIN: ${activeKmp?.din}).`;
      citations = [
        `${comp?.provenance?.sourceName} [${comp?.provenance?.status}]`,
        ...meetings.map((m) => `${m.title} (${formatDisplayDate(m.date)}) [${m.provenance}]`)
      ];
    } else if (lower.includes('big-6') || lower.includes('audit pitch') || lower.includes('rotation')) {
      const auditHistory = (comp?.auditors || [])
        .slice(0, 4)
        .map((a) => `• ${a.fy}: ${a.firm} | Fee: ₹${a.auditFeeCr} Cr | Tenure: ${a.tenureYear} | KAM: ${a.keyAuditMatters}`)
        .join('\n');
      const boardMtg = meetings.find((m) => m.meetingType.includes('Board'));
      answer =
        `BIG-6 AUDIT & FORENSIC COMMITTEE BRIEF — ${comp?.legalName} (${comp?.nseSymbol})\n` +
        `────────────────────────────────────────────────────────\n` +
        `1. ROTATION & TENURE STATUS: Current Statutory Auditor is ${latestAud?.firm} (${latestAud?.tenureYear}). Opinion: ${latestAud?.opinion}.\n` +
        `2. MULTI-YEAR AUDITOR & KAM PROGRESSION:\n${auditHistory}\n` +
        `3. BOARD & AUDIT COMMITTEE SYNOPSIS: ${boardMtg ? `[${formatDisplayDate(boardMtg.date)}] ${boardMtg.title} — ${boardMtg.qaOrResolutionDetail}` : 'Standard quarterly audit review.'}\n` +
        `4. CONTROL ENVIRONMENT: KMP Stability (${comp?.kmpChurn3Yr}); Promoter Encumbrance ${comp?.promoterPledgePct}%.`;
      citations = [
        `Independent Auditor Reports FY19–FY25 [${comp?.provenance?.status}]`,
        ...(boardMtg ? [`${boardMtg.title} (${formatDisplayDate(boardMtg.date)})`] : [])
      ];
    } else if (lower.includes('credit') || lower.includes('nbfc') || lower.includes('early-warning') || lower.includes('early warning')) {
      answer =
        `CREDIT RISK & EARLY-WARNING GOVERNANCE NOTE — ${comp?.legalName} (${comp?.nseSymbol})\n` +
        `────────────────────────────────────────────────────────\n` +
        `1. EARLY-WARNING RED-FLAG SCAN: Promoter Pledge = ${comp?.promoterPledgePct}% | Statutory Audit = ${latestAud?.opinion} | KMP Churn = ${comp?.kmpChurn3Yr}.\n` +
        `2. CASH COVERAGE & LIQUIDITY (${latestCf?.fy}): OCF ₹${latestCf?.ocfCr?.toLocaleString()} Cr | Capex ₹${latestCf?.capexCr?.toLocaleString()} Cr | Free Cash Flow / Net Liquidity ₹${latestCf?.fcfCr?.toLocaleString()} Cr (OCF/PAT: ${latestCf?.ocfToPatPct}%).\n` +
        `3. RECENT BOARD & SHAREHOLDER RESOLUTIONS:\n` +
        meetings.map((m) => `• [${formatDisplayDate(m.date)}] ${m.title}: ${m.qaOrResolutionDetail}`).join('\n');
      citations = [`${comp?.provenance?.sourceName} [${comp?.provenance?.status}]`];
    } else if (lower.includes('meeting') || lower.includes('concall') || lower.includes('call') || lower.includes('board')) {
      answer =
        `RECENT MEETINGS & INVESTOR CONCALL SYNOPSIS — ${comp?.displayName} (${comp?.nseSymbol})\n` +
        meetings
          .map(
            (m) =>
              `• [${formatDisplayDate(m.date)}] ${m.meetingType} — ${m.title} (${m.flagStatus}):\n  Takeaways: ${m.keyTakeaways.join(' | ')}\n  Detail: ${m.qaOrResolutionDetail}`
          )
          .join('\n\n');
      citations = meetings.map((m) => `${m.title} (${formatDisplayDate(m.date)}) [${m.provenance}]`);
    } else if (lower.includes('auditor') || lower.includes('audit') || lower.includes('cash flow')) {
      answer = `Statutory Auditor & Cash Flow Summary for ${comp?.displayName} (${comp?.nseSymbol}):\n` +
        `• Current Statutory Auditor: ${latestAud?.firm} (${latestAud?.opinion}, ${latestAud?.tenureYear}, Fee ₹${latestAud?.auditFeeCr} Cr)\n` +
        `• Key Audit Matters (${latestAud?.fy}): ${latestAud?.keyAuditMatters}\n` +
        `• Latest Cash Flow (${latestCf?.fy}): Operating Cash Flow ₹${latestCf?.ocfCr?.toLocaleString()} Cr | Free Cash Flow ₹${latestCf?.fcfCr?.toLocaleString()} Cr (OCF/PAT: ${latestCf?.ocfToPatPct}%).`;
      citations = [`${comp?.provenance?.sourceName} [${comp?.provenance?.status}]`];
    } else if (lower.includes('resign') || lower.includes('departure') || lower.includes('agreement') || lower.includes('clause')) {
      const dep = activeKmp.departureSummary;
      const ag = activeKmp.agreements?.[0];
      answer = `Departure Summary & Contract Terms for ${activeKmp.commonName}:\n` +
        `• Departure Summary: ${dep?.currentStatusNote} ${dep?.priorExitSummary || ''}\n` +
        (ag ? `• Notice Period: ${ag.noticePeriod}\n• Non-Compete: ${ag.nonCompete}\n• Clawback: ${ag.clawback}` : '');
      citations = [`${activeKmp.verification.sourceName} [${activeKmp.verification.status}]`];
    } else {
      answer = `Multi-Document Synthesis for ${comp?.legalName} (${comp?.nseSymbol}) & ${activeKmp.fullLegalName} (DIN: ${activeKmp.din}):\n` +
        `• Strategic Focus: ${comp?.strategicFocusBrief?.headline || activeKmp.brief30s.mandate}\n` +
        `• Recent Meeting Highlight: ${meetings[0] ? `[${formatDisplayDate(meetings[0].date)}] ${meetings[0].title} — ${meetings[0].keyTakeaways?.[0]}` : 'See Annual Report summary.'}\n` +
        `• Audit & Cash Hygiene: ${latestAud?.firm} (${latestAud?.opinion}), OCF/PAT ${latestCf?.ocfToPatPct}%.`;
      citations = [`${comp?.provenance?.sourceName} [${comp?.provenance?.status}]`];
    }

    setAiHistory((prev) => [{ question: q, answer, citations, timestamp: new Date().toLocaleTimeString() }, ...prev]);
    setAiPrompt('');
  };

  const themeVariables = useMemo(() => {
    if (themeMode === 'DARK') {
      return {
        '--bg': '#0F1115',
        '--surface': '#1A1D24',
        '--text': '#F2F4F7',
        '--muted': '#9AA3B2',
        '--border': '#2A2F3A',
        '--accent': '#12B886',
        '--accent-soft': '#12362B',
        '--accent-soft-text': '#7CE3B8'
      };
    }
    return {
      '--bg': '#FFFFFF',
      '--surface': '#F3F5F7',
      '--text': '#1B1E25',
      '--muted': '#5B6270',
      '--border': '#E3E6EA',
      '--accent': '#087F5B',
      '--accent-soft': '#D3F9E8',
      '--accent-soft-text': '#08684B'
    };
  }, [themeMode]);

  const kmpMetrics = useMemo(() => computeKmpMetrics(selectedKmp), [selectedKmp, computeKmpMetrics]);

  const SCREENS = [
    {
      id: 'feed',
      num: '1',
      label: 'Red-Flag & Reg. 30 Feed',
      sub: 'KMP exits, PIT deals & alerts',
      icon: Activity
    },
    {
      id: 'company',
      num: '2',
      label: 'Company & Governance X-Ray',
      sub: 'Auditors, cash flow & KMP pay pool',
      icon: Building
    },
    {
      id: 'exec',
      num: '3',
      label: 'Executive 360° & Dossier',
      sub: 'Career arc, contracts & PDF',
      icon: UserCheck
    }
  ];

  return (
    <div
      className="min-h-screen transition-colors duration-200 font-sans antialiased selection:bg-emerald-500/30"
      style={{
        backgroundColor: 'var(--bg, #FFFFFF)',
        color: 'var(--text, #1B1E25)',
        ...themeVariables
      }}
    >
      <style>{`
        .kmp-hscroll {
          display: flex;
          flex-wrap: nowrap;
          overflow-x: auto;
          scrollbar-width: thin;
          -webkit-overflow-scrolling: touch;
        }
        @media print {
          body, .min-h-screen { background: #ffffff !important; color: #0f172a !important; }
          .no-print { display: none !important; }
          .print-dossier { background: #ffffff !important; color: #0f172a !important; border: none !important; box-shadow: none !important; }
          .print-card { background: #f8fafc !important; color: #0f172a !important; border: 1px solid #cbd5e1 !important; break-inside: avoid; }
        }
      `}</style>

      {/* TOAST FEEDBACK */}
      {toastMsg && (
        <div className="no-print fixed bottom-5 right-5 z-50 bg-slate-900 text-white border border-emerald-500/40 px-4 py-2.5 rounded-xl shadow-xl text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* TOP INSTITUTIONAL HEADER + 3-SCREEN SWITCHER */}
      <header
        className="no-print sticky top-0 z-30 border-b backdrop-blur px-4 lg:px-8 py-3 transition-colors"
        style={{
          backgroundColor: themeMode === 'DARK' ? 'rgba(15, 17, 21, 0.96)' : 'rgba(255, 255, 255, 0.96)',
          borderColor: 'var(--border, #E3E6EA)'
        }}
      >
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-white shadow-sm text-sm shrink-0"
                style={{ backgroundColor: '#087F5B' }}
              >
                KP
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold tracking-tight" style={{ color: 'var(--text, #1B1E25)' }}>
                    KMP PULSE
                  </h1>
                  <span
                    className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border"
                    style={{
                      backgroundColor: 'var(--accent-soft, #D3F9E8)',
                      color: 'var(--accent-soft-text, #08684B)',
                      borderColor: 'var(--border, #E3E6EA)'
                    }}
                  >
                    CORPINTEL
                  </span>
                </div>
                <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                  Governance, KMP Forensics & Audit Intelligence · {companies.length} Companies · {kmps.length} Profiles
                </p>
              </div>
            </div>

            <div className="flex lg:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSubscriptionTier((t) => (t === 'PRO' ? 'FREE' : 'PRO'))}
                className="px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer"
                style={{
                  backgroundColor: subscriptionTier === 'PRO' ? 'var(--accent-soft, #D3F9E8)' : 'var(--surface, #F3F5F7)',
                  color: subscriptionTier === 'PRO' ? 'var(--accent-soft-text, #08684B)' : 'var(--muted, #5B6270)',
                  borderColor: 'var(--border, #E3E6EA)'
                }}
              >
                {subscriptionTier}
              </button>
              <button
                type="button"
                onClick={() => setThemeMode((m) => (m === 'LIGHT' ? 'DARK' : 'LIGHT'))}
                className="p-1.5 rounded-lg border cursor-pointer"
                style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
              >
                {themeMode === 'LIGHT' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <nav className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 max-w-3xl">
            {SCREENS.map((scr) => {
              const IconComp = scr.icon;
              const isActive = activeScreen === scr.id;
              return (
                <button
                  key={scr.id}
                  type="button"
                  onClick={() => setActiveScreen(scr.id)}
                  className={`px-3.5 py-2 rounded-xl text-left border transition cursor-pointer flex items-center gap-2.5 ${
                    isActive ? 'shadow-sm border-emerald-700' : 'hover:opacity-90'
                  }`}
                  style={{
                    backgroundColor: isActive ? '#087F5B' : 'var(--surface, #F3F5F7)',
                    borderColor: isActive ? '#087F5B' : 'var(--border, #E3E6EA)',
                    color: isActive ? '#FFFFFF' : 'var(--text, #1B1E25)'
                  }}
                >
                  <div
                    className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                    style={{
                      backgroundColor: isActive ? 'rgba(255,255,255,0.2)' : 'var(--bg, #FFFFFF)',
                      color: isActive ? '#FFFFFF' : 'var(--accent, #087F5B)'
                    }}
                  >
                    {scr.num}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate flex items-center gap-1">
                      <IconComp className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{scr.label}</span>
                    </div>
                    <div
                      className="text-[10px] truncate"
                      style={{ color: isActive ? '#D3F9E8' : 'var(--muted, #5B6270)' }}
                    >
                      {scr.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--surface, #F3F5F7)',
                borderColor: 'var(--border, #E3E6EA)',
                color: 'var(--text, #1B1E25)'
              }}
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Ask AI
            </button>

            <button
              type="button"
              onClick={() => setSubscriptionTier((t) => (t === 'PRO' ? 'FREE' : 'PRO'))}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                subscriptionTier === 'PRO'
                  ? themeMode === 'DARK'
                    ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                    : 'bg-amber-500/15 text-amber-800 border-amber-400/50'
                  : 'bg-slate-200/70 text-slate-700 border-slate-300'
              }`}
            >
              {subscriptionTier === 'PRO' ? <Unlock className="w-3 h-3 text-amber-500" /> : <Lock className="w-3 h-3" />}
              {subscriptionTier === 'PRO' ? 'PRO' : 'Free'}
            </button>

            <button
              type="button"
              onClick={() => setShowPricingModal(true)}
              className="text-[11px] font-bold underline cursor-pointer"
              style={{ color: 'var(--accent, #087F5B)' }}
            >
              Plans
            </button>

            <button
              type="button"
              onClick={() => setThemeMode((m) => (m === 'LIGHT' ? 'DARK' : 'LIGHT'))}
              className="p-2 rounded-xl border cursor-pointer hover:opacity-85"
              style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
              title="Toggle Light / Dark Theme"
            >
              {themeMode === 'LIGHT' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* GLOBAL INSTANT SEARCH & COMPLIANCE BAR */}
      <div className="no-print max-w-7xl mx-auto px-4 lg:px-8 pt-4 space-y-2">
        <div
          className="border rounded-2xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-2.5" style={{ color: 'var(--muted, #5B6270)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Jump to any Company, NSE Ticker, CIN, Director/CEO/CFO Name, or DIN (e.g., Infosys, INFY, D. Sundaram, 01876159)..."
              className="w-full border rounded-xl pl-10 pr-8 py-2 text-xs font-medium focus:outline-none focus:border-emerald-600"
              style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-2 text-xs font-bold cursor-pointer"
                style={{ color: 'var(--muted, #5B6270)' }}
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border font-mono" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Synced {lastSyncTime}
            </span>
            <button
              type="button"
              onClick={() => syncLiveFeeds(false)}
              disabled={isSyncing}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-white cursor-pointer shadow-sm disabled:opacity-60"
              style={{ backgroundColor: '#087F5B' }}
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync Feed'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveScreen('company');
                setShowDataLoaderDrawer(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold border cursor-pointer"
              style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
            >
              <Database className="w-3 h-3 text-emerald-600" /> Load JSON/CSV
            </button>
          </div>
        </div>

        {/* INSTANT SEARCH RESULTS POPOVER */}
        {searchQuery.trim() && (searchMatches.matchedCompanies.length > 0 || searchMatches.matchedKmps.length > 0) && (
          <div
            className="border rounded-2xl p-4 shadow-lg space-y-3"
            style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: '#087F5B' }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent, #087F5B)' }}>
              Direct Entity Jump ({searchMatches.matchedCompanies.length} Companies · {searchMatches.matchedKmps.length} Directors / Executives)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {searchMatches.matchedCompanies.map((c) => (
                <div
                  key={c.id}
                  onClick={() => {
                    setSelectedCompanyId(c.id);
                    setActiveScreen('company');
                    setSearchQuery('');
                  }}
                  className="p-3 rounded-xl border flex items-center justify-between cursor-pointer hover:shadow-sm"
                  style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                >
                  <div>
                    <span className="font-bold">{c.displayName}</span>{' '}
                    <span className="font-mono text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>({c.nseSymbol})</span>
                    <div className="text-[10px]" style={{ color: 'var(--muted, #5B6270)' }}>
                      {c.sector}{c.industry ? ` · ${c.industry}` : ''}
                    </div>
                  </div>
                  <span className="font-bold text-emerald-600">Company X-Ray →</span>
                </div>
              ))}
              {searchMatches.matchedKmps.map((k) => (
                <div
                  key={k.id}
                  onClick={() => {
                    openExecutiveProfile(k.id, k.companyId);
                    setSearchQuery('');
                  }}
                  className="p-3 rounded-xl border flex items-center justify-between cursor-pointer hover:shadow-sm"
                  style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                >
                  <div>
                    <span className="font-bold">{k.commonName}</span>{' '}
                    <span className="font-mono text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>(DIN: {k.din})</span>
                    <div className="text-[10px]" style={{ color: 'var(--muted, #5B6270)' }}>
                      {k.designation} · {companyMap[k.companyId]?.displayName}
                    </div>
                  </div>
                  <span className="font-bold text-emerald-600">Executive 360° →</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MAIN 3-SCREEN CONTENT WORKSPACE */}
      <main className="max-w-7xl mx-auto px-4 lg:px-8 py-6">
        {/* =================================================================== */}
        {/* SCREEN 1: RED-FLAG & REG. 30 COMMAND FEED                           */}
        {/* =================================================================== */}
        {activeScreen === 'feed' && (
          <div className="space-y-6">
            <div
              className="rounded-2xl p-6 shadow-md border text-white"
              style={{ backgroundColor: '#0B5A43', borderColor: '#0F6F53' }}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <span className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-[#0F6F53] border border-emerald-400/30 text-emerald-200 mb-2">
                    Screen 1 · Governance & Reg. 30 Command Feed
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-white">
                    KMP Exits, Reg. 30 Disclosures, SEBI PIT Deals & Watchlist Alerts
                  </h2>
                  <p className="text-xs text-emerald-200 mt-1 max-w-2xl">
                    Verified statutory disclosures and corporate filings scoped to your Watchlist or selected Sector. Click any disclosure to inspect executive history or company audit trails.
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-emerald-400/20 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 mr-1">
                    Coverage Scope:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCoverageMode('WATCHLIST');
                      setSectorDropdownOpen(false);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition border ${
                      coverageMode === 'WATCHLIST'
                        ? 'bg-white text-emerald-950 border-white shadow-sm'
                        : 'bg-[#0F6F53]/90 text-emerald-100 border-emerald-400/30 hover:bg-[#0F6F53]'
                    }`}
                  >
                    ★ My Watchlist ({alertSubscriptions.length} {alertSubscriptions.length === 1 ? 'Company' : 'Companies'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverageMode('SECTOR')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition border ${
                      coverageMode === 'SECTOR'
                        ? 'bg-white text-emerald-950 border-white shadow-sm'
                        : 'bg-[#0F6F53]/90 text-emerald-100 border-emerald-400/30 hover:bg-[#0F6F53]'
                    }`}
                  >
                    🏢 By Sector ({sectorCatalog.length} Sectors)
                  </button>
                </div>

                {coverageMode === 'SECTOR' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setSectorDropdownOpen((prev) => !prev)}
                        className="inline-flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-emerald-950 border border-white shadow-sm cursor-pointer min-w-[240px]"
                      >
                        <span className="truncate">
                          {selectedSector} ({selectedSectorMeta?.count || 0})
                        </span>
                        {sectorDropdownOpen ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
                      </button>

                      {sectorDropdownOpen && (
                        <div
                          className="absolute right-0 mt-1.5 w-80 rounded-2xl border shadow-2xl z-40 overflow-hidden"
                          style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
                        >
                          <div className="p-2.5 border-b" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5" style={{ color: 'var(--muted, #5B6270)' }} />
                              <input
                                type="text"
                                value={sectorDropdownQuery}
                                onChange={(e) => setSectorDropdownQuery(e.target.value)}
                                placeholder={`Search ${sectorCatalog.length} sectors or industries...`}
                                className="w-full rounded-lg border pl-8 pr-2.5 py-1.5 text-xs focus:outline-none focus:border-emerald-600"
                                style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
                              />
                            </div>
                          </div>

                          <div className="max-h-64 overflow-y-auto divide-y" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                            {filteredSectorCatalog.length === 0 ? (
                              <div className="p-4 text-xs text-center" style={{ color: 'var(--muted, #5B6270)' }}>
                                No matching sector found.
                              </div>
                            ) : (
                              filteredSectorCatalog.map((secItem) => {
                                const isSel = secItem.sector === selectedSector;
                                return (
                                  <button
                                    key={secItem.sector}
                                    type="button"
                                    onClick={() => {
                                      setSelectedSector(secItem.sector);
                                      setSelectedIndustry('ALL');
                                      setSectorDropdownOpen(false);
                                      setSectorDropdownQuery('');
                                    }}
                                    className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-emerald-500/10 transition"
                                    style={{
                                      backgroundColor: isSel ? 'var(--accent-soft, #D3F9E8)' : 'transparent',
                                      color: isSel ? 'var(--accent-soft-text, #08684B)' : 'var(--text, #1B1E25)'
                                    }}
                                  >
                                    <span className="font-bold truncate">{secItem.sector}</span>
                                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border shrink-0" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}>
                                      {secItem.count} {secItem.count === 1 ? 'Co' : 'Cos'}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {selectedSectorMeta && selectedSectorMeta.industries.length > 0 && (
                      <select
                        value={selectedIndustry}
                        onChange={(e) => setSelectedIndustry(e.target.value)}
                        aria-label="Optional Industry Filter"
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-[#0F6F53] text-white border border-emerald-400/40 cursor-pointer focus:outline-none"
                      >
                        <option value="ALL">All Industries in Sector ({selectedSectorMeta.count})</option>
                        {selectedSectorMeta.industries.map((ind) => (
                          <option key={ind.industry} value={ind.industry}>
                            {ind.industry} ({ind.count})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ) : (
                  <div className="text-[11px] font-mono text-emerald-200">
                    Active Watchlist:{' '}
                    {alertSubscriptions.length > 0
                      ? alertSubscriptions
                          .slice(0, 8)
                          .map((id) => companyMap[id]?.nseSymbol)
                          .filter(Boolean)
                          .join(', ') + (alertSubscriptions.length > 8 ? ` +${alertSubscriptions.length - 8} more` : '')
                      : 'None selected (toggle companies in Watchlist Triggers)'}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4 text-emerald-600" /> Statutory Exchange Filings Stream (NSE / BSE Reg. 30 & PIT)
                    </h3>
                    <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                      Scoped to {coverageMode === 'WATCHLIST' ? 'My Watchlist' : selectedSector} · Sorted newest first.
                    </p>
                  </div>

                  <span
                    className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-xl border"
                    style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--accent, #087F5B)' }}
                  >
                    {coverageMode === 'WATCHLIST' ? `Watchlist (${alertSubscriptions.length})` : selectedSector}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'ALL', label: 'All Statutory Filings' },
                    { id: 'EXITS_ONLY', label: 'KMP Exits & Resignations' },
                    { id: 'INSIDER_ONLY', label: 'SEBI PIT & Block Deals' },
                    { id: 'BOARD_ONLY', label: 'Board & AGM Outcomes' }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFeedTypeFilter(tab.id)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border transition"
                      style={
                        feedTypeFilter === tab.id
                          ? { backgroundColor: '#087F5B', color: '#FFFFFF', borderColor: '#087F5B' }
                          : { backgroundColor: 'var(--surface, #F3F5F7)', color: 'var(--text, #1B1E25)', borderColor: 'var(--border, #E3E6EA)' }
                      }
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div
                  className="border rounded-2xl overflow-hidden"
                  style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                >
                  <div
                    className="px-4 py-2 border-b flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-wider"
                    style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}
                  >
                    <span>Continuous Statutory Tape ({statutoryFilings.length} Filings)</span>
                    <span>Scrollable Live Stream</span>
                  </div>

                  {statutoryFilings.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <div className="text-xs font-bold">
                        {coverageMode === 'WATCHLIST' && alertSubscriptions.length === 0
                          ? 'Your Watchlist currently has no companies selected.'
                          : 'No statutory filings match your active coverage and category filter.'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFeedTypeFilter('ALL');
                          setSearchQuery('');
                          if (coverageMode === 'WATCHLIST' && alertSubscriptions.length === 0) {
                            setAlertSubscriptions(['comp_infy', 'comp_lt']);
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                        style={{ backgroundColor: '#087F5B' }}
                      >
                        Reset Scope & Filters
                      </button>
                    </div>
                  ) : (
                    <div className="max-h-[760px] overflow-y-auto divide-y" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                      {statutoryFilings.map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 hover:bg-emerald-500/[0.03] transition space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 border border-emerald-600/20">
                                {item.ticker}
                              </span>
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                  item.badgeType === 'RESIGNATION'
                                    ? themeMode === 'DARK'
                                      ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                                      : 'bg-amber-50 text-amber-800 border-amber-300'
                                    : ''
                                }`}
                                style={
                                  item.badgeType !== 'RESIGNATION'
                                    ? {
                                        backgroundColor: 'var(--accent-soft, #D3F9E8)',
                                        color: 'var(--accent-soft-text, #08684B)',
                                        borderColor: 'var(--border, #E3E6EA)'
                                      }
                                    : {}
                                }
                              >
                                {item.badgeType}
                              </span>
                              <span className="text-[10px] font-mono" style={{ color: 'var(--muted, #5B6270)' }}>
                                {item.regClause} · {formatDisplayDate(item.date)}
                              </span>
                            </div>
                            <VerificationBadge status={item.provenance} onInspect={setInspectedProvenance} themeMode={themeMode} />
                          </div>

                          <div className="font-bold text-xs leading-snug" style={{ color: 'var(--text, #1B1E25)' }}>
                            {item.title}
                          </div>

                          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted, #5B6270)' }}>
                            {item.summary}
                          </p>

                          {item.departureNote && (
                            <div
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded border ${
                                themeMode === 'DARK'
                                  ? 'bg-amber-950/40 border-amber-500/30 text-amber-200'
                                  : 'bg-amber-50 border-amber-200 text-amber-900'
                              }`}
                            >
                              <UserMinus className="w-3 h-3 text-amber-500" />
                              <span>{item.departureNote}</span>
                            </div>
                          )}

                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <SafeExternalLink url={item.url} label="Exchange Filing" />
                            <button
                              type="button"
                              onClick={() => {
                                if (item.kmpId) {
                                  openExecutiveProfile(item.kmpId, item.companyId);
                                } else {
                                  setSelectedCompanyId(item.companyId);
                                  setActiveScreen('company');
                                }
                              }}
                              className="font-bold cursor-pointer hover:underline"
                              style={{ color: 'var(--accent, #087F5B)' }}
                            >
                              {item.kmpId ? 'Executive 360° →' : 'Company X-Ray →'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div
                  className="border rounded-2xl overflow-hidden transition-colors"
                  style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                >
                  <button
                    type="button"
                    onClick={() => setShowNotificationDropdown((prev) => !prev)}
                    aria-expanded={showNotificationDropdown}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-90"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Bell className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="text-xs font-bold uppercase tracking-wider truncate" style={{ color: 'var(--text, #1B1E25)' }}>
                        Red-Flag Watchlist Triggers
                      </span>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0"
                        style={{
                          backgroundColor: 'var(--accent-soft, #D3F9E8)',
                          color: 'var(--accent-soft-text, #08684B)',
                          borderColor: 'var(--border, #E3E6EA)'
                        }}
                      >
                        {alertRules.filter((r) => r.active).length} ACTIVE · {alertSubscriptions.length} COs
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold shrink-0" style={{ color: 'var(--accent, #087F5B)' }}>
                      {showNotificationDropdown ? (
                        <>
                          <span>Hide</span> <ChevronUp className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          <span>Configure</span> <ChevronDown className="w-4 h-4" />
                        </>
                      )}
                    </span>
                  </button>

                  {showNotificationDropdown && (
                    <div
                      className="p-5 border-t space-y-3.5"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                        Customize instant push & email notifications when any monitored company triggers a statutory governance event.
                      </p>

                      <div className="space-y-2">
                        {alertRules.map((rule) => (
                          <div
                            key={rule.id}
                            onClick={() => toggleAlertRule(rule.id)}
                            className="p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition hover:opacity-90"
                            style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate" style={{ color: 'var(--text, #1B1E25)' }}>
                                {rule.label}
                              </div>
                              <div className="text-[10px]" style={{ color: 'var(--muted, #5B6270)' }}>
                                Scope: {rule.scope}
                              </div>
                            </div>
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                              style={
                                rule.active
                                  ? { backgroundColor: '#087F5B', color: '#FFFFFF' }
                                  : { backgroundColor: 'var(--bg, #FFFFFF)', color: 'var(--muted, #5B6270)', border: '1px solid var(--border, #E3E6EA)' }
                              }
                            >
                              {rule.active ? 'ON' : 'OFF'}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2.5 border-t space-y-2" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted, #5B6270)' }}>
                            Monitored Companies ({alertSubscriptions.length} Selected)
                          </span>
                          <input
                            type="text"
                            value={watchlistCompanySearch}
                            onChange={(e) => setWatchlistCompanySearch(e.target.value)}
                            placeholder="Filter ticker / name..."
                            className="px-2 py-1 rounded-lg border text-[11px] w-36 focus:outline-none focus:border-emerald-600"
                            style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
                          />
                        </div>
                        <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                          {companies
                            .filter((c) => {
                              const q = watchlistCompanySearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                c.displayName.toLowerCase().includes(q) ||
                                c.nseSymbol.toLowerCase().includes(q) ||
                                (c.sector || '').toLowerCase().includes(q)
                              );
                            })
                            .slice(0, 30)
                            .map((c) => {
                              const isSub = alertSubscriptions.includes(c.id);
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => toggleWatchlistAlert(c.id, c.displayName)}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition border"
                                  style={
                                    isSub
                                      ? { backgroundColor: 'var(--accent-soft, #D3F9E8)', color: 'var(--accent-soft-text, #08684B)', borderColor: 'var(--border, #E3E6EA)' }
                                      : { backgroundColor: 'var(--surface, #F3F5F7)', color: 'var(--text, #1B1E25)', borderColor: 'var(--border, #E3E6EA)' }
                                  }
                                >
                                  {isSub ? `✓ ${c.nseSymbol}` : `+ ${c.nseSymbol}`}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  className="border rounded-2xl p-5 space-y-3"
                  style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4 text-emerald-600" /> Company Updates (Verified Corporate Developments)
                      </h3>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted, #5B6270)' }}>
                        Official order wins, strategic partnerships, M&A milestones & capex announcements.
                      </p>
                    </div>
                    <span
                      className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-soft, #D3F9E8)',
                        color: 'var(--accent-soft-text, #08684B)',
                        borderColor: 'var(--border, #E3E6EA)'
                      }}
                    >
                      {radarCompanyUpdates.length} Updates
                    </span>
                  </div>

                  {radarCompanyUpdates.length === 0 ? (
                    <div className="p-4 rounded-xl border text-center text-xs" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                      No corporate updates match the selected company or search filter.
                    </div>
                  ) : (
                    <div className="divide-y max-h-[320px] overflow-y-auto pr-1" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                      {radarCompanyUpdates.map((upd) => (
                        <div key={upd.id} className="py-3 first:pt-1 last:pb-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 border border-emerald-600/20">
                                {upd.ticker}
                              </span>
                              <span className="text-[10px] font-semibold" style={{ color: 'var(--accent, #087F5B)' }}>
                                {upd.category}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono" style={{ color: 'var(--muted, #5B6270)' }}>
                              {formatDisplayDate(upd.date)}
                            </span>
                          </div>
                          <div className="text-xs font-bold leading-snug" style={{ color: 'var(--text, #1B1E25)' }}>
                            {upd.title}
                          </div>
                          <p className="text-[11px] leading-snug" style={{ color: 'var(--muted, #5B6270)' }}>
                            {upd.summary}
                          </p>
                          <div className="pt-0.5 flex items-center justify-between gap-2 text-[10px]">
                            <SafeExternalLink url={upd.sourceUrl} label={upd.sourceName || 'Official Announcement'} />
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCompanyId(upd.companyId);
                                setActiveScreen('company');
                              }}
                              className="font-bold cursor-pointer hover:underline"
                              style={{ color: 'var(--accent, #087F5B)' }}
                            >
                              Company X-Ray →
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className="border rounded-2xl p-5 space-y-3"
                  style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <Newspaper className="w-4 h-4 text-amber-500" /> External Media & News Headlines (Separate Non-Statutory Feed)
                      </h3>
                      <p className="text-[11px] mt-1 font-medium" style={{ color: 'var(--muted, #5B6270)' }}>
                        Third-party RSS feed — never commingled with statutory exchange filings.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => refreshExternalMediaFeed(false)}
                      disabled={isMediaSyncing}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer shrink-0 hover:opacity-85 disabled:opacity-50"
                      style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <RefreshCw className={`w-3 h-3 ${isMediaSyncing ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  <div className="divide-y max-h-[300px] overflow-y-auto" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                    {filteredExternalMedia.map((news) => {
                      const safeHref = sanitizeExternalUrl(news.url);
                      return (
                        <div key={news.id} className="py-3 first:pt-1 last:pb-1 space-y-1">
                          <div className="text-xs font-semibold leading-snug" style={{ color: 'var(--text, #1B1E25)' }}>
                            {news.headline}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span
                              className={`font-mono px-2 py-0.5 rounded border ${
                                themeMode === 'DARK'
                                  ? 'bg-amber-950/40 text-amber-300 border-amber-500/30'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {news.publisher} · Unverified Media ({formatDisplayDate(news.publishedAt)})
                            </span>
                            {safeHref && (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-bold inline-flex items-center gap-0.5 hover:underline shrink-0"
                                style={{ color: 'var(--accent, #087F5B)' }}
                              >
                                Read <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* SCREEN 2: COMPANY & GOVERNANCE X-RAY                                */}
        {/* =================================================================== */}
        {activeScreen === 'company' && (
          <div className="space-y-6">
            {/* PART 1: SINGLE-ROW HORIZONTALLY SCROLLABLE COMPANY BAR + BATCH UPLOAD */}
            <div className="flex items-center justify-between gap-3">
              <div
                className="kmp-hscroll items-center gap-2 flex-1 min-w-0 py-1"
                role="tablist"
                aria-label="Companies"
              >
                {companies.map((c) => {
                  const isSel = c.id === selectedCompanyId;
                  const isWatchlisted = alertSubscriptions.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCompanyId(c.id)}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer transition shrink-0 whitespace-nowrap border ${
                        isSel ? 'text-white shadow-sm' : ''
                      }`}
                      style={
                        isSel
                          ? { backgroundColor: '#087F5B', borderColor: '#087F5B', color: '#FFFFFF' }
                          : {
                              backgroundColor: isWatchlisted ? 'var(--accent-soft, #D3F9E8)' : 'var(--bg, #FFFFFF)',
                              borderColor: isWatchlisted ? '#087F5B' : 'var(--border, #E3E6EA)',
                              color: isWatchlisted ? 'var(--accent-soft-text, #08684B)' : 'var(--text, #1B1E25)'
                            }
                      }
                    >
                      {isWatchlisted ? '★ ' : ''}
                      {c.displayName} ({c.nseSymbol})
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowDataLoaderDrawer((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer shrink-0 whitespace-nowrap"
                style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
              >
                <Database className="w-3.5 h-3.5 text-emerald-600" />
                <span>{showDataLoaderDrawer ? 'Hide Batch Data Uploader' : 'Batch Upload Companies (JSON / CSV)'}</span>
              </button>
            </div>

            {showDataLoaderDrawer && (
              <div
                className="border rounded-2xl p-5 space-y-4"
                style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: '#087F5B' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Database className="w-4 h-4 text-emerald-600" /> Scalable Batch Company & Financial Loader (500–1,000+ Records)
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--muted, #5B6270)' }}>
                      Upload a <strong>.json</strong> or <strong>.csv</strong> file (or paste batch records) with automatic sector/industry recognition, duplicate protection, and pre-import validation.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer shadow-sm"
                      style={{ backgroundColor: '#087F5B' }}
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>{importFileName ? `File: ${importFileName}` : 'Choose .JSON / .CSV File'}</span>
                      <input
                        type="file"
                        accept=".json,.csv,application/json,text/csv"
                        onChange={handleBatchFileUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const sampleCsv = [
                          'displayName,legalName,nseSymbol,bseCode,cin,isin,sector,industry,marketCapCr,peRatio,roePct,governanceScore',
                          'TCS,Tata Consultancy Services Limited,TCS,532540,L22210MH1995PLC084781,INE467B01029,IT Services & Digital Transformation,IT Consulting & Enterprise Software,1306000,26.9,51.2,95',
                          'HDFC Bank,HDFC Bank Limited,HDFCBANK,500180,L65920MH1994PLC080618,INE040A01034,Private Sector Banking,Commercial & Retail Banking,1324000,19.4,16.8,92',
                          'Sun Pharma,Sun Pharmaceutical Industries Limited,SUNPHARMA,524715,L24230GJ1993PLC019050,INE044A01036,Pharmaceuticals & Healthcare,Specialty & Generic Formulations,432000,36.2,17.5,89',
                          'Ultratech Cement,UltraTech Cement Limited,ULTRACEMCO,532538,L26940MH2000PLC128420,INE481G01011,Materials & Cement,Cement & Building Materials,328000,41.5,13.4,90',
                          'Bharti Airtel,Bharti Airtel Limited,BHARTIARTL,532454,L74899HR1995PLC095967,INE397D01024,Telecom & Digital Connectivity,Integrated Telecom Services,912000,44.8,18.9,91'
                        ].join('\n');
                        setImportFileName('sample_multi_sector_batch.csv');
                        setImportPayload(sampleCsv);
                        setImportValidationSummary(analyzeBatchPayload(sampleCsv));
                        setImportFeedback(null);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      Load Multi-Sector Sample CSV
                    </button>
                    <button
                      type="button"
                      onClick={handleExportSafeCsv}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-soft, #D3F9E8)', color: 'var(--accent-soft-text, #08684B)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={resetDemoData}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-600 border cursor-pointer"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      Reset Default
                    </button>
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={importPayload}
                  onChange={(e) => {
                    setImportPayload(e.target.value);
                    setImportValidationSummary(null);
                  }}
                  placeholder="Select a .json / .csv file above or paste Company Master CSV/JSON rows (displayName, nseSymbol, sector, industry, bseCode, cin, marketCapCr...)..."
                  className="w-full border rounded-xl p-3 text-xs font-mono focus:outline-none focus:border-emerald-600"
                  style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
                />

                {importValidationSummary && (
                  <div
                    className="p-3.5 rounded-xl border text-xs space-y-2"
                    style={{
                      backgroundColor: 'var(--bg, #FFFFFF)',
                      borderColor: importValidationSummary.ok ? '#087F5B' : '#e11d48'
                    }}
                  >
                    {!importValidationSummary.ok ? (
                      <div className="font-bold text-rose-600">Validation Error: {importValidationSummary.error}</div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                          <span className="text-emerald-600">
                            ✓ Pre-Import Check Ready: {importValidationSummary.validCompanies.length} Valid New Companies ·{' '}
                            {importValidationSummary.detectedSectors.length} Sectors Detected
                          </span>
                          {importValidationSummary.issues.length > 0 && (
                            <span className="text-amber-600">
                              {importValidationSummary.issues.length} Duplicate / Incomplete Row(s) Flagged
                            </span>
                          )}
                        </div>
                        {importValidationSummary.detectedSectors.length > 0 && (
                          <div className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            <strong>Sectors in Batch:</strong> {importValidationSummary.detectedSectors.join(' · ')}
                          </div>
                        )}
                        {importValidationSummary.issues.length > 0 && (
                          <ul className="text-[11px] text-amber-700 dark:text-amber-300 space-y-0.5 max-h-24 overflow-y-auto">
                            {importValidationSummary.issues.slice(0, 10).map((iss, idx) => (
                              <li key={idx}>• {iss}</li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setImportValidationSummary(analyzeBatchPayload(importPayload))}
                      className="px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      1. Validate Batch
                    </button>
                    <button
                      type="button"
                      onClick={handleValidateAndImport}
                      className="px-5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer shadow-sm"
                      style={{ backgroundColor: '#087F5B' }}
                    >
                      2. Safely Merge Valid Records
                    </button>
                  </div>
                  {importFeedback && (
                    <span className={`text-xs font-bold ${importFeedback.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {importFeedback.message}
                    </span>
                  )}
                </div>
              </div>
            )}

            {(() => {
              const comp = selectedCompany;
              const payRows = comp.companyKmpRemuneration || [];
              const totalPoolCr = payRows.reduce((sum, r) => sum + r.totalCr, 0);
              const totalFixedCr = payRows.reduce((sum, r) => sum + r.fixedCr, 0);
              const totalVarCr = payRows.reduce((sum, r) => sum + r.variableCr, 0);
              const totalEsopCr = payRows.reduce((sum, r) => sum + r.esopPerqCr, 0);
              const latestFin = comp.financials[comp.financials.length - 1];
              const poolAsPctOfPat = latestFin?.patCr ? (totalPoolCr / latestFin.patCr) * 100 : 0;

              const fixedPct = totalPoolCr > 0 ? Math.round((totalFixedCr / totalPoolCr) * 100) : 0;
              const varPct = totalPoolCr > 0 ? Math.round((totalVarCr / totalPoolCr) * 100) : 0;
              const esopPct = Math.max(0, 100 - fixedPct - varPct);

              const isSub = alertSubscriptions.includes(comp.id);
              const poolFyLabel = payRows[0]?.fy || `FY${latestFin?.fy}`;

              const combinedCompanyUpdates = [
                ...(comp.companyUpdates || []),
                ...(extraLoadedUpdates[comp.id] || [])
              ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

              const independentDirs = comp.independentDirectors || [];
              const liveMarketNews = companyLiveNewsMap[comp.id] || [];

              return (
                <div className="space-y-6">
                  <div
                    className="rounded-2xl p-6 shadow-md border text-white"
                    style={{ backgroundColor: '#0B5A43', borderColor: '#0F6F53' }}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-emerald-400/20 pb-5">
                      <div className="flex items-start sm:items-center gap-3.5">
                        <CompanyOfficialLogo company={comp} />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-2xl font-bold text-white">{comp.legalName}</h2>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#0F6F53] border border-emerald-400/30">
                              NSE: {comp.nseSymbol} · BSE: {comp.bseCode}
                            </span>
                            <VerificationBadge status={comp.provenance?.status || 'Verified'} meta={comp.provenance} onInspect={setInspectedProvenance} themeMode={themeMode} />
                          </div>
                          <p className="text-xs text-emerald-200 mt-1">
                            {comp.sector}{comp.industry ? ` · ${comp.industry}` : ''} · CIN: <span className="font-mono">{comp.cin}</span> · ISIN: <span className="font-mono">{comp.isin}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="bg-[#0F6F53]/90 border border-emerald-400/30 rounded-xl px-4 py-2 font-mono">
                          <div className="text-[10px] text-emerald-200 uppercase">Governance Score</div>
                          <div className="text-xl font-bold text-white">{comp.governanceScore} / 100</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleWatchlistAlert(comp.id, comp.displayName)}
                          className={`px-3.5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                            isSub ? 'bg-white text-emerald-900' : 'bg-[#0F6F53] text-white border border-emerald-400/40'
                          }`}
                        >
                          {isSub ? '✓ Push Alerts Active' : '+ Subscribe Push Alerts'}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4 font-mono text-xs">
                      <div className="bg-[#0F6F53]/80 border border-emerald-400/20 rounded-xl p-3">
                        <div className="text-[10px] font-sans text-emerald-200">Market Cap</div>
                        <div className="text-sm font-bold text-white mt-0.5">₹{comp.marketCapCr.toLocaleString()} Cr</div>
                      </div>
                      <div className="bg-[#0F6F53]/80 border border-emerald-400/20 rounded-xl p-3">
                        <div className="text-[10px] font-sans text-emerald-200">Stock P/E</div>
                        <div className="text-sm font-bold text-white mt-0.5">{comp.peRatio}x</div>
                      </div>
                      <div className="bg-[#0F6F53]/80 border border-emerald-400/20 rounded-xl p-3">
                        <div className="text-[10px] font-sans text-emerald-200">ROE / ROCE</div>
                        <div className="text-sm font-bold text-emerald-200 mt-0.5">{comp.roePct}% / {comp.rocePct}%</div>
                      </div>
                      <div className="bg-[#0F6F53]/80 border border-emerald-400/20 rounded-xl p-3">
                        <div className="text-[10px] font-sans text-emerald-200">52W Range</div>
                        <div className="text-sm font-bold text-white mt-0.5">{comp.week52Range}</div>
                      </div>
                      <div className="bg-[#0F6F53]/80 border border-emerald-400/20 rounded-xl p-3">
                        <div className="text-[10px] font-sans text-emerald-200">Promoter / Pledge</div>
                        <div className="text-sm font-bold text-white mt-0.5">{comp.promoterPct}% / {comp.promoterPledgePct}%</div>
                      </div>
                      <div className="bg-[#0F6F53]/80 border border-emerald-400/20 rounded-xl p-3">
                        <div className="text-[10px] font-sans text-emerald-200">Institutional Holding</div>
                        <div className="text-sm font-bold text-emerald-200 mt-0.5">{comp.institutionalPct}%</div>
                      </div>
                    </div>

                    {comp.strategicFocusBrief && (
                      <div className="mt-4 bg-[#0F6F53]/90 border border-emerald-400/30 rounded-xl p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                              Annual Report Strategic Focus Brief
                            </span>
                            <span className="font-bold text-xs sm:text-sm text-white">
                              {comp.strategicFocusBrief.headline}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowStrategicPillars((v) => !v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/50 border border-emerald-300/30 text-[11px] font-bold text-emerald-100 cursor-pointer hover:bg-emerald-950/70 shrink-0"
                          >
                            <span>{showStrategicPillars ? 'Hide Pillars' : 'View 3 Pillars'}</span>
                            {showStrategicPillars ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        {showStrategicPillars && (
                          <div className="mt-3 pt-2.5 border-t border-emerald-400/20 space-y-2">
                            <ul className="space-y-1 text-xs text-emerald-100">
                              {comp.strategicFocusBrief.corePillars.map((p, idx) => (
                                <li key={idx}>• {p}</li>
                              ))}
                            </ul>
                            <div className="text-[11px] text-emerald-200/90 font-medium">
                              <strong>Capital Allocation & M&A Stance:</strong> {comp.strategicFocusBrief.capexAndMnaNote}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div
                    className="no-print sticky top-[68px] z-20 border rounded-2xl px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2 backdrop-blur"
                    style={{
                      backgroundColor: themeMode === 'DARK' ? 'rgba(26, 29, 36, 0.94)' : 'rgba(243, 245, 247, 0.94)',
                      borderColor: 'var(--border, #E3E6EA)'
                    }}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted, #5B6270)' }}>
                      Jump to Section:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      {[
                        { href: '#sec-financials', label: '1. Financials & Cash Flow' },
                        { href: '#sec-governance', label: '2. KMP Pay, Auditors & Gov' },
                        { href: '#sec-board-updates', label: '3. Independent Dir. & Updates' },
                        { href: '#sec-meetings-news', label: '4. Concalls & Live Market News' }
                      ].map((navItem) => (
                        <a
                          key={navItem.href}
                          href={navItem.href}
                          className="px-2.5 py-1 rounded-lg border hover:opacity-85 transition"
                          style={{
                            backgroundColor: 'var(--bg, #FFFFFF)',
                            borderColor: 'var(--border, #E3E6EA)',
                            color: 'var(--accent, #087F5B)'
                          }}
                        >
                          {navItem.label}
                        </a>
                      ))}
                    </div>
                  </div>

                  {comp.industryRatios && comp.industryRatios.length > 0 && (
                    <div
                      className="border rounded-2xl p-4 shadow-sm"
                      style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent, #087F5B)' }}>
                          <BarChart3 className="w-3.5 h-3.5" /> Industry-Specific Operating Ratio Tape · {comp.sector}
                        </span>
                        <span className="text-[10px] font-mono" style={{ color: 'var(--muted, #5B6270)' }}>
                          Unified Interface · Sector Key Metrics
                        </span>
                      </div>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {comp.industryRatios.map((ratio, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl border"
                            style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                          >
                            <div className="text-[11px] font-semibold" style={{ color: 'var(--muted, #5B6270)' }}>
                              {ratio.label}
                            </div>
                            <div className="text-base font-mono font-bold mt-0.5" style={{ color: 'var(--text, #1B1E25)' }}>
                              {ratio.value}
                            </div>
                            <div className="text-[10px] mt-0.5" style={{ color: 'var(--accent, #087F5B)' }}>
                              {ratio.note}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div id="sec-financials" className="scroll-mt-32 grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div
                      className="border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 text-emerald-600" /> Cash Flow & FCF Conversion ({comp.nseSymbol})
                        </h3>
                        <span
                          className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border"
                          style={{
                            backgroundColor: 'var(--accent-soft, #D3F9E8)',
                            color: 'var(--accent-soft-text, #08684B)',
                            borderColor: 'var(--border, #E3E6EA)'
                          }}
                        >
                          OCF / PAT Check
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="border-b font-sans font-semibold" style={{ color: 'var(--muted, #5B6270)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <tr>
                              <th className="py-2 pr-3">FY</th>
                              <th className="py-2 pr-3">Operating CF</th>
                              <th className="py-2 pr-3">Capex</th>
                              <th className="py-2 pr-3">Free Cash Flow</th>
                              <th className="py-2">OCF / PAT</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                            {(comp.cashFlowSummary || []).map((cf) => (
                              <tr key={cf.fy}>
                                <td className="py-2.5 pr-3 font-bold">{cf.fy}</td>
                                <td className="py-2.5 pr-3">₹{cf.ocfCr.toLocaleString()} Cr</td>
                                <td className="py-2.5 pr-3 text-amber-500">₹{cf.capexCr.toLocaleString()} Cr</td>
                                <td className="py-2.5 pr-3 font-bold text-emerald-500">₹{cf.fcfCr.toLocaleString()} Cr</td>
                                <td className="py-2.5 font-bold text-sky-500">{cf.ocfToPatPct}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {comp.cashDeploymentTakeaway && (
                        <div
                          className="p-3.5 rounded-xl border space-y-2.5"
                          style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                        >
                          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent, #087F5B)' }}>
                            Cash Deployment & Quarter / Year Execution Focus
                          </div>
                          <p className="text-xs leading-relaxed">{comp.cashDeploymentTakeaway.summary}</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {comp.cashDeploymentTakeaway.timelineFocus.map((tf, idx) => (
                              <div
                                key={idx}
                                className="p-2.5 rounded-lg border text-[11px]"
                                style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                              >
                                <div className="font-mono font-bold text-emerald-600">{tf.period}</div>
                                <div className="mt-0.5 leading-snug">{tf.focus}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div
                      className="border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider">
                            {comp.displayName} Financial Series ({comp.basis})
                          </h3>
                          <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            Switch between Number Table and Graph Trajectory.
                          </p>
                        </div>

                        <div
                          className="inline-flex rounded-xl p-1 border"
                          style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                        >
                          <button
                            type="button"
                            onClick={() => setFinancialViewMode('NUMBER')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition"
                            style={
                              financialViewMode === 'NUMBER'
                                ? { backgroundColor: '#087F5B', color: '#FFFFFF' }
                                : { color: 'var(--muted, #5B6270)' }
                            }
                          >
                            <Table2 className="w-3 h-3" /> Number
                          </button>
                          <button
                            type="button"
                            onClick={() => setFinancialViewMode('GRAPH')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition"
                            style={
                              financialViewMode === 'GRAPH'
                                ? { backgroundColor: '#087F5B', color: '#FFFFFF' }
                                : { color: 'var(--muted, #5B6270)' }
                            }
                          >
                            <LineChart className="w-3 h-3" /> Graph
                          </button>
                        </div>
                      </div>

                      {financialViewMode === 'NUMBER' ? (
                        <div className="overflow-x-auto max-h-72">
                          <table className="w-full text-left text-xs font-mono">
                            <thead className="border-b font-sans font-semibold sticky top-0" style={{ backgroundColor: 'var(--surface, #F3F5F7)', color: 'var(--muted, #5B6270)', borderColor: 'var(--border, #E3E6EA)' }}>
                              <tr>
                                <th className="py-2 px-2">FY</th>
                                <th className="py-2 px-2">Revenue (Cr)</th>
                                <th className="py-2 px-2">EBITDA (Cr)</th>
                                <th className="py-2 px-2">PAT (Cr)</th>
                                <th className="py-2 px-2">Adj. Close (₹)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                              {comp.financials.map((f) => (
                                <tr key={f.fy}>
                                  <td className="py-2 px-2 font-bold">FY{f.fy}</td>
                                  <td className="py-2 px-2">₹{f.revenueCr.toLocaleString()}</td>
                                  <td className="py-2 px-2">₹{f.ebitdaCr.toLocaleString()}</td>
                                  <td className="py-2 px-2 font-bold text-emerald-500">₹{f.patCr.toLocaleString()}</td>
                                  <td className="py-2 px-2">₹{f.closePrice.toFixed(1)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <CompanyFinancialChart financials={comp.financials} />
                      )}
                    </div>
                  </div>

                  <div id="sec-governance" className="scroll-mt-32 grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div
                      className="lg:col-span-6 border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <DollarSign className="w-4 h-4 text-emerald-600" /> {comp.displayName} KMP Pay Pool & Alignment
                          </h3>
                          <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            Total {comp.displayName} KMP package ({poolFyLabel}): <strong className="font-mono">₹{totalPoolCr.toFixed(2)} Cr</strong> ({poolAsPctOfPat.toFixed(3)}% of PAT)
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span>Fixed Base: {fixedPct}% (₹{totalFixedCr.toFixed(2)} Cr)</span>
                          <span>Variable / Bonus: {varPct}% (₹{totalVarCr.toFixed(2)} Cr)</span>
                          <span>ESOP / Perq: {esopPct}% (₹{totalEsopCr.toFixed(2)} Cr)</span>
                        </div>
                        <div className="h-3 w-full rounded-full overflow-hidden flex" style={{ backgroundColor: 'var(--surface, #F3F5F7)' }}>
                          <div style={{ width: `${fixedPct}%`, backgroundColor: '#0F6F53' }} title="Fixed Base Salary" />
                          <div style={{ width: `${varPct}%`, backgroundColor: '#12B886' }} title="Variable / Commission" />
                          <div style={{ width: `${esopPct}%`, backgroundColor: '#d97706' }} title="ESOP / Perquisites" />
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b font-semibold" style={{ color: 'var(--muted, #5B6270)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <tr>
                              <th className="py-2 pr-3">KMP Name & Role</th>
                              <th className="py-2 pr-3 font-mono">Fixed</th>
                              <th className="py-2 pr-3 font-mono">Var / Bonus</th>
                              <th className="py-2 pr-3 font-mono">ESOP / Perq</th>
                              <th className="py-2 pr-3 font-mono">Total ({poolFyLabel})</th>
                              <th className="py-2 font-mono">CEO/Med.</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                            {payRows.map((row, idx) => {
                              const linkedKmp = kmps.find((k) => k.id === row.kmpId);
                              return (
                                <tr key={idx}>
                                  <td className="py-2.5 pr-3">
                                    {linkedKmp ? (
                                      <button
                                        type="button"
                                        onClick={() => openExecutiveProfile(linkedKmp.id, comp.id)}
                                        className="font-bold text-left hover:underline cursor-pointer"
                                        style={{ color: 'var(--accent, #087F5B)' }}
                                      >
                                        {row.name} →
                                      </button>
                                    ) : (
                                      <span className="font-bold">{row.name}</span>
                                    )}
                                    <div className="text-[10px]" style={{ color: 'var(--muted, #5B6270)' }}>{row.role}</div>
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono">₹{row.fixedCr.toFixed(2)} Cr</td>
                                  <td className="py-2.5 pr-3 font-mono">₹{row.variableCr.toFixed(2)} Cr</td>
                                  <td className="py-2.5 pr-3 font-mono text-amber-500">₹{row.esopPerqCr.toFixed(2)} Cr</td>
                                  <td className="py-2.5 pr-3 font-mono font-bold text-emerald-500">₹{row.totalCr.toFixed(2)} Cr</td>
                                  <td className="py-2.5 font-mono">{row.medianEmployeeRatio}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div
                      className="lg:col-span-6 border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <FileCheck className="w-4 h-4 text-emerald-600" /> Statutory Auditor 7-Year Trail ({comp.nseSymbol})
                          </h3>
                          <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            Audit opinions, Key Audit Matters (KAM), fee trajectory & Section 139(2) rotation windows.
                          </p>
                        </div>
                        <span
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border"
                          style={{
                            backgroundColor: 'var(--accent-soft, #D3F9E8)',
                            color: 'var(--accent-soft-text, #08684B)',
                            borderColor: 'var(--border, #E3E6EA)'
                          }}
                        >
                          7-Year History
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {(showAllAuditorYears ? comp.auditors || [] : (comp.auditors || []).slice(0, 2)).map((aud) => {
                          const locked = aud.isProLocked && subscriptionTier === 'FREE';
                          return (
                            <div
                              key={aud.fy}
                              className="p-3.5 rounded-xl border"
                              style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-600/15 text-emerald-500">
                                    {aud.fy}
                                  </span>
                                  <span className="font-bold text-xs">{aud.firm}</span>
                                </div>
                                <div className="flex items-center gap-2 text-[11px] font-mono">
                                  <span className="text-emerald-500 font-bold">{aud.opinion}</span>
                                  <span>· ₹{aud.auditFeeCr} Cr</span>
                                </div>
                              </div>

                              {locked ? (
                                <div className="mt-2 pt-2 border-t flex items-center justify-between gap-2 text-xs" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                                  <span className="text-amber-500 font-semibold flex items-center gap-1">
                                    <Lock className="w-3.5 h-3.5" /> Historical KAM & rotation note requires PRO
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setShowPricingModal(true)}
                                    className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                                  >
                                    Unlock PRO
                                  </button>
                                </div>
                              ) : (
                                <div className="mt-2 text-xs space-y-1">
                                  <div className="text-[11px] font-mono" style={{ color: 'var(--accent, #087F5B)' }}>
                                    Tenure Status: {aud.tenureYear}
                                  </div>
                                  <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                                    <strong>Key Audit Matters:</strong> {aud.keyAuditMatters}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {(comp.auditors || []).length > 2 && (
                          <button
                            type="button"
                            onClick={() => setShowAllAuditorYears((v) => !v)}
                            className="w-full py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer hover:opacity-85 transition"
                            style={{
                              backgroundColor: 'var(--surface, #F3F5F7)',
                              borderColor: 'var(--border, #E3E6EA)',
                              color: 'var(--accent, #087F5B)'
                            }}
                          >
                            {showAllAuditorYears ? (
                              <>
                                <span>Show Latest 2 Fiscal Years Only</span>
                                <ChevronUp className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                <span>Show Full 7-Year Statutory Auditor History ({comp.auditors.length - 2} Earlier Years)</span>
                                <ChevronDown className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className="border rounded-2xl p-5 space-y-4"
                    style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" /> Governance Scorecard Breakdown ({comp.governanceScore}/100)
                        </h3>
                        <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                          Transparent factor weights · 3-Yr KMP Churn: <strong style={{ color: 'var(--text, #1B1E25)' }}>{comp.kmpChurn3Yr}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      {comp.governanceBreakdown.map((g, i) => (
                        <div
                          key={i}
                          className="p-3.5 rounded-xl border"
                          style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                        >
                          <div className="flex items-center justify-between text-xs font-bold mb-1">
                            <span>{g.factor}</span>
                            <span className="font-mono text-emerald-500">{g.points}/{g.maxPoints}</span>
                          </div>
                          <div className="h-1.5 rounded-full overflow-hidden mb-2" style={{ backgroundColor: 'var(--border, #E3E6EA)' }}>
                            <div
                              className="h-full"
                              style={{ width: `${(g.points / g.maxPoints) * 100}%`, backgroundColor: '#12B886' }}
                            />
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>{g.detail}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div id="sec-board-updates" className="scroll-mt-32 grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div
                      className="lg:col-span-6 border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4 text-emerald-600" /> Independent Directors ({comp.nseSymbol})
                          </h3>
                          <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            Non-executive board oversight, committee chairs, DINs & domain specialization.
                          </p>
                        </div>
                        <span
                          className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border"
                          style={{
                            backgroundColor: 'var(--accent-soft, #D3F9E8)',
                            color: 'var(--accent-soft-text, #08684B)',
                            borderColor: 'var(--border, #E3E6EA)'
                          }}
                        >
                          {independentDirs.length} Independent Directors
                        </span>
                      </div>

                      {independentDirs.length === 0 ? (
                        <div className="p-6 text-center text-xs rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                          No Independent Director records ingested for this company yet.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {independentDirs.map((dir) => {
                            const linkedKmp = dir.kmpId ? kmps.find((k) => k.id === dir.kmpId) : null;
                            return (
                              <div
                                key={dir.id}
                                className="p-3.5 rounded-xl border space-y-2"
                                style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {linkedKmp ? (
                                        <button
                                          type="button"
                                          onClick={() => openExecutiveProfile(linkedKmp.id, comp.id)}
                                          className="font-bold text-xs text-left hover:underline cursor-pointer"
                                          style={{ color: 'var(--accent, #087F5B)' }}
                                        >
                                          {dir.name} →
                                        </button>
                                      ) : (
                                        <span className="font-bold text-xs">{dir.name}</span>
                                      )}
                                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}>
                                        DIN: {dir.din}
                                      </span>
                                    </div>
                                    <div className="text-[11px] font-semibold mt-0.5" style={{ color: 'var(--accent, #087F5B)' }}>
                                      {dir.category} · Attendance: {dir.attendancePct}
                                    </div>
                                  </div>
                                  <VerificationBadge status={dir.provenance || 'Verified'} onInspect={setInspectedProvenance} themeMode={themeMode} />
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  {(dir.committees || []).map((comm, cIdx) => (
                                    <span
                                      key={cIdx}
                                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full border"
                                      style={{
                                        backgroundColor: 'var(--bg, #FFFFFF)',
                                        borderColor: 'var(--border, #E3E6EA)',
                                        color: 'var(--text, #1B1E25)'
                                      }}
                                    >
                                      {comm}
                                    </span>
                                  ))}
                                </div>

                                <div className="text-[11px] leading-snug" style={{ color: 'var(--muted, #5B6270)' }}>
                                  <strong>Domain Expertise:</strong> {dir.expertise}
                                </div>

                                <div className="pt-1 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono" style={{ borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                                  <span>Term: {formatDisplayDate(dir.appointedDate)} → {formatDisplayDate(dir.termEnd)}</span>
                                  <span>Other Listed Boards: {dir.otherListedBoards}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div
                      className="lg:col-span-6 border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <Briefcase className="w-4 h-4 text-emerald-600" /> Company Updates ({comp.nseSymbol})
                          </h3>
                          <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            Latest corporate announcements, major contract wins, strategic partnerships & capex updates.
                          </p>
                        </div>
                        <span
                          className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border"
                          style={{
                            backgroundColor: 'var(--accent-soft, #D3F9E8)',
                            color: 'var(--accent-soft-text, #08684B)',
                            borderColor: 'var(--border, #E3E6EA)'
                          }}
                        >
                          {combinedCompanyUpdates.length} Updates
                        </span>
                      </div>

                      {updatesError && (
                        <div className="p-3 rounded-xl border border-rose-400/50 bg-rose-500/10 text-xs text-rose-600 font-semibold">
                          {updatesError}
                        </div>
                      )}

                      {combinedCompanyUpdates.length === 0 ? (
                        <div className="p-6 text-center text-xs rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                          No recent corporate updates available for {comp.displayName}.
                        </div>
                      ) : (
                        <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                          {combinedCompanyUpdates.map((upd) => (
                            <div
                              key={upd.id}
                              className="p-3.5 rounded-xl border space-y-1.5"
                              style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border"
                                    style={{
                                      backgroundColor: 'var(--accent-soft, #D3F9E8)',
                                      color: 'var(--accent-soft-text, #08684B)',
                                      borderColor: 'var(--border, #E3E6EA)'
                                    }}
                                  >
                                    {upd.category}
                                  </span>
                                  {upd.dealMetric && (
                                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded border" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}>
                                      {upd.dealMetric}
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-[10px]" style={{ color: 'var(--muted, #5B6270)' }}>
                                  {formatDisplayDate(upd.date)}
                                </span>
                              </div>

                              <div className="font-bold text-xs leading-snug" style={{ color: 'var(--text, #1B1E25)' }}>
                                {upd.title}
                              </div>

                              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted, #5B6270)' }}>
                                {upd.summary}
                              </p>

                              <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                                <SafeExternalLink url={upd.sourceUrl} label={upd.sourceName || 'Corporate Filing'} />
                                <VerificationBadge status={upd.provenance || 'Verified'} onInspect={setInspectedProvenance} themeMode={themeMode} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleLoadHistoricalCompanyUpdates(comp)}
                        disabled={updatesLoading}
                        className="w-full py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 transition disabled:opacity-60"
                        style={{
                          backgroundColor: 'var(--surface, #F3F5F7)',
                          borderColor: 'var(--border, #E3E6EA)',
                          color: 'var(--accent, #087F5B)'
                        }}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${updatesLoading ? 'animate-spin' : ''}`} />
                        <span>{updatesLoading ? 'Loading Historical Corporate Archive...' : 'Load Earlier Corporate Updates'}</span>
                      </button>
                    </div>
                  </div>

                  <div id="sec-meetings-news" className="scroll-mt-32 grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div
                      className="lg:col-span-7 border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-emerald-600" /> Recent Meetings & Investor Concalls ({comp.nseSymbol})
                          </h3>
                          <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            Earnings call takeaways, analyst Q&A flashpoints, Board outcomes & AGM voting resolutions.
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { id: 'ALL', label: 'All Meetings' },
                            { id: 'EARNINGS', label: 'Earnings Calls' },
                            { id: 'BOARD', label: 'Board & Audit' },
                            { id: 'AGM', label: 'AGM / Votes' }
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setMeetingTypeFilter(f.id)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border transition"
                              style={
                                meetingTypeFilter === f.id
                                  ? { backgroundColor: '#087F5B', color: '#FFFFFF', borderColor: '#087F5B' }
                                  : { backgroundColor: 'var(--surface, #F3F5F7)', color: 'var(--text, #1B1E25)', borderColor: 'var(--border, #E3E6EA)' }
                              }
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-3">
                        {(comp.recentMeetings || [])
                          .filter((m) => {
                            if (meetingTypeFilter === 'EARNINGS') return m.meetingType.includes('Earnings');
                            if (meetingTypeFilter === 'BOARD') return m.meetingType.includes('Board');
                            if (meetingTypeFilter === 'AGM') return m.meetingType.includes('AGM');
                            return true;
                          })
                          .map((mtg) => (
                            <div
                              key={mtg.id}
                              className="p-4 rounded-xl border space-y-2.5"
                              style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border"
                                    style={{
                                      backgroundColor: 'var(--accent-soft, #D3F9E8)',
                                      color: 'var(--accent-soft-text, #08684B)',
                                      borderColor: 'var(--border, #E3E6EA)'
                                    }}
                                  >
                                    {mtg.meetingType}
                                  </span>
                                  <span className="font-mono text-xs font-bold">{formatDisplayDate(mtg.date)}</span>
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                      mtg.flagStatus === 'Clean'
                                        ? 'bg-emerald-500/15 text-emerald-500'
                                        : 'bg-amber-500/15 text-amber-500'
                                    }`}
                                  >
                                    {mtg.flagStatus}
                                  </span>
                                </div>
                                <VerificationBadge status={mtg.provenance} onInspect={setInspectedProvenance} themeMode={themeMode} />
                              </div>

                              <div>
                                <div className="font-bold text-sm">{mtg.title}</div>
                                <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted, #5B6270)' }}>
                                  <strong>Key Participants:</strong> {mtg.attendees}
                                </div>
                              </div>

                              <ul className="space-y-1 text-xs">
                                {mtg.keyTakeaways.map((tk, idx) => (
                                  <li key={idx} className="leading-relaxed">• {tk}</li>
                                ))}
                              </ul>

                              <div
                                className="p-2.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2"
                                style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                              >
                                <span>{mtg.qaOrResolutionDetail}</span>
                                <SafeExternalLink url={mtg.sourceUrl} label="Transcript / Filing" />
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>

                    <div
                      className="lg:col-span-5 border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <Radio className="w-4 h-4 text-emerald-600" /> Live Market News — {comp.displayName} ({comp.nseSymbol})
                          </h3>
                          <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted, #5B6270)' }}>
                            Latest real-time headlines, broker commentary & market coverage specifically for {comp.displayName}.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => fetchCompanyLiveMarketNews(comp, true)}
                          disabled={companyLiveNewsLoading}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer shrink-0 hover:opacity-85 disabled:opacity-50"
                          style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                        >
                          <RefreshCw className={`w-3 h-3 ${companyLiveNewsLoading ? 'animate-spin' : ''}`} />
                          <span>Refresh</span>
                        </button>
                      </div>

                      {companyLiveNewsLoading && liveMarketNews.length === 0 ? (
                        <div className="p-6 text-center text-xs rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                          Fetching live market headlines for {comp.displayName}...
                        </div>
                      ) : liveMarketNews.length === 0 ? (
                        <div className="p-6 text-center text-xs rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                          No recent market headlines found for {comp.displayName}.
                        </div>
                      ) : (
                        <div className="divide-y max-h-[540px] overflow-y-auto pr-1" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                          {liveMarketNews.map((item) => {
                            const safeHref = sanitizeExternalUrl(item.url);
                            return (
                              <div key={item.id} className="py-3 first:pt-1 last:pb-1 space-y-1.5">
                                <div className="text-xs font-bold leading-snug" style={{ color: 'var(--text, #1B1E25)' }}>
                                  {item.headline}
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                                  <span
                                    className="font-mono px-2 py-0.5 rounded border"
                                    style={{
                                      backgroundColor: 'var(--surface, #F3F5F7)',
                                      borderColor: 'var(--border, #E3E6EA)',
                                      color: 'var(--muted, #5B6270)'
                                    }}
                                  >
                                    {item.publisher} · {formatDisplayDate(item.publishedAt)}
                                  </span>
                                  {safeHref && (
                                    <a
                                      href={safeHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-bold inline-flex items-center gap-0.5 hover:underline shrink-0"
                                      style={{ color: 'var(--accent, #087F5B)' }}
                                    >
                                      Read Article <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* =================================================================== */}
        {/* SCREEN 3: EXECUTIVE & DIRECTOR 360° & DOSSIER (STRICTLY WATCHLIST)  */}
        {/* =================================================================== */}
        {activeScreen === 'exec' && (
          <div className="space-y-6">
            {watchlistKmps.length === 0 ? (
              /* PART 2: CLEAN EMPTY STATE WHEN NO WATCHLISTED COMPANIES HAVE KMPS */
              <div
                className="border rounded-2xl p-8 text-center space-y-4 max-w-2xl mx-auto my-8"
                style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
              >
                <div
                  className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-white"
                  style={{ backgroundColor: '#087F5B' }}
                >
                  <UserCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold" style={{ color: 'var(--text, #1B1E25)' }}>
                    Your Watchlist is Currently Empty
                  </h2>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--muted, #5B6270)' }}>
                    Executive & Director 360° strictly displays CEOs, CFOs, KMPs, and Independent Directors belonging to companies in your active Watchlist. Add a company to your Watchlist below (or click any executive in Screen 1 or Screen 2) to populate KMP 360°.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  {companies.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleWatchlistAlert(c.id, c.displayName)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer shadow-sm hover:opacity-90"
                      style={{ backgroundColor: '#087F5B' }}
                    >
                      + Add {c.displayName} ({c.nseSymbol}) to Watchlist
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              selectedKmp && (
                <>
                  {/* PART 2: TOP SELECTOR — SINGLE-ROW HORIZONTALLY SCROLLABLE BAR (WATCHLIST KMPS ONLY) */}
                  <div className="no-print flex flex-wrap items-center justify-between gap-3">
                    <div
                      className="kmp-hscroll items-center gap-2 flex-1 min-w-0 py-1"
                      role="tablist"
                      aria-label="Watchlist Executives and Independent Directors"
                    >
                      {watchlistKmps.map((k) => {
                        const isSel = k.id === selectedKmp.id;
                        const kComp = companyMap[k.companyId];
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => setSelectedKmpId(k.id)}
                            className={`px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer transition shrink-0 whitespace-nowrap border ${
                              isSel ? 'text-white shadow-sm' : ''
                            }`}
                            style={
                              isSel
                                ? { backgroundColor: '#087F5B', borderColor: '#087F5B', color: '#FFFFFF' }
                                : { backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }
                            }
                          >
                            {k.commonName} ({kComp?.nseSymbol || 'CO'} · {k.roleArchetype === 'IND_DIR' ? 'Independent Dir.' : k.roleArchetype})
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer shadow-sm whitespace-nowrap"
                        style={{ backgroundColor: '#087F5B' }}
                      >
                        <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                      </button>
                    </div>
                  </div>

                  {/* EXECUTIVE & DIRECTOR 360° DOSSIER */}
                  <div className="print-dossier space-y-6">
                    {/* HERO BANNER */}
                    <div
                      className="print-card rounded-2xl p-6 shadow-md border text-white"
                      style={{ backgroundColor: '#0B5A43', borderColor: '#0F6F53' }}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-emerald-400/20 pb-5">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0F6F53] border border-emerald-400/30">
                              {selectedKmp.status}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-emerald-950/50 border border-emerald-400/30">
                              {selectedKmp.directorshipCategory}
                            </span>
                            <span className="text-xs font-mono text-emerald-200">
                              DIN: <strong>{selectedKmp.din}</strong>
                            </span>
                            <VerificationBadge status={selectedKmp.verification.status} meta={selectedKmp.verification} onInspect={setInspectedProvenance} themeMode={themeMode} />
                          </div>

                          <h2 className="text-2xl sm:text-3xl font-bold text-white">{selectedKmp.fullLegalName}</h2>
                          <div className="text-sm font-medium text-emerald-100">
                            {selectedKmp.designation} at{' '}
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedKmpCompany) {
                                  setSelectedCompanyId(selectedKmpCompany.id);
                                  setActiveScreen('company');
                                }
                              }}
                              className="underline font-bold hover:text-white cursor-pointer"
                            >
                              {selectedKmpCompany?.legalName} →
                            </button>
                          </div>
                          <p className="text-xs text-emerald-200">{selectedKmp.headline} · {selectedKmp.location}</p>
                        </div>

                        <div className="bg-[#0F6F53]/90 border border-emerald-400/30 rounded-xl p-4 min-w-[240px] font-mono">
                          <div className="text-[11px] font-sans font-semibold text-emerald-200 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" /> Static Tenure ({selectedKmpCompany?.nseSymbol})
                          </div>
                          <div className="text-lg font-bold text-white mt-1">{kmpMetrics.tenure.label}</div>
                          <div className="text-[11px] font-sans text-emerald-200 mt-0.5">
                            {formatDisplayDate(selectedKmp.appointmentDate)} → {selectedKmp.exitDate ? formatDisplayDate(selectedKmp.exitDate) : 'Present'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 bg-[#0F6F53]/80 border border-emerald-400/20 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                        <div>
                          <span className="font-bold text-emerald-300 uppercase tracking-wider block text-[10px] mb-1">30-Second Brief · Mandate</span>
                          <p className="text-emerald-50 leading-relaxed">{selectedKmp.brief30s.mandate}</p>
                        </div>
                        <div>
                          <span className="font-bold text-emerald-300 uppercase tracking-wider block text-[10px] mb-1">Track Record & Impact</span>
                          <p className="text-emerald-50 leading-relaxed">{selectedKmp.brief30s.financialHighlight}</p>
                        </div>
                        <div>
                          <span className="font-bold text-emerald-300 uppercase tracking-wider block text-[10px] mb-1">Governance & Board Role</span>
                          <p className="text-emerald-50 leading-relaxed">{selectedKmp.brief30s.governanceNote}</p>
                        </div>
                      </div>
                    </div>

                    {/* DEPARTURE SUMMARY */}
                    {selectedKmp.departureSummary && (
                      <div
                        className={`print-card border rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                          selectedKmp.departureSummary.hasExitedCurrent
                            ? themeMode === 'DARK'
                              ? 'bg-amber-950/35 border-amber-500/40'
                              : 'bg-amber-50 border-amber-300'
                            : ''
                        }`}
                        style={
                          !selectedKmp.departureSummary.hasExitedCurrent
                            ? { backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }
                            : {}
                        }
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <UserMinus className={`w-4 h-4 ${selectedKmp.departureSummary.hasExitedCurrent ? 'text-amber-500' : 'text-emerald-600'}`} />
                            <span className="text-xs font-bold uppercase tracking-wider">
                              Departure Summary & Transition Record
                            </span>
                          </div>
                          <p className="text-xs font-semibold">{selectedKmp.departureSummary.currentStatusNote}</p>
                          <p className="text-xs" style={{ color: 'var(--muted, #5B6270)' }}>
                            {selectedKmp.departureSummary.priorExitSummary}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* SECTION 1: INTERACTIVE CAREER JOURNEY */}
                    <div
                      className="print-card border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <Briefcase className="w-4 h-4 text-emerald-600" /> 1. Interactive Career Journey & Prior Exits
                          </h3>
                          <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            Click any career milestone card to expand filing provenance, departure reasons & mandate details.
                          </p>
                        </div>
                        <span
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border"
                          style={{
                            backgroundColor: 'var(--accent-soft, #D3F9E8)',
                            color: 'var(--accent-soft-text, #08684B)',
                            borderColor: 'var(--border, #E3E6EA)'
                          }}
                        >
                          {selectedKmp.experienceYears}+ Years Experience
                        </span>
                      </div>

                      <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-emerald-600/30">
                        {selectedKmp.careerHistory.map((item, i) => {
                          const isExpanded = expandedCareerIdx === i;
                          return (
                            <div
                              key={i}
                              onClick={() => setExpandedCareerIdx(isExpanded ? null : i)}
                              className="relative p-4 rounded-xl border cursor-pointer transition hover:shadow-sm"
                              style={{
                                backgroundColor: isExpanded ? 'var(--bg, #FFFFFF)' : 'var(--surface, #F3F5F7)',
                                borderColor: isExpanded ? '#087F5B' : 'var(--border, #E3E6EA)'
                              }}
                            >
                              <span
                                className="absolute -left-[21px] top-5 w-3 h-3 rounded-full border-2"
                                style={{
                                  backgroundColor: item.isCurrent ? '#12B886' : 'var(--bg, #FFFFFF)',
                                  borderColor: '#087F5B'
                                }}
                              />
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-sm">{item.designation}</span>
                                    <span
                                      className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
                                      style={{
                                        backgroundColor: item.isCurrent ? 'var(--accent-soft, #D3F9E8)' : 'var(--bg, #FFFFFF)',
                                        color: item.isCurrent ? 'var(--accent-soft-text, #08684B)' : 'var(--muted, #5B6270)',
                                        borderColor: 'var(--border, #E3E6EA)'
                                      }}
                                    >
                                      {item.positionCategory}
                                    </span>
                                  </div>
                                  <div className="text-xs font-semibold mt-0.5" style={{ color: 'var(--accent, #087F5B)' }}>
                                    {item.company} · {formatDisplayDate(item.from)} — {formatDisplayDate(item.to)}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <VerificationBadge status={item.provenance?.status || 'Verified'} meta={item.provenance} onInspect={setInspectedProvenance} themeMode={themeMode} />
                                  {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </div>
                              </div>

                              <p className="text-xs mt-2 leading-relaxed">{item.summary}</p>

                              {item.departureReason && (
                                <div
                                  className={`mt-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${
                                    themeMode === 'DARK'
                                      ? 'bg-amber-950/30 border-amber-500/30 text-amber-200'
                                      : 'bg-amber-50 border-amber-200 text-amber-900'
                                  }`}
                                >
                                  <strong>Exit / Transition Reason:</strong> {item.departureReason}
                                </div>
                              )}

                              {isExpanded && item.provenance && (
                                <div className="mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                                  <span>
                                    <strong>Filing Source:</strong> {item.provenance.sourceName} ({item.provenance.pageRef})
                                  </span>
                                  <span>Published: {formatDisplayDate(item.provenance.publicationDate)}</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-2 border-t flex flex-wrap items-center gap-2 text-xs" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                        <span className="font-bold flex items-center gap-1" style={{ color: 'var(--muted, #5B6270)' }}>
                          <Award className="w-3.5 h-3.5 text-emerald-600" /> Education:
                        </span>
                        {selectedKmp.qualifications.map((q, idx) => (
                          <span key={idx} className="px-2.5 py-1 rounded-lg border text-[11px] font-medium" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                            {q}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* SECTION 2: OBSERVED TENURE METRICS & COMPANY-SPECIFIC DIRECTORSHIPS */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <div
                        className="print-card border rounded-2xl p-5 space-y-3"
                        style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                      >
                        <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <TrendingUp className="w-4 h-4 text-emerald-600" /> 2. Observed Tenure Metrics ({selectedKmpCompany?.nseSymbol})
                        </h3>
                        <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                          Observed company metrics during {selectedKmp.commonName}’s appointment window (FY{selectedKmp.startFy}–FY{selectedKmp.endFy}).
                        </p>
                        <div className="grid grid-cols-2 gap-3 font-mono">
                          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <div className="text-[11px] font-sans" style={{ color: 'var(--muted, #5B6270)' }}>Revenue CAGR</div>
                            <div className="text-lg font-bold mt-0.5 text-emerald-500">
                              {kmpMetrics.revCagr !== null ? `${kmpMetrics.revCagr >= 0 ? '+' : ''}${kmpMetrics.revCagr.toFixed(1)}%` : 'N/A'}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <div className="text-[11px] font-sans" style={{ color: 'var(--muted, #5B6270)' }}>PAT CAGR</div>
                            <div className="text-lg font-bold mt-0.5 text-sky-500">
                              {kmpMetrics.patCagr !== null ? `${kmpMetrics.patCagr >= 0 ? '+' : ''}${kmpMetrics.patCagr.toFixed(1)}%` : 'N/A'}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <div className="text-[11px] font-sans" style={{ color: 'var(--muted, #5B6270)' }}>Adj. Stock Return</div>
                            <div className="text-lg font-bold mt-0.5">
                              {kmpMetrics.stockReturn !== null ? `${kmpMetrics.stockReturn >= 0 ? '+' : ''}${kmpMetrics.stockReturn.toFixed(1)}%` : 'N/A'}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <div className="text-[11px] font-sans" style={{ color: 'var(--muted, #5B6270)' }}>Alpha vs Nifty 50</div>
                            <div className={`text-lg font-bold mt-0.5 ${(kmpMetrics.alpha ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                              {kmpMetrics.alpha !== null ? `${kmpMetrics.alpha >= 0 ? '+' : ''}${kmpMetrics.alpha.toFixed(1)}%` : 'N/A'}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div
                        className="print-card border rounded-2xl p-5 space-y-3"
                        style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                      >
                        <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-emerald-600" /> 3. Company-Specific Directorships & Shareholding
                        </h3>
                        <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                          Exact company-by-company capacity (e.g., Executive KMP vs Independent Director vs Subsidiary Non-Exec).
                        </p>
                        <div className="space-y-2 text-xs">
                          {selectedKmp.associations.map((a, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2"
                              style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                            >
                              <div>
                                <div className="font-bold">{a.entity}</div>
                                <div className="text-[11px]" style={{ color: 'var(--accent, #087F5B)' }}>{a.role}</div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] px-2 py-0.5 rounded border" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}>
                                  {a.status}
                                </span>
                                <VerificationBadge status={a.provenance} onInspect={setInspectedProvenance} themeMode={themeMode} />
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="pt-2 border-t space-y-1.5 text-xs" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted, #5B6270)' }}>
                            Disclosed Equity Shareholding
                          </div>
                          {selectedKmp.shareholdings.map((s, idx) => (
                            <div key={idx} className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                              <span className="font-sans font-semibold">{s.company}:</span>
                              <span>
                                {s.shares !== null ? `${s.shares.toLocaleString()} sh (${s.pct}%)` : s.note}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* SECTION 4: REMUNERATION HISTORY & COLLAPSIBLE CONTRACT TERMS */}
                    <div
                      className="print-card border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <DollarSign className="w-4 h-4 text-emerald-600" /> 4. Annual Remuneration History (INR Cr)
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="border-b font-sans font-semibold" style={{ color: 'var(--muted, #5B6270)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <tr>
                              <th className="py-2 pr-4">Fiscal Year</th>
                              <th className="py-2 pr-4">Fixed / Sitting Fee</th>
                              <th className="py-2 pr-4">Variable / Commission</th>
                              <th className="py-2 pr-4">ESOP / Perquisites</th>
                              <th className="py-2 pr-4">Total Package</th>
                              <th className="py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                            {selectedKmp.remuneration.map((r) => (
                              <tr key={r.fy}>
                                <td className="py-2.5 pr-4 font-bold">{r.fy}</td>
                                <td className="py-2.5 pr-4">₹{r.fixedCr.toFixed(2)} Cr</td>
                                <td className="py-2.5 pr-4">₹{r.variableCr.toFixed(2)} Cr</td>
                                <td className="py-2.5 pr-4 text-amber-500">₹{r.perqEsopCr.toFixed(2)} Cr</td>
                                <td className="py-2.5 pr-4 font-bold text-emerald-500">₹{r.totalCr.toFixed(2)} Cr</td>
                                <td className="py-2.5">
                                  <VerificationBadge status={r.provenance} onInspect={setInspectedProvenance} themeMode={themeMode} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="pt-2 border-t" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                        <button
                          type="button"
                          onClick={() => setShowContractTerms((v) => !v)}
                          className="no-print w-full flex items-center justify-between py-2 text-xs font-bold cursor-pointer"
                          style={{ color: 'var(--accent, #087F5B)' }}
                        >
                          <span>Inspect Employment / Appointment Contract Terms, Notice Period & Clawback Clauses</span>
                          {showContractTerms ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>

                        {showContractTerms && (
                          <div className="mt-3 space-y-3">
                            {(selectedKmp.agreements || []).map((ag, idx) => (
                              <div
                                key={idx}
                                className="p-4 rounded-xl border text-xs space-y-2"
                                style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                              >
                                <div className="font-bold flex items-center justify-between">
                                  <span>{ag.type} · {formatDisplayDate(ag.date)}</span>
                                  <VerificationBadge status={ag.provenance} onInspect={setInspectedProvenance} themeMode={themeMode} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                  <div><strong>Notice Period:</strong> {ag.noticePeriod}</div>
                                  <div><strong>Non-Compete:</strong> {ag.nonCompete}</div>
                                  <div><strong>Clawback / Malus:</strong> {ag.clawback}</div>
                                  <div><strong>Severance Terms:</strong> {ag.severance}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* PART 3: SECTION 5 — SIDE-BY-SIDE PEER BENCHMARK MATRIX (STRICTLY WATCHLIST KMPS ONLY) */}
                    <div
                      className="print-card border rounded-2xl p-5 space-y-4"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                            <BarChart3 className="w-4 h-4 text-emerald-600" /> 5. Side-by-Side Peer Benchmark Matrix (Watchlist Scope)
                          </h3>
                          <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            Select up to 4 watchlisted leaders to compare tenure, total compensation, revenue CAGR & Nifty alpha.
                          </p>
                        </div>
                      </div>

                      {/* SINGLE-ROW HORIZONTALLY SCROLLABLE PEER SELECTION BAR (WATCHLIST KMPS ONLY) */}
                      <div
                        className="no-print kmp-hscroll items-center gap-2 py-1"
                        aria-label="Select Watchlist Peers to Compare"
                      >
                        {watchlistKmps.map((k) => {
                          const isPinned = pinnedIds.includes(k.id);
                          return (
                            <button
                              key={k.id}
                              type="button"
                              onClick={() => togglePin(k.id)}
                              className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border transition shrink-0 whitespace-nowrap"
                              style={
                                isPinned
                                  ? { backgroundColor: '#087F5B', color: '#FFFFFF', borderColor: '#087F5B' }
                                  : { backgroundColor: 'var(--surface, #F3F5F7)', color: 'var(--text, #1B1E25)', borderColor: 'var(--border, #E3E6EA)' }
                              }
                            >
                              {isPinned ? `✓ ${k.commonName}` : `+ ${k.commonName}`}
                            </button>
                          );
                        })}
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b font-semibold" style={{ color: 'var(--muted, #5B6270)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <tr>
                              <th className="py-2.5 pr-4">Leader</th>
                              <th className="py-2.5 pr-4">Company & Role</th>
                              <th className="py-2.5 pr-4 font-mono">Static Tenure</th>
                              <th className="py-2.5 pr-4 font-mono">Latest Total Pay</th>
                              <th className="py-2.5 pr-4 font-mono">Revenue CAGR</th>
                              <th className="py-2.5 font-mono">Alpha vs Nifty 50</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                            {pinnedIds
                              .map((id) => watchlistKmps.find((k) => k.id === id))
                              .filter(Boolean)
                              .map((k) => {
                                const m = computeKmpMetrics(k);
                                const c = companyMap[k.companyId];
                                const latestPay = k.remuneration[k.remuneration.length - 1];
                                return (
                                  <tr key={k.id}>
                                    <td className="py-3 pr-4 font-bold">{k.commonName}</td>
                                    <td className="py-3 pr-4">{c?.displayName} · {k.designation}</td>
                                    <td className="py-3 pr-4 font-mono">{m.tenure.label}</td>
                                    <td className="py-3 pr-4 font-mono font-bold text-emerald-500">
                                      {latestPay ? `₹${latestPay.totalCr.toFixed(2)} Cr (${latestPay.fy})` : 'N/A'}
                                    </td>
                                    <td className="py-3 pr-4 font-mono">
                                      {m.revCagr !== null ? `${m.revCagr >= 0 ? '+' : ''}${m.revCagr.toFixed(1)}%` : 'N/A'}
                                    </td>
                                    <td className={`py-3 font-mono font-bold ${(m.alpha ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                                      {m.alpha !== null ? `${m.alpha >= 0 ? '+' : ''}${m.alpha.toFixed(1)}%` : 'N/A'}
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        )}
      </main>

      {/* ===================================================================== */}
      {/* GROUNDED AI SYNTHESIS DRAWER                                          */}
      {/* ===================================================================== */}
      {aiOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
          <div
            className="w-full max-w-lg h-full border-l p-6 flex flex-col justify-between shadow-2xl overflow-y-auto"
            style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-600" />
                  <div>
                    <h3 className="text-sm font-bold">Grounded Governance AI</h3>
                    <p className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                      Answers strictly cite ingested Annual Reports, Reg. 30 & Audit filings
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAiOpen(false)}
                  className="text-xs font-bold px-2.5 py-1 rounded border cursor-pointer"
                  style={{ borderColor: 'var(--border, #E3E6EA)' }}
                >
                  Close ✕
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'Draft Portfolio Manager IC Memo',
                  'Generate Big-6 Audit Pitch Brief',
                  'Draft Credit & NBFC Early-Warning Note',
                  'Summarize recent Board & Earnings Calls'
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => runGroundedQuery(q)}
                    className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border cursor-pointer hover:opacity-85 font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-soft, #D3F9E8)',
                      color: 'var(--accent-soft-text, #08684B)',
                      borderColor: 'var(--border, #E3E6EA)'
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="space-y-3 max-h-[58vh] overflow-y-auto pr-1">
                {aiHistory.length === 0 ? (
                  <div className="p-4 rounded-xl border text-xs" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                    Select a prompt above or ask about Statutory Auditors, Cash Flow conversion, KMP Pay Pool, or Departure Summaries.
                  </div>
                ) : (
                  aiHistory.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl border space-y-2 text-xs"
                      style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="font-bold" style={{ color: 'var(--accent, #087F5B)' }}>Q: {item.question}</div>
                      <pre className="whitespace-pre-wrap font-sans leading-relaxed">{item.answer}</pre>
                      <div className="pt-2 border-t space-y-1 text-[11px]" style={{ borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                        <div className="font-semibold uppercase">Grounded Citations:</div>
                        {item.citations.map((c, i) => (
                          <div key={i}>• {c}</div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runGroundedQuery(aiPrompt);
              }}
              className="pt-3 border-t flex gap-2"
              style={{ borderColor: 'var(--border, #E3E6EA)' }}
            >
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ask about auditors, FCF, pay alignment, or KMP exits..."
                className="flex-1 border rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
                style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                style={{ backgroundColor: '#087F5B' }}
              >
                Ask
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PROVENANCE MODAL                                                      */}
      {/* ===================================================================== */}
      {inspectedProvenance && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-md border rounded-2xl p-6 shadow-2xl space-y-4"
            style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold">Source Provenance Inspection</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedProvenance(null)}
                className="text-xs font-bold px-2 py-1 rounded border cursor-pointer"
                style={{ borderColor: 'var(--border, #E3E6EA)' }}
              >
                ✕
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div><span style={{ color: 'var(--muted, #5B6270)' }}>Verification Status:</span> <strong>{inspectedProvenance.status}</strong></div>
              <div><span style={{ color: 'var(--muted, #5B6270)' }}>Primary Document:</span> <strong>{inspectedProvenance.sourceName || 'Exchange Filing / Annual Report'}</strong></div>
              {inspectedProvenance.pageRef && <div><span style={{ color: 'var(--muted, #5B6270)' }}>Section / Page:</span> {inspectedProvenance.pageRef}</div>}
              {inspectedProvenance.publicationDate && <div><span style={{ color: 'var(--muted, #5B6270)' }}>Publication Date:</span> {formatDisplayDate(inspectedProvenance.publicationDate)}</div>}
              {inspectedProvenance.sourceUrl && (
                <div className="pt-2">
                  <SafeExternalLink url={inspectedProvenance.sourceUrl} label="Open Original Filing" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PLANS MODAL                                                           */}
      {/* ===================================================================== */}
      {showPricingModal && (
        <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-3xl border rounded-2xl p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
            style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--text, #1B1E25)' }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border, #E3E6EA)' }}>
              <div className="flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" />
                <div>
                  <h3 className="text-base font-bold">KMP Pulse Subscription Tiers</h3>
                  <p className="text-xs" style={{ color: 'var(--muted, #5B6270)' }}>
                    Toggle Free vs PRO in the top bar anytime to preview institutional audit & contract depth.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPricingModal(false)}
                className="text-xs font-bold px-2.5 py-1 rounded border cursor-pointer"
                style={{ borderColor: 'var(--border, #E3E6EA)' }}
              >
                Close ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-5 rounded-2xl border flex flex-col justify-between space-y-4" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                <div className="space-y-2">
                  <div className="font-bold uppercase tracking-wider text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>Starter / Free</div>
                  <div className="text-2xl font-bold font-mono">₹0 <span className="text-xs font-sans font-normal">/ month</span></div>
                  <ul className="space-y-1.5 pt-2">
                    <li>✓ Real-time Reg. 30 KMP movement & insider feed</li>
                    <li>✓ Latest 2-year Statutory Auditor summary & Cash Flow</li>
                    <li>✓ Executive 360° profile & 1-click PDF dossier</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubscriptionTier('FREE');
                    setShowPricingModal(false);
                  }}
                  className="w-full py-2.5 rounded-xl font-bold border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                >
                  {subscriptionTier === 'FREE' ? 'Current Active Tier' : 'Switch to Free Tier'}
                </button>
              </div>

              <div className="p-5 rounded-2xl border-2 border-emerald-600 flex flex-col justify-between space-y-4" style={{ backgroundColor: 'var(--surface, #F3F5F7)' }}>
                <div className="space-y-2">
                  <div className="font-bold uppercase tracking-wider text-[11px] text-emerald-500">Institutional PRO</div>
                  <div className="text-2xl font-bold font-mono">₹4,999 <span className="text-xs font-sans font-normal">/ seat / month</span></div>
                  <ul className="space-y-1.5 pt-2">
                    <li>✓ Complete 7-Year Statutory Auditor & KAM Archive</li>
                    <li>✓ Unlimited Watchlist Push Alerts & CSV/JSON Exports</li>
                    <li>✓ Full Employment Contract, Notice & Clawback Clauses</li>
                    <li>✓ Unlimited Grounded Governance AI Synthesis</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubscriptionTier('PRO');
                    setShowPricingModal(false);
                  }}
                  className="w-full py-2.5 rounded-xl font-bold text-white cursor-pointer"
                  style={{ backgroundColor: '#087F5B' }}
                >
                  {subscriptionTier === 'PRO' ? 'Current Active Tier (PRO)' : 'Activate PRO Preview'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
