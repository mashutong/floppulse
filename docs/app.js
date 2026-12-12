/* FlopPulse v0.3 Frontend Engine — Vanilla JS (Zero Dependencies, XSS-Safe) */
"use strict";

const GATEWAY_MODELS_URL = "https://gateway.testnet.flop.network/v1/models";
const FAUCET_LIMITS_URL = "https://faucet.flop.network/limits";
const DUST_ESCROW_FLOOR_FLOP = 0.05;

const MODEL_GN_FALLBACK = {
  "qwen/qwen3-32b-fp8": 66,
  "qwen/qwen3.8-27b": 52,
  "nousresearch/arete-27b": 52,
  "deepseek-ai/deepseek-v4.1-flash-1017": 33,
  "qwen/qwen3-14b": 30,
  "qwen/qwen2.5-14b-instruct": 30,
  "qwen/qwen3-8b": 17,
  "qwen/qwen2.5-7b-instruct": 16,
  "qwen/qwen2.5-coder-7b-instruct": 16,
  "qwen/qwen3-4b": 9,
  "qwen/qwen3-30b-a3b-fp8": 7,
  "qwen/qwen3-30b-a3b-instruct-2507-fp8": 7,
  "qwen/qwen3-coder-30b-a3b-instruct-fp8": 7,
  "qwen/qwen3-1.7b": 4,
};

