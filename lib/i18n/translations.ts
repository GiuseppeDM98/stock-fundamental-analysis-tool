export type Language = "en" | "it";

export type Translations = {
  // ─── Already-translated (first pass) ───────────────────────────────────────
  trendImproved: string;
  trendWorsened: string;
  trendStable: string;
  close: string;
  whatIsIt: string;
  howToRead: string;
  infoAbout: string;
  savedAnalysisSingular: string;
  savedAnalysisPlural: string;
  purchases: string;
  positionLabel: string;
  dcfWarningNote: string;
  dcfWarningBeforeSector: string;
  dcfWarningAfterSector: string;
  openPosition: string;
  loadingPnL: string;
  // A price↔value comparison dropped because the currencies differ (sameCurrency).
  pnlUnavailable: string;
  pnlMixedCurrencies: string;
  verdictCurrencyMismatch: string;
  recapCurrencyMismatch: string;
  chartEmptyState: string;
  portfolioValueOverTime: string;
  valueLabel: string;
  costLabel: string;
  selectLanguage: string;

  // ─── Navigation ─────────────────────────────────────────────────────────────
  navSavedAnalyses: string;
  navPortfolio: string;
  navSignIn: string;
  navSignOut: string;
  navRegister: string;
  navOpenMenu: string;
  navCloseMenu: string;

  // ─── Common actions ─────────────────────────────────────────────────────────
  loadingState: string;
  deleteBtn: string;
  analyzeBtn: string;
  cancelBtn: string;
  savingState: string;
  rerun: string;
  downloadPdf: string;

  // ─── Portfolio ──────────────────────────────────────────────────────────────
  totalCost: string;
  currentValue: string;
  totalPnL: string;
  convertedToEur: string;
  aggregatedView: string;
  perPurchaseView: string;
  addPositionBtn: string;
  addPurchaseBtn: string;
  addPositionTitle: string;
  noPositionsYet: string;
  loadingPrices: string;
  savePosition: string;
  fieldDate: string;
  fieldCompanyName: string;
  fieldCurrency: string;
  fieldPrice: string;
  fieldShares: string;
  fieldNotes: string;
  fieldNotesPlaceholder: string;
  fieldIsin: string;
  fieldIsinHint: string;
  totalDividends: string;
  dividendMarkerLabel: string;
  capitalDeployedMarkerLabel: string;
  dividendsGross: string;
  dividendsNet: string;
  dividendsAvgRate: string;
  fieldCapGainsTax: string;
  fieldCapGainsTaxHint: string;
  estimatedTax: string;
  netPnl: string;
  dailyChange: string;
  errorFillFields: string;
  errorFailedSave: string;
  errorFailedDelete: string;
  sharesUnit: string;
  exitSignalBadge: string;
  exitSignalReviewReached: string;
  exitSignalReviewConsider: string;
  exitSignalCta: string;
  // Close position (sale) flow
  closePositionBtn: string;
  closePositionTitle: string;
  sellPriceField: string;
  sellDateField: string;
  sharesToSellField: string;
  closePartialHint: string;
  realizedPreview: string;
  confirmCloseBtn: string;
  closeErrorShares: string;
  closedPositionsTitle: string;
  soldOn: string;
  heldFor: string;
  daysUnit: string;
  noOpenPositions: string;
  unrealizedPnL: string;
  realizedPnL: string;
  totalReturn: string;
  totalReturnHint: string;
  soldMarkerLabel: string;

  // ─── Analyses ───────────────────────────────────────────────────────────────
  noAnalysesYet: string;
  noAnalysesDesc: string;
  goToDashboard: string;
  searchPlaceholder: string;
  underFvFilter: string;
  sortLabel: string;
  sortRecent: string;
  sortTicker: string;
  sortPerformance: string;
  bearLabel: string;
  baseLabel: string;
  bullLabel: string;
  intrinsicBarLabel: string;
  buyTargetBarLabel: string;
  aboveIntrinsicFv: string;
  underIntrinsicFv: string;
  aboveBuyTarget: string;
  underBuyTarget: string;
  aboveFv: string;
  underFv: string;
  /** With "{low}–{high}" and {count}. */
  lensRangeLabel: string;
  /** With {value}: one lens alone. */
  lensRangeSingle: string;
  // After the range, when every lens is on one side of the analysis's value (one lens: singular).
  lensSideAllAbove: string;
  lensSideAllBelow: string;
  lensSideAbove: string;
  lensSideBelow: string;
  /** With {lens} and {analysis}, two currencies. */
  lensCurrencyMismatch: string;
  /** Before the name of the check a lens gives as the reason of a revision: whether it is
   *  repaired is the gate's to say, on the final numbers. */
  lensRevisionGate: string;
  reviewerLabel: string;
  analysisLabel: string;
  // Static header for the deterministic estimate-evolution history on the analyses card
  // (each row carries its own date range, so the title no longer trails a single date).
  evolutionTitle: string;
  // Caption under that header naming the metric shown (base intrinsic fair value).
  evolutionSubtitle: string;
  verdictBuy: string;
  verdictWatch: string;
  verdictOver: string;
  belowBuyTargetPhrase: string;
  aboveBuyTargetPhrase: string;
  priceShort: string;
  priceNa: string;
  totalsExcludeNoQuote: string;
  fvShort: string;
  viewReportBtn: string;
  reAnalyzeBtn: string;
  // Earnings calendar
  nextEarnings: string;
  staleSinceEarnings: string;
  upcomingEarnings: string;
  findEarningsAi: string;
  refreshEarnings: string;
  earningsUpdatedAt: string;
  noEarningsFound: string;
  noValuationData: string;
  olderAnalyses: string;
  noAnalysesMatchFilter: string;
  analysesCountLabel: string;
  tickerCountLabel: string;

  // ─── Dashboard ──────────────────────────────────────────────────────────────
  appTitle: string;
  appSubtitle: string;
  loadingAnalysis: string;
  errorUnableAnalysis: string;
  chartScenarioTitle: string;
  errorUnableQuote: string;
  errorUnableFundamentals: string;
  errorUnableValuation: string;
  errorUnexpected: string;

  // ─── AI panels ──────────────────────────────────────────────────────────────
  startingState: string;
  analyzingState: string;
  signInToAnalyze: string;
  deepValueTitle: string;
  deepValueDesc: string;
  deepAnalysisBtn: string;
  // A staged run (2026-10-27): the row is written by the server, a cut run is retried.
  deepValueCut: string;
  deepValueAlreadyRunning: string;
  runDatasetGone: string;
  requestFailed: string;
  deepValueRetry: string;
  deepValueRetryIn: string;
  deepValueOpenSaved: string;
  deepValueRelaunch: string;
  lensCut: string;
  lensSavedUnread: string;
  lensRetryPhase: string;
  lensPhase3Pending: string;
  analysisRunning: string;
  // A Deep Value run in four requests (2026-11-22): the phases, their usual duration, the
  // plan of a Retry, the web update's notes.
  deepValueReloadForNumbers: string;
  runPhaseUpdate: string;
  runPhaseValuation: string;
  runPhaseReport1: string;
  runPhaseReport2: string;
  runPhaseTypical: string;
  valuationSampleProgress: string;
  runRetryFrom: string;
  runRetryRestart: string;
  runResumeWithCommand: string;
  runRestartWithCommand: string;
  runCommandAtPhase: string;
  runCommandPastHour: string;
  producedByCommand: string;
  producedByCommandTitle: string;
  runRunningPhase: string;
  runCutAtPhase: string;
  webUpdateTitle: string;
  webUpdateFactRiskFree: string;
  webUpdateFactBeta: string;
  webUpdateFactBetaImplausible: string;
  webUpdateFactBetaSector: string;
  webUpdateFactNetDebt: string;
  webUpdateFactShares: string;
  webUpdateFactNotFound: string;
  analysisCut: string;
  analysisRetry: string;
  analysisRelaunch: string;
  analysisGone: string;

  // ─── Scenario panels ────────────────────────────────────────────────────────
  scenarioControls: string;
  scenarioControlsDdm: string;
  scenarioControlsEvEbitda: string;
  smartDefaults: string;
  smartDefaultsYahoo: string;
  genericDefaults: string;
  customSource: string;
  recalculate: string;
  runningState: string;
  marginComputedHint: string;
  analystEstimatesLabel: string;
  analystsUnit: string;
  revGrowth5yr: string;
  opMarginLabel: string;
  targetPriceLabel: string;
  noAnalystCoverage: string;
  fieldRevenueGrowthY15: string;
  fieldRevenueGrowthY610: string;
  fieldOperatingMargin: string;
  fieldTaxRate: string;
  fieldReinvestmentRate: string;
  fieldWacc: string;
  fieldTerminalGrowth: string;
  fieldDividendGrowth: string;
  fieldCostOfEquity: string;
  fieldAnnualDividend: string;
  fieldRiskFreeRate: string;
  fieldEbitdaTtm: string;
  fieldEvEbitdaCurrent: string;
  fieldTargetEvEbitda: string;

  // ─── Fair value card ────────────────────────────────────────────────────────
  scenarioBull: string;
  scenarioBase: string;
  scenarioBear: string;
  currentPriceLabel: string;
  fairValueLabel: string;
  upsideLabel: string;

  // ─── Deep value recap table ─────────────────────────────────────────────────
  recapTableTitle: string;
  bridgeExcessCapital: string;
  bridgeExcessCapitalPart: string;
  bridgeExcessCapitalNote: string;
  recapCurrentPrice: string;
  recapPriceAtAnalysis: string;

  // ─── Price summary ──────────────────────────────────────────────────────────
  marketSnapshot: string;
  marketCap: string;

  // ─── Ticker search ──────────────────────────────────────────────────────────
  tickerPlaceholder: string;

  // ─── Charts ─────────────────────────────────────────────────────────────────
  chartRevenueTitle: string;
  chartMarginsTitle: string;

  // ─── Disclaimer ─────────────────────────────────────────────────────────────
  disclaimerTitle: string;
  disclaimerText: string;

  // ─── Login / Register ───────────────────────────────────────────────────────
  loginTitle: string;
  loginSubtitle: string;
  emailLabel: string;
  passwordLabel: string;
  errorInvalidCredentials: string;
  signingInState: string;
  noAccount: string;
  createOne: string;
  registerTitle: string;
  registerSubtitle: string;
  passwordPlaceholder: string;
  creatingAccountState: string;
  alreadyHaveAccount: string;

  // ─── Pages ──────────────────────────────────────────────────────────────────
  portfolioPageTitle: string;
  portfolioPageDesc: string;
  analysesPageTitle: string;
  analysesPageDesc: string;

  // ─── Watchlist ───────────────────────────────────────────────────────────────
  navWatchlist: string;
  watchlistPageTitle: string;
  watchlistPageDesc: string;
  watchlistEmpty: string;
  watchlistEmptyHint: string;
  watchlistAddTicker: string;
  watchlistNotes: string;
  watchlistLastRun: string;
  watchlistNotifEmail: string;
  watchlistSaveSettings: string;
  watchlistManualRun: string;
  watchlistRunning: string;
  watchlistStatusUnder: string;
  watchlistStatusOver: string;
  watchlistUpside: string;
  watchlistEnabled: string;
  watchlistEnabledHint: string;
  watchlistSettingsTitle: string;
  watchlistDailyNote: string;
  watchlistRulerHint: string;
  watchlistNoLastRun: string;
  watchlistConfirmDelete: string;
  watchlistEditItem: string;
  watchlistSaveItem: string;
  watchlistCooldownMsg: string;

  // ─── Reverse DCF ─────────────────────────────────────────────────────────────
  reverseDcfTitle: string;
  reverseDcfExplainer: string;
  reverseDcfPer10yr: string;
  reverseDcfHistoricalCagr: string;
  reverseDcfWacc: string;
  reverseDcfTerminalGrowth: string;
  reverseDcfConservative: string;
  reverseDcfReasonable: string;
  reverseDcfOptimistic: string;
  reverseDcfNoHistorical: string;

  // ─── Historical multiples chart ───────────────────────────────────────────
  multiplesChartTitle: string;
  multiplesMetricPE: string;
  multiplesMetricPFCF: string;
  multiplesMetricEVEBIT: string;
  multiplesCurrent: string;
  multiplesToday: string;
  multiplesMedian: string;
  multiplesMin: string;
  multiplesMax: string;
  multiplesPercentile: string;
  multiplesNoData: string;
  multiplesPrice: string;
  multiplesPercentileCheap: string;
  multiplesPercentileMid: string;
  multiplesPercentileExpensive: string;

  // ─── Quality scorecard ────────────────────────────────────────────────────
  qualityTitle: string;
  qualityPiotroski: string;
  qualityRoicSpread: string;
  qualityFcfConversion: string;
  qualityAltmanZ: string;
  qualityStrong: string;
  qualityModerate: string;
  qualityWeak: string;
  qualityValueCreating: string;
  qualityValueDestroying: string;
  qualityValueMarginal: string;
  qualityFcfExcellent: string;
  qualityFcfGood: string;
  qualityFcfFair: string;
  qualityFcfConcerning: string;
  qualityAltmanSafe: string;
  qualityAltmanGrey: string;
  qualityAltmanDistress: string;
  qualityAltmanNA: string;
  qualityNoData: string;
  qualityShowSignals: string;
  qualityHideSignals: string;
  qualitySignalPass: string;
  qualitySignalFail: string;
  qualitySignalNa: string;
  // Piotroski signal labels
  piotroskiRoa: string;
  piotroskiCfo: string;
  piotroskiRoaTrend: string;
  piotroskiAccrual: string;
  piotroskiLeverage: string;
  piotroskiCurrentRatio: string;
  piotroskiDilution: string;
  piotroskiGrossMargin: string;
  piotroskiAssetTurnover: string;

  // ─── Valuation metrics cards ──────────────────────────────────────────────
  metricYearsEarnings: string;
  metricYearsFcf: string;
  metricFcfYield: string;
  metricEarningsYield: string;
  metricNaMarketCap: string;
  metricNaNoHistory: string;
  metricNaPositiveNI: string;
  metricNaPositiveFcf: string;
  metricYearsEarningsDesc: string;
  metricYearsEarningsHow: string;
  metricYearsFcfDesc: string;
  metricYearsFcfHow: string;
  metricFcfYieldDesc: string;
  metricFcfYieldHow: string;
  metricEarningsYieldDesc: string;
  metricEarningsYieldHow: string;

  // ─── AI Advisor ───────────────────────────────────────────────────────────
  navAdvisor: string;
  advisorPageTitle: string;
  advisorConversations: string;
  advisorNewChat: string;
  advisorPageDesc: string;
  advisorInputPlaceholder: string;
  advisorEmptyTitle: string;
  advisorEmptyHint: string;
  advisorRunDeepValue: string;
  advisorThinking: string;
  advisorErrorFailed: string;
  advisorSend: string;
  advisorExampleItalian: string;
  advisorExampleUndervalued: string;
  advisorExamplePortfolio: string;

  navDeepValue: string;

  // ─── Analyst Review (Deep Value red-team pass) ────────────────────────────
  analystReviewTitle: string;
  analystReviewButton: string;
  analystReviewSavedDesc: string;
  analystReviewSavedNote: string;
  analystReviewBadge: string;
  analystReviewRerun: string;
  // ─── Analyst panel (skeptic / optimist / quality lenses) ──────────────────
  analystSkeptic: string;
  analystOptimist: string;
  analystQuality: string;
  analystPanelTitle: string;
  analystPanelDesc: string;
  analystSkepticDesc: string;
  analystOptimistDesc: string;
  analystQualityDesc: string;
  analystRunButton: string;
  // ─── Blind-first lenses (every lens since 2026-11-09) ─────
  analystPhaseBlind: string;
  analystPhaseReconcile: string;
  analystPhaseFinal: string;
  analystBlindCardTitle: string;
  analystBlindCardHint: string;
  analystBlindScenario: string;
  analystBlindPhase1: string;
  analystBlindFinal: string;
  analystBlindDrift: string;
  analystBlindKillPrice: string;
  analystBlindKillPriceHint: string;
  analystBlindRevisions: string;
  analystBlindNoRevisions: string;

  // ─── Pipeline actions ─────────────────────────────────────────────────────
  addToWatchlist: string;
  inWatchlist: string;
  priceAtTarget: string;
  advisorModePortfolio: string;
  advisorModeDiscovery: string;
  advisorDiscoveryEmptyTitle: string;
  advisorDiscoveryEmptyHint: string;
  advisorDiscoveryExample1: string;
  advisorDiscoveryExample2: string;
  advisorDiscoveryExample3: string;
  advisorDiscoveryExample4: string;
  // Hub (home)
  hubTagline: string;
  hubStepDiscoverTitle: string;
  hubStepDiscoverDesc: string;
  hubStepDecideTitle: string;
  hubStepDecideDesc: string;
  hubStepMonitorTitle: string;
  hubStepMonitorDesc: string;
  hubPrimaryCta: string;
  hubTickerPlaceholder: string;
  hubRecentTitle: string;
  hubRecentAnalysesTitle: string;
  hubRecentPortfolioTitle: string;
  hubPortfolioAsOf: string;
  hubRecentWatchlistTitle: string;
  hubViewAll: string;
  hubRecentEmpty: string;
  hubWatchlistTracked: string;

  // ─── Financial dataset — pasted-data blocks, research, preview ───────────────
  groundingSectionTitle: string;
  groundingSectionDesc: string;
  groundingAddBlockBtn: string;
  groundingKindIncomeStatement: string;
  groundingKindBalanceSheet: string;
  groundingKindCashFlow: string;
  groundingKindValuationMultiples: string;
  groundingKindEstimates: string;
  groundingKindPeerValuation: string;
  groundingKindOther: string;
  groundingPeerTickerPlaceholder: string;
  groundingPeerTickerRequired: string;
  groundingValuationMultiplesHint: string;
  groundingTextareaPlaceholder: string;
  groundingRemoveBlock: string;
  groundingCharsSuffix: string;
  groundingLargeWarning: string;
  groundingCapExceeded: string;
  groundingPrepareBtn: string;
  groundingPreparingState: string;
  groundingExtractErrorPrefix: string;
  groundingEditBtn: string;
  groundingAnalyzeWithDataBtn: string;
  groundingReadyBadge: string;
  groundingNoBlocksYet: string;
  groundingPreviewTitle: string;
  groundingFiscalYearsSuffix: string;
  groundingCoverageLabel: string;
  groundingEvEbitdaHistoryTitle: string;
  groundingMedianLabel: string;
  groundingPeersCurrentLabel: string;
  groundingPriceImpliesLabel: string;
  groundingPercentileLabel: string;
  groundingNoMarketImplied: string;
  groundingWarningsTitle: string;
  groundingUnitBillions: string;
  groundingUnitMillions: string;
  groundingUnitThousands: string;
  groundingUnitUnits: string;
  groundingWarnEpsMismatch: string;
  groundingWarnNetdebtMismatch: string;
  groundingWarnShareCountJump: string;
  groundingWarnEbitGtEbitda: string;
  groundingWarnValueConflict: string;
  groundingWarnCurrencyMismatch: string;
  groundingWarnNoMultiples: string;
  groundingWarnMissingBridgeInputs: string;
  groundingWarnBlockExtractFailed: string;
  groundingWarnBasisMismatch: string;
  groundingWarnBasisUnverifiable: string;
  groundingWarnEvBridgeMismatch: string;
  groundingWarnDividendNotCovered: string;
  groundingWarnGeneric: string;
  datasetFieldRevenue: string;
  datasetFieldEbitda: string;
  datasetFieldEbit: string;
  datasetFieldNetIncome: string;
  datasetFieldEps: string;
  datasetFieldSharesDiluted: string;
  datasetFieldDividendsPerShare: string;
  datasetFieldTotalEquity: string;
  datasetFieldMinorityInterest: string;
  datasetFieldTotalDebt: string;
  datasetFieldCashAndEquivalents: string;
  datasetFieldNetDebt: string;
  datasetFieldCfo: string;
  datasetFieldCapex: string;
  datasetFieldDepreciationAmortization: string;
  datasetFieldFreeCashFlow: string;
  datasetFieldSharesOutstanding: string;
  datasetFieldTangibleBookValue: string;
  datasetFieldRote: string;
  datasetFieldCet1Ratio: string;
  datasetFieldCostIncome: string;
  datasetFieldCostOfRisk: string;
  datasetFieldNetInterestIncome: string;
  datasetFieldCombinedRatio: string;
  datasetFieldSolvencyRatio: string;
  datasetFieldRegulatedAssetBase: string;
  datasetFieldEvEbitda: string;
  datasetFieldEvSales: string;
  datasetFieldPe: string;
  datasetFieldPb: string;
  datasetFieldFcfYield: string;
  datasetFieldDividendYield: string;
  datasetFieldMarketCap: string;
  datasetFieldEnterpriseValue: string;
  datasetTableIncome: string;
  datasetTableBalance: string;
  datasetTableCashFlow: string;
  datasetTableMultiples: string;
  datasetTableEstimates: string;
  datasetSourceRow: string;
  sourceChipPaste: string;
  sourceChipUnverified: string;
  datasetFoundPrefix: string;
  datasetOriginPaste: string;
  datasetUseBtn: string;
  datasetRefreshBtn: string;
  datasetRetryBlock: string;
  datasetDraftKept: string;
  datasetSaveError: string;
  datasetLookupError: string;
  datasetResearchBtn: string;
  datasetAddPasteBtn: string;
  datasetEditPasteBtn: string;
  datasetOriginWeb: string;
  datasetOriginMerged: string;
  datasetProfileLabel: string;
  profileOperating: string;
  profileFinancial: string;
  profileRegulated: string;
  profileHolding: string;
  datasetProfileUserChosen: string;
  datasetProfileConfirm: string;
  datasetProfileConfirmBtn: string;
  datasetProfileError: string;
  datasetProfileRowsMissing: string;
  datasetProfileRowsNotFound: string;
  datasetRedoResearch: string;
  datasetResearchError: string;
  datasetRetryResearch: string;
  datasetUnverifiedSources: string;
  deepValueNeedsDataset: string;
  analystNeedsDataset: string;
  groundingCardArithmeticLabel: string;
  groundingCardMosLabel: string;
  groundingCardNoBridge: string;
  groundingCardBaseMultipleLabel: string;
  groundingCardGapLabel: string;
  groundingCardAnchoringFlag: string;
  groundingMeanLabel: string;
  groundingGridTitle: string;
  groundingGridUnverifiedNote: string;
  groundingBasisSameLabel: string;
  groundingBasisMismatchLabel: string;
  groundingBasisUnverifiableLabel: string;
  groundingGateBasisSame: string;
  groundingGateHorizonConsistent: string;
  groundingGateBearBreaksPrice: string;
  groundingGateMultipleVsMarket: string;
  groundingGateTrailingForward: string;
  groundingGateNetdebtTrajectory: string;
  groundingGateRoicVsWacc: string;
  groundingGateProbabilities: string;
  groundingGateCrossCheck: string;
  groundingGateCrossCheckBasis: string;
  groundingGateKillPrice: string;
  groundingGateScenarioOrder: string;
  groundingGateMethodDistinct: string;
  groundingGateSensitivityCenter: string;
  groundingGateDividendCoverage: string;
  groundingGateUnitsMatch: string;
  groundingGateCostOfCapital: string;
  groundingGateFixedInputs: string;
  groundingGateLeverBasis: string;
  groundingGateDcfRecompute: string;
  groundingGateMethodByProfile: string;
  groundingGateImpliedReturn: string;
  groundingGateDividendPayable: string;
  groundingGateJustifiedPtbv: string;
  gatesHiddenByProfile: string;
  groundingGateSectionsPresent: string;
  valuationChecksTitle: string;
  valuationChecksGatesSubtitle: string;
  valuationChecksPriceLive: string;
  valuationChecksPriceAtAnalysis: string;
  valuationChecksNoDataset: string;
  runSamplesLine: string;
  runSamplesOneMethod: string;
  runSamplesMethodCount: string;
  // The margin's factors, the verdict's reliability and its reasons. The levels are feminine in
  // Italian: each follows «affidabilità», «ciclicità» or «prevedibilità».
  mosCardTitle: string;
  mosCardUserChosen: string;
  mosFactorBase: string;
  mosFactorScenarioWidth: string;
  mosFactorCrossCheckFar: string;
  mosFactorSamplesSpread: string;
  mosFactorSmallCap: string;
  mosFactorCyclical: string;
  mosFactorUnpredictable: string;
  mosStopsAt: string;
  judgmentsLine: string;
  levelLow: string;
  levelMedium: string;
  levelHigh: string;
  reliabilityLabel: string;
  reliabilityBadge: string;
  reliabilityNoReasons: string;
  reliabilityReasonSamplesSpread: string;
  reliabilityReasonMethodsDiffer: string;
  reliabilityReasonCrossCheckFar: string;
  reliabilityReasonLensOutside: string;
  reliabilityReasonGateFailed: string;
  reliabilityReasonWeakSignal: string;
  verdictUnvaluable: string;
  unvaluableTitle: string;
  unvaluableNotAPrice: string;
  unvaluableTried: string;
  unvaluablePrimary: string;
  unvaluableCross: string;
  unvaluableSamples: string;
  unvaluableReasonDataInsufficient: string;
  unvaluableReasonValueNotPositive: string;
  unvaluableReasonSamplesDisagree: string;
  unvaluableReasonMethodsFar: string;
  reliabilityReasonDataWeak: string;
  dataWeakUnverifiedSources: string;
  dataWeakHistoryShort: string;
  dataWeakCheckUnavailable: string;
  blockNotAShare: string;
  blockProfileUnconfirmed: string;
  dataGapsWarning: string;
  dataGapFewYears: string;
  dataGapRowsMissing: string;
  dataGapRowsOrSharesMissing: string;
  notAShare: string;
  notAShareNotAdded: string;
  valuationChecksNoPrice: string;
  analystFinalCardTitle: string;
  groundingCrossCheckBridgeLabel: string;
  groundingExpectedValueTitle: string;
  groundingExpectedValueIntrinsicLabel: string;
  groundingExpectedValueBuyTargetLabel: string;
  groundingExpectedValueUpsideLabel: string;
  groundingImpliedOnProviderLabel: string;
  groundingLtmEquivLabel: string;
  groundingWedgeLabel: string;
  groundingWedgeCaveat: string;
  groundingCollapseSection: string;
  groundingExpandSection: string;
  groundingEditBlock: string;
  groundingBlockEmptyTag: string;
  groundingAllBlocksEmpty: string;
  groundingEmptyBlocksSkipped: string;
  groundingTrendReRating: string;
  groundingTrendDeRating: string;
  groundingHorizonTrailing: string;
  groundingHorizonMidcycle: string;
  groundingHorizonForward: string;
  groundingGridRowLastFy: string;
  groundingGridRowMedian5y: string;
  groundingHistoryProviderBasisTag: string;
  groundingGridSameBasisTag: string;
  groundingImpliedTitle: string;
  groundingImpliedRequiredEbitda: string;
  groundingImpliedVsLatestFy: string;
  groundingImpliedVsEstimate: string;
  groundingImpliedMultipleAtEstimate: string;
  groundingImpliedCrossHorizonNote: string;
  groundingBasisRowTitle: string;
  groundingConfidenceLabel: string;
  groundingConfidenceHigh: string;
  groundingConfidenceLow: string;
  groundingConfidenceUnavailable: string;
  groundingLowConfidenceNote: string;
  groundingKbAssumed: string;
  groundingKbObserved: string;
  groundingKbInferred: string;
  groundingCardGatesUnavailable: string;
  groundingWarnMetaCurrencyConflict: string;
  groundingWarnMetaUnitsConflict: string;
  warningSourceUnverified: string;
  warningSourceUnknownId: string;
  warningValueIgnoredSecondary: string;
  warningEbitdaDerived: string;
  warningFcfDerived: string;
  warningSharesFromQuote: string;
  warningResearchPartSkipped: string;
  // The three requests of a web research, shown as rows while it runs.
  researchPartStatements: string;
  researchPartMarket: string;
  researchPartEstimates: string;
  researchPartFailed: string;
  researchContinueWithout: string;
  // Saved-analysis detail chrome, report shell and Deep Value panel (moved out of hardcoded English, 2026-10-28)
  backToSavedAnalyses: string;
  breadcrumbReport: string;
  rerunAnalysis: string;
  reportDisclaimer: string;
  recapScenario: string;
  recapVsPrice: string;
  recapBuyTarget: string;
  recapFairValue: string;
  reportLanguageAria: string;
  watchlistAddError: string;
  deepValueIncompleteJson: string;
  dividendOutlookTitle: string;
  dividendLastDps: string;
  dividendCagr3y: string;
  dividendCagr5y: string;
  dividendPayout: string;
  dividendPayoutCumulative: string;
  dividendCoverage: string;
  dividendCoverageUnavailable: string;
  dividendTrailing: string;
  dividendStreak: string;
  dividendCuts: string;
  dividendPolicy: string;
  dividendYieldForward: string;
  dividendYieldTrailing: string;
  dividendYieldOnCost: string;
  dividendYieldOnCostTrailing: string;
  dividendYieldCurrencyMismatch: string;
  dividendYocCurrencyMismatch: string;
  impliedReturnLine: string;
  dividendPathTableTitle: string;
  dividendCoverEps: string;
  dividendCoverFcf: string;
  dividendNonPayer: string;
  dividendChartAria: string;
  dividendChartReported: string;
  dividendChartYear: string;
  chartSourcesLegend: string;
};

