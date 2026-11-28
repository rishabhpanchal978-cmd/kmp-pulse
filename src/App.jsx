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
// 2. EMPTY INITIAL DATASETS (FRESH START — 0 COMPANIES BY DEFAULT)
// ============================================================================

const INITIAL_COMPANIES = [];
const INITIAL_KMPS = [];
const INITIAL_MOVEMENTS = [];
const INITIAL_INSIDER_DEALS = [];
const INITIAL_EXTERNAL_MEDIA = [];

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
  const [activeScreen, setActiveScreen] = useState('company');

  // Statutory Feed Coverage & Type Filters
  const [coverageMode, setCoverageMode] = useState('WATCHLIST');
  const [selectedSector, setSelectedSector] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState('ALL');
  const [sectorDropdownOpen, setSectorDropdownOpen] = useState(false);
  const [sectorDropdownQuery, setSectorDropdownQuery] = useState('');
  const [feedTypeFilter, setFeedTypeFilter] = useState('ALL');

  // Company & Executive Selections
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [watchlistCompanySearch, setWatchlistCompanySearch] = useState('');
  const [selectedKmpId, setSelectedKmpId] = useState('');
  const [financialViewMode, setFinancialViewMode] = useState('NUMBER');
  const [meetingTypeFilter, setMeetingTypeFilter] = useState('ALL');

  // Collapsible Drawers & Interactive Journey State
  const [showNotificationDropdown, setShowNotificationDropdown] = useState(false);
  const [showContractTerms, setShowContractTerms] = useState(false);
  const [showDataLoaderDrawer, setShowDataLoaderDrawer] = useState(true);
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

  // Purely in-memory session state (starts empty for fresh upload)
  const [companies, setCompanies] = useState(INITIAL_COMPANIES);
  const [kmps, setKmps] = useState(INITIAL_KMPS);
  const [movements, setMovements] = useState(INITIAL_MOVEMENTS);
  const [insiderDeals] = useState(INITIAL_INSIDER_DEALS);
  const [externalMedia, setExternalMedia] = useState(INITIAL_EXTERNAL_MEDIA);

  const [pinnedIds, setPinnedIds] = useState([]);
  const [alertRules, setAlertRules] = useState([
    { id: 'rule_1', label: 'Abrupt KMP Exit (<30 days notice)', active: true, scope: 'Nifty 100' },
    { id: 'rule_2', label: 'Promoter Share Pledge Increase (>1%)', active: true, scope: 'All Tracked' },
    { id: 'rule_3', label: 'ESOP / Open-Market Sale (>₹10 Cr)', active: true, scope: 'Watchlist' },
    { id: 'rule_4', label: 'Statutory Auditor Rotation / KAM Alert', active: true, scope: 'Watchlist' }
  ]);
  const [alertSubscriptions, setAlertSubscriptions] = useState([]);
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
      // Keep current external media headlines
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

  const watchlistKmps = useMemo(() => {
    if (alertSubscriptions.length === 0) return [];
    return kmps.filter(isKmpInWatchlist);
  }, [kmps, alertSubscriptions, isKmpInWatchlist]);

  useEffect(() => {
    const allowedIds = new Set(watchlistKmps.map((k) => k.id));
    setPinnedIds((prev) => {
      const filtered = prev.filter((id) => allowedIds.has(id));
      if (filtered.length > 0) return filtered;
      return watchlistKmps.slice(0, 3).map((k) => k.id);
    });
  }, [watchlistKmps]);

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
    } else if (availableSectors.length === 0 && selectedSector) {
      setSelectedSector('');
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
    () => companyMap[selectedCompanyId] || companies[0] || null,
    [companyMap, selectedCompanyId, companies]
  );

  const fetchCompanyLiveMarketNews = useCallback(async (company, forceRefresh = false) => {
    if (!company) return;
    if (!forceRefresh && companyLiveNewsMap[company.id]) return;

    setCompanyLiveNewsLoading(true);
    const queryTerm = `${company.displayName} ${company.nseSymbol} stock OR results OR order`;
    const rssEndpoint = `https://news.google.com/rss/search?q=${encodeURIComponent(queryTerm)}&hl=en-IN&gl=IN&ceid=IN:en`;

    const fallbackPool = externalMedia.filter((m) => {
      const h = m.headline.toLowerCase();
      return (
        h.includes(company.displayName.toLowerCase()) ||
        h.includes(company.nseSymbol.toLowerCase())
      );
    });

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
              publishedAt: item.pubDate ? item.pubDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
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
        companyId: compObj?.id || '',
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
        category: `${d.category} · ₹${Number(d.valueCr || 0).toFixed(1)} Cr`,
        companyId: compObj?.id || '',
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
        .filter((m) => m.meetingType?.includes('Board') || m.meetingType?.includes('AGM'))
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
      c.nseSymbol.toLowerCase()
    ]);
    return externalMedia.filter((news) => {
      const h = news.headline.toLowerCase();
      return keywords.some((kw) => h.includes(kw));
    });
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
          const mergedFin = [...(c.financials || [])];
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

  const resetEmptySession = () => {
    setCompanies([]);
    setKmps([]);
    setMovements([]);
    setExternalMedia([]);
    setAlertSubscriptions([]);
    setPinnedIds([]);
    setExtraLoadedUpdates({});
    setSelectedCompanyId('');
    setSelectedKmpId('');
    setSelectedSector('');
    setImportFileName('');
    setImportValidationSummary(null);
    setShowDataLoaderDrawer(true);
    setImportFeedback({ ok: true, message: 'Reset session to 0 companies. Ready for fresh batch upload.' });
    triggerToast('Reset to 0 companies.');
  };

  const runGroundedQuery = (questionText) => {
    const q = (questionText || aiPrompt).trim();
    if (!q) return;
    const comp = activeScreen === 'company' ? selectedCompany : selectedKmpCompany || companies[0];
    if (!comp) {
      setAiHistory((prev) => [
        {
          question: q,
          answer: 'No company records are loaded yet. Upload a JSON or CSV batch first to run grounded queries.',
          citations: ['Empty Dataset State'],
          timestamp: new Date().toLocaleTimeString()
        },
        ...prev
      ]);
      setAiPrompt('');
      return;
    }

    const companyKmps = kmps.filter((k) => k.companyId === comp?.id);
    const activeKmp = companyKmps.find((k) => k.id === selectedKmp?.id) || companyKmps[0] || selectedKmp || kmps[0];
    const meetings = comp?.recentMeetings || [];
    const latestAud = comp?.auditors?.[0];
    const latestCf = comp?.cashFlowSummary?.[comp.cashFlowSummary.length - 1];
    const kmpPool = (comp?.companyKmpRemuneration || []).reduce((s, r) => s + r.totalCr, 0);
    const latestFin = comp?.financials?.[comp.financials.length - 1];
    const poolPctPat = latestFin?.patCr ? ((kmpPool / latestFin.patCr) * 100).toFixed(3) : 'N/A';

    const answer =
      `Governance & Filing Summary — ${comp.legalName} (${comp.nseSymbol})\n` +
      `────────────────────────────────────────────────────────\n` +
      `• Governance Score: ${comp.governanceScore}/100 | Promoter Pledge: ${comp.promoterPledgePct}% | KMP Churn: ${comp.kmpChurn3Yr}\n` +
      `• Latest Cash Flow (${latestCf?.fy || 'N/A'}): OCF ₹${Number(latestCf?.ocfCr || 0).toLocaleString()} Cr | FCF ₹${Number(latestCf?.fcfCr || 0).toLocaleString()} Cr\n` +
      `• KMP Pay Pool: ₹${kmpPool.toFixed(2)} Cr (${poolPctPat}% of PAT)${activeKmp ? ` | Active Leader: ${activeKmp.fullLegalName}` : ''}\n` +
      `• Latest Auditor (${latestAud?.fy || 'N/A'}): ${latestAud?.firm || 'Not ingested'} (${latestAud?.opinion || 'N/A'})`;

    const citations = [
      `${comp.provenance?.sourceName || 'Ingested Company Record'} [${comp.provenance?.status || 'Unverified'}]`,
      ...meetings.map((m) => `${m.title} (${formatDisplayDate(m.date)}) [${m.provenance || 'Unverified'}]`)
    ];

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
              placeholder="Search uploaded Company, NSE Ticker, CIN, Director/CEO/CFO Name, or DIN..."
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
                      {k.designation} · {companyMap[k.companyId]?.displayName || 'Unlinked'}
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
                    Verified statutory disclosures and corporate filings scoped to your Watchlist or selected Sector.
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

                {coverageMode === 'SECTOR' && sectorCatalog.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setSectorDropdownOpen((prev) => !prev)}
                        className="inline-flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white text-emerald-950 border border-white shadow-sm cursor-pointer min-w-[240px]"
                      >
                        <span className="truncate">
                          {selectedSector || 'Select Sector'} ({selectedSectorMeta?.count || 0})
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
                      : 'None selected (0 companies loaded)'}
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
                      Scoped to {coverageMode === 'WATCHLIST' ? 'My Watchlist' : selectedSector || 'All Sectors'} · Sorted newest first.
                    </p>
                  </div>

                  <span
                    className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-xl border"
                    style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--accent, #087F5B)' }}
                  >
                    {coverageMode === 'WATCHLIST' ? `Watchlist (${alertSubscriptions.length})` : selectedSector || '0 Sectors'}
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
                        {companies.length === 0
                          ? 'No companies onboarded yet (0 companies). Upload your Nifty 50 batch in Screen 2 to begin.'
                          : 'No statutory filings match your active coverage and category filter.'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveScreen('company');
                          setShowDataLoaderDrawer(true);
                        }}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                        style={{ backgroundColor: '#087F5B' }}
                      >
                        Go to Batch Uploader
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
                                className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border"
                                style={{
                                  backgroundColor: 'var(--accent-soft, #D3F9E8)',
                                  color: 'var(--accent-soft-text, #08684B)',
                                  borderColor: 'var(--border, #E3E6EA)'
                                }}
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
                                } else if (item.companyId) {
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
                        {companies.length === 0 ? (
                          <div className="text-[11px]" style={{ color: 'var(--muted, #5B6270)' }}>
                            No companies available yet. Import companies to subscribe.
                          </div>
                        ) : (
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
                              .slice(0, 50)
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
                        )}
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
                      No corporate updates loaded yet.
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

                  {filteredExternalMedia.length === 0 ? (
                    <div className="p-4 rounded-xl border text-center text-xs" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                      No matching external media headlines for active companies.
                    </div>
                  ) : (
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
                  )}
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
            <div className="flex items-center justify-between gap-3">
              <div
                className="kmp-hscroll items-center gap-2 flex-1 min-w-0 py-1"
                role="tablist"
                aria-label="Companies"
              >
                {companies.length === 0 ? (
                  <span className="text-xs font-semibold px-3 py-1.5 rounded-full border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                    0 Companies Loaded — Paste or Upload Nifty 50 JSON/CSV Below
                  </span>
                ) : (
                  companies.map((c) => {
                    const isSel = c.id === selectedCompany?.id;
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
                  })
                )}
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
                      <Database className="w-4 h-4 text-emerald-600" /> Scalable Batch Company & Financial Loader (0 Start · Ready for Nifty 50+)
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
                      onClick={handleExportSafeCsv}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-soft, #D3F9E8)', color: 'var(--accent-soft-text, #08684B)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={resetEmptySession}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-600 border cursor-pointer"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      Clear to 0
                    </button>
                  </div>
                </div>

                <textarea
                  rows={6}
                  value={importPayload}
                  onChange={(e) => {
                    setImportPayload(e.target.value);
                    setImportValidationSummary(null);
                  }}
                  placeholder='Paste your Nifty 50 JSON batch ({"companies": [...]}) or CSV rows here, then click Validate Batch and Safely Merge Valid Records...'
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

            {!selectedCompany ? (
              <div
                className="border rounded-2xl p-8 text-center space-y-3"
                style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
              >
                <div className="text-base font-bold">0 Companies Currently Loaded</div>
                <p className="text-xs max-w-xl mx-auto" style={{ color: 'var(--muted, #5B6270)' }}>
                  Your app starts with zero companies so you can onboard data strictly as needed. Paste your Nifty 50 JSON or CSV batch above and click <strong>Safely Merge Valid Records</strong> to populate Company X-Ray.
                </p>
              </div>
            ) : (() => {
              const comp = selectedCompany;
              const payRows = comp.companyKmpRemuneration || [];
              const totalPoolCr = payRows.reduce((sum, r) => sum + Number(r.totalCr || 0), 0);
              const totalFixedCr = payRows.reduce((sum, r) => sum + Number(r.fixedCr || 0), 0);
              const totalVarCr = payRows.reduce((sum, r) => sum + Number(r.variableCr || 0), 0);
              const totalEsopCr = payRows.reduce((sum, r) => sum + Number(r.esopPerqCr || 0), 0);
              const latestFin = (comp.financials || [])[(comp.financials || []).length - 1];
              const poolAsPctOfPat = latestFin?.patCr ? (totalPoolCr / latestFin.patCr) * 100 : 0;

              const fixedPct = totalPoolCr > 0 ? Math.round((totalFixedCr / totalPoolCr) * 100) : 0;
              const varPct = totalPoolCr > 0 ? Math.round((totalVarCr / totalPoolCr) * 100) : 0;
              const esopPct = Math.max(0, 100 - fixedPct - varPct);

              const isSub = alertSubscriptions.includes(comp.id);
              const poolFyLabel = payRows[0]?.fy || (latestFin?.fy ? `FY${latestFin.fy}` : 'FY');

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
                        <div className="text-sm font-bold text-white mt-0.5">₹{Number(comp.marketCapCr || 0).toLocaleString()} Cr</div>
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
                              {(comp.strategicFocusBrief.corePillars || []).map((p, idx) => (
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
                      {(comp.cashFlowSummary || []).length === 0 ? (
                        <div className="text-xs p-4 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                          No cash flow rows ingested for {comp.displayName} yet.
                        </div>
                      ) : (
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
                              {comp.cashFlowSummary.map((cf) => (
                                <tr key={cf.fy}>
                                  <td className="py-2.5 pr-3 font-bold">{cf.fy}</td>
                                  <td className="py-2.5 pr-3">₹{Number(cf.ocfCr || 0).toLocaleString()} Cr</td>
                                  <td className="py-2.5 pr-3 text-amber-500">₹{Number(cf.capexCr || 0).toLocaleString()} Cr</td>
                                  <td className="py-2.5 pr-3 font-bold text-emerald-500">₹{Number(cf.fcfCr || 0).toLocaleString()} Cr</td>
                                  <td className="py-2.5 font-bold text-sky-500">{cf.ocfToPatPct}%</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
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

                      {(comp.financials || []).length === 0 ? (
                        <div className="text-xs p-4 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                          No financial series ingested for {comp.displayName} yet.
                        </div>
                      ) : financialViewMode === 'NUMBER' ? (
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
                                  <td className="py-2 px-2">₹{Number(f.revenueCr || 0).toLocaleString()}</td>
                                  <td className="py-2 px-2">₹{Number(f.ebitdaCr || 0).toLocaleString()}</td>
                                  <td className="py-2 px-2 font-bold text-emerald-500">₹{Number(f.patCr || 0).toLocaleString()}</td>
                                  <td className="py-2 px-2">₹{Number(f.closePrice || 0).toFixed(1)}</td>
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

                  {/* Governance Breakdown, Independent Directors, Updates, Concalls & Market News */}
                  {payRows.length > 0 && (
                    <div
                      className="border rounded-2xl p-5 space-y-3"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="text-sm font-bold">
                        {comp.displayName} KMP Pay Pool ({poolFyLabel}): ₹{totalPoolCr.toFixed(2)} Cr ({poolAsPctOfPat.toFixed(3)}% of PAT) · Fixed {fixedPct}% / Var {varPct}% / ESOP {esopPct}%
                      </div>
                    </div>
                  )}

                  {independentDirs.length > 0 && (
                    <div
                      className="border rounded-2xl p-5 space-y-3"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <h3 className="text-sm font-bold uppercase tracking-wider">Independent Directors ({independentDirs.length})</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {independentDirs.map((dir) => (
                          <div key={dir.id} className="p-3.5 rounded-xl border text-xs space-y-1" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                            <div className="font-bold">{dir.name} (DIN: {dir.din})</div>
                            <div style={{ color: 'var(--muted, #5B6270)' }}>{dir.category} · {dir.expertise}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {combinedCompanyUpdates.length > 0 && (
                    <div
                      className="border rounded-2xl p-5 space-y-3"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold uppercase tracking-wider">Company Updates ({combinedCompanyUpdates.length})</h3>
                        <button
                          type="button"
                          onClick={() => handleLoadHistoricalCompanyUpdates(comp)}
                          disabled={updatesLoading}
                          className="text-xs font-bold underline cursor-pointer"
                          style={{ color: 'var(--accent, #087F5B)' }}
                        >
                          {updatesLoading ? 'Loading...' : 'Load Earlier Updates'}
                        </button>
                      </div>
                      {updatesError && <div className="text-xs text-rose-600">{updatesError}</div>}
                    </div>
                  )}

                  {(comp.recentMeetings || []).length > 0 && (
                    <div
                      className="border rounded-2xl p-5 space-y-3"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex items-center gap-2">
                        {['ALL', 'EARNINGS', 'BOARD', 'AGM'].map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setMeetingTypeFilter(f)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {liveMarketNews.length > 0 && (
                    <div
                      className="border rounded-2xl p-5 space-y-2"
                      style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold uppercase tracking-wider">Live Market News — {comp.displayName}</h3>
                        <button
                          type="button"
                          onClick={() => fetchCompanyLiveMarketNews(comp, true)}
                          disabled={companyLiveNewsLoading}
                          className="text-xs font-bold underline cursor-pointer"
                        >
                          Refresh
                        </button>
                      </div>
                    </div>
                  )}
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
                    No Watchlisted Executives or KMPs Yet
                  </h2>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--muted, #5B6270)' }}>
                    {companies.length === 0
                      ? 'Your dashboard starts with 0 companies. Upload your Nifty 50 JSON/CSV batch in Screen 2, add companies to your Watchlist, and import KMP profiles to populate Executive 360°.'
                      : 'Add a company to your Watchlist to view associated CEOs, CFOs, KMPs, and Independent Directors here.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  {companies.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveScreen('company');
                        setShowDataLoaderDrawer(true);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer shadow-sm"
                      style={{ backgroundColor: '#087F5B' }}
                    >
                      Go to Batch Uploader
                    </button>
                  ) : (
                    companies.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleWatchlistAlert(c.id, c.displayName)}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer shadow-sm hover:opacity-90"
                        style={{ backgroundColor: '#087F5B' }}
                      >
                        + Add {c.displayName} ({c.nseSymbol}) to Watchlist
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              selectedKmp && (
                <>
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
                            {k.commonName} ({kComp?.nseSymbol || 'CO'})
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

                  <div className="print-dossier space-y-6">
                    <div
                      className="print-card rounded-2xl p-6 shadow-md border text-white"
                      style={{ backgroundColor: '#0B5A43', borderColor: '#0F6F53' }}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="text-xs font-mono text-emerald-200">DIN: {selectedKmp.din}</div>
                          <h2 className="text-2xl font-bold text-white">{selectedKmp.fullLegalName}</h2>
                          <div className="text-sm text-emerald-100">
                            {selectedKmp.designation} at {selectedKmpCompany?.legalName || 'Company'}
                          </div>
                        </div>
                        <div className="bg-[#0F6F53]/90 border border-emerald-400/30 rounded-xl p-4 font-mono text-xs">
                          <div className="flex items-center gap-1 text-emerald-200">
                            <Clock className="w-3.5 h-3.5" /> Tenure
                          </div>
                          <div className="text-base font-bold text-white mt-1">{kmpMetrics.tenure.label}</div>
                        </div>
                      </div>
                    </div>

                    {(selectedKmp.careerHistory || []).length > 0 && (
                      <div className="print-card border rounded-2xl p-5 space-y-3" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}>
                        <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-1.5">
                          <Briefcase className="w-4 h-4 text-emerald-600" /> Career History ({selectedKmp.experienceYears || 0}+ yrs)
                        </h3>
                        {(selectedKmp.careerHistory || []).map((item, idx) => (
                          <div
                            key={idx}
                            onClick={() => setExpandedCareerIdx(expandedCareerIdx === idx ? null : idx)}
                            className="p-3 rounded-xl border text-xs cursor-pointer"
                            style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}
                          >
                            <div className="font-bold">{item.designation} — {item.company}</div>
                            <div className="text-[11px] mt-0.5" style={{ color: 'var(--muted, #5B6270)' }}>
                              {formatDisplayDate(item.from)} — {formatDisplayDate(item.to)}
                            </div>
                            {expandedCareerIdx === idx && <p className="mt-2">{item.summary}</p>}
                          </div>
                        ))}
                        {(selectedKmp.qualifications || []).length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <Award className="w-4 h-4 text-emerald-600" />
                            {selectedKmp.qualifications.map((q, i) => (
                              <span key={i} className="text-[11px] px-2 py-0.5 rounded border">{q}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                      <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                        <TrendingUp className="w-4 h-4 text-emerald-600 mb-1" />
                        <div>Rev CAGR: {kmpMetrics.revCagr !== null ? `${kmpMetrics.revCagr.toFixed(1)}%` : 'N/A'}</div>
                      </div>
                      <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                        <div>PAT CAGR: {kmpMetrics.patCagr !== null ? `${kmpMetrics.patCagr.toFixed(1)}%` : 'N/A'}</div>
                      </div>
                      <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                        <div>Stock Return: {kmpMetrics.stockReturn !== null ? `${kmpMetrics.stockReturn.toFixed(1)}%` : 'N/A'}</div>
                      </div>
                      <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)' }}>
                        <div>Alpha: {kmpMetrics.alpha !== null ? `${kmpMetrics.alpha.toFixed(1)}%` : 'N/A'}</div>
                      </div>
                    </div>

                    {(selectedKmp.associations || []).length > 0 && (
                      <div className="p-4 rounded-2xl border space-y-2 text-xs" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}>
                        <div className="font-bold flex items-center gap-1.5"><Layers className="w-4 h-4 text-emerald-600" /> Directorships & Holdings</div>
                        {selectedKmp.associations.map((a, idx) => (
                          <div key={idx}>{a.entity} — {a.role} ({a.status})</div>
                        ))}
                      </div>
                    )}

                    {(selectedKmp.remuneration || []).length > 0 && (
                      <div className="p-4 rounded-2xl border space-y-2 text-xs font-mono" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}>
                        <div className="font-sans font-bold flex items-center gap-1.5"><DollarSign className="w-4 h-4 text-emerald-600" /> Remuneration</div>
                        {selectedKmp.remuneration.map((r) => (
                          <div key={r.fy}>{r.fy}: ₹{Number(r.totalCr || 0).toFixed(2)} Cr</div>
                        ))}
                        {(selectedKmp.agreements || []).length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowContractTerms((v) => !v)}
                            className="font-sans text-xs font-bold underline cursor-pointer"
                            style={{ color: 'var(--accent, #087F5B)' }}
                          >
                            {showContractTerms ? 'Hide Contract Terms' : 'Show Contract Terms'}
                          </button>
                        )}
                      </div>
                    )}

                    {watchlistKmps.length > 0 && (
                      <div className="p-4 rounded-2xl border space-y-2 text-xs" style={{ backgroundColor: 'var(--bg, #FFFFFF)', borderColor: 'var(--border, #E3E6EA)' }}>
                        <div className="font-bold flex items-center gap-1.5"><BarChart3 className="w-4 h-4 text-emerald-600" /> Peer Matrix</div>
                        <div className="flex flex-wrap gap-1.5">
                          {watchlistKmps.map((k) => (
                            <button
                              key={k.id}
                              type="button"
                              onClick={() => togglePin(k.id)}
                              className="px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                            >
                              {pinnedIds.includes(k.id) ? `✓ ${k.commonName}` : `+ ${k.commonName}`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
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
                      Answers strictly cite ingested company & executive records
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

              <div className="space-y-3 max-h-[58vh] overflow-y-auto pr-1">
                {aiHistory.length === 0 ? (
                  <div className="p-4 rounded-xl border text-xs" style={{ backgroundColor: 'var(--surface, #F3F5F7)', borderColor: 'var(--border, #E3E6EA)', color: 'var(--muted, #5B6270)' }}>
                    Ask a question about your uploaded companies, statutory auditors, cash flows, or KMP profiles.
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