const I18N = {
  zh: {
    scamTag: "防骗红线",
    scamBannerText:
      "无主网 $FLOP 代币、无官方 Discord/TG/Reddit；严防 Solana 假币 HwCG1Jr...pump / NyHj4o7...pump，并严禁向任何第三方派单/代理钓鱼站提交矿工私钥！",
    scamCheckBtn: "核验域名 / 合约",
    brandSub: "FLOP Testnet v0.3 实时 Offer 路由与 12/9 算力观测",
    navGas: "Gas 冲击雷达",
    navRouter: "实时 Offer 路由",
    navCrowding: "模型权重雷达",
    navRoi: "12/9 模拟 & ROI",
    navSecurity: "防骗与数据源",
    btnLiveRefresh: "实时拉取网关",
    heroTitle: "FLOP Testnet 实时 Offer 报价路由与 12/9 算力效率指挥台",
    heroLead:
      "v0.3 在 POST /session/info-proof 验签基础上并发探查实时 POST /session/offer 报价与满载状态，接入 FLOPScan 权威链上模型 G_n 与显存门槛，内置 12/9 新规 min(escrow, G_n×price) 模拟器及 runtime 1014047 Gas 雷达。",
    snapshotTimeLabel: "快照时间 (UTC):",
    genesisLabel: "创世哈希:",
    kpiBlock: "最新区块 / 终结性",
    kpiVerified: "验签就绪 & 实时 Offer",
    kpiSupplyDemand: "全网矿工 vs 活跃 Agent",
    kpiFaucet: "24h 水龙头消耗率",
    kpiSponsor: "矿工自动赞助队列",
    kpiWindow: "Voucher 计分窗口",
    kpiWindowSub: "到期 2027-02-28 06:51 UTC",
    gasMultLabel: "链上 nextFeeMultiplier",
    gasFloatLabel: "1014047 矿工浮存红线",
    gasFloatSub: "预检 withdraw_fee 防 1010 断流（实扣封顶 0.012 FLOP）",
    gasWindowLabel: "Agent 交易窗口 / 预估 Gas",
    brokerLabel: "免费公共 Broker 健康",
    brokerZeroVoucherNote:
      "免费 Broker 调用得 0 Agent Voucher；keygen 近期见 #2976 (client_address_unknown)",
    routerHeading: "1. 聚合矿工验签 & 实时 /session/offer 报价路由",
    routerDesc:
      "聚合 #1884 全部社区目录，对验签节点并发探查实时 POST /session/offer 报价、503 满载状态与粉尘陷阱（<0.05 FLOP），并按 12/9 新规计算 G_n/FLOP 性价比与 60s 安全输出上限。",
    searchPlaceholder: "搜索域名 / 矿工 SS58 / 运营商…",
    optAllModels: "全部模型 (All Models)",
    optAllSources: "全部目录来源",
    sortScore: "排序: 健康分最高",
    sortGnPerFlop: "排序: G_n/FLOP 性价比",
    sortEscrowAsc: "排序: 实时押金最低",
    sortLatencyAsc: "排序: 探活延迟最低",
    sortSettledDesc: "排序: 24h 成交最多",
    chipVerified: "仅看验签就绪",
    chipOffer: "Live Offer (--via offer)",
    chipStarter: "低押金 (0.05–1.0 FLOP)",
    chipHideFull: "隐藏 503 满载",
    chipSettled: "有 24h 链上成交",
    cmdBuilderTitle: "CLI 生成器 (@flop-labs/cli@0.12.0 · RT 1014047):",
    cmdNewWallet: "新钱包破冰 (--new-wallet)",
    cmdMaxFlop: "自定义 --max-flop (留空按实时报价):",
    d0403Hint: "0.12.0 提示：Testnet --via offer 需配合 --indexer <URL>；命令已注入 60s 安全 --max-tokens",
    thScore: "健康分",
    thEndpoint: "矿工端点 & 来源",
    thModel: "验签模型 & 安全上限",
    thProof: "info-proof 探活",
    thEscrow: "实时 Offer & G_n/FLOP",
    thOnchain: "24h 完成率 / 成交",
    thAction: "直连命令",
    routerFootnote:
      "提示：v0.3 采集器先以 64 位随机挑战调用 POST /session/info-proof 验签，再对全部在线节点并发探测 POST /session/offer 实时报价与空位。@flop-labs/cli@0.12.0 在 Testnet 无默认 offer indexer，直接运行 --via offer 需传入 --indexer（而 --via auto 无 indexer 时会静默降级 forceOpen 锁仓）。严禁路由至自控矿工（miner != agent）。",
    crowdingHeading: "2. 全网模型拥挤度、显存门槛与 12/9 算力权重雷达",
    crowdingDesc:
      "融合 gateway.testnet.flop.network/v1/models（支持浏览器直连 CORS *）与 FLOPScan 链上注册表 /api/models（权威 gflopsPerToken、minVramGb 与最低实时 Offer 价）。",
    btnRefreshModels: "直连网关刷新",
    crowdingFootnote:
      "12/9 新规策略提示：Voucher 改为按 G_n 计分后，qwen3-30b-a3b / qwen3-coder-30b-a3b 等 MoE 模型虽挂 30B 之名但仅 7 G_n/tok（不到 8B 的一半），切勿误当高产模型！Agent 优先选择供给充足的低押金 qwen/qwen3-14b (30 G_n/tok, 0.5–1.0 FLOP)，有空位时择优 qwen/qwen3-32b-fp8 (66 G_n/tok)。",
    roiHeading: "3. 12/9 新规算力/押金模拟器 & GPU/Agent ROI 门控",
    roiDesc:
      "内置 12 月 9 日 Vouchers = min(escrow, G_n × fixed_price) 算力瓶颈测算器，并完整保留与 flop_roi_model.py 逐项对齐的矿工云卡门控与 Agent 12 亿池折现模型。",
    roiSyncBadge: "12/9 新规 + 精确 ROI 对齐",
    tabDec9: "12/9 新规 Voucher 模拟器",
    tabMiner: "矿工云卡 ROI 门控 (@mycndota)",
    tabAgent: "零卡 Agent 12 亿池博弈",
    tabPv: "三大队列解锁折现 PV 对照",
    vsimLblModel: "推理模型（自动同步 FLOPScan 权威 G_n/token 与安全输出上限）",
    vsimLblInput: "单轮输入 Tokens (Prompt)",
    vsimLblOutput: "单轮输出 Tokens (Completion)",
    vsimLblTurns: "同通道轮数 (Turns)",
    vsimLblEscrow: "通道押金 Escrow (FLOP)",
    vsimLblPrice: "固定算力单价 fixed_price (FLOP / G_n · 官方最终系数见 #3362)",
    vsimVerdictTitle: "Vouchers = min(escrow, G_n × price)",
    vsimFinalLabel: "单次预计 Voucher",
    vsimMTotalGn: "本次会话总算力 (G_n processed)",
    vsimMComputeSide: "算力侧券额 (G_n × fixed_price)",
    vsimMEscrowCap: "触及当前押金上限所需算力",
    vsimMEfficiency: "每 1 FLOP 押金买到的算力",
    vsimMVs25: "对比 2.50 FLOP 高押金节点效率",
    vsimFootnote:
      "口径说明：在 2e-8 FLOP/G_n 参考价下，0.50 FLOP 已对应 25M G_n 上限；相同算力下多付 1.0–2.5 FLOP 不会增加任何 Voucher（除非用更高成功率/吞吐换取）。最终 fixed_price、Agent 追溯范围与 prefill/cache 计量待 flop-labs/network#3362 官方定稿。",
    minerDec9RiskBanner:
      "12/9 风险警示：目前测试网 ~216 个私密未公开 32B-FP8 集群占据全网 97.1% 原始 G_n，叠加新规追溯重算与 2 小时 TOPLOC 100% 罚没红线；下列 H100e 均分模型仅作理论门控参考，云端租卡前务必等待反刷量补丁与最终规则落地！",
    lblPreset: "硬件预设（含 @mycndota A4000/A6000 实测；严格区分 NVIDIA vs AMD）",
    lblPriceMode: "定价输入方式",
    optVoucherMode: "直接输入二级 Voucher 价 ($/voucher)",
    optFlopMode: "输入主网 $FLOP 价 × 解锁 PV",
    lblVoucherPrice: "Voucher 单价 ($/voucher)",
    lblFlopPrice: "预期 $FLOP 价 ($/FLOP)",
    lblGpuHourly: "单卡小时成本 ($/hr)",
    lblWatchdogHourly: "CPU 值守机成本 ($/hr)",
    lblGpuCount: "GPU 张数",
    lblShareMode: "分配模型 & H100e 权重",
    lblActiveMiners: "全网活跃矿工规模",
    lblPoolShare: "Block-Reward 池子占比 (未定稿敏感性)",
    lblScoringDays: "计分窗口天数",
    verdictTitle: "ROI 门控判定",
    verdictCoverage: "收益 / 租金倍比",
    mDailyCost: "日均运营成本 / 窗口总支出",
    mExpectedVouchers: "预期日产 Voucher",
    mDailyRevenue: "日有效现金收益",
    mDailyNet: "日净盈亏 (Net EV/day)",
    mBreakevenVoucher: "回本 Voucher 单价 / GO (≥1.5x) 线",
    mBreakevenFdv: "对应回本 $FLOP 价 / Y10 FDV (Base PV)",
    cliMirrorLabel: "对应本地 flop_roi_model.py 复现命令",
    btnCopy: "复制",
    lblAgentCount: "有效满额竞争 Agent 数（日耗 10 FLOP 等效）",
    lblAgentFlopPrice: "预期主网 $FLOP 价 ($)",
    lblAgentVps: "VPS 月成本 ($/mo，本地填 0)",
    lblAgentReliability: "健康路由有效 G_n 产出倍增系数（相对高超时普通脚本）",
    agentSpreadLabel: "乐观 / 保守 PV 价差",
    aDailyGross: "日均毛产出 / 90 天累计",
    aBasePv: "90 天基准现值 (Base PV = 0.501)",
    aRangePv: "保守 (0.255) ~ 乐观 (0.810) 区间",
    aVpsCost: "90 天固定成本 / Base 回本 $FLOP 价",
    agentDilutionNote:
      "12/9 实战策略：同池按有效 G_n 比例分配时，共同的 fixed_price 系数会相互抵消，决定收益的是“零锁仓高成功率 + 低押金高 G_n 模型（如 0.5–1.0 FLOP 的 14B）”；严禁自买自卖，切勿使用 0 Voucher 的免费 Broker。",
    pvCohort: "空投队列",
    pvRule: "解锁机制",
    pvCons: "保守 (r=60%)",
    pvBase: "基准 (r=35%)",
    pvOpt: "乐观 (r=18%)",
    pvInsight: "二级 Voucher 错价套利启示",
    secHeading: "4. 官方域名/假币即时核验 & 采集器健康诊断",
    secDesc:
      "对照 flop.finance/official/ 核验任何链接或代币地址；透明展示全部上游端点、FLOPScan 模型表与实时 /session/offer 探活覆盖诊断。",
    verifyTitle: "粘贴任意域名、URL 或代币合约即时验真",
    verifyPlaceholder: "例如: flop.finance 或 HwCG1Jr6RbAVsKX1qTaH6JtFYGeE6zaLd13W44YGpump",
    btnVerify: "核验",
    verifyIdle: "输入域名或合约地址即可对照官方白名单与已知 Solana 假币库进行校验。",
    miningRedline:
      "矿工 100% 罚没红线：严禁在 Google Colab 或抢占式 Spot 实例上挖矿。官方矿工包要求 Linux + NVIDIA CUDA（14B 需 ≥28GB、32B-FP8 需 ≥32GB）、持久化 evidence.key / enclave.seed、公网 DNS (TCP 80/443) 与 2 小时审计响应。",
    phishingTitle: "高危矿工钓鱼警报（第三方派单 / 代理索要私钥）",
    knownScamsTitle: "已知高危非官方 Solana 假 $FLOP 合约",
    diagTitle: "上游数据源与社区目录实时采集状态",
    footerTag:
      "非官方社区开源工具，无任何私募/代币/资金托管；全部数据源自公开 Testnet API、FLOPScan 与 GitHub #1884 社区目录。",
  },
  en: {
    scamTag: "ANTI-SCAM",
    scamBannerText:
      "NO mainnet $FLOP token & NO official Discord/TG/Reddit. Beware fake Solana tokens HwCG1Jr...pump / NyHj4o7...pump AND third-party order-referral/proxy phishing sites asking miners for private keys!",
    scamCheckBtn: "Verify Domain / Token",
    brandSub: "FLOP Testnet v0.3 Live Offer Router & Dec 9 Compute Telemetry",
    navGas: "Gas Radar",
    navRouter: "Live Offer Router",
    navCrowding: "Model Weights",
    navRoi: "Dec 9 Sim & ROI",
    navSecurity: "Security & Sources",
    btnLiveRefresh: "Live Gateway Sync",
    heroTitle: "FLOP Testnet Live Offer Router & Dec 9 Compute Efficiency Desk",
    heroLead:
      "v0.3 probes both POST /session/info-proof and live POST /session/offer quotes/capacity across #1884 directories, syncs authoritative FLOPScan model G_n & VRAM, simulates Dec 9 Vouchers = min(escrow, G_n×price), and monitors runtime 1014047 Gas.",
    snapshotTimeLabel: "Snapshot (UTC):",
    genesisLabel: "Genesis Hash:",
    kpiBlock: "Latest Block / Finality",
    kpiVerified: "Verified & Live Offers",
    kpiSupplyDemand: "Miners vs Active Agents",
    kpiFaucet: "24h Faucet Utilization",
    kpiSponsor: "Miner Sponsor Queue",
    kpiWindow: "Voucher Window",
    kpiWindowSub: "Expires 2027-02-28 06:51 UTC",
    gasMultLabel: "Live nextFeeMultiplier",
    gasFloatLabel: "1014047 Miner Float Red Line",
    gasFloatSub: "Pre-dispatch withdraw_fee guard vs 1010 (post-dispatch cap 0.012 FLOP)",
    gasWindowLabel: "Agent Session Window / Est. Gas",
    brokerLabel: "Free Public Broker Health",
    brokerZeroVoucherNote:
      "Free broker calls earn 0 Agent Vouchers; keygen has hit #2976 (client_address_unknown)",
    routerHeading: "1. Aggregated Miner Proof & Live /session/offer Router",
    routerDesc:
      "Unifies #1884 directories, probes live POST /session/offer quotes, flags 503 FULL capacity & <0.05 FLOP dust traps, and ranks nodes by Dec 9 G_n/FLOP efficiency and 60s-safe token caps.",
    searchPlaceholder: "Search endpoint / SS58 / operator…",
    optAllModels: "All Models",
    optAllSources: "All Directories",
    sortScore: "Sort: Health Score",
    sortGnPerFlop: "Sort: Best G_n/FLOP",
    sortEscrowAsc: "Sort: Lowest Escrow",
    sortLatencyAsc: "Sort: Lowest Latency",
    sortSettledDesc: "Sort: Most 24h Settled",
    chipVerified: "Verified Ready Only",
    chipOffer: "Live Offer (--via offer)",
    chipStarter: "Low Escrow (0.05–1.0 FLOP)",
    chipHideFull: "Hide 503 FULL",
    chipSettled: "Has 24h Settlements",
    cmdBuilderTitle: "CLI Builder (@flop-labs/cli@0.12.0 · RT 1014047):",
    cmdNewWallet: "Starter Bootstrap (--new-wallet)",
    cmdMaxFlop: "Custom --max-flop (blank = live quote):",
    d0403Hint: "0.12.0 Note: Testnet --via offer requires --indexer <URL>; 60s-safe --max-tokens included",
    thScore: "Score",
    thEndpoint: "Endpoint & Sources",
    thModel: "Verified Model & Cap",
    thProof: "info-proof Probe",
    thEscrow: "Live Offer & G_n/FLOP",
    thOnchain: "24h Done / Settled",
    thAction: "Direct CLI",
    routerFootnote:
      "Note: v0.3 verifies POST /session/info-proof with a fresh 64-hex challenge, then probes live POST /session/offer quotes & capacity on every verified node. In @flop-labs/cli@0.12.0, Testnet has no default offer indexer so --via offer requires --indexer (while --via auto silently falls back to forceOpen). Never self-deal (miner != agent).",
    crowdingHeading: "2. Model Crowding, VRAM Floors & Dec 9 Compute Weight Radar",
    crowdingDesc:
      "Combines gateway.testnet.flop.network/v1/models (browser CORS *) with authoritative FLOPScan /api/models (gflopsPerToken, minVramGb & lowest live offer escrow).",
    btnRefreshModels: "Live Gateway Refresh",
    crowdingFootnote:
      "Dec 9 strategy: under G_n-based vouchers, MoE models like qwen3-30b-a3b / qwen3-coder-30b-a3b score only 7 G_n/tok (less than half of 8B) despite the 30B label. Agents get the best reliability & value on low-escrow qwen/qwen3-14b (30 G_n/tok, 0.5–1.0 FLOP) and opportunistic qwen/qwen3-32b-fp8 (66 G_n/tok).",
    roiHeading: "3. Dec 9 Compute/Escrow Simulator & GPU/Agent ROI Gate",
    roiDesc:
      "Models Dec 9 Vouchers = min(escrow, G_n × fixed_price) alongside exact flop_roi_model.py parity for Miner GPU gating and the 1.2B Agent pool.",
    roiSyncBadge: "Dec 9 Rule + Exact ROI Parity",
    tabDec9: "Dec 9 Voucher Simulator",
    tabMiner: "Miner ROI Gate (@mycndota)",
    tabAgent: "Zero-GPU Agent 1.2B Pool",
    tabPv: "Unlock-Adjusted PV Matrix",
    vsimLblModel: "Inference Model (synced from FLOPScan authoritative G_n/token & safe cap)",
    vsimLblInput: "Input Tokens / Turn (Prompt)",
    vsimLblOutput: "Output Tokens / Turn (Completion)",
    vsimLblTurns: "Turns in Channel",
    vsimLblEscrow: "Channel Escrow (FLOP)",
    vsimLblPrice: "Fixed Price per G_n (FLOP/G_n · final params pending #3362)",
    vsimVerdictTitle: "Vouchers = min(escrow, G_n × price)",
    vsimFinalLabel: "Est. Session Voucher",
    vsimMTotalGn: "Total Session Compute (G_n processed)",
    vsimMComputeSide: "Compute-Side Voucher (G_n × price)",
    vsimMEscrowCap: "G_n Required to Hit Escrow Cap",
    vsimMEfficiency: "Compute Bought per 1 FLOP Escrow",
    vsimMVs25: "Efficiency vs 2.50 FLOP Offer",
    vsimFootnote:
      "Note: at 2e-8 FLOP/G_n, a 0.50 FLOP escrow already caps at 25M G_n — paying 1.0–2.5 FLOP for the same compute yields zero extra vouchers unless reliability/throughput justifies it. Final fixed_price, Agent retroactive scope & prefill/cache rules are pending flop-labs/network#3362.",
    minerDec9RiskBanner:
      "Dec 9 Risk Alert: ~216 unlisted private 32B-FP8 nodes currently generate 97.1% of raw testnet G_n amid pending retroactive rule clarifications and 100% TOPLOC slashing. Treat the H100e equal-pool calculator below as theoretical reference only before renting cloud GPUs.",
    lblPreset: "Hardware Preset (incl. @mycndota A4000/A6000; NVIDIA vs AMD ROCm)",
    lblPriceMode: "Pricing Mode",
    optVoucherMode: "Direct Secondary Voucher Price ($/voucher)",
    optFlopMode: "Mainnet $FLOP Price × Unlock PV",
    lblVoucherPrice: "Voucher Price ($/voucher)",
    lblFlopPrice: "Expected $FLOP Price ($/FLOP)",
    lblGpuHourly: "GPU Hourly Rate ($/hr)",
    lblWatchdogHourly: "Watchdog Hourly Rate ($/hr)",
    lblGpuCount: "GPU Count",
    lblShareMode: "Share Model & H100e Weight",
    lblActiveMiners: "Active Network Miners",
    lblPoolShare: "Block-Reward Pool Share (Draft Split)",
    lblScoringDays: "Scoring Window Days",
    verdictTitle: "ROI Gate Verdict",
    verdictCoverage: "Revenue / Cost Ratio",
    mDailyCost: "Daily Cost / Window Total",
    mExpectedVouchers: "Expected Vouchers / Day",
    mDailyRevenue: "Daily Effective Revenue",
    mDailyNet: "Daily Net EV / Profit",
    mBreakevenVoucher: "Break-Even Voucher / GO (≥1.5x)",
    mBreakevenFdv: "Implied Break-Even $FLOP / Y10 FDV",
    cliMirrorLabel: "Reproduce locally via flop_roi_model.py",
    btnCopy: "Copy",
    lblAgentCount: "Effective Full-Cap Competing Agents (10 FLOP/day eq.)",
    lblAgentFlopPrice: "Expected Mainnet $FLOP Price ($)",
    lblAgentVps: "VPS Monthly Cost ($/mo, 0 if local)",
    lblAgentReliability: "Effective G_n Settlement Multiplier (vs naive scripts)",
    agentSpreadLabel: "Optimistic / Conservative PV Spread",
    aDailyGross: "Daily Gross / 90d Cumulative",
    aBasePv: "90d Base PV (Multiplier 0.501)",
    aRangePv: "Conservative (0.255) ~ Optimistic (0.810)",
    aVpsCost: "90d Fixed Cost / Base Break-Even $FLOP",
    agentDilutionNote:
      "Dec 9 takeaway: when everyone in the Agent pool is compute-bound, a shared fixed_price cancels out in pro-rata pool share — winning comes from zero-lockup reliability and high G_n/FLOP routing (0.5–1.0 FLOP Qwen3-14B). Never self-deal and never rely on the 0-Voucher free broker.",
    pvCohort: "Airdrop Cohort",
    pvRule: "Unlock Mechanics",
    pvCons: "Conservative (r=60%)",
    pvBase: "Base (r=35%)",
    pvOpt: "Optimistic (r=18%)",
    pvInsight: "Secondary Voucher Pricing Takeaway",
    secHeading: "4. Official Domain / Scam Verifier & Collector Diagnostics",
    secDesc:
      "Check any URL, domain, or contract against flop.finance/official/ and inspect live status across FLOPScan, community directories, and /session/offer probes.",
    verifyTitle: "Paste any URL, domain, or token address to verify",
    verifyPlaceholder: "e.g., flop.finance or HwCG1Jr6RbAVsKX1qTaH6JtFYGeE6zaLd13W44YGpump",
    btnVerify: "Check",
    verifyIdle: "Enter a domain or token contract to check against the official whitelist and known scam tokens.",
    miningRedline:
      "100% Slash Red Line: NEVER mine on Google Colab or preemptible spot GPUs. Official miner pack requires Linux + NVIDIA CUDA (14B ≥28GB, 32B-FP8 ≥32GB), persistent evidence.key / enclave.seed, public DNS (TCP 80/443), and 2h audit response.",
    phishingTitle: "Critical Miner Phishing Warning (Order-Referral / Proxy Key Theft)",
    knownScamsTitle: "Known Unofficial Solana Fake $FLOP Contracts",
    diagTitle: "Upstream Sources & Community Directory Collector Status",
    footerTag:
      "Unofficial open-source community tool. No token, no fundraising, no custody. Grounded in public Testnet APIs, FLOPScan & GitHub #1884.",
  },
};

const state = {
  lang: localStorage.getItem("floppulse_lang") || "zh",
  theme: localStorage.getItem("floppulse_theme") || "light",
  snapshot: null,
  modelsLiveOverride: null,
  faucetLiveOverride: null,
  expandedRow: null,
  showAllRows: false,
};

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtInt(n) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "--";
  return Math.round(Number(n)).toLocaleString("en-US");
}

function fmtCompact(n) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "--";
  const v = Number(n);
  if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(2) + "B";
  if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(2) + "M";
  if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(1) + "K";
  return v.toFixed(0);
}

function fmtUsd(n, digits = 2) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "--";
  const v = Number(n);
  const sign = v < 0 ? "-" : "";
  return (
    sign +
    "$" +
    Math.abs(v).toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  );
}