const en: Translations = {
  // First-pass keys
  trendImproved: "Improved",
  trendWorsened: "Worsened",
  trendStable: "Stable",
  close: "Close",
  whatIsIt: "What is it?",
  howToRead: "How to read?",
  infoAbout: "Information about {label}",
  savedAnalysisSingular: "saved analysis",
  savedAnalysisPlural: "saved analyses",
  purchases: "purchases",
  positionLabel: "Position:",
  dcfWarningNote: "Note:",
  dcfWarningBeforeSector: "For the ",
  dcfWarningAfterSector: " sector, DCF may not be the most appropriate valuation method. Recommended method: ",
  openPosition: "Open position:",
  loadingPnL: "Loading P&L…",
  pnlUnavailable: "P&L not shown: no live price in the position's currency",
  pnlMixedCurrencies: "P&L not shown: the open lots are in different currencies",
  verdictCurrencyMismatch: "No verdict: quote and analysis in different currencies",
  recapCurrencyMismatch: "Distance from the price not shown: the price is in another currency than the report",
  chartEmptyState: "The chart will appear after a few days of use",
  portfolioValueOverTime: "Portfolio value over time",
  valueLabel: "Value",
  costLabel: "Cost",
  selectLanguage: "Select language",

  // Navigation
  navSavedAnalyses: "Saved Analyses",
  navPortfolio: "Portfolio",
  navSignIn: "Sign in",
  navSignOut: "Sign out",
  navRegister: "Register",
  navOpenMenu: "Open menu",
  navCloseMenu: "Close menu",

  // Common actions
  loadingState: "Loading…",
  deleteBtn: "Delete",
  analyzeBtn: "Analyze",
  cancelBtn: "Cancel",
  savingState: "Saving…",
  rerun: "Re-run",
  downloadPdf: "Download PDF",

  // Portfolio
  totalCost: "Total Cost",
  currentValue: "Current Value",
  totalPnL: "Total P&L",
  convertedToEur: "converted to EUR · frankfurter.app",
  aggregatedView: "Aggregated",
  perPurchaseView: "Per Purchase",
  addPositionBtn: "+ Add Position",
  addPurchaseBtn: "+ Purchase",
  addPositionTitle: "Add Position",
  noPositionsYet: "No positions yet — add your first purchase.",
  loadingPrices: "Loading prices…",
  savePosition: "Save Position",
  fieldDate: "Date",
  fieldCompanyName: "Company Name",
  fieldCurrency: "Currency",
  fieldPrice: "Price",
  fieldShares: "Shares",
  fieldNotes: "Notes",
  fieldNotesPlaceholder: "Optional notes…",
  fieldIsin: "ISIN",
  fieldIsinHint: "Optional · for dividend tracking on Borsa Italiana (e.g. IT0003128367)",
  totalDividends: "Dividends Received",
  dividendMarkerLabel: "Dividend",
  capitalDeployedMarkerLabel: "Invested",
  dividendsGross: "gross",
  dividendsNet: "net",
  dividendsAvgRate: "avg. rate",
  fieldCapGainsTax: "Capital gains tax (%)",
  fieldCapGainsTaxHint: "Optional · used to compute net P&L and net dividends",
  estimatedTax: "Est. tax:",
  netPnl: "Net:",
  dailyChange: "today",
  errorFillFields: "Please fill in all required fields.",
  errorFailedSave: "Failed to save.",
  errorFailedDelete: "Failed to delete. Please try again.",
  sharesUnit: "shares",
  exitSignalBadge: "At Fair Value",
  exitSignalReviewReached: "Price has reached the base fair value",
  exitSignalReviewConsider: "Review the thesis — hold (e.g. for dividends), add, or exit.",
  exitSignalCta: "Re-analyze",
  closePositionBtn: "Close",
  closePositionTitle: "Close Position",
  sellPriceField: "Sell Price",
  sellDateField: "Sell Date",
  sharesToSellField: "Shares to Sell",
  closePartialHint: "Partial sale — the lot will be split, keeping the remaining shares open.",
  realizedPreview: "Realized P&L",
  confirmCloseBtn: "Close Position",
  closeErrorShares: "Shares to sell must be between 0 and the lot's shares.",
  closedPositionsTitle: "Closed Positions",
  soldOn: "Sold",
  heldFor: "held",
  daysUnit: "days",
  noOpenPositions: "No open positions.",
  unrealizedPnL: "Unrealized P&L",
  realizedPnL: "Realized P&L",
  totalReturn: "Total Return",
  totalReturnHint: "unrealized + realized",
  soldMarkerLabel: "Sold",

  // Analyses
  noAnalysesYet: "No saved analyses yet.",
  noAnalysesDesc: "Generate an AI analysis from the dashboard and save it here.",
  goToDashboard: "Go to Dashboard",
  searchPlaceholder: "Search ticker or company…",
  underFvFilter: "Under FV",
  sortLabel: "Sort:",
  sortRecent: "Most recent",
  sortTicker: "Ticker A-Z",
  sortPerformance: "Performance",
  bearLabel: "Bear",
  baseLabel: "Base",
  bullLabel: "Bull",
  intrinsicBarLabel: "Intrinsic Value",
  buyTargetBarLabel: "Buy Target",
  aboveIntrinsicFv: "Above Intrinsic FV",
  underIntrinsicFv: "Under Intrinsic FV",
  aboveBuyTarget: "Above Buy Target",
  underBuyTarget: "Under Buy Target",
  aboveFv: "Above FV",
  underFv: "Under FV",
  lensRangeLabel: "lenses {low}–{high} · {count}{side}",
  lensRangeSingle: "lens {value} · 1{side}",
  lensSideAllAbove: "all above the valuation",
  lensSideAllBelow: "all below the valuation",
  lensSideAbove: "above the valuation",
  lensSideBelow: "below the valuation",
  lensRevisionGate: "for the check",
  lensCurrencyMismatch: "This lens answered in {lens}, the analysis is in {analysis}: its values are left out of the comparison.",
  reviewerLabel: "Reviewer",
  analysisLabel: "Analysis",
  evolutionTitle: "Estimate evolution (history)",
  evolutionSubtitle: "Fair value (base intrinsic value)",
  verdictBuy: "BUY",
  verdictWatch: "WATCH",
  verdictOver: "OVER FV",
  belowBuyTargetPhrase: "below buy target (analysis)",
  aboveBuyTargetPhrase: "above buy target (analysis)",
  priceShort: "Price",
  priceNa: "Price n/a",
  totalsExcludeNoQuote: "Not in these totals, no quote today: {tickers}",
  fvShort: "FV",
  viewReportBtn: "Open report",
  reAnalyzeBtn: "Re-analyze",
  nextEarnings: "Next earnings",
  staleSinceEarnings: "New data since last analysis",
  upcomingEarnings: "Upcoming earnings",
  findEarningsAi: "Find next earnings (AI)",
  refreshEarnings: "Refresh",
  earningsUpdatedAt: "updated",
  noEarningsFound: "No date found",
  noValuationData: "No valuation data for this analysis.",
  olderAnalyses: "older analysis|older analyses",
  noAnalysesMatchFilter: "No analyses match the current filter.",
  analysesCountLabel: "analyses",
  tickerCountLabel: "tickers",

  // Dashboard
  appTitle: "Stock Fundamental Analysis Tool",
  appSubtitle: "AI Deep Value analysis for one ticker — fair value, margin of safety, and a clear buy / watch / pass.",
  loadingAnalysis: "Loading market and valuation data...",
  errorUnableAnalysis: "Unable to complete analysis",
  chartScenarioTitle: "Scenario fair value vs current price",
  errorUnableQuote: "Unable to load quote.",
  errorUnableFundamentals: "Unable to load fundamentals.",
  errorUnableValuation: "Unable to run valuation.",
  errorUnexpected: "Unexpected error.",

  // AI panels
  startingState: "Starting…",
  analyzingState: "Analyzing…",
  signInToAnalyze: "to generate AI analyses and save your reports.",
  deepValueTitle: "Deep Value Analysis",
  deepValueDesc: "Claude values the dataset above by the methods the company's profile sets, searching the web only for what is newer",
  deepAnalysisBtn: "Deep Analysis (AI)",
  deepValueCut: "The run was cut before the end.",
  deepValueAlreadyRunning: "This analysis was already running: no second one was started. Retry resumes it if it stopped.",
  runDatasetGone: "The dataset of this analysis is no longer available. Run a new analysis.",
  requestFailed: "The server did not answer the request ({status}). Try again in a minute.",
  deepValueRetry: "Retry",
  deepValueRetryIn: "Retry available in {s} s",
  deepValueOpenSaved: "Open the saved report →",
  deepValueRelaunch: "Run a new analysis",
  lensCut: "Phase {phase} was cut before the end. Retry: it restarts from that phase.",
  lensSavedUnread: "The new numbers are saved, but the page could not read them back. Reload it to see them.",
  lensRetryPhase: "Retry phase {phase}",
  lensPhase3Pending: "Phase 3 pending",
  analysisRunning: "Analysis in progress… (started {m} min ago)",
  deepValueReloadForNumbers: "The report is saved. Reload the page to see its numbers.",
  runPhaseUpdate: "Web update",
  runPhaseValuation: "Valuation",
  runPhaseReport1: "Report, sections 1–4",
  runPhaseReport2: "Report, sections 5–10",
  runPhaseTypical: "usually ~{minutes} min",
  valuationSampleProgress: "valuation {done} of {total}",
  runRetryFrom: "Retry from: {phase}",
  runRetryRestart: "Retry from the start, with a new quote",
  runResumeWithCommand: "Started by /deep-value. If its session is still working, leave it; if it stopped, resume it in Claude Code, from the folder it was started in, with {command}",
  runRestartWithCommand: "Started by /deep-value over an hour ago. If its session is still working, leave it; if it stopped it can no longer be resumed: in Claude Code run {command} for a new analysis, then delete this row",
  runCommandAtPhase: "/deep-value run, at: {phase}",
  runCommandPastHour: "/deep-value run, started over an hour ago",
  producedByCommand: "Claude Code",
  producedByCommandTitle: "Analysis written by a Claude Code session on {model}",
  runRunningPhase: "Running: {phase}",
  runCutAtPhase: "Interrupted during: {phase}",
  webUpdateTitle: "Web update",
  webUpdateFactRiskFree: "Risk-free rate",
  webUpdateFactBeta: "Beta",
  webUpdateFactBetaImplausible: "outside {min}–{max}: not a fixed input, the valuation chooses its own",
  webUpdateFactBetaSector: "Beta (sector)",
  webUpdateFactNetDebt: "Latest net debt",
  webUpdateFactShares: "Shares outstanding",
  webUpdateFactNotFound: "not found",
  analysisCut: "Analysis interrupted",
  analysisRetry: "Retry",
  analysisRelaunch: "Run again",
  analysisGone: "This analysis was deleted",

  // Scenario panels
  scenarioControls: "Scenario controls",
  scenarioControlsDdm: "Scenario controls · DDM",
  scenarioControlsEvEbitda: "Scenario controls · EV/EBITDA",
  smartDefaults: "Smart defaults",
  smartDefaultsYahoo: "Smart defaults (Yahoo)",
  genericDefaults: "Generic defaults",
  customSource: "Custom",
  recalculate: "Recalculate",
  runningState: "Running...",
  marginComputedHint: "The margin of safety is computed by the analysis: from the width of its scenarios, its cross-check, the spread of its valuations when there are several, the company's size and how cyclical and predictable the business is.",
  analystEstimatesLabel: "Analyst estimates",
  analystsUnit: "analysts",
  revGrowth5yr: "Rev. growth 5yr:",
  opMarginLabel: "Op. margin:",
  targetPriceLabel: "Target price:",
  noAnalystCoverage: "No analyst coverage available — using historical data for smart defaults",
  fieldRevenueGrowthY15: "Revenue growth Y1-5 (%)",
  fieldRevenueGrowthY610: "Revenue growth Y6-10 (%)",
  fieldOperatingMargin: "Operating margin target (%)",
  fieldTaxRate: "Tax rate (%)",
  fieldReinvestmentRate: "Reinvestment rate (%)",
  fieldWacc: "WACC (%)",
  fieldTerminalGrowth: "Terminal growth (%)",
  fieldDividendGrowth: "Dividend growth (%)",
  fieldCostOfEquity: "Cost of equity / Ke (%)",
  fieldAnnualDividend: "Annual dividend per share (D₀):",
  fieldRiskFreeRate: "Risk-free rate (US 10Y):",
  fieldEbitdaTtm: "EBITDA (TTM):",
  fieldEvEbitdaCurrent: "Current EV/EBITDA:",
  fieldTargetEvEbitda: "Target EV/EBITDA (x)",

  // Fair value card
  scenarioBull: "bull scenario",
  scenarioBase: "base scenario",
  scenarioBear: "bear scenario",
  currentPriceLabel: "Current price:",
  fairValueLabel: "Fair value:",
  upsideLabel: "Upside vs price:",

  // Deep value recap table
  recapTableTitle: "Valuation Summary",
  bridgeExcessCapital: "Excess capital",
  bridgeExcessCapitalPart: "{scenario} {amount}, {share} of the FV",
  bridgeExcessCapitalNote: "The valuation adds it to the multiple; its amount is not verified.",
  recapCurrentPrice: "Current Price",
  recapPriceAtAnalysis: "Price at analysis",

  // Price summary
  marketSnapshot: "Market snapshot",
  marketCap: "Market cap:",

  // Ticker search
  tickerPlaceholder: "AAPL or ASML.AS",

  // Charts
  chartRevenueTitle: "Revenue, Net Income & FCF",
  chartMarginsTitle: "Margins (%)",

  // Disclaimer
  disclaimerTitle: "Informational use only",
  disclaimerText: "This tool is for educational analysis and not financial advice. Fair value estimates depend on assumptions and incomplete market data can affect outputs.",

  // Login / Register
  loginTitle: "Sign in",
  loginSubtitle: "Access your AI stock analyses",
  emailLabel: "Email",
  passwordLabel: "Password",
  errorInvalidCredentials: "Invalid email or password.",
  signingInState: "Signing in…",
  noAccount: "No account?",
  createOne: "Create one",
  registerTitle: "Create account",
  registerSubtitle: "Save and revisit your AI stock analyses",
  passwordPlaceholder: "Min. 8 characters",
  creatingAccountState: "Creating account…",
  alreadyHaveAccount: "Already have an account?",

  // Pages
  portfolioPageTitle: "Portfolio",
  portfolioPageDesc: "Track your stock positions and monitor P&L against live prices",
  analysesPageTitle: "Saved Analyses",
  analysesPageDesc: "Your AI-generated investment research reports",

  // Watchlist
  navWatchlist: "Watchlist",
  watchlistPageTitle: "Watchlist",
  watchlistPageDesc: "AI-powered periodic fair value digest for your monitored tickers",
  watchlistEmpty: "No tickers in watchlist.",
  watchlistEmptyHint: "Add your first ticker to start automatic monitoring.",
  watchlistAddTicker: "+ Add ticker",
  watchlistNotes: "Notes",
  watchlistLastRun: "Last update",
  watchlistNotifEmail: "Notification email",
  watchlistSaveSettings: "Save settings",
  watchlistManualRun: "Update now",
  watchlistRunning: "Analyzing…",
  watchlistStatusUnder: "Under FV",
  watchlistStatusOver: "Over FV",
  watchlistUpside: "Upside",
  watchlistEnabled: "Enable analysis",
  watchlistEnabledHint: "When disabled, the cron will not analyze your watchlist and no emails will be sent.",
  watchlistSettingsTitle: "Settings",
  watchlistDailyNote: "The digest email is sent daily, every morning after market data updates.",
  watchlistRulerHint: "The ruler shows the intrinsic fair value (bear→bull) with your buy zone; the price dot and the reviewer tick appear when available. Toggle Fair value / Buy target to switch the marks.",
  watchlistNoLastRun: "Not yet analyzed",
  watchlistConfirmDelete: "Remove from watchlist?",
  watchlistEditItem: "Edit",
  watchlistSaveItem: "Save",
  watchlistCooldownMsg: "Manual run available again in {hours}h {minutes}m",

  // Historical multiples chart
  multiplesChartTitle: "Historical Multiples",
  multiplesMetricPE: "P/E",
  multiplesMetricPFCF: "P/FCF",
  multiplesMetricEVEBIT: "EV/EBIT",
  multiplesCurrent: "Current",
  multiplesToday: "Today",
  multiplesMedian: "Median",
  multiplesMin: "Min",
  multiplesMax: "Max",
  multiplesPercentile: "Historical percentile",
  multiplesNoData: "Historical data unavailable",
  multiplesPrice: "Price",
  multiplesPercentileCheap: "Historically cheap",
  multiplesPercentileMid: "Mid-range",
  multiplesPercentileExpensive: "Historically expensive",

  // Quality scorecard
  qualityTitle: "Quality Scorecard",
  qualityPiotroski: "Piotroski F-Score",
  qualityRoicSpread: "ROIC vs WACC",
  qualityFcfConversion: "FCF Conversion",
  qualityAltmanZ: "Altman Z-Score",
  qualityStrong: "Strong",
  qualityModerate: "Moderate",
  qualityWeak: "Weak",
  qualityValueCreating: "Value creation",
  qualityValueDestroying: "Value destruction",
  qualityValueMarginal: "Marginal value creation",
  qualityFcfExcellent: "Excellent — highly cash-generative",
  qualityFcfGood: "Good — strong cash conversion",
  qualityFcfFair: "Fair — some accrual risk",
  qualityFcfConcerning: "Concerning — earnings poorly backed by cash",
  qualityAltmanSafe: "Safe zone",
  qualityAltmanGrey: "Grey zone — monitor",
  qualityAltmanDistress: "Distress zone",
  qualityAltmanNA: "N/A (financial sector)",
  qualityNoData: "Insufficient data",
  qualityShowSignals: "Show signals",
  qualityHideSignals: "Hide signals",
  qualitySignalPass: "Pass",
  qualitySignalFail: "Fail",
  qualitySignalNa: "No data",
  piotroskiRoa: "ROA positive",
  piotroskiCfo: "Operating cash flow positive",
  piotroskiRoaTrend: "ROA improving",
  piotroskiAccrual: "High earnings quality (accrual test)",
  piotroskiLeverage: "Leverage reduced",
  piotroskiCurrentRatio: "Current ratio improving",
  piotroskiDilution: "No share dilution",
  piotroskiGrossMargin: "Gross margin improving",
  piotroskiAssetTurnover: "Asset turnover improving",

  // Reverse DCF
  reverseDcfTitle: "Reverse DCF — Implied Growth",
  reverseDcfExplainer: "The market is pricing in an FCF growth rate of",
  reverseDcfPer10yr: "over the next 10 years at the current price of",
  reverseDcfHistoricalCagr: "Historical FCF growth (5yr CAGR)",
  reverseDcfWacc: "WACC used",
  reverseDcfTerminalGrowth: "Terminal growth",
  reverseDcfConservative: "Conservative market — potential upside",
  reverseDcfReasonable: "Reasonable expectations",
  reverseDcfOptimistic: "Optimistic market — priced for perfection",
  reverseDcfNoHistorical: "No historical FCF data",

  // Valuation metrics cards
  metricYearsEarnings: "Years of Earnings",
  metricYearsFcf: "Years of FCF",
  metricFcfYield: "FCF Yield",
  metricEarningsYield: "Earnings Yield",
  metricNaMarketCap: "Market cap unavailable",
  metricNaNoHistory: "No historical data",
  metricNaPositiveNI: "Requires positive net income",
  metricNaPositiveFcf: "Requires positive FCF",
  metricYearsEarningsDesc: "How many years of net income (after tax) it would take, at the current rate, to buy back the entire market cap. This is the classic P/E (Price / Earnings) ratio expressed in plain language.",
  metricYearsEarningsHow: "Low values (e.g. 10–15×) indicate a reasonable price relative to earnings. Very high values (>40×) imply that high future growth is already priced in. Mature sectors tend to have lower multiples than technology or high-growth companies.",
  metricYearsFcfDesc: "How many years of Free Cash Flow (cash generated after capex) it would take to buy back the market cap. This is the Price/FCF ratio, considered more reliable than P/E because FCF is harder to manipulate than accounting earnings.",
  metricYearsFcfHow: "Below 20× is often considered reasonable; above 30–35× implies a strong bet on future growth. If Years of FCF is much higher than Years of Earnings, the company converts little of its accounting profit into real cash (watch for high capex or working capital absorbing liquidity).",
  metricFcfYieldDesc: "How much Free Cash Flow the company generates each year relative to its market cap, expressed as a percentage. It is the inverse of P/FCF: FCF / Market Cap × 100.",
  metricFcfYieldHow: "Higher is better. You can benchmark it against the 10-year Treasury/BTP yield: if FCF Yield exceeds the risk-free rate, the company generates more cash than government bonds would return. An FCF Yield above 5% is often considered attractive for value investors.",
  metricEarningsYieldDesc: "How much net income the company generates each year relative to its market cap, expressed as a percentage. It is the inverse of P/E: Net Income / Market Cap × 100.",
  metricEarningsYieldHow: "Higher is better. Like FCF Yield, it is directly comparable to government bond yields: if it exceeds the risk-free rate, you are paying less for the company than a bond would return. Benjamin Graham used this metric to screen for undervalued stocks.",

  // AI Advisor
  navAdvisor: "AI Advisor",
  advisorPageTitle: "AI Portfolio Advisor",
  advisorConversations: "Conversations",
  advisorNewChat: "New chat",
  advisorPageDesc: "Ask about your portfolio and get personalized stock ideas backed by your saved analyses",
  advisorInputPlaceholder: "Ask anything about your portfolio or request stock ideas…",
  advisorEmptyTitle: "What would you like to know?",
  advisorEmptyHint: "The AI has full context of your portfolio positions and saved analyses.",
  advisorRunDeepValue: "Run Deep Value ↗",
  advisorThinking: "Thinking…",
  advisorErrorFailed: "Failed to get a response. Please try again.",
  advisorSend: "Send",
  advisorExampleItalian: "Which Italian stocks are attractive from a value perspective?",
  advisorExampleUndervalued: "Which positions in my portfolio have the most upside?",
  advisorExamplePortfolio: "Given my portfolio, what sectors am I missing exposure to?",

  navDeepValue: "Deep Value",

  // Analyst Review (Deep Value red-team pass)
  analystReviewTitle: "Analyst Review",
  analystReviewButton: "Run Analyst Review",
  analystReviewSavedDesc: "Get an independent second opinion on this analysis. Once generated, it is saved alongside the report.",
  analystReviewSavedNote: "Saved with this analysis",
  analystReviewBadge: "Reviewed",
  analystReviewRerun: "Re-run",
  analystSkeptic: "Skeptic",
  analystOptimist: "Optimist",
  analystQuality: "Quality",
  analystPanelTitle: "Analyst Panel",
  analystPanelDesc:
    "Run up to three independent second opinions on this analysis. Each reads the report through a different lens and commits to its own numbers before reading it. They are shown beside the valuation; none enters the verdict.",
  analystSkepticDesc: "A red-team skeptic — stress-tests the numbers and downside risk.",
  analystOptimistDesc: "A constructive bull case — surfaces upside the base case under-weights.",
  analystQualityDesc: "A long-term owner — judges moat, returns on capital and durability.",
  analystRunButton: "Run",
  analystPhaseBlind: "Forming an independent view (report hidden)…",
  analystPhaseReconcile: "Reconciling with the report…",
  analystPhaseFinal: "Fixing the final numbers…",
  analystBlindCardTitle: "Blind commitment vs. final",
  analystBlindCardHint: "Committed before this lens saw the report — the drift below shows whether it anchored to the conclusion.",
  analystBlindScenario: "Scenario",
  analystBlindPhase1: "Blind",
  analystBlindFinal: "Final",
  analystBlindDrift: "Drift",
  analystBlindKillPrice: "Kill price",
  analystBlindKillPriceHint: "The market price at which the base thesis is disproved, not what the bear case is worth: it may sit above or below it.",
  analystBlindRevisions: "Revisions",
  analystBlindNoRevisions: "No scenario revision declared after reading the report.",

  // Pipeline actions
  addToWatchlist: "Add to Watchlist",
  inWatchlist: "In Watchlist",
  priceAtTarget: "AT TARGET",
  advisorModePortfolio: "Portfolio",
  advisorModeDiscovery: "Discovery",
  advisorDiscoveryEmptyTitle: "What would you like to research?",
  advisorDiscoveryEmptyHint: "Ask me to find quality compounders, undervalued stocks, or sector opportunities.",
  advisorDiscoveryExample1: "Find quality compounders in Europe with ROIC > 15%",
  advisorDiscoveryExample2: "Dividend growers with wide moat and sustainable payout",
  advisorDiscoveryExample3: "Undervalued small caps in the tech sector",
  advisorDiscoveryExample4: "Best risk/reward setup in industrials right now",
  // Hub (home)
  hubTagline: "From discovery to decision — your value-investing pipeline.",
  hubStepDiscoverTitle: "Discover",
  hubStepDiscoverDesc: "Ask the AI advisor for value ideas that fit your criteria.",
  hubStepDecideTitle: "Decide",
  hubStepDecideDesc: "Run a Deep Value analysis on the most promising one.",
  hubStepMonitorTitle: "Monitor",
  hubStepMonitorDesc: "Track holdings and watch prices with exit signals.",
  hubPrimaryCta: "Start with the Advisor →",
  hubTickerPlaceholder: "Or analyze a ticker (e.g. AAPL)…",
  hubRecentTitle: "Pick up where you left off",
  hubRecentAnalysesTitle: "Recent analyses",
  hubRecentPortfolioTitle: "Portfolio",
  hubPortfolioAsOf: "as of",
  hubRecentWatchlistTitle: "Watchlist",
  hubViewAll: "View all →",
  hubRecentEmpty: "Nothing yet",
  hubWatchlistTracked: "tracked",

  // Financial dataset
  groundingSectionTitle: "Financial dataset",
  groundingSectionDesc:
    "Every analysis starts from a financial dataset with a source per row: research it from primary documents on the web, or paste your own statements (merged with the research when both exist).",
  groundingAddBlockBtn: "+ Add table",
  groundingKindIncomeStatement: "Income statement",
  groundingKindBalanceSheet: "Balance sheet",
  groundingKindCashFlow: "Cash flow",
  groundingKindValuationMultiples: "Historical multiples",
  groundingKindEstimates: "Estimates",
  groundingKindPeerValuation: "Peer",
  groundingKindOther: "Other",
  groundingPeerTickerPlaceholder: "Peer ticker (e.g. SHEL)",
  groundingPeerTickerRequired: "Every peer block needs a ticker before you can prepare the data.",
  groundingValuationMultiplesHint:
    "Include the EV/Revenue, Market Cap and Enterprise Value columns if your source has them — they let the app verify your multiples table uses the same EBITDA basis as your income statement.",
  groundingTextareaPlaceholder: "Paste the table here…",
  groundingRemoveBlock: "Remove",
  groundingCharsSuffix: "chars",
  groundingLargeWarning: "large paste — extraction may take longer",
  groundingCapExceeded: "exceeds the 200,000 character limit — remove or shorten a block",
  groundingPrepareBtn: "Prepare data",
  groundingPreparingState: "Preparing…",
  groundingExtractErrorPrefix: "Extraction failed:",
  groundingEditBtn: "Edit",
  groundingAnalyzeWithDataBtn: "Analyze with this data →",
  groundingReadyBadge: "Ready",
  groundingNoBlocksYet: "No tables added yet — use \"+ Add table\" to paste your first one.",
  groundingPreviewTitle: "Extract",
  groundingFiscalYearsSuffix: "fiscal years",
  groundingCoverageLabel: "coverage",
  groundingEvEbitdaHistoryTitle: "Historical EV/EBITDA",
  groundingMedianLabel: "median",
  groundingPeersCurrentLabel: "Peers (current)",
  groundingPriceImpliesLabel: "Price implies",
  groundingPercentileLabel: "percentile",
  groundingNoMarketImplied: "Price-implied read unavailable — see warnings below.",
  groundingWarningsTitle: "Warnings",
  groundingUnitBillions: "billions",
  groundingUnitMillions: "millions",
  groundingUnitThousands: "thousands",
  groundingUnitUnits: "units",
  groundingWarnEpsMismatch: "EPS doesn't reconcile with net income / shares",
  groundingWarnNetdebtMismatch: "Net debt doesn't reconcile with total debt − cash",
  groundingWarnShareCountJump: "Share count moved more than 10% year over year",
  groundingWarnEbitGtEbitda: "EBIT is greater than EBITDA",
  groundingWarnValueConflict: "Two pasted blocks disagree on a value",
  groundingWarnCurrencyMismatch: "Reporting currency differs from the quote currency — price-implied check skipped",
  groundingWarnNoMultiples: "No historical EV/EBITDA multiples found — price-implied check skipped",
  groundingWarnMissingBridgeInputs: "Latest fiscal year is missing net debt, minorities or share count — price-implied check skipped",
  groundingWarnBlockExtractFailed: "A pasted block could not be extracted",
  groundingWarnBasisMismatch: "Historical multiples and income statement use different EBITDA definitions",
  groundingWarnBasisUnverifiable: "Cannot verify whether the historical multiples use the same EBITDA basis as the income statement",
  groundingWarnEvBridgeMismatch: "The provider's EV bridge includes items ours doesn't (leases, pensions, associates)",
  groundingWarnDividendNotCovered: "Dividend not covered by average free cash flow — may be financed by debt",
  groundingWarnGeneric: "Data quality warning",
  datasetFieldRevenue: "Revenue",
  datasetFieldEbitda: "EBITDA",
  datasetFieldEbit: "EBIT",
  datasetFieldNetIncome: "Net income",
  datasetFieldEps: "EPS",
  datasetFieldSharesDiluted: "Diluted shares",
  datasetFieldDividendsPerShare: "DPS",
  datasetFieldTotalEquity: "Total equity",
  datasetFieldMinorityInterest: "Minorities",
  datasetFieldTotalDebt: "Total debt",
  datasetFieldCashAndEquivalents: "Cash",
  datasetFieldNetDebt: "Net debt",
  datasetFieldCfo: "Operating cash flow",
  datasetFieldCapex: "Capex",
  datasetFieldDepreciationAmortization: "D&A",
  datasetFieldFreeCashFlow: "Free cash flow",
  datasetFieldSharesOutstanding: "Shares outstanding",
  datasetFieldTangibleBookValue: "Tangible book value",
  datasetFieldRote: "RoTE (%)",
  datasetFieldCet1Ratio: "CET1 ratio (%)",
  datasetFieldCostIncome: "Cost/income (%)",
  datasetFieldCostOfRisk: "Cost of risk (%)",
  datasetFieldNetInterestIncome: "Net interest income",
  datasetFieldCombinedRatio: "Combined ratio (%)",
  datasetFieldSolvencyRatio: "Solvency II ratio (%)",
  datasetFieldRegulatedAssetBase: "Regulated asset base (RAB)",
  datasetFieldEvEbitda: "EV/EBITDA",
  datasetFieldEvSales: "EV/Sales",
  datasetFieldPe: "P/E",
  datasetFieldPb: "P/B",
  datasetFieldFcfYield: "FCF yield",
  datasetFieldDividendYield: "Dividend yield",
  datasetFieldMarketCap: "Market cap",
  datasetFieldEnterpriseValue: "EV",
  datasetTableIncome: "Income statement",
  datasetTableBalance: "Balance sheet",
  datasetTableCashFlow: "Cash flow",
  datasetTableMultiples: "Historical multiples",
  datasetTableEstimates: "Estimates",
  datasetSourceRow: "Source",
  sourceChipPaste: "paste",
  sourceChipUnverified: "unverified",
  datasetFoundPrefix: "Dataset from",
  datasetOriginPaste: "paste",
  datasetUseBtn: "Use this dataset",
  datasetRefreshBtn: "Refresh data",
  datasetRetryBlock: "Retry this block",
  datasetDraftKept: "Your unsaved draft was kept",
  datasetSaveError: "Could not save the dataset",
  datasetLookupError: "Could not check for a recent dataset",
  datasetResearchBtn: "Search the web for the data",
  datasetAddPasteBtn: "Add pasted data",
  datasetEditPasteBtn: "Edit the pasted data",
  datasetOriginWeb: "web",
  datasetOriginMerged: "web + paste",
  datasetProfileLabel: "Profile",
  profileOperating: "Operating company",
  profileFinancial: "Bank or insurer",
  profileRegulated: "Regulated",
  profileHolding: "Holding",
  datasetProfileUserChosen: "chosen by you",
  datasetProfileConfirm: "Not decided: confirm the profile before running.",
  datasetProfileConfirmBtn: "Confirm",
  datasetProfileError: "The profile could not be saved. Try again.",
  datasetProfileRowsMissing: "This profile's rows are not in the dataset.",
  datasetProfileRowsNotFound: "The research looked for this profile's own figures and found none: the valuation goes on without them.",
  datasetRedoResearch: "Run the research again",
  datasetResearchError: "Research failed",
  datasetRetryResearch: "Retry the research",
  datasetUnverifiedSources: "Sources not opened during research",
  deepValueNeedsDataset: "Prepare or research a dataset first",
  analystNeedsDataset: "Re-run the analysis with a dataset to use the lenses",
  groundingCardArithmeticLabel: "Bridge arithmetic",
  groundingCardMosLabel: "Intrinsic value matches its bridge",
  groundingCardNoBridge: "The model did not declare a valuation bridge for this scenario.",
  groundingCardBaseMultipleLabel: "Your base multiple",
  groundingCardGapLabel: "gap",
  groundingCardAnchoringFlag: "Multiple anchored to price — this fair value may equal the price by construction",
  groundingMeanLabel: "mean",
  groundingGridTitle: "Valuation grid",
  groundingGridUnverifiedNote: "Basis unverified — columns use the raw table multiples as-is",
  groundingBasisSameLabel: "Same EBITDA basis as the income statement",
  groundingBasisMismatchLabel: "Historical multiples are on a different EBITDA basis",
  groundingBasisUnverifiableLabel: "EBITDA basis unverifiable",
  groundingGateBasisSame: "Same EBITDA basis",
  groundingGateHorizonConsistent: "Consistent scenario horizon",
  groundingGateBearBreaksPrice: "Bear breaks current price",
  groundingGateMultipleVsMarket: "Multiple vs. market-implied",
  groundingGateTrailingForward: "Trailing/forward horizon",
  groundingGateNetdebtTrajectory: "Net-debt trajectory",
  groundingGateRoicVsWacc: "Returns vs. cost of capital",
  groundingGateProbabilities: "Scenario probabilities",
  groundingGateCrossCheck: "Second-method cross-check",
  groundingGateCrossCheckBasis: "Cross-check same basis",
  groundingGateKillPrice: "Kill price declared, not the bear value",
  groundingGateScenarioOrder: "Scenario order bear < base < bull",
  groundingGateMethodDistinct: "Cross-check method differs from primary",
  groundingGateSensitivityCenter: "Sensitivity grid centre = base",
  groundingGateDividendCoverage: "Dividend covered by FCF",
  groundingGateUnitsMatch: "Declared units match the dataset",
  groundingGateCostOfCapital: "Cost of capital adds up",
  groundingGateFixedInputs: "Inputs match the web update and today's share count",
  groundingGateLeverBasis: "Multiple traced to its origin",
  groundingGateDcfRecompute: "DCF redone from its flows",
  groundingGateMethodByProfile: "Methods set by the company's profile",
  groundingGateImpliedReturn: "Implied return agrees with the valuation",
  groundingGateDividendPayable: "Each scenario can pay its dividend",
  groundingGateJustifiedPtbv: "Justified multiple against the reported RoTE and tangible book",
  gatesHiddenByProfile: "{count} checks not relevant to this profile ({profile})",
  groundingGateSectionsPresent: "All 10 report sections present",
  valuationChecksTitle: "Deterministic checks",
  valuationChecksGatesSubtitle: "Gates",
  valuationChecksPriceLive: "checks against the live price",
  valuationChecksPriceAtAnalysis: "checks against the price at analysis (live quote unavailable)",
  valuationChecksNoDataset: "No dataset: basis, market-implied and net-debt gates unavailable",
  runSamplesLine: "{count} valuations, {methods} · base intrinsic value {low} to {high} {currency} (spread {pct}) · the base FV in the table is the median",
  runSamplesOneMethod: "all by {method}",
  runSamplesMethodCount: "{n} by {method}",
  mosCardTitle: "Margin of safety {percent}%",
  mosCardUserChosen: "chosen by the user",
  mosFactorBase: "starting point",
  mosFactorScenarioWidth: "wide scenarios ({value} of the base)",
  mosFactorCrossCheckFar: "cross-check {value} away",
  mosFactorSamplesSpread: "valuations {value} apart",
  mosFactorSmallCap: "market cap under 300 million",
  mosFactorCyclical: "cyclical business",
  mosFactorUnpredictable: "hard to predict",
  mosStopsAt: "it stops at {percent}",
  judgmentsLine: "Cyclicality: {cyclicality} · Predictability: {predictability}",
  levelLow: "low",
  levelMedium: "medium",
  levelHigh: "high",
  reliabilityLabel: "Reliability: {level}",
  reliabilityBadge: "{level} reliability",
  reliabilityNoReasons: "no warning sign",
  reliabilityReasonSamplesSpread: "the valuations are far apart",
  reliabilityReasonMethodsDiffer: "the valuations used different methods",
  reliabilityReasonCrossCheckFar: "the cross-check is far from the base",
  reliabilityReasonLensOutside: "a lens is outside the valuations' range",
  reliabilityReasonGateFailed: "an arithmetic check failed",
  reliabilityReasonWeakSignal: "the price is too close to the base for scenarios this wide",
  verdictUnvaluable: "NOT VALUABLE",
  unvaluableTitle: "I cannot value it",
  unvaluableNotAPrice: "These are attempts, not a price to buy at.",
  unvaluableTried: "What was tried",
  unvaluablePrimary: "Primary method: {method}, base {value}",
  unvaluableCross: "Cross-check: {method}, {value}",
  unvaluableSamples: "{count} valuations, base {range}",
  unvaluableReasonDataInsufficient: "the data is not enough to value it",
  unvaluableReasonValueNotPositive: "the base value is zero or negative",
  unvaluableReasonSamplesDisagree: "the valuations are more than 50% apart",
  unvaluableReasonMethodsFar: "the two methods are more than 60% apart",
  reliabilityReasonDataWeak: "the data under the valuation is thin",
  dataWeakUnverifiedSources: "a statement of the last year has a source nobody opened, or none",
  dataWeakHistoryShort: "the multiple's own history is under three years",
  dataWeakCheckUnavailable: "an arithmetic check could not be made: a figure is missing",
  blockNotAShare: "Not a company's share: it is not valued",
  blockProfileUnconfirmed: "Confirm the company's profile before valuing it",
  dataGapsWarning: "There is not enough data ({gaps}): the analysis will run and, if enough of its valuations are complete, say it cannot value the stock; otherwise it will fail, and you can retry it. Run the research again or add pasted data first.",
  dataGapFewYears: "fewer than three fiscal years",
  dataGapRowsMissing: "the rows the method needs are missing",
  dataGapRowsOrSharesMissing: "the rows the method needs or the number of shares are missing",
  notAShare: "This instrument is not a company's share: the app does not value it.",
  notAShareNotAdded: "This instrument is not a company's share: the app does not value it, so it was not added.",
  valuationChecksNoPrice: "Deterministic checks need a price: no live quote and no price saved with this analysis.",
  analystFinalCardTitle: "Final valuation checks",
  groundingCrossCheckBridgeLabel: "Cross-check bridge",
  groundingExpectedValueTitle: "Expected value (probability-weighted)",
  groundingExpectedValueIntrinsicLabel: "Intrinsic",
  groundingExpectedValueBuyTargetLabel: "Buy target",
  groundingExpectedValueUpsideLabel: "Upside",
  groundingImpliedOnProviderLabel: "Provider basis",
  groundingLtmEquivLabel: "LTM-equivalent",
  groundingWedgeLabel: "wedge",
  groundingWedgeCaveat: "real growth or a basis mismatch in the dataset's EBITDA — check for data conflicts",
  groundingCollapseSection: "Collapse",
  groundingExpandSection: "Expand",
  groundingEditBlock: "Edit block",
  groundingBlockEmptyTag: "empty",
  groundingAllBlocksEmpty: "Every block is empty — paste some data before preparing.",
  groundingEmptyBlocksSkipped: "Empty blocks will be skipped.",
  groundingTrendReRating: "re-rating",
  groundingTrendDeRating: "de-rating",
  groundingHorizonTrailing: "trailing",
  groundingHorizonMidcycle: "mid-cycle",
  groundingHorizonForward: "forward",
  groundingGridRowLastFy: "Last FY",
  groundingGridRowMedian5y: "5y median",
  groundingHistoryProviderBasisTag: "raw table, provider basis",
  groundingGridSameBasisTag: "same basis as the income statement, rescaled by kE",
  groundingImpliedTitle: "What must be true",
  groundingImpliedRequiredEbitda: "At the historical median multiple, today's price requires an EBITDA of",
  groundingImpliedVsLatestFy: "vs. last reported year",
  groundingImpliedVsEstimate: "vs. estimate",
  groundingImpliedMultipleAtEstimate: "Multiple the market pays on the next estimate",
  groundingImpliedCrossHorizonNote: "Forward EBITDA ranked against a trailing history — not like-for-like on the driver.",
  groundingBasisRowTitle: "Basis reconciliation",
  groundingConfidenceLabel: "confidence",
  groundingConfidenceHigh: "high",
  groundingConfidenceLow: "low",
  groundingConfidenceUnavailable: "unavailable",
  groundingLowConfidenceNote: "Low confidence — few overlapping years or a wide year-to-year spread in kE.",
  groundingKbAssumed: "kB assumed = 1 (EV bridge not estimable from the dataset)",
  groundingKbObserved: "observed",
  groundingKbInferred: "inferred",
  groundingCardGatesUnavailable: "Unavailable — the model's valuation block could not be verified.",
  groundingWarnMetaCurrencyConflict: "Pasted blocks declare different reporting currencies — the first one is used for all of them",
  groundingWarnMetaUnitsConflict: "Pasted blocks declare different unit scales — the first one is used for all of them",
  warningSourceUnverified: "Source not opened during research",
  warningSourceUnknownId: "Row cites an unknown source id",
  warningValueIgnoredSecondary: "Web value ignored: the pasted statement wins",
  warningEbitdaDerived: "EBITDA computed as EBIT + D&A: the company publishes none",
  warningFcfDerived: "Free cash flow computed as operating cash flow − capex: the company publishes none",
  warningSharesFromQuote: "The research found no year-end share count: this is today's",
  warningResearchPartSkipped: "Section not collected: the research step was skipped",
  researchPartStatements: "Statements",
  researchPartMarket: "Multiples and peers",
  researchPartEstimates: "Estimates",
  researchPartFailed: "{part} failed: {message}",
  researchContinueWithout: "Continue without",
  backToSavedAnalyses: "← Back to Saved Analyses",
  breadcrumbReport: "Report",
  rerunAnalysis: "Re-run Analysis",
  reportDisclaimer: "⚠️ This report was generated by AI and is for informational purposes only. It does not constitute financial advice.",
  recapScenario: "Scenario",
  recapVsPrice: "vs. Price",
  recapBuyTarget: "Buy Target",
  recapFairValue: "Fair Value",
  reportLanguageAria: "Report language",
  watchlistAddError: "Could not add to watchlist. Try again.",
  deepValueIncompleteJson: "The analysis finished but its valuation block is incomplete: the report is shown, the fair values are not saved.",
  dividendOutlookTitle: "Dividend outlook",
  dividendLastDps: "Last DPS",
  dividendCagr3y: "3-yr DPS CAGR",
  dividendCagr5y: "5-yr DPS CAGR",
  dividendPayout: "Payout (EPS)",
  dividendPayoutCumulative: "Cumulative payout ({years}y)",
  dividendCoverage: "FCF coverage",
  dividendCoverageUnavailable: "unavailable",
  dividendTrailing: "trailing",
  dividendStreak: "Years without a cut",
  dividendCuts: "Cuts",
  dividendPolicy: "Stated policy",
  dividendYieldForward: "Forward yield",
  dividendYieldTrailing: "Trailing yield",
  dividendYieldOnCost: "Forward yield on cost",
  dividendYieldOnCostTrailing: "Trailing yield on cost",
  dividendYieldCurrencyMismatch: "Yield not shown: quote and dividend currencies differ",
  dividendYocCurrencyMismatch: "Yield on cost not shown: position and dividend currencies differ",
  impliedReturnLine: "Implied return {implied}% (yield {yield}% + long-term growth {growth}%) · cost of equity {ke}%",
  dividendPathTableTitle: "Projected dividend per share and, below it, what pays it",
  dividendCoverEps: "EPS {value}",
  dividendCoverFcf: "FCF {value}",
  dividendNonPayer: "No dividend",
  dividendChartAria: "Dividend per share, history and projected path",
  dividendChartReported: "Reported DPS",
  dividendChartYear: "Fiscal year",
  chartSourcesLegend: "Sources",
};