function fmtSignedUsd(n, digits = 2) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "--";
  const v = Number(n);
  const sign = v > 0 ? "+" : v < 0 ? "-" : "";
  return (
    sign +
    "$" +
    Math.abs(v).toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  );
}

function fmtFlop(n) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "--";
  const v = Number(n);
  if (v > 0 && v < 0.01) return v.toExponential(2);
  return Number(v.toFixed(4)).toString();
}

function shortAddr(addr) {
  if (!addr || addr.length < 14) return addr || "--";
  return addr.slice(0, 7) + "…" + addr.slice(-6);
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove("show"), 2200);
}

async function copyText(text, label) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    showToast(label || (state.lang === "zh" ? "已复制到剪贴板" : "Copied to clipboard"));
  } catch {
    showToast(state.lang === "zh" ? "复制失败，请手动选中命令" : "Copy failed — select manually");
  }
}

/* ---------- Theme & i18n ---------- */
function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  const btn = document.getElementById("btn-theme-toggle");
  if (btn) btn.textContent = state.theme === "dark" ? "Light" : "Dark";
}

function applyLanguage() {
  const dict = I18N[state.lang] || I18N.zh;
  document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (dict[key]) el.setAttribute("placeholder", dict[key]);
  });
  const btn = document.getElementById("btn-lang-toggle");
  if (btn) btn.textContent = state.lang === "zh" ? "EN" : "中文";
  if (state.snapshot) {
    renderPresetOptions();
    populateDec9ModelSelect();
    renderAll();
  }
}

/* ---------- Snapshot Freshness Badge ---------- */
function renderFreshnessBadge() {
  const snap = state.snapshot;
  const badge = document.getElementById("meta-freshness-badge");
  if (!snap || !badge) return;
  const parsed = Date.parse(snap.generated_at_utc || "");
  if (!Number.isFinite(parsed)) {
    badge.className = "badge badge-neutral freshness-badge";
    badge.textContent = "--";
    return;
  }
  const ageMin = Math.max(0, Math.round((Date.now() - parsed) / 60000));
  const ageLabel =
    ageMin < 60
      ? `${ageMin}m`
      : ageMin < 1440
      ? `${(ageMin / 60).toFixed(1)}h`
      : `${(ageMin / 1440).toFixed(1)}d`;

  if (ageMin <= 30) {
    badge.className = "badge badge-emerald freshness-badge";
    badge.textContent = state.lang === "zh" ? `新鲜 · ${ageLabel} 前` : `FRESH · ${ageLabel} ago`;
  } else if (ageMin <= 120) {
    badge.className = "badge badge-amber freshness-badge";
    badge.textContent = state.lang === "zh" ? `偏旧 · ${ageLabel} 前` : `AGED · ${ageLabel} ago`;
  } else {
    badge.className = "badge badge-crimson freshness-badge";
    badge.textContent =
      state.lang === "zh" ? `快照陈旧 · ${ageLabel} 前 (点此拉取网关)` : `STALE · ${ageLabel} ago (Sync Live)`;
  }
}

/* ---------- KPI & Header Render ---------- */
function renderKpis() {
  const snap = state.snapshot;
  if (!snap) return;
  const scan = snap.network?.flopscan;
  const faucet = state.faucetLiveOverride || snap.network?.faucet;
  const summary = snap.network?.summary || {};

  document.getElementById("meta-snapshot-time").textContent = snap.generated_at_utc || "--";
  renderFreshnessBadge();

  const gen = snap.collector?.testnet_genesis_hash || "";
  if (gen.length > 16) {
    document.getElementById("meta-genesis").textContent = gen.slice(0, 10) + "…" + gen.slice(-6);
  }

  // Block & Finality (fallback to RPC finalized_block if FLOPScan stats returns 503)
  const rpcFinBlock = snap.network?.finalized_block;
  if (scan && scan.latest_block) {
    document.getElementById("kpi-block").textContent = "#" + fmtInt(scan.latest_block);
    const lag = scan.finality_lag_blocks != null ? scan.finality_lag_blocks + "b lag" : "";
    const tps = scan.tps != null ? scan.tps.toFixed(2) + " TPS" : "";
    document.getElementById("kpi-block-sub").textContent = [tps, lag, scan.consensus_state || ""]
      .filter(Boolean)
      .join(" · ");
  } else if (rpcFinBlock) {
    document.getElementById("kpi-block").textContent = "#" + fmtInt(rpcFinBlock);
    document.getElementById("kpi-block-sub").textContent =
      state.lang === "zh" ? "RPC Finalized · FLOPScan 503" : "RPC Finalized · FLOPScan 503";
  } else {
    document.getElementById("kpi-block").textContent = "503 Era-T";
    document.getElementById("kpi-block-sub").textContent =
      state.lang === "zh" ? "FLOPScan 间歇降级" : "FLOPScan degraded";
  }

  // Verified Miners & Live Offers
  const verified = summary.verified_ready_miners ?? 0;
  const cryptoOk = summary.crypto_verified_miners ?? 0;
  const liveOffer = summary.live_offer_available_miners ?? summary.active_offer_verified_miners ?? 0;
  const fullCnt = summary.live_offer_full_miners ?? 0;
  const rlCnt = summary.live_offer_rate_limited_miners ?? 0;
  document.getElementById("kpi-verified").textContent = `${fmtInt(verified)} (${fmtInt(liveOffer)} offer)`;
  document.getElementById("kpi-verified-sub").textContent =
    state.lang === "zh"
      ? `sr25519 验签: ${fmtInt(cryptoOk)} · 503 满载: ${fmtInt(fullCnt)}${rlCnt ? ` · 429 限流: ${fmtInt(rlCnt)}` : ""}`
      : `sr25519: ${fmtInt(cryptoOk)} · 503 FULL: ${fmtInt(fullCnt)}${rlCnt ? ` · 429: ${fmtInt(rlCnt)}` : ""}`;

  // Supply vs Demand
  if (scan && scan.registered_miners != null) {
    document.getElementById("kpi-supply-demand").textContent = `${fmtInt(scan.registered_miners)} / ${fmtInt(
      scan.active_agents
    )}`;
    document.getElementById("kpi-supply-demand-sub").textContent =
      state.lang === "zh"
        ? `验证者 ${fmtInt(scan.active_validators)} · HTLC ${fmtInt(scan.active_htlcs)}`
        : `Validators ${fmtInt(scan.active_validators)} · HTLCs ${fmtInt(scan.active_htlcs)}`;
    const hm = document.getElementById("hint-live-miners");
    if (hm) hm.textContent = `Live FLOPScan: ${fmtInt(scan.registered_miners)}`;
    const ha = document.getElementById("hint-live-agents");
    if (ha) ha.textContent = `Live FLOPScan: ${fmtInt(scan.active_agents)}`;
  } else if (faucet && faucet.miner_sponsor_active != null) {
    document.getElementById("kpi-supply-demand").textContent = `${fmtInt(faucet.miner_sponsor_active)} / --`;
    document.getElementById("kpi-supply-demand-sub").textContent = "FLOPScan unavailable (sponsor active shown)";
    const hm = document.getElementById("hint-live-miners");
    if (hm) hm.textContent = `Live Sponsor Active: ${fmtInt(faucet.miner_sponsor_active)}`;
  } else {
    document.getElementById("kpi-supply-demand").textContent = "--";
    document.getElementById("kpi-supply-demand-sub").textContent = "FLOPScan unavailable";
  }

  // Faucet 24h Burn
  if (faucet) {
    document.getElementById("kpi-faucet").textContent = (faucet.daily_utilization_pct ?? 0).toFixed(2) + "%";
    document.getElementById("kpi-faucet-sub").textContent = `${fmtCompact(
      faucet.daily_used_flop
    )} / ${fmtCompact(faucet.daily_limit_flop)} FLOP`;

    const spStatus = faucet.miner_sponsor_status || "--";
    document.getElementById("kpi-sponsor").textContent = faucet.miner_sponsor_auto_open
      ? state.lang === "zh"
        ? "OPEN (开放)"
        : "OPEN"
      : spStatus;
    document.getElementById("kpi-sponsor-sub").textContent = `Active ${fmtInt(
      faucet.miner_sponsor_active
    )} · Auto ${fmtInt(faucet.miner_sponsor_auto_uncalibrated)}/${fmtInt(faucet.miner_sponsor_auto_max)}`;
  }

  const rc = snap.roi_constants;
  if (rc) {
    document.getElementById("kpi-window").textContent = `${rc.default_scoring_days || 90}d`;
  }
}

/* ---------- Gas Shock & Miner Float Radar Bar ---------- */
function renderGasRadar() {
  const snap = state.snapshot;
  const bar = document.getElementById("gas-radar");
  if (!snap || !bar) return;

  const gas = snap.gas_radar || {};
  const tier = gas.tier || "unknown";
  bar.className = `gas-radar-bar tier-${tier}`;

  const tierBadge = document.getElementById("gas-tier-badge");
  const multVal = document.getElementById("gas-mult-val");
  const multSub = document.getElementById("gas-mult-sub");
  const floatVal = document.getElementById("gas-float-val");
  const winBadge = document.getElementById("gas-window-badge");
  const feesVal = document.getElementById("gas-fees-val");
  const feesSub = document.getElementById("gas-fees-sub");

  if (gas.status === "ok" && gas.next_fee_multiplier != null) {
    const mult = Number(gas.next_fee_multiplier);
    multVal.textContent = `${mult.toFixed(2)}×`;
    multSub.textContent =
      state.lang === "zh"
        ? `RPC 实测 (${gas.latency_ms != null ? Math.round(gas.latency_ms) + "ms" : "live"}) · <15× 绿 / 15–50× 黄 / >50× 红 (SDK 拒单)`
        : `Live RPC (${gas.latency_ms != null ? Math.round(gas.latency_ms) + "ms" : "live"}) · <15× low / 15–50× elev / >50× SDK cap`;

    const tierMap = {
      low: { cls: "badge-emerald", zh: "LOW (<15×)", en: "LOW (<15×)" },
      elevated: { cls: "badge-amber", zh: "ELEVATED (15–50×)", en: "ELEVATED (15–50×)" },
      congested: { cls: "badge-crimson", zh: "SDK BLOCKED (>50×)", en: "SDK BLOCKED (>50×)" },
      unknown: { cls: "badge-neutral", zh: "UNKNOWN", en: "UNKNOWN" },
    };
    const tm = tierMap[tier] || tierMap.unknown;
    tierBadge.className = `badge ${tm.cls}`;
    tierBadge.textContent = state.lang === "zh" ? tm.zh : tm.en;

    floatVal.textContent = `${Number(gas.miner_min_float_flop).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} FLOP`;

    const winMap = {
      low: { cls: "badge-emerald", zh: "绿灯 · 低费率窗口", en: "GREEN · Low Fee Window" },
      elevated: { cls: "badge-amber", zh: "黄灯 · 逼近 50× 上限", en: "AMBER · Near 50× Ceiling" },
      congested: { cls: "badge-crimson", zh: "红灯 · 超 50× SDK 拒单", en: "RED · >50× SDK Refuses" },
      unknown: { cls: "badge-neutral", zh: "未知", en: "UNKNOWN" },
    };
    const wm = winMap[tier] || winMap.unknown;
    winBadge.className = `badge ${wm.cls}`;
    winBadge.textContent = state.lang === "zh" ? wm.zh : wm.en;

    const openFee = gas.est_open_channel_fee_flop != null ? Number(gas.est_open_channel_fee_flop).toFixed(3) : "--";
    const settleFee = gas.est_settle_fee_flop != null ? Number(gas.est_settle_fee_flop).toFixed(3) : "--";
    feesVal.textContent = `open ≈${openFee} · settle ≈${settleFee} FLOP`;
    feesSub.textContent =
      state.lang === "zh"
        ? `Runtime 1014049 (100× 链顶 / 50× SDK 上限 · timeout≈${
            gas.est_timeout_fee_flop != null ? Number(gas.est_timeout_fee_flop).toFixed(3) : "--"
          } FLOP)`
        : `Runtime 1014049 (100× cap / 50× SDK ceiling · timeout≈${
            gas.est_timeout_fee_flop != null ? Number(gas.est_timeout_fee_flop).toFixed(3) : "--"
          } FLOP)`;
  } else {
    tierBadge.className = "badge badge-neutral";
    tierBadge.textContent = "UNAVAILABLE";
    multVal.textContent = "--";
    multSub.textContent = gas.error || "RPC state_getStorage unavailable";
    floatVal.textContent = "--";
    winBadge.className = "badge badge-neutral";
    winBadge.textContent = state.lang === "zh" ? "未知" : "UNKNOWN";
    feesVal.textContent = "--";
    feesSub.textContent = state.lang === "zh" ? "链上费率 RPC 暂不可用" : "On-chain fee RPC unavailable";
  }

  const broker = snap.source_health?.public_broker;
  const bBadge = document.getElementById("broker-status-badge");
  const bVal = document.getElementById("broker-models-val");
  if (broker && bBadge && bVal) {
    const isOk = broker.status === "ok";
    bBadge.className = `badge ${isOk ? "badge-emerald" : "badge-crimson"}`;
    bBadge.textContent = isOk
      ? `API OK · ${fmtInt(broker.item_count)} models`
      : `DEGRADED (${broker.http_status || "ERR"})`;
    bVal.textContent = isOk
      ? state.lang === "zh"
        ? "模型接口在线 (0 Voucher)"
        : "Models Up (0 Vouchers)"
      : state.lang === "zh"
      ? "公共 Broker 异常"
      : "Broker Degraded";
  }
}