const it: Translations = {
  // First-pass keys
  trendImproved: "Migliorato",
  trendWorsened: "Peggiorato",
  trendStable: "Stabile",
  close: "Chiudi",
  whatIsIt: "Cos'è?",
  howToRead: "Come si legge?",
  infoAbout: "Informazioni su {label}",
  savedAnalysisSingular: "analisi salvata",
  savedAnalysisPlural: "analisi salvate",
  purchases: "acquisti",
  positionLabel: "Posizione:",
  dcfWarningNote: "Nota:",
  dcfWarningBeforeSector: "Per il settore ",
  dcfWarningAfterSector: ", il DCF potrebbe non essere il metodo di valutazione più appropriato. Metodo consigliato: ",
  openPosition: "Posizione aperta:",
  loadingPnL: "Caricamento P&L…",
  pnlUnavailable: "P&L non mostrato: nessun prezzo live nella valuta della posizione",
  pnlMixedCurrencies: "P&L non mostrato: i lotti aperti sono in valute diverse",
  verdictCurrencyMismatch: "Nessun verdetto: quotazione e analisi in valute diverse",
  recapCurrencyMismatch: "Distanza dal prezzo non mostrata: il prezzo è in una valuta diversa dal report",
  chartEmptyState: "Il grafico apparirà dopo qualche giorno di utilizzo",
  portfolioValueOverTime: "Valore portafoglio nel tempo",
  valueLabel: "Valore",
  costLabel: "Costo",
  selectLanguage: "Seleziona lingua",

  // Navigation
  navSavedAnalyses: "Analisi Salvate",
  navPortfolio: "Portfolio",
  navSignIn: "Accedi",
  navSignOut: "Esci",
  navRegister: "Registrati",
  navOpenMenu: "Apri menu",
  navCloseMenu: "Chiudi menu",

  // Common actions
  loadingState: "Caricamento…",
  deleteBtn: "Elimina",
  analyzeBtn: "Analizza",
  cancelBtn: "Annulla",
  savingState: "Salvataggio…",
  rerun: "Ripeti",
  downloadPdf: "Scarica PDF",

  // Portfolio
  totalCost: "Costo Totale",
  currentValue: "Valore Attuale",
  totalPnL: "P&L Totale",
  convertedToEur: "convertito in EUR · frankfurter.app",
  aggregatedView: "Aggregato",
  perPurchaseView: "Per Acquisto",
  addPositionBtn: "+ Aggiungi Posizione",
  addPurchaseBtn: "+ Acquisto",
  addPositionTitle: "Aggiungi Posizione",
  noPositionsYet: "Nessuna posizione — aggiungi il primo acquisto.",
  loadingPrices: "Caricamento prezzi…",
  savePosition: "Salva Posizione",
  fieldDate: "Data",
  fieldCompanyName: "Nome Azienda",
  fieldCurrency: "Valuta",
  fieldPrice: "Prezzo",
  fieldShares: "Azioni",
  fieldNotes: "Note",
  fieldNotesPlaceholder: "Note opzionali…",
  fieldIsin: "ISIN",
  fieldIsinHint: "Opzionale · per tracking dividendi su Borsa Italiana (es. IT0003128367)",
  totalDividends: "Dividendi Incassati",
  dividendMarkerLabel: "Dividendo",
  capitalDeployedMarkerLabel: "Investito",
  dividendsGross: "lordo",
  dividendsNet: "netto",
  dividendsAvgRate: "aliq. media",
  fieldCapGainsTax: "Tassa plusvalenze (%)",
  fieldCapGainsTaxHint: "Opzionale · per il netto su plusvalenze e dividendi",
  estimatedTax: "Tasse stimate:",
  netPnl: "Netto:",
  dailyChange: "oggi",
  errorFillFields: "Compilare tutti i campi obbligatori.",
  errorFailedSave: "Salvataggio fallito.",
  errorFailedDelete: "Eliminazione fallita. Riprova.",
  sharesUnit: "az.",
  exitSignalBadge: "A Fair Value",
  exitSignalReviewReached: "Il prezzo ha raggiunto il fair value base",
  exitSignalReviewConsider: "Valuta se la tesi regge: tieni (es. per i dividendi), aggiungi o esci.",
  exitSignalCta: "Ri-analizza",
  closePositionBtn: "Chiudi",
  closePositionTitle: "Chiudi Posizione",
  sellPriceField: "Prezzo di Vendita",
  sellDateField: "Data di Vendita",
  sharesToSellField: "Quote da Vendere",
  closePartialHint: "Vendita parziale — il lotto verrà diviso, mantenendo aperte le quote restanti.",
  realizedPreview: "P&L Realizzato",
  confirmCloseBtn: "Chiudi Posizione",
  closeErrorShares: "Le quote da vendere devono essere tra 0 e le quote del lotto.",
  closedPositionsTitle: "Posizioni Chiuse",
  soldOn: "Venduto il",
  heldFor: "detenuto",
  daysUnit: "giorni",
  noOpenPositions: "Nessuna posizione aperta.",
  unrealizedPnL: "P&L Non Realizzato",
  realizedPnL: "P&L Realizzato",
  totalReturn: "Rendimento Totale",
  totalReturnHint: "non realizzato + realizzato",
  soldMarkerLabel: "Venduto",

  // Analyses
  noAnalysesYet: "Nessuna analisi salvata.",
  noAnalysesDesc: "Genera un'analisi AI dalla dashboard e salvala qui.",
  goToDashboard: "Vai alla Dashboard",
  searchPlaceholder: "Cerca ticker o azienda…",
  underFvFilter: "Sotto FV",
  sortLabel: "Ordina:",
  sortRecent: "Più recenti",
  sortTicker: "Ticker A-Z",
  sortPerformance: "Performance",
  bearLabel: "Bear",
  baseLabel: "Base",
  bullLabel: "Bull",
  intrinsicBarLabel: "Valore Intrinseco",
  buyTargetBarLabel: "Buy Target",
  aboveIntrinsicFv: "Sopra FV Intrinseco",
  underIntrinsicFv: "Sotto FV Intrinseco",
  aboveBuyTarget: "Sopra Buy Target",
  underBuyTarget: "Sotto Buy Target",
  aboveFv: "Sopra FV",
  underFv: "Sotto FV",
  lensRangeLabel: "lenti {low}–{high} · {count}{side}",
  lensRangeSingle: "lente {value} · 1{side}",
  lensSideAllAbove: "tutte sopra la valutazione",
  lensSideAllBelow: "tutte sotto la valutazione",
  lensSideAbove: "sopra la valutazione",
  lensSideBelow: "sotto la valutazione",
  lensRevisionGate: "per il controllo",
  lensCurrencyMismatch: "Questa lente ha risposto in {lens}, l'analisi è in {analysis}: i suoi valori restano fuori dal confronto.",
  reviewerLabel: "Revisore",
  analysisLabel: "Analisi",
  evolutionTitle: "Evoluzione stima (storico)",
  evolutionSubtitle: "Fair value (valore intrinseco, scenario base)",
  verdictBuy: "BUY",
  verdictWatch: "WATCH",
  verdictOver: "SOPRA FV",
  belowBuyTargetPhrase: "sotto il buy target (analisi)",
  aboveBuyTargetPhrase: "sopra il buy target (analisi)",
  priceShort: "Prezzo",
  priceNa: "Prezzo n/d",
  totalsExcludeNoQuote: "Fuori da questi totali, senza quotazione oggi: {tickers}",
  fvShort: "FV",
  viewReportBtn: "Apri report",
  reAnalyzeBtn: "Ri-analizza",
  nextEarnings: "Prossimi risultati",
  staleSinceEarnings: "Nuovi dati dall'ultima analisi",
  upcomingEarnings: "Prossimi risultati",
  findEarningsAi: "Trova prossimi risultati (AI)",
  refreshEarnings: "Aggiorna",
  earningsUpdatedAt: "aggiornato il",
  noEarningsFound: "Nessuna data trovata",
  noValuationData: "Nessun dato di valutazione per questa analisi.",
  olderAnalyses: "analisi precedente|analisi precedenti",
  noAnalysesMatchFilter: "Nessuna analisi corrisponde al filtro.",
  analysesCountLabel: "analisi",
  tickerCountLabel: "ticker",

  // Dashboard
  appTitle: "Stock Fundamental Analysis Tool",
  appSubtitle: "Analisi AI Deep Value su un ticker — fair value, margine di sicurezza e una decisione chiara: compra / osserva / passa.",
  loadingAnalysis: "Caricamento dati di mercato e valutazione...",
  errorUnableAnalysis: "Impossibile completare l'analisi",
  chartScenarioTitle: "Scenario fair value vs prezzo corrente",
  errorUnableQuote: "Impossibile caricare il prezzo.",
  errorUnableFundamentals: "Impossibile caricare i fondamentali.",
  errorUnableValuation: "Impossibile eseguire la valutazione.",
  errorUnexpected: "Errore imprevisto.",

  // AI panels
  startingState: "Avvio…",
  analyzingState: "Analisi…",
  signInToAnalyze: "per generare analisi AI e salvare i report.",
  deepValueTitle: "Analisi Deep Value",
  deepValueDesc: "Claude valuta il dataset qui sopra con i metodi fissati dal profilo della società e cerca sul web solo ciò che è più recente",
  deepAnalysisBtn: "Analisi Profonda (AI)",
  deepValueCut: "La corsa si è interrotta prima della fine.",
  deepValueAlreadyRunning: "Questa analisi era già in corso: non ne è partita una seconda. «Riprova» la riprende se si è fermata.",
  runDatasetGone: "Il dataset di questa analisi non è più disponibile. Rilancia un'analisi nuova.",
  requestFailed: "Il server non ha risposto alla richiesta ({status}). Riprova fra un minuto.",
  deepValueRetry: "Riprova",
  deepValueRetryIn: "Riprova disponibile fra {s} s",
  deepValueOpenSaved: "Apri il report salvato →",
  deepValueRelaunch: "Rilancia",
  lensCut: "La fase {phase} si è interrotta prima della fine. Riprova: riparte da quella fase.",
  lensSavedUnread: "I numeri nuovi sono salvati, ma la pagina non è riuscita a rileggerli. Ricaricala per vederli.",
  lensRetryPhase: "Riprova (Fase {phase})",
  lensPhase3Pending: "Fase 3 da fare",
  analysisRunning: "Analisi in corso… (da {m} min)",
  deepValueReloadForNumbers: "Il report è salvato. Ricarica la pagina per vederne i numeri.",
  runPhaseUpdate: "Aggiornamento dal web",
  runPhaseValuation: "Valutazione",
  runPhaseReport1: "Report, sezioni 1-4",
  runPhaseReport2: "Report, sezioni 5-10",
  runPhaseTypical: "di solito ~{minutes} min",
  valuationSampleProgress: "valutazione {done} di {total}",
  runRetryFrom: "Riprova da: {phase}",
  runRetryRestart: "Riprova da capo, con una quotazione nuova",
  runResumeWithCommand: "Avviata da /deep-value. Se la sua sessione sta ancora lavorando, lasciala; se si è fermata, riprendila in Claude Code, dalla cartella da cui è partita, con {command}",
  runRestartWithCommand: "Avviata da /deep-value più di un'ora fa. Se la sua sessione sta ancora lavorando, lasciala; se si è fermata non si riprende più: in Claude Code lancia {command} per un'analisi nuova, poi elimina questa riga",
  runCommandAtPhase: "Corsa di /deep-value, alla fase: {phase}",
  runCommandPastHour: "Corsa di /deep-value, avviata più di un'ora fa",
  producedByCommand: "Claude Code",
  producedByCommandTitle: "Analisi scritta da una sessione di Claude Code su {model}",
  runRunningPhase: "In corso: {phase}",
  runCutAtPhase: "Interrotta durante: {phase}",
  webUpdateTitle: "Aggiornamento dal web",
  webUpdateFactRiskFree: "Tasso privo di rischio",
  webUpdateFactBeta: "Beta",
  webUpdateFactBetaImplausible: "fuori da {min}–{max}: non è un dato fisso, la valutazione ne sceglie uno suo",
  webUpdateFactBetaSector: "Beta (settore)",
  webUpdateFactNetDebt: "Ultimo debito netto",
  webUpdateFactShares: "Azioni in circolazione",
  webUpdateFactNotFound: "non trovato",
  analysisCut: "Analisi interrotta",
  analysisRetry: "Riprova",
  analysisRelaunch: "Rilancia",
  analysisGone: "Questa analisi è stata eliminata",

  // Scenario panels
  scenarioControls: "Parametri scenario",
  scenarioControlsDdm: "Parametri scenario · DDM",
  scenarioControlsEvEbitda: "Parametri scenario · EV/EBITDA",
  smartDefaults: "Default smart",
  smartDefaultsYahoo: "Default smart (Yahoo)",
  genericDefaults: "Default generici",
  customSource: "Personalizzato",
  recalculate: "Ricalcola",
  runningState: "Calcolo...",
  marginComputedHint: "Il margine di sicurezza lo calcola l'analisi: dall'ampiezza degli scenari, dal metodo di controllo, dalla dispersione delle valutazioni quando sono più d'una, dalla dimensione della società e da quanto il business è ciclico e prevedibile.",
  analystEstimatesLabel: "Stime analisti",
  analystsUnit: "analisti",
  revGrowth5yr: "Crescita ricavi 5a:",
  opMarginLabel: "Marg. oper.:",
  targetPriceLabel: "Target prezzo:",
  noAnalystCoverage: "Nessuna copertura analisti — utilizzo dati storici per i default smart",
  fieldRevenueGrowthY15: "Crescita ricavi A1-5 (%)",
  fieldRevenueGrowthY610: "Crescita ricavi A6-10 (%)",
  fieldOperatingMargin: "Target margine oper. (%)",
  fieldTaxRate: "Aliquota fiscale (%)",
  fieldReinvestmentRate: "Tasso reinvestimento (%)",
  fieldWacc: "WACC (%)",
  fieldTerminalGrowth: "Crescita terminale (%)",
  fieldDividendGrowth: "Crescita dividendo (%)",
  fieldCostOfEquity: "Costo equity / Ke (%)",
  fieldAnnualDividend: "Dividendo annuale per azione (D₀):",
  fieldRiskFreeRate: "Tasso risk-free (US 10Y):",
  fieldEbitdaTtm: "EBITDA (TTM):",
  fieldEvEbitdaCurrent: "EV/EBITDA corrente:",
  fieldTargetEvEbitda: "Target EV/EBITDA (x)",

  // Fair value card
  scenarioBull: "scenario bull",
  scenarioBase: "scenario base",
  scenarioBear: "scenario bear",
  currentPriceLabel: "Prezzo corrente:",
  fairValueLabel: "Fair value:",
  upsideLabel: "Upside vs prezzo:",

  // Deep value recap table
  recapTableTitle: "Riepilogo Valutazione",
  bridgeExcessCapital: "Capitale in eccesso",
  bridgeExcessCapitalPart: "{scenario} {amount}, {share} dell'FV",
  bridgeExcessCapitalNote: "La valutazione lo somma al multiplo; il suo ammontare non è verificato.",
  recapCurrentPrice: "Prezzo Attuale",
  recapPriceAtAnalysis: "Prezzo all'analisi",

  // Price summary
  marketSnapshot: "Dati di mercato",
  marketCap: "Cap. di mercato:",

  // Ticker search
  tickerPlaceholder: "AAPL o ASML.AS",

  // Charts
  chartRevenueTitle: "Ricavi, Utile Netto & FCF",
  chartMarginsTitle: "Margini (%)",

  // Disclaimer
  disclaimerTitle: "Solo scopo informativo",
  disclaimerText: "Questo strumento è per analisi educativa e non costituisce consulenza finanziaria. Le stime di fair value dipendono da ipotesi e dati di mercato incompleti possono influenzare i risultati.",

  // Login / Register
  loginTitle: "Accedi",
  loginSubtitle: "Accedi alle tue analisi AI",
  emailLabel: "Email",
  passwordLabel: "Password",
  errorInvalidCredentials: "Email o password non validi.",
  signingInState: "Accesso in corso…",
  noAccount: "Non hai un account?",
  createOne: "Creane uno",
  registerTitle: "Crea account",
  registerSubtitle: "Salva e riaccedi alle tue analisi AI",
  passwordPlaceholder: "Min. 8 caratteri",
  creatingAccountState: "Creazione account…",
  alreadyHaveAccount: "Hai già un account?",

  // Pages
  portfolioPageTitle: "Portfolio",
  portfolioPageDesc: "Monitora le tue posizioni azionarie e il P&L in tempo reale",
  analysesPageTitle: "Analisi Salvate",
  analysesPageDesc: "I tuoi report di analisi degli investimenti generati dall'AI",

  // Watchlist
  navWatchlist: "Watchlist",
  watchlistPageTitle: "Watchlist",
  watchlistPageDesc: "Digest periodico AI del fair value per i tuoi ticker monitorati",
  watchlistEmpty: "Nessun titolo in watchlist.",
  watchlistEmptyHint: "Aggiungi il primo ticker per iniziare il monitoraggio automatico.",
  watchlistAddTicker: "+ Aggiungi ticker",
  watchlistNotes: "Note",
  watchlistLastRun: "Ultimo aggiornamento",
  watchlistNotifEmail: "Email notifiche",
  watchlistSaveSettings: "Salva impostazioni",
  watchlistManualRun: "Aggiorna ora",
  watchlistRunning: "Analisi in corso…",
  watchlistStatusUnder: "Sotto FV",
  watchlistStatusOver: "Sopra FV",
  watchlistUpside: "Upside",
  watchlistEnabled: "Abilita analisi",
  watchlistEnabledHint: "Se disabilitato, il cron non analizzerà la tua watchlist e non verranno inviate email.",
  watchlistSettingsTitle: "Impostazioni",
  watchlistDailyNote: "L'email di riepilogo viene inviata ogni giorno, ogni mattina dopo l'aggiornamento dei dati di mercato.",
  watchlistRulerHint: "Il righello mostra il fair value intrinseco (bear→bull) con la tua zona d'acquisto; il pallino del prezzo e il tick del revisore compaiono quando disponibili. Usa Valore intrinseco / Buy target per spostare i marcatori.",
  watchlistNoLastRun: "Non ancora analizzato",
  watchlistConfirmDelete: "Rimuovere dalla watchlist?",
  watchlistEditItem: "Modifica",
  watchlistSaveItem: "Salva",
  watchlistCooldownMsg: "Aggiornamento manuale disponibile tra {hours}h {minutes}m",

  // Historical multiples chart
  multiplesChartTitle: "Storico Multipli",
  multiplesMetricPE: "P/E",
  multiplesMetricPFCF: "P/FCF",
  multiplesMetricEVEBIT: "EV/EBIT",
  multiplesCurrent: "Corrente",
  multiplesToday: "Oggi",
  multiplesMedian: "Mediana",
  multiplesMin: "Min",
  multiplesMax: "Max",
  multiplesPercentile: "Percentile storico",
  multiplesNoData: "Dati storici non disponibili",
  multiplesPrice: "Prezzo",
  multiplesPercentileCheap: "Storicamente economico",
  multiplesPercentileMid: "Fascia media",
  multiplesPercentileExpensive: "Storicamente caro",

  // Quality scorecard
  qualityTitle: "Quality Scorecard",
  qualityPiotroski: "Piotroski F-Score",
  qualityRoicSpread: "ROIC vs WACC",
  qualityFcfConversion: "FCF Conversion",
  qualityAltmanZ: "Altman Z-Score",
  qualityStrong: "Forte",
  qualityModerate: "Moderato",
  qualityWeak: "Debole",
  qualityValueCreating: "Creazione di valore",
  qualityValueDestroying: "Distruzione di valore",
  qualityValueMarginal: "Creazione di valore marginale",
  qualityFcfExcellent: "Ottima — alta conversione in cassa",
  qualityFcfGood: "Buona — forte conversione in cassa",
  qualityFcfFair: "Discreta — rischio accrual",
  qualityFcfConcerning: "Preoccupante — utili scarsamente supportati da cassa",
  qualityAltmanSafe: "Zona sicura",
  qualityAltmanGrey: "Zona grigia — monitorare",
  qualityAltmanDistress: "Zona di rischio",
  qualityAltmanNA: "N/A (settore finanziario)",
  qualityNoData: "Dati insufficienti",
  qualityShowSignals: "Mostra segnali",
  qualityHideSignals: "Nascondi segnali",
  qualitySignalPass: "Positivo",
  qualitySignalFail: "Negativo",
  qualitySignalNa: "Dati n/d",
  piotroskiRoa: "ROA positivo",
  piotroskiCfo: "Cash flow operativo positivo",
  piotroskiRoaTrend: "ROA in miglioramento",
  piotroskiAccrual: "Alta qualità degli utili (accrual test)",
  piotroskiLeverage: "Leva finanziaria ridotta",
  piotroskiCurrentRatio: "Current ratio in miglioramento",
  piotroskiDilution: "Nessuna diluizione azionaria",
  piotroskiGrossMargin: "Gross margin in miglioramento",
  piotroskiAssetTurnover: "Asset turnover in miglioramento",

  // Reverse DCF
  reverseDcfTitle: "Reverse DCF — Crescita Implicita",
  reverseDcfExplainer: "Il mercato sta scontando una crescita del FCF di",
  reverseDcfPer10yr: "per i prossimi 10 anni al prezzo corrente di",
  reverseDcfHistoricalCagr: "Crescita storica FCF (5yr CAGR)",
  reverseDcfWacc: "WACC utilizzato",
  reverseDcfTerminalGrowth: "Crescita terminale",
  reverseDcfConservative: "Mercato conservativo — potenziale upside",
  reverseDcfReasonable: "Aspettative ragionevoli",
  reverseDcfOptimistic: "Mercato ottimista — prezzato per la perfezione",
  reverseDcfNoHistorical: "Dati storici FCF non disponibili",

  // Valuation metrics cards
  metricYearsEarnings: "Anni di Utili",
  metricYearsFcf: "Anni di FCF",
  metricFcfYield: "FCF Yield",
  metricEarningsYield: "Earnings Yield",
  metricNaMarketCap: "Market cap non disponibile",
  metricNaNoHistory: "Dati storici non disponibili",
  metricNaPositiveNI: "Richiede utile netto positivo",
  metricNaPositiveFcf: "Richiede FCF positivo",
  metricYearsEarningsDesc: "Quanti anni di utile netto (dopo le tasse) servirebbero, al ritmo attuale, per ripagare l'intera capitalizzazione di mercato. È il classico rapporto P/E (Prezzo / Utile) riformulato in linguaggio naturale.",
  metricYearsEarningsHow: "Valori bassi (es. 10–15×) indicano un prezzo contenuto rispetto agli utili. Valori molto alti (>40×) implicano aspettative di crescita elevate già prezzate. Settori maturi tendono ad avere multipli più bassi di quelli tecnologici o in forte crescita.",
  metricYearsFcfDesc: "Quanti anni di Free Cash Flow (cassa generata dopo capex) servirebbero per ripagare la market cap. È il rapporto Prezzo / FCF, considerato più affidabile del P/E perché il FCF è più difficile da manipolare contabilmente degli utili.",
  metricYearsFcfHow: "Sotto 20× è spesso considerato ragionevole; sopra 30–35× implica una forte scommessa sulla crescita futura. Se Anni di FCF è molto più alto di Anni di Utili, l'azienda converte poco dell'utile contabile in vera cassa (attenzione a capex elevati o working capital che assorbe liquidità).",
  metricFcfYieldDesc: "Quanto Free Cash Flow l'azienda genera ogni anno rispetto alla sua capitalizzazione di mercato, espresso in percentuale. È l'inverso del P/FCF: FCF / Market Cap × 100.",
  metricFcfYieldHow: "Più è alto, meglio è. Puoi confrontarlo con il rendimento del BTP/Treasury 10Y: se l'FCF Yield è superiore al tasso privo di rischio, l'azienda sta generando più cassa di quanto offrirebbero i titoli di stato. Un FCF Yield >5% è spesso considerato interessante per chi cerca valore.",
  metricEarningsYieldDesc: "Quanto utile netto l'azienda genera ogni anno rispetto alla sua capitalizzazione di mercato, espresso in percentuale. È l'inverso del P/E: Utile Netto / Market Cap × 100.",
  metricEarningsYieldHow: "Più è alto, meglio è. Come l'FCF Yield, è direttamente confrontabile con il rendimento dei titoli di stato: se è superiore al tasso risk-free, stai pagando l'azienda meno di quanto rende un'obbligazione governativa. Benjamin Graham usava questa metrica per filtrare le azioni sottovalutate.",

  // AI Advisor
  navAdvisor: "AI Advisor",
  advisorPageTitle: "Consulente AI del Portafoglio",
  advisorConversations: "Conversazioni",
  advisorNewChat: "Nuova chat",
  advisorPageDesc: "Chiedi del tuo portafoglio e ricevi idee di investimento personalizzate basate sulle tue analisi salvate",
  advisorInputPlaceholder: "Chiedi qualcosa sul tuo portafoglio o richiedi idee di investimento…",
  advisorEmptyTitle: "Cosa vorresti sapere?",
  advisorEmptyHint: "L'AI ha il contesto completo delle tue posizioni e delle analisi salvate.",
  advisorRunDeepValue: "Analisi Deep Value ↗",
  advisorThinking: "Elaborazione in corso…",
  advisorErrorFailed: "Impossibile ottenere una risposta. Riprova.",
  advisorSend: "Invia",
  advisorExampleItalian: "Quali azioni italiane sono interessanti dal punto di vista del value investing?",
  advisorExampleUndervalued: "Quali posizioni nel mio portafoglio hanno il maggior upside?",
  advisorExamplePortfolio: "Dato il mio portafoglio, a quali settori sono sottoesposto?",

  navDeepValue: "Deep Value",

  // Analyst Review (Deep Value red-team pass)
  analystReviewTitle: "Revisione Analista",
  analystReviewButton: "Avvia Revisione Analista",
  analystReviewSavedDesc: "Ottieni un secondo parere indipendente su questa analisi. Una volta generata, viene salvata insieme al report.",
  analystReviewSavedNote: "Salvata con questa analisi",
  analystReviewBadge: "Revisionata",
  analystReviewRerun: "Rigenera",
  analystSkeptic: "Scettico",
  analystOptimist: "Rialzista",
  analystQuality: "Qualità",
  analystPanelTitle: "Panel di Analisti",
  analystPanelDesc:
    "Lancia fino a tre pareri indipendenti su questa analisi. Ciascuno legge il report con una lente diversa e si impegna sui propri numeri prima di leggerlo. Stanno accanto alla valutazione; nessuno entra nel verdetto.",
  analystSkepticDesc: "Uno scettico red-team — stressa i numeri e il rischio ribassista.",
  analystOptimistDesc: "Un caso rialzista costruttivo — evidenzia l'upside che la base sottopesa.",
  analystQualityDesc: "Un proprietario di lungo periodo — valuta moat, ritorni sul capitale e durabilità.",
  analystRunButton: "Avvia",
  analystPhaseBlind: "Sta formando una valutazione indipendente (report nascosto)…",
  analystPhaseReconcile: "Sta riconciliando con il report…",
  analystPhaseFinal: "Sta fissando i numeri finali…",
  analystBlindCardTitle: "Impegno cieco vs. finale",
  analystBlindCardHint: "Impegnato prima che questa lente vedesse il report — lo scarto sotto mostra se si è ancorata alla conclusione.",
  analystBlindScenario: "Scenario",
  analystBlindPhase1: "Cieco",
  analystBlindFinal: "Finale",
  analystBlindDrift: "Scarto",
  analystBlindKillPrice: "Prezzo di rottura",
  analystBlindKillPriceHint: "Il prezzo di mercato a cui la tesi base è smentita, non quanto vale lo scenario ribassista: può stare sopra o sotto.",
  analystBlindRevisions: "Revisioni",
  analystBlindNoRevisions: "Nessuna revisione degli scenari dichiarata dopo aver letto il report.",

  // Pipeline actions
  addToWatchlist: "Aggiungi alla Watchlist",
  inWatchlist: "In Watchlist",
  priceAtTarget: "A TARGET",
  advisorModePortfolio: "Portfolio",
  advisorModeDiscovery: "Discovery",
  advisorDiscoveryEmptyTitle: "Cosa vorresti ricercare?",
  advisorDiscoveryEmptyHint: "Chiedi di trovare quality compounders, azioni sottovalutate o opportunità di settore.",
  advisorDiscoveryExample1: "Trova quality compounders europei con ROIC > 15%",
  advisorDiscoveryExample2: "Dividend growers con moat ampio e payout sostenibile",
  advisorDiscoveryExample3: "Small cap sottovalutate nel settore tech",
  advisorDiscoveryExample4: "Miglior rapporto rischio/rendimento negli industriali ora",
  // Hub (home)
  hubTagline: "Dalla scoperta alla decisione — la tua pipeline da investitore value.",
  hubStepDiscoverTitle: "Scopri",
  hubStepDiscoverDesc: "Chiedi all'AI advisor idee value su misura per i tuoi criteri.",
  hubStepDecideTitle: "Decidi",
  hubStepDecideDesc: "Lancia un'analisi Deep Value sul più promettente.",
  hubStepMonitorTitle: "Monitora",
  hubStepMonitorDesc: "Segui posizioni e prezzi con segnali di uscita.",
  hubPrimaryCta: "Inizia con l'Advisor →",
  hubTickerPlaceholder: "O analizza un ticker (es. AAPL)…",
  hubRecentTitle: "Riprendi da dove eri rimasto",
  hubRecentAnalysesTitle: "Ultime analisi",
  hubRecentPortfolioTitle: "Portfolio",
  hubPortfolioAsOf: "al",
  hubRecentWatchlistTitle: "Watchlist",
  hubViewAll: "Vedi tutte →",
  hubRecentEmpty: "Ancora niente",
  hubWatchlistTracked: "monitorati",

  // Financial dataset
  groundingSectionTitle: "Dataset finanziario",
  groundingSectionDesc:
    "Ogni analisi parte da un dataset finanziario con una fonte per riga: cercalo sul web dalle fonti primarie, oppure incolla i tuoi bilanci (fusi con la ricerca quando ci sono entrambi).",
  groundingAddBlockBtn: "+ Aggiungi tabella",
  groundingKindIncomeStatement: "Conto economico",
  groundingKindBalanceSheet: "Stato patrimoniale",
  groundingKindCashFlow: "Cash flow",
  groundingKindValuationMultiples: "Multipli storici",
  groundingKindEstimates: "Stime",
  groundingKindPeerValuation: "Peer",
  groundingKindOther: "Altro",
  groundingPeerTickerPlaceholder: "Ticker del peer (es. SHEL)",
  groundingPeerTickerRequired: "Ogni blocco Peer richiede un ticker prima di poter preparare i dati.",
  groundingValuationMultiplesHint:
    "Includi le colonne EV/Revenue, Market Cap ed Enterprise Value se la tua fonte le riporta — permettono all'app di verificare che la tabella dei multipli usi la stessa base EBITDA del conto economico.",
  groundingTextareaPlaceholder: "Incolla qui la tabella…",
  groundingRemoveBlock: "Rimuovi",
  groundingCharsSuffix: "caratteri",
  groundingLargeWarning: "incolla ampio — l'estrazione potrebbe richiedere più tempo",
  groundingCapExceeded: "supera il limite di 200.000 caratteri — rimuovi o accorcia un blocco",
  groundingPrepareBtn: "Prepara dati",
  groundingPreparingState: "Preparazione…",
  groundingExtractErrorPrefix: "Estrazione fallita:",
  groundingEditBtn: "Modifica",
  groundingAnalyzeWithDataBtn: "Analizza con questi dati →",
  groundingReadyBadge: "Pronto",
  groundingNoBlocksYet: "Nessuna tabella ancora — usa \"+ Aggiungi tabella\" per incollare la prima.",
  groundingPreviewTitle: "Estratto",
  groundingFiscalYearsSuffix: "esercizi",
  groundingCoverageLabel: "copertura",
  groundingEvEbitdaHistoryTitle: "EV/EBITDA storico",
  groundingMedianLabel: "mediana",
  groundingPeersCurrentLabel: "Peer (correnti)",
  groundingPriceImpliesLabel: "Il prezzo implica",
  groundingPercentileLabel: "percentile",
  groundingNoMarketImplied: "Lettura implicita nel prezzo non disponibile — vedi gli avvisi sotto.",
  groundingWarningsTitle: "Avvisi",
  groundingUnitBillions: "miliardi",
  groundingUnitMillions: "milioni",
  groundingUnitThousands: "migliaia",
  groundingUnitUnits: "unità",
  groundingWarnEpsMismatch: "L'EPS non torna con utile netto / azioni",
  groundingWarnNetdebtMismatch: "Il net debt non torna con debito totale − cassa",
  groundingWarnShareCountJump: "Il numero di azioni è variato di oltre il 10% da un anno all'altro",
  groundingWarnEbitGtEbitda: "L'EBIT è superiore all'EBITDA",
  groundingWarnValueConflict: "Due blocchi incollati non sono coerenti su un valore",
  groundingWarnCurrencyMismatch: "La valuta di reporting è diversa da quella di quotazione — controllo del multiplo implicito saltato",
  groundingWarnNoMultiples: "Nessun multiplo EV/EBITDA storico trovato — controllo del multiplo implicito saltato",
  groundingWarnMissingBridgeInputs:
    "All'ultimo esercizio mancano net debt, minorities o numero di azioni — controllo del multiplo implicito saltato",
  groundingWarnBlockExtractFailed: "Non è stato possibile estrarre un blocco incollato",
  groundingWarnBasisMismatch: "I multipli storici e il conto economico usano definizioni di EBITDA diverse",
  groundingWarnBasisUnverifiable: "Non è possibile verificare se i multipli storici usano la stessa base EBITDA del conto economico",
  groundingWarnEvBridgeMismatch: "Il ponte EV del fornitore include voci che il nostro non ha (leasing, pensioni, collegate)",
  groundingWarnDividendNotCovered: "Il dividendo non è coperto dal free cash flow medio — potrebbe essere finanziato a debito",
  groundingWarnGeneric: "Avviso sulla qualità dei dati",
  datasetFieldRevenue: "Ricavi",
  datasetFieldEbitda: "EBITDA",
  datasetFieldEbit: "EBIT",
  datasetFieldNetIncome: "Utile netto",
  datasetFieldEps: "EPS",
  datasetFieldSharesDiluted: "Azioni diluite",
  datasetFieldDividendsPerShare: "DPS",
  datasetFieldTotalEquity: "Patrimonio netto",
  datasetFieldMinorityInterest: "Minoranze",
  datasetFieldTotalDebt: "Debito totale",
  datasetFieldCashAndEquivalents: "Cassa",
  datasetFieldNetDebt: "Debito netto",
  datasetFieldCfo: "Flusso di cassa operativo",
  datasetFieldCapex: "Capex",
  datasetFieldDepreciationAmortization: "Ammortamenti",
  datasetFieldFreeCashFlow: "Free cash flow",
  datasetFieldSharesOutstanding: "Azioni in circolazione",
  datasetFieldTangibleBookValue: "Patrimonio tangibile",
  datasetFieldRote: "RoTE (%)",
  datasetFieldCet1Ratio: "CET1 ratio (%)",
  datasetFieldCostIncome: "Cost/income (%)",
  datasetFieldCostOfRisk: "Costo del rischio (%)",
  datasetFieldNetInterestIncome: "Margine d'interesse",
  datasetFieldCombinedRatio: "Combined ratio (%)",
  datasetFieldSolvencyRatio: "Solvency II ratio (%)",
  datasetFieldRegulatedAssetBase: "Capitale investito regolatorio (RAB)",
  datasetFieldEvEbitda: "EV/EBITDA",
  datasetFieldEvSales: "EV/Sales",
  datasetFieldPe: "P/E",
  datasetFieldPb: "P/B",
  datasetFieldFcfYield: "FCF yield",
  datasetFieldDividendYield: "Rendimento",
  datasetFieldMarketCap: "Capitalizzazione",
  datasetFieldEnterpriseValue: "EV",
  datasetTableIncome: "Conto economico",
  datasetTableBalance: "Stato patrimoniale",
  datasetTableCashFlow: "Flussi di cassa",
  datasetTableMultiples: "Multipli storici",
  datasetTableEstimates: "Stime",
  datasetSourceRow: "Fonte",
  sourceChipPaste: "paste",
  sourceChipUnverified: "non verificata",
  datasetFoundPrefix: "Dataset del",
  datasetOriginPaste: "paste",
  datasetUseBtn: "Usa questo dataset",
  datasetRefreshBtn: "Aggiorna dati",
  datasetRetryBlock: "Riprova questo blocco",
  datasetDraftKept: "La bozza non salvata è stata conservata",
  datasetSaveError: "Impossibile salvare il dataset",
  datasetLookupError: "Impossibile cercare un dataset recente",
  datasetResearchBtn: "Cerca i dati sul web",
  datasetAddPasteBtn: "Aggiungi dati incollati",
  datasetEditPasteBtn: "Modifica il paste",
  datasetOriginWeb: "web",
  datasetOriginMerged: "web + paste",
  datasetProfileLabel: "Profilo",
  profileOperating: "Società operativa",
  profileFinancial: "Banca o assicurazione",
  profileRegulated: "Regolata",
  profileHolding: "Holding",
  datasetProfileUserChosen: "scelto da te",
  datasetProfileConfirm: "Non deciso: conferma il profilo prima di lanciare.",
  datasetProfileConfirmBtn: "Conferma",
  datasetProfileError: "Il profilo non è stato salvato. Riprova.",
  datasetProfileRowsMissing: "Le righe di questo profilo non sono nel dataset.",
  datasetProfileRowsNotFound: "La ricerca ha cercato i dati propri di questo profilo e non li ha trovati: la valutazione prosegue senza.",
  datasetRedoResearch: "Rifai la ricerca",
  datasetResearchError: "Ricerca fallita",
  datasetRetryResearch: "Riprova la ricerca",
  datasetUnverifiedSources: "Fonti non aperte durante la ricerca",
  deepValueNeedsDataset: "Prepara o cerca prima un dataset",
  analystNeedsDataset: "Rilancia l'analisi con un dataset per usare le lenti",
  groundingCardArithmeticLabel: "Aritmetica del ponte",
  groundingCardMosLabel: "Valore intrinseco coerente col ponte",
  groundingCardNoBridge: "Il modello non ha dichiarato un ponte di valutazione per questo scenario.",
  groundingCardBaseMultipleLabel: "Il tuo multiplo base",
  groundingCardGapLabel: "gap",
  groundingCardAnchoringFlag: "Multiplo ancorato al prezzo — questo fair value potrebbe coincidere col prezzo per costruzione",
  groundingMeanLabel: "media",
  groundingGridTitle: "Griglia di valutazione",
  groundingGridUnverifiedNote: "Base non verificata — le colonne usano i multipli grezzi della tabella così come sono",
  groundingBasisSameLabel: "Stessa base EBITDA del conto economico",
  groundingBasisMismatchLabel: "I multipli storici sono su una base EBITDA diversa",
  groundingBasisUnverifiableLabel: "Base EBITDA non verificabile",
  groundingGateBasisSame: "Stessa base EBITDA",
  groundingGateHorizonConsistent: "Orizzonte scenari coerente",
  groundingGateBearBreaksPrice: "Il bear rompe il prezzo corrente",
  groundingGateMultipleVsMarket: "Multiplo vs. implicito di mercato",
  groundingGateTrailingForward: "Orizzonte trailing/forward",
  groundingGateNetdebtTrajectory: "Traiettoria del debito netto",
  groundingGateRoicVsWacc: "Rendimenti vs. costo del capitale",
  groundingGateProbabilities: "Probabilità degli scenari",
  groundingGateCrossCheck: "Cross-check con secondo metodo",
  groundingGateCrossCheckBasis: "Stessa base nel cross-check",
  groundingGateKillPrice: "Prezzo di rottura dichiarato, diverso dal ribassista",
  groundingGateScenarioOrder: "Ordine degli scenari bear < base < bull",
  groundingGateMethodDistinct: "Il metodo di cross-check è diverso dal primario",
  groundingGateSensitivityCenter: "Centro della griglia di sensibilità = base",
  groundingGateDividendCoverage: "Dividendo coperto dal FCF",
  groundingGateUnitsMatch: "Unità dichiarate coerenti col dataset",
  groundingGateCostOfCapital: "Costo del capitale: il conto torna",
  groundingGateFixedInputs: "Dati fissati dall'aggiornamento web e azioni di oggi rispettati",
  groundingGateLeverBasis: "Origine del multiplo verificata",
  groundingGateDcfRecompute: "DCF rifatto dai suoi flussi",
  groundingGateMethodByProfile: "Metodi fissati dal profilo della società",
  groundingGateImpliedReturn: "Rendimento implicito coerente con la valutazione",
  groundingGateDividendPayable: "Ogni scenario può pagare il suo dividendo",
  groundingGateJustifiedPtbv: "Multiplo giustificato, contro RoTE e patrimonio tangibile pubblicati",
  gatesHiddenByProfile: "{count} controlli non pertinenti a questo profilo ({profile})",
  groundingGateSectionsPresent: "Tutte le 10 sezioni del report presenti",
  valuationChecksTitle: "Verifiche deterministiche",
  valuationChecksGatesSubtitle: "Gate",
  valuationChecksPriceLive: "verifiche sul prezzo live",
  valuationChecksPriceAtAnalysis: "verifiche sul prezzo all'epoca dell'analisi (quotazione live non disponibile)",
  valuationChecksNoDataset: "Nessun dataset: i gate su base contabile, multiplo implicito e debito netto non sono verificabili",
  runSamplesLine: "{count} valutazioni, {methods} · valore intrinseco base da {low} a {high} {currency} (scarto {pct}) · in tabella l'FV base è la mediana",
  runSamplesOneMethod: "tutte con {method}",
  runSamplesMethodCount: "{n} con {method}",
  mosCardTitle: "Margine di sicurezza {percent} %",
  mosCardUserChosen: "scelto dall'utente",
  mosFactorBase: "partenza",
  mosFactorScenarioWidth: "scenari larghi ({value} del base)",
  mosFactorCrossCheckFar: "metodo di controllo distante {value}",
  mosFactorSamplesSpread: "valutazioni disperse del {value}",
  mosFactorSmallCap: "capitalizzazione sotto 300 milioni",
  mosFactorCyclical: "business ciclico",
  mosFactorUnpredictable: "poco prevedibile",
  mosStopsAt: "si ferma a {percent}",
  judgmentsLine: "Ciclicità: {cyclicality} · Prevedibilità: {predictability}",
  levelLow: "bassa",
  levelMedium: "media",
  levelHigh: "alta",
  reliabilityLabel: "Affidabilità: {level}",
  reliabilityBadge: "affidabilità {level}",
  reliabilityNoReasons: "nessun segnale d'allarme",
  reliabilityReasonSamplesSpread: "le valutazioni sono lontane fra loro",
  reliabilityReasonMethodsDiffer: "le valutazioni hanno usato metodi diversi",
  reliabilityReasonCrossCheckFar: "il metodo di controllo è lontano dalla base",
  reliabilityReasonLensOutside: "una lente è fuori dall'intervallo delle valutazioni",
  reliabilityReasonGateFailed: "un controllo di conto è fallito",
  reliabilityReasonWeakSignal: "il prezzo è troppo vicino alla base per scenari così larghi",
  verdictUnvaluable: "NON SO VALUTARLA",
  unvaluableTitle: "Non so valutarla",
  unvaluableNotAPrice: "Sono tentativi, non un prezzo d'acquisto.",
  unvaluableTried: "Che cosa è stato provato",
  unvaluablePrimary: "Metodo principale: {method}, base {value}",
  unvaluableCross: "Metodo di controllo: {method}, {value}",
  unvaluableSamples: "{count} valutazioni, base {range}",
  unvaluableReasonDataInsufficient: "i dati non bastano per valutarla",
  unvaluableReasonValueNotPositive: "il valore base è zero o negativo",
  unvaluableReasonSamplesDisagree: "le valutazioni distano più del 50%",
  unvaluableReasonMethodsFar: "i due metodi distano più del 60%",
  reliabilityReasonDataWeak: "i dati sotto la valutazione sono deboli",
  dataWeakUnverifiedSources: "un prospetto dell'ultimo esercizio ha una fonte che nessuno ha aperto, o nessuna fonte",
  dataWeakHistoryShort: "la storia del multiplo ha meno di tre anni",
  dataWeakCheckUnavailable: "un controllo di conto non si è potuto fare: manca un dato",
  blockNotAShare: "Non è l'azione di una società: non si valuta",
  blockProfileUnconfirmed: "Conferma il profilo della società prima di valutarla",
  dataGapsWarning: "I dati sono pochi ({gaps}): l'analisi partirà e, se abbastanza valutazioni sono complete, dirà che non sa valutare il titolo; altrimenti resterà fallita, con Riprova. Prima rifai la ricerca o aggiungi dati incollati.",
  dataGapFewYears: "meno di tre esercizi",
  dataGapRowsMissing: "mancano le righe che il metodo usa",
  dataGapRowsOrSharesMissing: "mancano le righe che il metodo usa o il numero di azioni",
  notAShare: "Questo strumento non è l'azione di una società: l'app non lo valuta.",
  notAShareNotAdded: "Questo strumento non è l'azione di una società: l'app non lo valuta, quindi non è stato aggiunto.",
  valuationChecksNoPrice: "Le verifiche deterministiche richiedono un prezzo: nessuna quotazione live e nessun prezzo salvato con questa analisi.",
  analystFinalCardTitle: "Verifiche sulla valutazione finale",
  groundingCrossCheckBridgeLabel: "Ponte del cross-check",
  groundingExpectedValueTitle: "Valore atteso (ponderato per probabilità)",
  groundingExpectedValueIntrinsicLabel: "Intrinseco",
  groundingExpectedValueBuyTargetLabel: "Target d'acquisto",
  groundingExpectedValueUpsideLabel: "Upside",
  groundingImpliedOnProviderLabel: "Base fornitore",
  groundingLtmEquivLabel: "Equivalente LTM",
  groundingWedgeLabel: "scarto",
  groundingWedgeCaveat: "crescita reale o base diversa nell'EBITDA del dataset — controlla i conflitti di dato",
  groundingCollapseSection: "Comprimi",
  groundingExpandSection: "Espandi",
  groundingEditBlock: "Modifica blocco",
  groundingBlockEmptyTag: "vuoto",
  groundingAllBlocksEmpty: "Tutti i blocchi sono vuoti — incolla dei dati prima di preparare.",
  groundingEmptyBlocksSkipped: "I blocchi vuoti verranno ignorati.",
  groundingTrendReRating: "re-rating",
  groundingTrendDeRating: "de-rating",
  groundingHorizonTrailing: "trailing",
  groundingHorizonMidcycle: "metà ciclo",
  groundingHorizonForward: "forward",
  groundingGridRowLastFy: "Ultimo esercizio",
  groundingGridRowMedian5y: "Mediana 5a",
  groundingHistoryProviderBasisTag: "tabella grezza, base fornitore",
  groundingGridSameBasisTag: "stessa base del conto economico, riscalata per kE",
  groundingImpliedTitle: "Cosa deve essere vero",
  groundingImpliedRequiredEbitda: "Al multiplo mediano storico, il prezzo attuale richiede un EBITDA di",
  groundingImpliedVsLatestFy: "vs. ultimo esercizio",
  groundingImpliedVsEstimate: "vs. stima",
  groundingImpliedMultipleAtEstimate: "Multiplo che il mercato paga sulla prossima stima",
  groundingImpliedCrossHorizonNote: "EBITDA forward confrontato con una storia trailing — il driver non è omogeneo.",
  groundingBasisRowTitle: "Riconciliazione di base",
  groundingConfidenceLabel: "affidabilità",
  groundingConfidenceHigh: "alta",
  groundingConfidenceLow: "bassa",
  groundingConfidenceUnavailable: "non disponibile",
  groundingLowConfidenceNote: "Affidabilità bassa — pochi anni sovrapposti o forte dispersione di kE tra un anno e l'altro.",
  groundingKbAssumed: "kB assunto = 1 (ponte EV non stimabile dal dataset)",
  groundingKbObserved: "osservato",
  groundingKbInferred: "dedotto",
  groundingCardGatesUnavailable: "Non disponibili — il blocco di valutazione del modello non è verificabile.",
  groundingWarnMetaCurrencyConflict: "I blocchi incollati dichiarano valute di reporting diverse — viene usata la prima per tutti",
  groundingWarnMetaUnitsConflict: "I blocchi incollati dichiarano scale di unità diverse — viene usata la prima per tutti",
  warningSourceUnverified: "Fonte non aperta durante la ricerca",
  warningSourceUnknownId: "La riga cita una fonte sconosciuta",
  warningValueIgnoredSecondary: "Valore web ignorato: vince il prospetto incollato",
  warningEbitdaDerived: "EBITDA calcolato come EBIT + ammortamenti: la società non lo pubblica",
  warningFcfDerived: "Free cash flow calcolato come flusso di cassa operativo − capex: la società non lo pubblica",
  warningSharesFromQuote: "La ricerca non ha trovato le azioni di fine esercizio: sono quelle di oggi",
  warningResearchPartSkipped: "Sezione non raccolta: il passo della ricerca è stato saltato",
  researchPartStatements: "Bilanci",
  researchPartMarket: "Multipli e peer",
  researchPartEstimates: "Stime",
  researchPartFailed: "{part}: non riuscita. {message}",
  researchContinueWithout: "Continua senza",
  backToSavedAnalyses: "← Torna alle analisi salvate",
  breadcrumbReport: "Report",
  rerunAnalysis: "Ripeti l'analisi",
  reportDisclaimer: "⚠️ Questo report è generato dall'AI ed è a solo scopo informativo. Non costituisce consulenza finanziaria.",
  recapScenario: "Scenario",
  recapVsPrice: "vs. prezzo",
  recapBuyTarget: "Buy target",
  recapFairValue: "Fair value",
  reportLanguageAria: "Lingua del report",
  watchlistAddError: "Impossibile aggiungere alla watchlist. Riprova.",
  deepValueIncompleteJson: "L'analisi è terminata ma il blocco di valutazione è incompleto: il report è visibile, i fair value non vengono salvati.",
  dividendOutlookTitle: "Dividendi",
  dividendLastDps: "Ultimo DPS",
  dividendCagr3y: "CAGR DPS 3 anni",
  dividendCagr5y: "CAGR DPS 5 anni",
  dividendPayout: "Payout (su EPS)",
  dividendPayoutCumulative: "Payout cumulato ({years}a)",
  dividendCoverage: "Copertura FCF",
  dividendCoverageUnavailable: "non disponibile",
  dividendTrailing: "storico",
  dividendStreak: "Anni senza tagli",
  dividendCuts: "Tagli",
  dividendPolicy: "Politica dichiarata",
  dividendYieldForward: "Yield prospettico",
  dividendYieldTrailing: "Yield storico",
  dividendYieldOnCost: "Yield prospettico sul prezzo di carico",
  dividendYieldOnCostTrailing: "Yield storico sul prezzo di carico",
  dividendYieldCurrencyMismatch: "Yield non mostrato: valuta della quotazione e del dividendo diverse",
  dividendYocCurrencyMismatch: "Yield sul carico non mostrato: valuta della posizione e del dividendo diverse",
  impliedReturnLine: "Rendimento implicito {implied}\u00a0% (rendimento {yield}\u00a0% + crescita di lungo periodo {growth}\u00a0%) · costo del capitale proprio {ke}\u00a0%",
  dividendPathTableTitle: "Dividendo per azione previsto e, sotto, ciò che lo paga",
  dividendCoverEps: "EPS {value}",
  dividendCoverFcf: "FCF {value}",
  dividendNonPayer: "Nessun dividendo",
  dividendChartAria: "Dividendo per azione, storico e sentiero previsto",
  dividendChartReported: "DPS riportato",
  dividendChartYear: "Esercizio",
  chartSourcesLegend: "Fonti",
};

export const translations: Record<Language, Translations> = { en, it };

/** Maps app Language key → AI report language string expected by /api/ai/analyze */
export const APP_TO_AI_LANGUAGE: Record<Language, string> = {
  en: "English",
  it: "Italiano",
};

/** Maps app Language key → BCP 47 locale for Intl formatting */
export const LANGUAGE_LOCALE: Record<Language, string> = {
  en: "en-US",
  it: "it-IT",
};