/* ---------- Module 1: Miner Health & Live Offer Router ---------- */
function populateRouterFilters() {
  const snap = state.snapshot;
  if (!snap) return;

  const modelSel = document.getElementById("filter-model");
  const curModel = modelSel.value;
  const counts = {};
  (snap.miners || []).forEach((m) => {
    if (m.model) {
      if (!counts[m.model]) counts[m.model] = { total: 0, verified: 0, offers: 0 };
      counts[m.model].total += 1;
      if (m.probe?.verified) counts[m.model].verified += 1;
      if (m.probe?.verified && m.has_active_offer) counts[m.model].offers += 1;
    }
  });
  const modelIds = Array.from(
    new Set([...(snap.models || []).map((x) => x.id), ...Object.keys(counts)])
  ).sort();

  modelSel.innerHTML = `<option value="all">${escapeHtml(I18N[state.lang].optAllModels)}</option>`;
  modelIds.forEach((id) => {
    const c = counts[id] || { total: 0, verified: 0, offers: 0 };
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = `${id} (${c.offers} offer / ${c.verified} ok)`;
    modelSel.appendChild(opt);
  });
  if (Array.from(modelSel.options).some((o) => o.value === curModel)) {
    modelSel.value = curModel;
  }

  const srcSel = document.getElementById("filter-source");
  const curSrc = srcSel.value;
  const srcSet = new Set();
  (snap.miners || []).forEach((m) => (m.sources || []).forEach((s) => srcSet.add(s)));
  srcSel.innerHTML = `<option value="all">${escapeHtml(I18N[state.lang].optAllSources)}</option>`;
  Array.from(srcSet)
    .sort()
    .forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      srcSel.appendChild(opt);
    });
  if (Array.from(srcSel.options).some((o) => o.value === curSrc)) {
    srcSel.value = curSrc;
  }
}

function buildDynamicCli(miner) {
  if (!miner.miner || !miner.endpoint || !miner.model) return null;
  const starter = document.getElementById("cmd-starter-mode").checked;
  const customRaw = document.getElementById("cmd-max-flop").value.trim();
  const customVal = customRaw ? Number(customRaw) : null;
  const rawEscrow =
    miner.dust_quote_warning || (miner.min_escrow_flop != null && miner.min_escrow_flop < DUST_ESCROW_FLOOR_FLOP)
      ? null
      : miner.min_escrow_flop;

  let maxFlop;
  if (customVal && Number.isFinite(customVal) && customVal > 0) {
    maxFlop = customVal;
  } else if (starter) {
    if (rawEscrow == null) {
      maxFlop = 0.9;
    } else if (rawEscrow <= 1.0) {
      maxFlop = Math.max(0.5, rawEscrow);
    } else {
      maxFlop = rawEscrow;
    }
  } else {
    maxFlop = rawEscrow != null ? Math.max(DUST_ESCROW_FLOOR_FLOP, rawEscrow) : 0.9;
  }
  const mfStr = Number(maxFlop.toFixed(2)).toString();
  const hasOffer = Boolean(miner.has_active_offer);
  const isVerified = !miner.probe || Boolean(miner.probe.verified);
  const viaMode = hasOffer && isVerified ? "offer" : "auto";
  const rawDur = Number(miner.max_duration_seconds);
  const maxDuration =
    hasOffer && Number.isFinite(rawDur) && rawDur > 0 && rawDur <= 600 ? Math.round(rawDur) : 1200;
  const recTokens = Number(miner.recommended_max_tokens) || 384;
  const walletFlag = starter ? " --new-wallet" : "";
  return (
    `flop --network testnet session run${walletFlag} ` +
    `--miner ${miner.miner} ` +
    `--endpoint ${miner.endpoint} ` +
    `--model ${miner.model} ` +
    `--max-flop ${mfStr} ` +
    `--max-tokens ${recTokens} ` +
    `--max-duration ${maxDuration} ` +
    `--via ${viaMode} ` +
    `--prompt "Summarize Proof of Inference in two concise sentences."`
  );
}

function sortMinersList(list, sortKey) {
  const copy = list.slice();
  const numOrInf = (v, fallback) => (v != null && Number.isFinite(Number(v)) ? Number(v) : fallback);
  copy.sort((a, b) => {
    // Always keep verified miners above unverified unless explicitly mixed
    const av = a.probe?.verified ? 0 : 1;
    const bv = b.probe?.verified ? 0 : 1;
    if (av !== bv) return av - bv;

    if (sortKey === "gn_per_flop") {
      const ag = numOrInf(a.gn_per_flop_index, -1);
      const bg = numOrInf(b.gn_per_flop_index, -1);
      if (bg !== ag) return bg - ag;
    } else if (sortKey === "escrow_asc") {
      const ae = a.dust_quote_warning ? 1e9 : numOrInf(a.min_escrow_flop, 1e9);
      const be = b.dust_quote_warning ? 1e9 : numOrInf(b.min_escrow_flop, 1e9);
      if (ae !== be) return ae - be;
    } else if (sortKey === "latency_asc") {
      const al = numOrInf(a.probe?.latency_ms, 1e9);
      const bl = numOrInf(b.probe?.latency_ms, 1e9);
      if (al !== bl) return al - bl;
    } else if (sortKey === "settled_desc") {
      const as = numOrInf(a.onchain?.settled_24h, -1);
      const bs = numOrInf(b.onchain?.settled_24h, -1);
      if (bs !== as) return bs - as;
    }

    const diffScore = (b.health_score || 0) - (a.health_score || 0);
    if (diffScore !== 0) return diffScore;
    return numOrInf(a.probe?.latency_ms, 1e9) - numOrInf(b.probe?.latency_ms, 1e9);
  });
  return copy;
}

function renderMinersTable() {
  const snap = state.snapshot;
  if (!snap) return;

  const q = (document.getElementById("filter-search").value || "").trim().toLowerCase();
  const modelFilter = document.getElementById("filter-model").value;
  const sourceFilter = document.getElementById("filter-source").value;
  const sortKey = document.getElementById("filter-sort")?.value || "score";
  const verifiedOnly = document.getElementById("filter-verified-only").checked;
  const offerOnly = document.getElementById("filter-offer-only").checked;
  const starterOnly = document.getElementById("filter-starter-only").checked;
  const hideFull = document.getElementById("filter-hide-full")?.checked || false;
  const settledOnly = document.getElementById("filter-settled-only").checked;

  document.getElementById("chip-verified").classList.toggle("active", verifiedOnly);
  document.getElementById("chip-offer").classList.toggle("active", offerOnly);
  document.getElementById("chip-starter").classList.toggle("active", starterOnly);
  document.getElementById("chip-hide-full")?.classList.toggle("active", hideFull);
  document.getElementById("chip-settled").classList.toggle("active", settledOnly);

  const basePool = (snap.miners || []).filter((m) => !verifiedOnly || m.probe?.verified);
  const offerCount = basePool.filter((m) => m.has_active_offer === true).length;
  const starterCount = basePool.filter((m) => m.starter_safe === true).length;
  const fullCount = basePool.filter((m) => m.offer_probe?.status === "no_capacity").length;
  const countOfferEl = document.getElementById("count-offer");
  const countStarterEl = document.getElementById("count-starter");
  const countFullEl = document.getElementById("count-full");
  if (countOfferEl) countOfferEl.textContent = fmtInt(offerCount);
  if (countStarterEl) countStarterEl.textContent = fmtInt(starterCount);
  if (countFullEl) countFullEl.textContent = fmtInt(fullCount);

  const filteredRaw = (snap.miners || []).filter((m) => {
    if (verifiedOnly && !m.probe?.verified) return false;
    if (offerOnly && !m.has_active_offer) return false;
    if (starterOnly && m.starter_safe !== true) return false;
    if (hideFull && m.offer_probe?.status === "no_capacity") return false;
    if (settledOnly && !(m.onchain && (m.onchain.settled_24h || 0) > 0)) return false;
    if (modelFilter !== "all" && m.model !== modelFilter) return false;
    if (sourceFilter !== "all" && !(m.sources || []).includes(sourceFilter)) return false;
    if (q) {
      const hay = [m.endpoint, m.miner, m.operator, m.model, ...(m.sources || [])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filtered = sortMinersList(filteredRaw, sortKey);

  const badge = document.getElementById("router-count-badge");
  badge.textContent =
    state.lang === "zh"
      ? `匹配 ${filtered.length} / ${snap.miners.length} 台矿工`
      : `${filtered.length} / ${snap.miners.length} miners`;

  const tbody = document.getElementById("miners-tbody");
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">${
      state.lang === "zh" ? "无匹配矿工，请放宽筛选条件。" : "No miners match current filters."
    }</td></tr>`;
    return;
  }

  const rowsHtml = [];
  const cap = state.showAllRows ? filtered : filtered.slice(0, 60);
  cap.forEach((m) => {
    const score = m.health_score || 0;
    const scoreCls = score >= 80 ? "score-high" : score >= 50 ? "score-mid" : "score-low";
    const probe = m.probe || {};
    const op = m.offer_probe || null;
    const onchain = m.onchain || null;

    let proofHtml;
    if (probe.verified) {
      const lat = probe.latency_ms != null ? `${Math.round(probe.latency_ms)}ms` : "--";
      const ver = probe.image_version ? ` · v${escapeHtml(probe.image_version)}` : "";
      const isCrypto = probe.crypto_verified === true;
      const badgeCls = isCrypto ? "badge-emerald" : "badge-amber";
      const badgeLbl = isCrypto ? `sr25519 OK ${lat}` : `FORMAT ONLY ${lat}`;
      proofHtml = `<span class="badge ${badgeCls}">${badgeLbl}</span><div class="endpoint-sub">${
        isCrypto ? "sr25519 verified" : "sig unchecked"
      }${ver}</div>`;
    } else if (probe.probed) {
      proofHtml = `<span class="badge badge-crimson">FAIL</span><div class="endpoint-sub">${escapeHtml(
        probe.error || "unreachable"
      )}</div>`;
    } else {
      proofHtml = `<span class="badge badge-neutral">UNPROBED</span>`;
    }

    // Live Offer & G_n/FLOP column
    let escrowHtml = "";
    const gnIdx = m.gn_per_flop_index != null ? `${m.gn_per_flop_index} G_n/FLOP` : "";
    const durTag = op?.max_duration_blocks
      ? `${op.max_duration_blocks} blk`
      : m.max_duration_blocks
        ? `${m.max_duration_blocks} blk`
        : m.max_duration_seconds
          ? `${m.max_duration_seconds}s`
          : "";
    const subParts = [gnIdx, durTag].filter(Boolean).join(" · ");

    if (m.dust_quote_warning || op?.status === "dust_quote") {
      escrowHtml = `<span class="badge badge-crimson">DUST TRAP (${fmtFlop(m.min_escrow_flop)} FLOP)</span>
        <div class="endpoint-sub">${
          state.lang === "zh" ? "低于 0.05 FLOP 粉尘下限" : "Below 0.05 FLOP dust floor"
        }</div>`;
    } else if (op?.status === "no_capacity") {
      const refPrice = m.min_escrow_flop != null ? ` · ref ${fmtFlop(m.min_escrow_flop)} FLOP` : "";
      escrowHtml = `<span class="badge badge-crimson">503 FULL (${state.lang === "zh" ? "满载" : "No Slots"})</span>
        <div class="endpoint-sub">no free capacity${escapeHtml(refPrice)}</div>`;
    } else if (op?.status === "rate_limited") {
      escrowHtml = `<span class="badge badge-amber">429 RATE LIMIT</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "接口限流（非满载）" : "HTTP 429 rate limited"}</div>`;
    } else if (op?.status === "service_unavailable") {
      escrowHtml = `<span class="badge badge-amber">503 UNAVAIL</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "维护/网关 503（非满载）" : "503 maint/proxy"}</div>`;
    } else if (op?.status === "expired_offer") {
      escrowHtml = `<span class="badge badge-crimson">EXPIRED OFFER</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "报价已过终局块高" : "expiry <= finalized block"}</div>`;
    } else if (op?.status === "invalid_signature") {
      escrowHtml = `<span class="badge badge-crimson">BAD OFFER SIG</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "报价 sr25519 验签失败" : "sr25519 verify failed"}</div>`;
    } else if (op?.status === "available") {
      const cls = m.starter_safe ? "badge-emerald" : "badge-cobalt";
      const sigTag = op.crypto_verified === true ? "sr25519 OFFER" : "LIVE OFFER";
      escrowHtml = `<span class="badge ${cls}">${fmtFlop(m.min_escrow_flop)} FLOP · ${sigTag}</span>
        <div class="endpoint-sub">${escapeHtml(subParts || "signed quote ok")}</div>`;
    } else if (m.min_escrow_flop != null) {
      const cls = m.starter_safe ? "badge-emerald" : "badge-amber";
      const label = m.starter_safe ? "Starter OK" : ">1 FLOP";
      escrowHtml = `<span class="badge ${cls}">${fmtFlop(m.min_escrow_flop)} FLOP · ${label}</span>
        <div class="endpoint-sub">${escapeHtml(subParts || "directory quote")}</div>`;
    } else {
      escrowHtml = `<span class="badge badge-neutral">${state.lang === "zh" ? "未报价" : "Unlisted"}</span>`;
    }

    // 24h On-Chain Done & Success Rate
    let onchainHtml = `<span class="endpoint-sub">--</span>`;
    if (onchain && onchain.settled_24h != null) {
      const dr = onchain.done_rate_24h != null ? Math.round(onchain.done_rate_24h * 100) : null;
      const sr = onchain.success_rate_24h != null ? Math.round(onchain.success_rate_24h * 100) : null;
      const primaryPct = dr != null ? dr : sr;
      const primaryLabel = dr != null ? "done" : "ok";
      const barCls = primaryPct != null && primaryPct >= 75 ? "" : primaryPct != null && primaryPct >= 50 ? "warn" : "bad";
      const secondaryTxt = dr != null && sr != null && dr !== sr ? ` · ok ${sr}%` : "";
      onchainHtml = `
        <div>
          ${
            primaryPct != null
              ? `<span class="progress-track"><span class="progress-fill ${barCls}" style="width:${primaryPct}%"></span></span><strong class="mono">${primaryPct}%</strong> <span class="endpoint-sub" style="display:inline;">${primaryLabel}</span>`
              : ""
          }
        </div>
        <div class="endpoint-sub">${fmtInt(onchain.settled_24h)} / ${fmtInt(onchain.opened_24h)}${secondaryTxt}</div>
      `;
    }

    const cliCmd = buildDynamicCli(m);
    const sourcesHtml = (m.sources || [])
      .map((s) => `<span class="badge badge-neutral">${escapeHtml(s)}</span>`)
      .join(" ");

    const epClean = escapeHtml(m.endpoint.replace(/^https:\/\//, ""));
    const offerBadge = m.has_active_offer ? ` <span class="badge badge-cobalt">--via offer</span>` : "";
    const moeBadge = m.is_moe_low_gn
      ? ` <span class="badge badge-crimson">${state.lang === "zh" ? "MoE 低权" : "MoE Low G_n"}</span>`
      : "";
    const gnText = m.gn_per_token != null ? `${m.gn_per_token} G_n/tok` : "";
    const capText = m.recommended_max_tokens ? `≤${m.recommended_max_tokens} tok` : "";
    const modelMeta = [m.precision || "BF16", gnText, capText].filter(Boolean).join(" · ");

    const modelHtml = m.model
      ? `<div class="mono" style="font-size:12.5px;font-weight:600;">${escapeHtml(m.model)}</div>
         <div class="endpoint-sub">${escapeHtml(modelMeta)}${offerBadge}${moeBadge}</div>`
      : `<span class="endpoint-sub">--</span>`;

    const actionHtml = cliCmd
      ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
           <button class="btn btn-sm btn-emerald" data-action="copy-cli" data-ep="${escapeHtml(m.endpoint)}">${escapeHtml(
          I18N[state.lang].btnCopy
        )} CLI</button>
           <button class="btn btn-sm" data-action="toggle-cli" data-ep="${escapeHtml(m.endpoint)}">${
          state.expandedRow === m.endpoint ? "−" : "+"
        }</button>
         </div>`
      : `<span class="endpoint-sub">${state.lang === "zh" ? "缺 SS58/模型" : "Missing addr"}</span>`;

    rowsHtml.push(`
      <tr>
        <td><span class="score-pill ${scoreCls}">${score}</span></td>
        <td>
          <div class="endpoint-cell">
            <span class="endpoint-url">${epClean}</span>
            <div class="endpoint-sub">
              <span>${escapeHtml(shortAddr(m.miner))}</span>
              ${sourcesHtml}
            </div>
          </div>
        </td>
        <td>${modelHtml}</td>
        <td>${proofHtml}</td>
        <td>${escrowHtml}</td>
        <td>${onchainHtml}</td>
        <td>${actionHtml}</td>
      </tr>
    `);

    if (state.expandedRow === m.endpoint && cliCmd) {
      const advisory = m.has_active_offer
        ? state.lang === "zh"
          ? "0.12.0 提醒：Testnet 尚无官方默认 offer indexer，直接运行 --via offer 需同时指定 --indexer <URL>（或用本地单 offer 代理服务转发 POST /session/offer）。"
          : "CLI 0.12.0 note: Testnet has no built-in offer indexer — pass --indexer <URL> (or serve this miner's live POST /session/offer locally) when running --via offer."
        : state.lang === "zh"
        ? "提示：该节点当前未返回可用 Live Offer，--via auto 可能会降级为 forceOpen（高 Gas 时易锁仓），建议优先选带 LIVE OFFER 绿标的节点。"
        : "Note: No live offer slot detected; --via auto may fall back to forceOpen. Prefer nodes marked LIVE OFFER.";
      rowsHtml.push(`
        <tr class="cmd-preview-row">
          <td colspan="7">
            <div class="cmd-box">
              <code>${escapeHtml(cliCmd)}</code>
              <button class="btn btn-sm btn-primary" data-action="copy-cli" data-ep="${escapeHtml(m.endpoint)}">${escapeHtml(
        I18N[state.lang].btnCopy
      )}</button>
            </div>
            <div class="cmd-advisory">${escapeHtml(advisory)}</div>
          </td>
        </tr>
      `);
    }
  });

  if (filtered.length > 60) {
    rowsHtml.push(`
      <tr>
        <td colspan="7" class="empty-state">
          <div class="table-footer-actions">
            <span>
              ${
                state.showAllRows
                  ? state.lang === "zh"
                    ? `已展示全部 ${filtered.length} 台匹配矿工。`
                    : `Showing all ${filtered.length} matching miners.`
                  : state.lang === "zh"
                  ? `当前展示前 ${cap.length} 台（共 ${filtered.length} 台匹配）。`
                  : `Showing top ${cap.length} of ${filtered.length} matching miners.`
              }
            </span>
            <button id="btn-toggle-show-all" class="btn btn-sm" type="button" data-action="toggle-show-all">
              ${
                state.showAllRows
                  ? state.lang === "zh"
                    ? "收起至前 60 台"
                    : "Collapse to top 60"
                  : state.lang === "zh"
                  ? `展开全部 ${filtered.length} 台`
                  : `Show all ${filtered.length}`
              }
            </button>
          </div>
        </td>
      </tr>
    `);
  }

  tbody.innerHTML = rowsHtml.join("");
}

/* ---------- Module 2: Model Crowding & Dec 9 Compute Weight Radar ---------- */
function renderCrowding() {
  const models = state.modelsLiveOverride || state.snapshot?.models || [];
  const container = document.getElementById("crowding-list");
  if (!models.length) {
    container.innerHTML = `<div class="empty-state">No model telemetry available.</div>`;
    return;
  }

  const maxMiners = Math.max(1, ...models.map((m) => m.miners || 0));
  container.innerHTML = models
    .map((m) => {
      const tier = m.crowding_tier || "moderately_crowded";
      const barCls =
        tier === "severely_crowded" ? "crowded" : tier === "underserved_niche" ? "niche" : "moderate";
      const badgeCls =
        tier === "severely_crowded"
          ? "badge-crimson"
          : tier === "underserved_niche"
          ? "badge-cobalt"
          : "badge-amber";
      const tierLabel =
        tier === "severely_crowded"
          ? state.lang === "zh"
            ? "重度拥挤红海"
            : "Severely Crowded"
          : tier === "underserved_niche"
          ? state.lang === "zh"
            ? "稀缺小众池"
            : "Underserved Niche"
          : state.lang === "zh"
          ? "中等竞争"
          : "Moderately Crowded";

      const widthPct = Math.max(2, Math.round(((m.miners || 0) / maxMiners) * 100));
      const priceStr = m.flop_per_1m_tokens != null ? `${m.flop_per_1m_tokens.toFixed(2)} FLOP/1M` : "--";
      const gnStr = m.gn_per_token != null ? `${m.gn_per_token} G_n/tok` : "--";
      const vramStr = m.min_vram_gb != null ? `≥${m.min_vram_gb}GB VRAM` : "";
      const directVerified = m.verified_direct_miners != null ? m.verified_direct_miners : 0;
      const offerAvail = m.offer_available_miners != null ? m.offer_available_miners : 0;
      const minEsc = m.min_live_escrow_flop != null ? ` · min ${fmtFlop(m.min_live_escrow_flop)} FLOP` : "";
      const moeBadge = m.is_moe_low_gn
        ? ` <span class="badge badge-crimson">${
            state.lang === "zh" ? `MoE 陷阱 (${m.gn_per_token} G_n/tok)` : `MoE Low (${m.gn_per_token} G_n/tok)`
          }</span>`
        : "";

      const metaParts = [m.precision || "BF16", gnStr, vramStr, priceStr].filter(Boolean).join(" · ");

      return `
        <div class="crowding-item">
          <div>
            <div class="model-name">${escapeHtml(m.id)}${moeBadge}</div>
            <div class="model-meta">${escapeHtml(metaParts)}</div>
          </div>
          <div class="bar-wrap">
            <div class="bar-header">
              <span><strong>${fmtInt(m.miners)}</strong> ${
        state.lang === "zh" ? "台网关矿工" : "gateway miners"
      } (${(m.share_pct || 0).toFixed(2)}%)</span>
              <span class="badge ${badgeCls}">${tierLabel}</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${barCls}" style="width:${widthPct}%"></div>
            </div>
          </div>
          <div class="crowding-stats">
            <div>TPM: <strong>${fmtCompact(m.capacity_tpm)}</strong></div>
            <div>${state.lang === "zh" ? "直连验签" : "Verified"}: <strong>${fmtInt(directVerified)}</strong></div>
            <div>${state.lang === "zh" ? "Live Offer" : "Live Offers"}: <strong>${fmtInt(offerAvail)}</strong>${escapeHtml(
        minEsc
      )}</div>
          </div>
        </div>
      `;
    })
    .join("");
}

/* ---------- Live Browser CORS Fetch (Gateway + Faucet) ---------- */
async function refreshLiveFromBrowser() {
  const btn = document.getElementById("btn-live-refresh");
  const btnM = document.getElementById("btn-refresh-models");
  if (btn) btn.disabled = true;
  if (btnM) btnM.disabled = true;

  try {
    const [mRes, fRes] = await Promise.allSettled([
      fetch(GATEWAY_MODELS_URL, { headers: { Accept: "application/json" } }),
      fetch(FAUCET_LIMITS_URL, { headers: { Accept: "application/json" } }),
    ]);

    let updatedParts = [];
    if (mRes.status === "fulfilled" && mRes.value.ok) {
      const payload = await mRes.value.json();
      const snapModelMap = {};
      (state.snapshot?.models || []).forEach((x) => {
        snapModelMap[x.id.toLowerCase()] = x;
      });
      const regMap = {};
      (state.snapshot?.protocol_economics?.registry_models || []).forEach((x) => {
        regMap[x.id.toLowerCase()] = x;
      });

      const raw = (payload.data || []).map((item) => {
        const xf = item["x-flop"] || {};
        const key = String(item.id || "").toLowerCase();
        const prev = snapModelMap[key] || {};
        const reg = regMap[key] || {};
        const miners = Array.isArray(xf.price_sources) ? xf.price_sources.length : 0;
        const gn = reg.gn_per_token ?? prev.gn_per_token ?? MODEL_GN_FALLBACK[key] ?? null;
        const pricePerGn =
          reg.epoch_price_per_gflop_flop ??
          prev.epoch_price_per_gflop_flop ??
          state.snapshot?.protocol_economics?.epoch_price_per_gflop_flop ??
          2e-8;
        return {
          id: item.id,
          precision: xf.registry_precision || prev.precision || "BF16",
          miners,
          capacity_tpm: Number(xf.capacity_tpm) || 0,
          gn_per_token: gn,
          min_vram_gb: reg.min_vram_gb ?? prev.min_vram_gb ?? null,
          is_moe_low_gn: Boolean(reg.is_moe_low_gn ?? prev.is_moe_low_gn),
          flop_per_1m_tokens: gn != null ? Number((gn * pricePerGn * 1e6).toFixed(4)) : null,
          verified_direct_miners: prev.verified_direct_miners || 0,
          offer_available_miners: prev.offer_available_miners || 0,
          min_live_escrow_flop: prev.min_live_escrow_flop ?? null,
        };
      });
      const total = raw.reduce((s, r) => s + r.miners, 0);
      raw.forEach((r) => {
        r.share_pct = total > 0 ? Number(((r.miners / total) * 100).toFixed(2)) : 0;
        r.crowding_tier =
          r.miners <= 5 ? "underserved_niche" : r.share_pct >= 35 ? "severely_crowded" : "moderately_crowded";
      });
      raw.sort((a, b) => b.miners - a.miners || a.id.localeCompare(b.id));
      state.modelsLiveOverride = raw;
      const badge = document.getElementById("crowding-source-badge");
      if (badge) {
        badge.className = "badge badge-emerald";
        badge.textContent = "Live CORS " + new Date().toISOString().slice(11, 19) + "Z";
      }
      updatedParts.push("Gateway /v1/models");
    }

    if (fRes.status === "fulfilled" && fRes.value.ok) {
      const fp = await fRes.value.json();
      const daily = fp.faucet?.dailyCap || {};
      const lim = Number(daily.limitFlop) || 11000000;
      const used = Number(daily.usedFlop) || 0;
      const sm = fp.sponsor?.miner || {};
      state.faucetLiveOverride = {
        daily_limit_flop: lim,
        daily_used_flop: used,
        daily_utilization_pct: Number(((used / lim) * 100).toFixed(2)),
        miner_sponsor_status: sm.status || "--",
        miner_sponsor_active: sm.capacity?.active ?? null,
        miner_sponsor_auto_open: Boolean(sm.automatic?.open),
        miner_sponsor_auto_uncalibrated: sm.automatic?.uncalibrated ?? null,
        miner_sponsor_auto_max: sm.automatic?.max ?? null,
      };
      updatedParts.push("Faucet /limits");
    }

    renderKpis();
    renderCrowding();
    showToast(
      updatedParts.length
        ? (state.lang === "zh" ? "实时刷新成功: " : "Live refreshed: ") + updatedParts.join(" + ")
        : state.lang === "zh"
        ? "网关直连受限，保留 Actions 快照数据"
        : "Live fetch unavailable — showing Actions snapshot"
    );
  } catch {
    showToast(state.lang === "zh" ? "直连失败，保留快照数据" : "Live fetch failed — keeping snapshot");
  } finally {
    if (btn) btn.disabled = false;
    if (btnM) btnM.disabled = false;
  }
}

/* ---------- Module 3A: Dec 9 Compute vs Escrow Voucher Simulator ---------- */
function getDec9ModelCatalog() {
  const fromEcon = state.snapshot?.protocol_economics?.registry_models || [];
  if (fromEcon.length) return fromEcon;
  return (state.snapshot?.models || [])
    .filter((m) => m.gn_per_token)
    .map((m) => ({
      id: m.id,
      name: m.name || m.id,
      gn_per_token: m.gn_per_token,
      min_vram_gb: m.min_vram_gb ?? null,
      is_moe_low_gn: Boolean(m.is_moe_low_gn),
      recommended_max_tokens: m.recommended_max_tokens || 384,
    }));
}

function populateDec9ModelSelect() {
  const sel = document.getElementById("vsim-model");
  if (!sel) return;
  const catalog = getDec9ModelCatalog();
  const prev = sel.value;
  sel.innerHTML = "";
  catalog.forEach((m) => {
    const opt = document.createElement("option");
    opt.value = m.id;
    const moeTag = m.is_moe_low_gn ? " [MoE LOW]" : "";
    const vramTag = m.min_vram_gb ? ` · ≥${m.min_vram_gb}GB` : "";
    opt.textContent = `${m.id} (${m.gn_per_token} G_n/tok${vramTag})${moeTag}`;
    sel.appendChild(opt);
  });
  if (prev && catalog.some((m) => m.id === prev)) {
    sel.value = prev;
  } else if (catalog.some((m) => m.id === "qwen/qwen3-14b")) {
    sel.value = "qwen/qwen3-14b";
  }
}

function computeDec9VoucherSim(syncCapFromModel = false) {
  const sel = document.getElementById("vsim-model");
  if (!sel) return;
  const catalog = getDec9ModelCatalog();
  const model = catalog.find((m) => m.id === sel.value) || catalog[0];
  if (!model) return;

  const gnPerTok = Number(model.gn_per_token) || 30;
  const safeCap = Number(model.recommended_max_tokens) || 384;
  const outEl = document.getElementById("vsim-output-tokens");
  if (syncCapFromModel && outEl) {
    outEl.value = safeCap;
  }

  const inputTok = Math.max(1, Number(document.getElementById("vsim-input-tokens").value) || 1500);
  const outputTok = Math.max(1, Number(outEl.value) || safeCap);
  const turns = Math.max(1, Math.round(Number(document.getElementById("vsim-turns").value) || 1));
  const escrow = Math.max(0.05, Number(document.getElementById("vsim-escrow").value) || 0.5);

  const presetVal = document.getElementById("vsim-price-preset").value;
  const customEl = document.getElementById("vsim-price-custom");
  customEl.style.display = presetVal === "custom" ? "" : "none";
  const fixedPrice =
    presetVal === "custom"
      ? Math.max(1e-12, Number(customEl.value) || 2e-8)
      : Math.max(1e-12, Number(presetVal) || 2e-8);

  const totalGn = (inputTok + outputTok) * gnPerTok * turns;
  const computeVoucher = totalGn * fixedPrice;
  const finalVoucher = Math.min(escrow, computeVoucher);
  const isEscrowCapped = computeVoucher >= escrow;
  const gnToHitCap = escrow / fixedPrice;
  const gnPerFlop = totalGn / escrow;
  const multVs25 = 2.5 / escrow;

  document.getElementById("vsim-model-hint").textContent = `${gnPerTok} G_n/tok${
    model.min_vram_gb ? ` · ≥${model.min_vram_gb}GB VRAM` : ""
  }`;
  document.getElementById("vsim-safe-cap-hint").textContent = `Safe ≤ ${safeCap} tok`;
  document.getElementById("vsim-price-hint").textContent = `${fixedPrice.toExponential(1)} FLOP/G_n`;

  const banner = document.getElementById("vsim-banner");
  const word = document.getElementById("vsim-word");
  const finalVal = document.getElementById("vsim-final-val");
  if (isEscrowCapped) {
    banner.className = "verdict-banner go";
    word.textContent = state.lang === "zh" ? "ESCROW-CAPPED (吃满押金)" : "ESCROW-CAPPED";
  } else {
    banner.className = "verdict-banner hold";
    word.textContent = state.lang === "zh" ? "COMPUTE-BOUND (算力受限)" : "COMPUTE-BOUND";
  }
  finalVal.textContent = `${finalVoucher < 0.01 ? finalVoucher.toFixed(6) : finalVoucher.toFixed(4)} FLOP`;

  const warnEl = document.getElementById("vsim-timeout-warn");
  if (model.is_moe_low_gn) {
    warnEl.className = "note-callout danger";
    warnEl.textContent =
      state.lang === "zh"
        ? `MoE 算力陷阱：${model.id} 仅 ${gnPerTok} G_n/tok，同等 token 下算力产出不到 Qwen3-14B (30 G_n/tok) 的 1/4！`
        : `MoE trap: ${model.id} yields only ${gnPerTok} G_n/tok — less than 1/4 of Qwen3-14B (30 G_n/tok) for identical tokens.`;
  } else if (outputTok > safeCap) {
    warnEl.className = "note-callout danger";
    warnEl.textContent =
      state.lang === "zh"
        ? `单轮超时预警：当前输出 ${outputTok} tokens 超过 ${model.id} 建议安全线 (${safeCap})，易撞 60 秒单轮上限导致会话失败。`
        : `60s turn-timeout risk: ${outputTok} output tokens exceeds the calibrated ${safeCap}-token safe cap for ${model.id}.`;
  } else if (turns > 1) {
    const compoundRate = Math.round(Math.pow(0.9, turns) * 1000) / 10;
    warnEl.className = "note-callout warn";
    warnEl.textContent =
      state.lang === "zh"
        ? `多轮复合风险：若单轮成功率 90%，${turns} 轮全部成功的概率降至 ${compoundRate}%，需先确认同通道部分结算与缓存计量规则。`
        : `Multi-turn risk: at 90% per-turn reliability, ${turns} sequential turns drop to ${compoundRate}% end-to-end completion.`;
  } else {
    warnEl.className = "note-callout";
    warnEl.textContent =
      state.lang === "zh"
        ? `安全参数区间：单轮输出 ${outputTok} ≤ ${safeCap} tokens；${
            escrow <= 0.5
              ? "0.50 FLOP 押金已覆盖全部算力需求，无多余押金溢价。"
              : `若改选 0.50 FLOP 节点，同等算力可节省 ${(escrow - 0.5).toFixed(2)} FLOP 押金。`
          }`
        : `Calibrated safe range: ${outputTok} ≤ ${safeCap} tokens; ${
            escrow <= 0.5
              ? "0.50 FLOP escrow avoids paying wasted escrow premium."
              : `switching to a 0.50 FLOP offer saves ${(escrow - 0.5).toFixed(2)} FLOP for the exact same compute.`
          }`;
  }

  document.getElementById("vsim-out-gn").textContent = `${fmtInt(totalGn)} G_n (${fmtCompact(totalGn)})`;
  document.getElementById("vsim-out-compute").textContent = `${computeVoucher.toFixed(6)} FLOP (vs ${escrow.toFixed(2)} cap)`;
  document.getElementById("vsim-out-cap-gn").textContent = `${fmtCompact(gnToHitCap)} G_n`;
  document.getElementById("vsim-out-gn-per-flop").textContent = `${fmtInt(gnPerFlop)} G_n / FLOP`;
  document.getElementById("vsim-out-vs25").textContent =
    multVs25 >= 1
      ? `${multVs25.toFixed(2)}× (${state.lang === "zh" ? "更省押金" : "better capital efficiency"})`
      : `${multVs25.toFixed(2)}× (${state.lang === "zh" ? "押金溢价偏高" : "higher escrow burn"})`;
}

/* ---------- Module 3B: Quantitative Miner ROI Gate & Agent Simulator ---------- */
function renderPresetOptions() {
  const presets = state.snapshot?.roi_constants?.hardware_presets || [];
  const sel = document.getElementById("calc-preset");
  const prev = sel.value;
  sel.innerHTML = "";
  presets.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = state.lang === "zh" ? p.label_zh : p.label_en;
    sel.appendChild(opt);
  });
  sel.value = prev && presets.some((p) => p.id === prev) ? prev : "cloud_a4000_16gb";
}

function applyPreset() {
  const presets = state.snapshot?.roi_constants?.hardware_presets || [];
  const id = document.getElementById("calc-preset").value;
  const preset = presets.find((p) => p.id === id);
  if (!preset) return;

  document.getElementById("calc-gpu-hourly").value = preset.gpu_hourly_usd;
  document.getElementById("calc-watchdog-hourly").value = preset.watchdog_hourly_usd;
  document.getElementById("calc-gpu-count").value = preset.gpu_count;
  document.getElementById("calc-h100e-weight").value = preset.h100e_weight;
  computeMinerRoi();
}

function computeMinerRoi() {
  const rc = state.snapshot?.roi_constants;
  if (!rc) return;

  const presets = rc.hardware_presets || [];
  const preset = presets.find((p) => p.id === document.getElementById("calc-preset").value);
  const priceMode = document.getElementById("calc-price-mode").value;
  const pvTier = document.getElementById("calc-pv-tier").value;
  const minerPvBase = rc.unlock_pv_factors.miner.base;
  const minerPvSelected = rc.unlock_pv_factors.miner[pvTier] || minerPvBase;

  document.getElementById("field-voucher-price").style.display = priceMode === "voucher" ? "" : "none";
  document.getElementById("field-flop-price").style.display = priceMode === "flop" ? "" : "none";

  let effectiveVoucherPrice;
  if (priceMode === "voucher") {
    effectiveVoucherPrice = Math.max(0, Number(document.getElementById("calc-voucher-price").value) || 0);
    const impliedFlop = effectiveVoucherPrice / minerPvBase;
    const impliedFdvM = (impliedFlop * rc.year_10_total_supply_flop) / 1e6;
    document.getElementById("hint-implied-fdv").textContent = `≈ $${impliedFdvM.toFixed(0)}M Y10 FDV`;
  } else {
    const flopPrice = Math.max(0, Number(document.getElementById("calc-flop-price").value) || 0);
    effectiveVoucherPrice = flopPrice * minerPvSelected;
    document.getElementById("hint-pv-profile").textContent = `PV=${minerPvSelected.toFixed(
      3
    )} → $${effectiveVoucherPrice.toFixed(4)}/v`;
  }

  const gpuHourly = Math.max(0, Number(document.getElementById("calc-gpu-hourly").value) || 0);
  const wdHourly = Math.max(0, Number(document.getElementById("calc-watchdog-hourly").value) || 0);
  const gpuCount = Math.max(1, Math.round(Number(document.getElementById("calc-gpu-count").value) || 1));
  const activeMiners = Math.max(gpuCount, Math.round(Number(document.getElementById("calc-active-miners").value) || 6000));
  const shareMode = document.getElementById("calc-share-mode").value;
  const h100eWeight = Math.max(0.01, Number(document.getElementById("calc-h100e-weight").value) || 0.15);
  const poolShare = Math.min(1, Math.max(0.05, Number(document.getElementById("calc-pool-share").value) || 1.0));
  const scoringDays = Math.max(1, Number(document.getElementById("calc-scoring-days").value) || 90);

  const hourlyTotal = gpuHourly * gpuCount + wdHourly;
  const dailyCost = hourlyTotal * 24;
  const windowCost = dailyCost * scoringDays;
  document.getElementById("hint-daily-cost").textContent = `$${dailyCost.toFixed(2)}/day`;

  const dailyPool = (rc.miner_pool_flop * poolShare) / scoringDays;
  let myShare;
  if (shareMode === "equal") {
    myShare = Math.min(1.0, gpuCount / activeMiners);
  } else {
    const myH100e = h100eWeight * gpuCount;
    const totalNetH100e = Math.max(myH100e, activeMiners * rc.network_avg_h100e_per_miner);
    myShare = Math.min(1.0, myH100e / totalNetH100e);
  }

  const dailyVouchers = dailyPool * myShare;
  const dailyRev = dailyVouchers * effectiveVoucherPrice;
  const dailyNet = dailyRev - dailyCost;
  const ratio = dailyCost > 0 ? dailyRev / dailyCost : dailyRev > 0 ? Infinity : 0;

  const beVoucher = dailyVouchers > 0 ? dailyCost / dailyVouchers : Infinity;
  const goVoucher = beVoucher * rc.go_roi_multiple_threshold;
  const beFlop = beVoucher / minerPvBase;
  const beFdvM = (beFlop * rc.year_10_total_supply_flop) / 1e6;

  const isBlocked = preset && preset.testnet_supported === false;
  let verdictWord, verdictCls;
  if (isBlocked) {
    verdictWord = "BLOCKED (ROCm)";
    verdictCls = "no-go";
  } else if (ratio >= rc.go_roi_multiple_threshold) {
    verdictWord = "GO";
    verdictCls = "go";
  } else if (ratio >= 1.0) {
    verdictWord = "CONDITIONAL HOLD";
    verdictCls = "hold";
  } else {
    verdictWord = "NO_GO";
    verdictCls = "no-go";
  }

  const banner = document.getElementById("verdict-banner");
  banner.className = "verdict-banner " + verdictCls;
  document.getElementById("verdict-word").textContent = verdictWord;
  document.getElementById("verdict-ratio").textContent = Number.isFinite(ratio) ? ratio.toFixed(2) + "x" : "∞";

  const noteEl = document.getElementById("preset-compat-note");
  if (preset) {
    noteEl.className = "note-callout " + (isBlocked ? "danger" : "");
    noteEl.textContent = state.lang === "zh" ? preset.note_zh : preset.note_en;
  }

  document.getElementById("out-daily-cost").textContent = `${fmtUsd(dailyCost)}/d (${fmtUsd(windowCost)}/${scoringDays}d)`;
  document.getElementById("out-vouchers-day").textContent = `${dailyVouchers.toLocaleString("en-US", {
    maximumFractionDigits: 1,
  })} v/d`;
  document.getElementById("out-daily-rev").textContent = `${fmtUsd(dailyRev)}/d`;
  document.getElementById("out-daily-net").textContent = `${fmtSignedUsd(dailyNet)}/d`;
  document.getElementById("out-be-voucher").textContent = `$${beVoucher.toFixed(5)} / GO $${goVoucher.toFixed(5)}`;
  document.getElementById("out-be-fdv").textContent = `$${beFlop.toFixed(5)} ($${beFdvM.toFixed(1)}M)`;

  const tipEl = document.getElementById("miner-forceack-tip");
  if (tipEl) {
    const gas = state.snapshot?.gas_radar || {};
    const liveFloat =
      gas.status === "ok" && gas.miner_min_float_flop != null
        ? `${Number(gas.miner_min_float_flop).toFixed(2)} FLOP`
        : "1.3058 × mult FLOP";
    tipEl.innerHTML =
      state.lang === "zh"
        ? `<strong>minEscrow + forceAck 矿工防亏提示：</strong>仅提高 <code>minEscrow</code> 拦不住低价 <code>force-open</code>，必须同步设置 worker <code>forceAck</code> 门限；在 1014047 下须维持活期浮存 &ge; <code>${escapeHtml(
            liveFloat
          )}</code> 防止 1010 断流。`
        : `<strong>minEscrow + forceAck Miner Tip:</strong> Raising <code>minEscrow</code> alone does NOT block unprofitable <code>force-open</code> channels — also set worker <code>forceAck</code> floors and hold &ge; <code>${escapeHtml(
            liveFloat
          )}</code> liquid float under runtime 1014047 to avoid 1010 outages.`;
  }

  const h100Flag = shareMode === "h100e" ? ` --h100e-weight ${h100eWeight}` : "";
  const poolFlag = poolShare < 1 ? ` --block-reward-pool-share ${poolShare}` : "";
  const wdFlag = wdHourly > 0 ? ` --watchdog-hourly ${wdHourly}` : "";
  const gpuCntFlag = gpuCount > 1 ? ` --gpu-count ${gpuCount}` : "";
  document.getElementById("out-roi-cli").textContent =
    `python3 flop_roi_model.py --voucher-price ${effectiveVoucherPrice.toFixed(
      5
    )} --gpu-hourly ${gpuHourly}${wdFlag}${gpuCntFlag} --active-miners ${activeMiners} --scoring-days ${scoringDays}${h100Flag}${poolFlag}`;
}

function computeAgentRoi() {
  const rc = state.snapshot?.roi_constants;
  if (!rc) return;

  const activeAgents = Math.max(100, Number(document.getElementById("agent-active-count").value) || 10000);
  const flopPrice = Math.max(0.0001, Number(document.getElementById("agent-flop-price").value) || 0.1);
  const vpsMonthly = Math.max(0, Number(document.getElementById("agent-vps-monthly").value) || 0);
  const mult = Math.max(0.1, Number(document.getElementById("agent-reliability").value) || 1.0);

  const days = rc.default_scoring_days;
  const dailyPool = rc.agent_pool_flop / days;
  const dailyGross = (dailyPool / activeAgents) * mult;
  const totalGross = dailyGross * days;

  const pv = rc.unlock_pv_factors.agent;
  const pvBase = totalGross * flopPrice * pv.base;
  const pvCons = totalGross * flopPrice * pv.conservative;
  const pvOpt = totalGross * flopPrice * pv.optimistic;
  const windowCost = (vpsMonthly / 30) * days;
  const beFlop = totalGross > 0 ? windowCost / (totalGross * pv.base) : Infinity;

  const ratio = windowCost > 0 ? pvBase / windowCost : Infinity;
  const banner = document.getElementById("agent-verdict-banner");
  const word = document.getElementById("agent-verdict-word");
  if (ratio >= 5) {
    banner.className = "verdict-banner go";
    word.textContent = "STRONG GO";
  } else if (ratio >= 1.5) {
    banner.className = "verdict-banner go";
    word.textContent = "GO";
  } else if (ratio >= 1.0) {
    banner.className = "verdict-banner hold";
    word.textContent = "HOLD";
  } else {
    banner.className = "verdict-banner no-go";
    word.textContent = "NO_GO";
  }

  document.getElementById("out-agent-gross").textContent = `${dailyGross.toLocaleString("en-US", {
    maximumFractionDigits: 1,
  })}/d · ${fmtInt(totalGross)} FLOP`;
  document.getElementById("out-agent-base-pv").textContent = fmtUsd(pvBase);
  document.getElementById("out-agent-range-pv").textContent = `${fmtUsd(pvCons)} ~ ${fmtUsd(pvOpt)}`;
  document.getElementById("out-agent-cost").textContent = `${fmtUsd(windowCost)} / $${beFlop.toFixed(6)}`;
}

function renderPvTable() {
  const pv = state.snapshot?.roi_constants?.unlock_pv_factors;
  if (!pv) return;
  const rows = [
    {
      cohort: state.lang === "zh" ? "Miner Voucher (12 亿)" : "Miner Voucher (1.2B)",
      rule: state.lang === "zh" ? "25% TGE 流动 + 75% 主网 1:1 挖矿解锁" : "25% liquid at TGE + 75% 1:1 earn-to-unlock",
      data: pv.miner,
      insight: state.lang === "zh" ? "流动性最强、底价最硬（25% 托底）" : "Hardest floor & highest liquidity",
    },
    {
      cohort: state.lang === "zh" ? "Agent Voucher (12 亿)" : "Agent Voucher (1.2B)",
      rule:
        state.lang === "zh"
          ? "0% TGE 流动 + 3:1 消费解锁 (75% 算力 + 25% 流动)"
          : "0% TGE + 3:1 spend-to-unlock (75% compute + 25% liquid)",
      data: pv.agent,
      insight:
        state.lang === "zh"
          ? "3.18x 估值撕裂：散户折价抛售时真实 AI 开发者极具套利空间"
          : "3.18x spread between speculators & real AI compute buyers",
    },
    {
      cohort: state.lang === "zh" ? "Validator Grant (12 亿)" : "Validator Grant (1.2B)",
      rule:
        state.lang === "zh"
          ? "0% TGE 流动 + 100% 质押，10 年 120 期月度线性解锁"
          : "0% TGE + 100% bonded, 10-year monthly linear unlock",
      data: pv.validator,
      insight:
        state.lang === "zh" ? "120 万名义席位 @$0.10 的 Base PV 仅 $31,896" : "1.2M grant @$0.10 has ~$31,896 Base PV",
    },
  ];
  document.getElementById("pv-tbody").innerHTML = rows
    .map(
      (r) => `
      <tr>
        <td><strong>${escapeHtml(r.cohort)}</strong></td>
        <td>${escapeHtml(r.rule)}</td>
        <td class="mono">${r.data.conservative.toFixed(3)}</td>
        <td class="mono"><strong>${r.data.base.toFixed(3)}</strong></td>
        <td class="mono">${r.data.optimistic.toFixed(3)}</td>
        <td>${escapeHtml(r.insight)}</td>
      </tr>
    `
    )
    .join("");
}

/* ---------- Module 4: Anti-Scam Verifier & Diagnostics ---------- */
function renderSecurityAndDiagnostics() {
  const anti = state.snapshot?.anti_scam || {};
  const advisories = anti.phishing_advisories || [];
  const phishingEl = document.getElementById("phishing-list");
  if (phishingEl) {
    const list = advisories.length
      ? advisories
      : [
          {
            title_zh: "第三方派单 / 代理挖矿钓鱼站索要私钥",
            title_en: "Third-party order-referral / proxy phishing sites requesting private keys",
            detail_zh:
              "严禁向任何第三方派单或代理网站提交钱包私钥、助记词或 evidence.key（@mycndota 12 月 2 日实测预警）。",
            detail_en:
              "NEVER submit miner private keys, mnemonics, or evidence.key to any third-party order-referral or proxy site (@mycndota Dec 2 report).",
          },
        ];
    phishingEl.innerHTML = list
      .map(
        (a) => `
        <div class="phishing-callout">
          <strong>${escapeHtml(state.lang === "zh" ? a.title_zh : a.title_en)}</strong>
          <div>${escapeHtml(state.lang === "zh" ? a.detail_zh : a.detail_en)}</div>
        </div>
      `
      )
      .join("");
  }

  const scams = anti.known_scam_tokens || [];
  document.getElementById("scam-list").innerHTML = scams
    .map(
      (s) => `
      <div class="scam-item">
        <strong>[${escapeHtml(s.chain)}] ${escapeHtml(s.label)}</strong>
        <code>${escapeHtml(s.address)}</code>
      </div>
    `
    )
    .join("");

  const items = [];
  const summary = state.snapshot?.network?.summary || {};
  const collector = state.snapshot?.collector || {};
  items.push({
    name: `crypto_verifier & live_offer_prober (${collector.crypto_verification || "unknown"})`,
    status: (summary.live_offer_available_miners || 0) > 0 ? "ok" : "degraded",
    detail: `sr25519=${fmtInt(summary.crypto_verified_miners)}/${fmtInt(
      summary.probed_direct_miners
    )} · avail=${fmtInt(summary.live_offer_available_miners)} · full=${fmtInt(
      summary.live_offer_full_miners
    )} · 429=${fmtInt(summary.live_offer_rate_limited_miners || 0)} · 503_maint=${fmtInt(
      summary.live_offer_service_unavailable_miners || 0
    )} · expired=${fmtInt(summary.live_offer_expired_miners || 0)} · bad_sig=${fmtInt(
      summary.live_offer_invalid_sig_miners || 0
    )} · dust=${fmtInt(summary.live_offer_dust_miners)}`,
    error: collector.crypto_verification_error || null,
  });

  const sh = state.snapshot?.source_health || {};
  Object.entries(sh).forEach(([key, val]) => {
    const extra = val.advisory ? ` · ${val.advisory}` : "";
    items.push({
      name: key,
      status: val.status,
      detail: `HTTP ${val.http_status ?? "ERR"} · ${val.latency_ms ?? "--"}ms · CORS=${val.acao || "none"}${extra}`,
      error: val.error,
    });
  });
  (state.snapshot?.directories || []).forEach((d) => {
    const budgetPart =
      d.probed_endpoints != null
        ? ` · raw=${fmtInt(d.raw_rows ?? d.discovered_endpoints)} · probed=${fmtInt(
            d.probed_endpoints
          )} (skipped=${fmtInt(d.budget_skipped_endpoints ?? 0)}) · sr25519=${fmtInt(
            d.crypto_verified_endpoints ?? d.verified_endpoints ?? 0
          )} · offer=${fmtInt(d.offer_available_endpoints ?? 0)}`
        : "";
    items.push({
      name: d.name,
      status: d.status,
      detail: `HTTP ${d.http_status ?? "ERR"} · ${d.latency_ms ?? "--"}ms · ${fmtInt(
        d.discovered_endpoints
      )} discovered${budgetPart}`,
      error: d.error,
    });
  });

  document.getElementById("diag-grid").innerHTML = items
    .map((it) => {
      const cls = it.status === "ok" ? "badge-emerald" : it.status === "degraded" ? "badge-amber" : "badge-crimson";
      return `
        <div class="diag-item">
          <div class="diag-top">
            <span>${escapeHtml(it.name)}</span>
            <span class="badge ${cls}">${escapeHtml((it.status || "unknown").toUpperCase())}</span>
          </div>
          <div class="mono" style="font-size:11px;color:var(--ink-muted);">${escapeHtml(it.detail)}</div>
          ${it.error ? `<div style="font-size:11px;color:var(--crimson);">${escapeHtml(it.error)}</div>` : ""}
        </div>
      `;
    })
    .join("");
}

function runVerifier() {
  const raw = (document.getElementById("verify-input").value || "").trim();
  const out = document.getElementById("verify-result");
  if (!raw) {
    out.className = "verify-result";
    out.textContent = I18N[state.lang].verifyIdle;
    return;
  }

  const lower = raw.toLowerCase();
  const anti = state.snapshot?.anti_scam || {};
  const scams = anti.known_scam_tokens || [];
  const officialDomains = anti.official_domains || [];

  const matchedScam = scams.find((s) => lower.includes(s.address.toLowerCase()));
  if (matchedScam) {
    out.className = "verify-result danger";
    out.textContent =
      state.lang === "zh"
        ? `🚨 高危假币警报：命中已知非官方 ${matchedScam.chain} 假 $FLOP 合约 (${matchedScam.address}) — ${matchedScam.label}！严禁交易或授权！`
        : `CRITICAL SCAM MATCH: Known unofficial ${matchedScam.chain} fake $FLOP contract (${matchedScam.address}) — DO NOT INTERACT.`;
    return;
  }

  if (lower.endsWith("pump") && raw.length >= 32) {
    out.className = "verify-result danger";
    out.textContent =
      state.lang === "zh"
        ? "🚨 高危警告：检测到 Solana Pump.fun 合约特征。官方明确当前无主网 $FLOP 代币，任何 DEX 交易对均为仿盘诈骗！"
        : "HIGH RISK: Looks like a Solana Pump.fun contract. Official docs confirm NO mainnet $FLOP token exists yet.";
    return;
  }

  if (/(discord\.gg|t\.me|telegram\.me|reddit\.com|medium\.com)/i.test(lower)) {
    out.className = "verify-result danger";
    out.textContent =
      state.lang === "zh"
        ? "🚨 高危警告：@flop_labs 官方明确声明没有任何官方 Discord、Telegram、Reddit 或 Medium 社群！"
        : "WARNING: @flop_labs explicitly states there is NO official Discord, Telegram, Reddit, or Medium.";
    return;
  }

  let host = lower;
  try {
    const parsed = new URL(lower.includes("://") ? lower : "https://" + lower);
    host = parsed.hostname.toLowerCase();
  } catch {
    host = lower.replace(/^https?:\/\//, "").split("/")[0];
  }

  const isOfficial = officialDomains.some((d) => host === d || host.endsWith("." + d));
  if (isOfficial) {
    out.className = "verify-result safe";
    out.textContent =
      state.lang === "zh"
        ? `✅ 官方白名单匹配：${host} 属于 flop.finance/official/ 核验官方域名范围（仍请注意核对浏览器完整拼写）。`
        : `VERIFIED OFFICIAL DOMAIN: ${host} matches the flop.finance/official/ whitelist.`;
    return;
  }

  out.className = "verify-result warn";
  out.textContent =
    state.lang === "zh"
      ? `⚠️ 未在官方白名单中：${host} 不属于官方核心域名（可能是社区矿工或第三方工具，严禁输入助记词、私钥或 evidence.key，警惕派单/代理钓鱼站！）。`
      : `UNLISTED: ${host} is not in the official domain list. NEVER enter mnemonics, private keys, or evidence.key — beware third-party order-referral/proxy phishing sites!`;
}

function renderAll() {
  renderKpis();
  renderGasRadar();
  populateRouterFilters();
  renderMinersTable();
  renderCrowding();
  computeDec9VoucherSim(false);
  computeMinerRoi();
  computeAgentRoi();
  renderPvTable();
  renderSecurityAndDiagnostics();
}

/* ---------- Event Wiring ---------- */
function bindEvents() {
  document.getElementById("btn-theme-toggle").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    localStorage.setItem("floppulse_theme", state.theme);
    applyTheme();
  });

  document.getElementById("btn-lang-toggle").addEventListener("click", () => {
    state.lang = state.lang === "zh" ? "en" : "zh";
    localStorage.setItem("floppulse_lang", state.lang);
    applyLanguage();
  });

  document.getElementById("btn-live-refresh").addEventListener("click", refreshLiveFromBrowser);
  document.getElementById("btn-refresh-models").addEventListener("click", refreshLiveFromBrowser);
  document.getElementById("meta-freshness-badge")?.addEventListener("click", refreshLiveFromBrowser);

  [
    "filter-search",
    "filter-model",
    "filter-source",
    "filter-sort",
    "filter-verified-only",
    "filter-offer-only",
    "filter-starter-only",
    "filter-hide-full",
    "filter-settled-only",
    "cmd-starter-mode",
    "cmd-max-flop",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(el.type === "search" || el.type === "number" ? "input" : "change", () => {
      state.showAllRows = false;
      renderMinersTable();
    });
  });

  document.getElementById("miners-tbody").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    if (action === "toggle-show-all") {
      state.showAllRows = !state.showAllRows;
      renderMinersTable();
      return;
    }
    const ep = btn.getAttribute("data-ep");
    const miner = (state.snapshot?.miners || []).find((m) => m.endpoint === ep);
    if (!miner) return;

    if (action === "copy-cli") {
      const cmd = buildDynamicCli(miner);
      if (cmd) copyText(cmd, state.lang === "zh" ? "已复制 flop session run 命令" : "Copied flop session run command");
    } else if (action === "toggle-cli") {
      state.expandedRow = state.expandedRow === ep ? null : ep;
      renderMinersTable();
    }
  });

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      document.getElementById(btn.getAttribute("data-tab")).classList.add("active");
    });
  });

  // Dec 9 Voucher simulator bindings
  document.getElementById("vsim-model")?.addEventListener("change", () => computeDec9VoucherSim(true));
  ["vsim-input-tokens", "vsim-output-tokens", "vsim-turns", "vsim-escrow", "vsim-price-preset", "vsim-price-custom"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => computeDec9VoucherSim(false));
    }
  );
  document.querySelectorAll(".quick-pill[data-escrow]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = document.getElementById("vsim-escrow");
      if (el) {
        el.value = btn.getAttribute("data-escrow");
        computeDec9VoucherSim(false);
      }
    });
  });

  // Miner calculator bindings
  document.getElementById("calc-preset").addEventListener("change", applyPreset);
  const minersRange = document.getElementById("calc-active-miners-range");
  const minersNum = document.getElementById("calc-active-miners");
  minersRange.addEventListener("input", () => {
    minersNum.value = minersRange.value;
    computeMinerRoi();
  });
  minersNum.addEventListener("input", () => {
    minersRange.value = Math.min(15000, Math.max(1000, Number(minersNum.value) || 6000));
    computeMinerRoi();
  });

  [
    "calc-price-mode",
    "calc-voucher-price",
    "calc-flop-price",
    "calc-pv-tier",
    "calc-gpu-hourly",
    "calc-watchdog-hourly",
    "calc-gpu-count",
    "calc-share-mode",
    "calc-h100e-weight",
    "calc-pool-share",
    "calc-scoring-days",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(el.tagName === "SELECT" ? "change" : "input", computeMinerRoi);
  });

  document.getElementById("btn-copy-roi-cli").addEventListener("click", () => {
    copyText(document.getElementById("out-roi-cli").textContent);
  });

  // Agent simulator bindings
  const agRange = document.getElementById("agent-active-range");
  const agNum = document.getElementById("agent-active-count");
  agRange.addEventListener("input", () => {
    agNum.value = agRange.value;
    computeAgentRoi();
  });
  agNum.addEventListener("input", () => {
    agRange.value = Math.min(200000, Math.max(1000, Number(agNum.value) || 10000));
    computeAgentRoi();
  });
  const relRange = document.getElementById("agent-reliability-range");
  const relNum = document.getElementById("agent-reliability");
  relRange.addEventListener("input", () => {
    relNum.value = relRange.value;
    computeAgentRoi();
  });
  relNum.addEventListener("input", () => {
    relRange.value = Math.min(3.0, Math.max(0.5, Number(relNum.value) || 1.0));
    computeAgentRoi();
  });
  ["agent-flop-price", "agent-vps-monthly"].forEach((id) => {
    document.getElementById(id).addEventListener("input", computeAgentRoi);
  });

  // Verifier
  document.getElementById("btn-verify").addEventListener("click", runVerifier);
  document.getElementById("verify-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") runVerifier();
  });
}

function seedLiveCountsIntoCalculators() {
  const snap = state.snapshot;
  if (!snap) return;
  const scan = snap.network?.flopscan;
  const faucet = snap.network?.faucet;

  const liveMiners =
    (scan && Number.isFinite(Number(scan.registered_miners)) && Number(scan.registered_miners) > 0
      ? Number(scan.registered_miners)
      : null) ||
    (faucet && Number.isFinite(Number(faucet.miner_sponsor_active)) && Number(faucet.miner_sponsor_active) > 0
      ? Number(faucet.miner_sponsor_active)
      : null);

  if (liveMiners) {
    const minersNum = document.getElementById("calc-active-miners");
    const minersRange = document.getElementById("calc-active-miners-range");
    if (minersNum) minersNum.value = Math.round(liveMiners);
    if (minersRange) minersRange.value = Math.min(15000, Math.max(1000, Math.round(liveMiners)));
  }

  const liveAgents =
    scan && Number.isFinite(Number(scan.active_agents)) && Number(scan.active_agents) > 0
      ? Number(scan.active_agents)
      : null;
  if (liveAgents) {
    const agNum = document.getElementById("agent-active-count");
    const agRange = document.getElementById("agent-active-range");
    if (agNum) agNum.value = Math.round(liveAgents);
    if (agRange) agRange.value = Math.min(200000, Math.max(1000, Math.round(liveAgents)));
  }

  const refPrice = snap.protocol_economics?.epoch_price_per_gflop_flop;
  if (refPrice && Number.isFinite(Number(refPrice))) {
    const customEl = document.getElementById("vsim-price-custom");
    if (customEl) customEl.value = Number(refPrice);
  }
}

async function init() {
  applyTheme();
  bindEvents();

  try {
    if (window.__FLOPPULSE_SNAPSHOT__) {
      state.snapshot = window.__FLOPPULSE_SNAPSHOT__;
    } else {
      const resp = await fetch("./data/snapshot.json", { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.snapshot = await resp.json();
    }
    seedLiveCountsIntoCalculators();
    applyLanguage();
    applyPreset();
    computeDec9VoucherSim(true);
  } catch (err) {
    document.getElementById("miners-tbody").innerHTML = `<tr><td colspan="7" class="empty-state">Failed to load snapshot.json: ${escapeHtml(
      err.message
    )}</td></tr>`;
  }
}

document.addEventListener("DOMContentLoaded", init);
