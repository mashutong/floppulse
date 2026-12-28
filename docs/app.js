/* FlopPulse v0.4.1 Frontend Engine — Tiered R2 Feeds, POSIX-Safe CLI, Scenario-Gated ROI & Deep Links */
"use strict";

const GATEWAY_MODELS_URL = "https://gateway.testnet.flop.network/v1/models";
const FAUCET_LIMITS_URL = "https://faucet.flop.network/limits";
const DUST_ESCROW_FLOOR_FLOP = 0.05;
const DEFAULT_OFFER_STALE_SECONDS = 480;
const DEFAULT_POLL_SECONDS = 60;
const DEFAULT_CLI_MAX_DURATION_SECONDS = 1200;
const APPROX_BLOCK_SECONDS = 2;

const ALLOWED_LANGS = new Set(["zh", "en"]);
const ALLOWED_THEMES = new Set(["light", "dark"]);
const ALLOWED_TABS = new Set(["tab-dec9", "tab-miner", "tab-agent", "tab-pv"]);
const ALLOWED_SORTS = new Set(["score", "gn_per_flop", "escrow_asc", "latency_asc", "settled_desc"]);

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const SS58_RE = /^[1-9A-HJ-NP-Za-km-z]{45,50}$/;
const SAFE_MODEL_RE = /^[A-Za-z0-9._:/@-]{1,160}$/;
const SAFE_BARE_SHELL_RE = /^[A-Za-z0-9._:/@-]+$/;
const IMMUTABLE_SNAPSHOT_RE = /^snapshots\/[0-9]{8}T[0-9]{6}Z-[0-9a-f]{8}\//;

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
  "thinkingmachines/inkling-2-mini": 10,
  "qwen/qwen3-4b": 9,
  "dealignai/qwen4-35b-a3b-uncensored-nvfp4": 7,
  "qwen/qwen4-35b-a3b-fp8": 7,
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
    brandSub: "FLOP Testnet v0.4.1 实时 Offer 路由与签名报价镜像",
    navGas: "Gas 冲击雷达",
    navRouter: "实时 Offer 路由",
    navCrowding: "模型权重雷达",
    navRoi: "12/9 模拟 & ROI",
    navUpstream: "官方动态",
    navSecurity: "防骗与数据源",
    btnLiveRefresh: "同步 R2 快照",
    heroTitle: "FLOP Testnet 实时 Offer 报价路由与 12/9 算力效率指挥台",
    heroLead:
      "v0.4.1 对齐 Runtime 1014058、@flop-labs/sdk 0.19.0 与 CLI 0.14.0，采用 R2 分层按需加载（catalog + routes 首屏瘦身 80%+），内置无信任只读 Offer Indexer 镜像使 --via offer 开箱即用，强制执行 POSIX 参数转义、同块终局 RPC 锚定与 sr25519 跨工件身份核验。",
    snapshotTimeLabel: "快照时间 (UTC):",
    genesisLabel: "创世哈希:",
    kpiBlock: "终局区块 / Runtime",
    kpiVerified: "可路由 Offer / 验签",
    kpiSupplyDemand: "注册矿工 · 账户统计",
    kpiFaucet: "24h 水龙头消耗率",
    kpiSponsor: "矿工自动赞助队列",
    kpiWindow: "Voucher 计分窗口",
    gasMultLabel: "链上 nextFeeMultiplier",
    gasFloatLabel: "矿工活期浮存红线",
    gasFloatSub: "预检 withdraw_fee 防 1010 断流（实扣后按链上上限退回）",
    gasWindowLabel: "Agent 交易窗口 / 预估 Gas",
    brokerLabel: "免费公共 Broker 健康",
    brokerZeroVoucherNote:
      "免费/充值 Broker 调用均得 0 Agent Voucher（仅限水龙头资金消费计分）；keygen 见 #2976",
    routerHeading: "1. 聚合矿工验签 & 实时 /session/offer 报价路由",
    routerDesc:
      "聚合 #1884 全部社区目录，强制执行 sr25519 验签 + info-proof/offer 跨工件身份一致校验 + 终局块过期检查；通过无信任只读 --indexer 镜像签发可直接运行的 --via offer 命令。",
    btnShareFilter: "复制筛选链接",
    btnApiDrawer: "JSON API & Indexer",
    apiDrawerTitle: "开发者只读 JSON Feeds & 无信任签名 Offer Indexer (CORS *)",
    searchPlaceholder: "搜索域名 / 矿工 SS58 / 运营商…",
    optAllModels: "全部模型 (All Models)",
    optAllSources: "全部目录来源",
    sortScore: "排序: 健康分最高",
    sortGnPerFlop: "排序: G_n/FLOP 性价比",
    sortEscrowAsc: "排序: 实时押金最低",
    sortLatencyAsc: "排序: 探活延迟最低",
    sortSettledDesc: "排序: 24h 成交最多",
    chipVerified: "仅看验签就绪",
    chipOffer: "可路由 Live Offer",
    chipStarter: "低押金 (0.05–1.0 FLOP)",
    chipHideFull: "隐藏 503 满载",
    chipSettled: "有 24h 链上成交",
    cmdBuilderTitle: "CLI 生成器 (仅对 route_eligible 节点签发 --via offer):",
    cmdNewWallet: "新钱包破冰 (--new-wallet)",
    cmdQuoteOnly: "免签名费用预检 (--quote · CLI ≥0.12.3)",
    cmdMaxFlop: "自定义 --max-flop (留空按实时报价):",
    d0403Hint: "安全门控：POSIX 转义 + 签名 Offer 镜像 + 终局块过期与 Gas 50× 校验；超 8 分钟自动降级",
    tableCaption: "FLOP Testnet 矿工验签健康与实时 Offer 路由表",
    loadingTelemetry: "正在加载实时遥测数据…",
    thScore: "健康分",
    thEndpoint: "矿工端点 & 来源",
    thModel: "验签模型 & 安全上限",
    thProof: "info-proof 探活",
    thEscrow: "实时 Offer & G_n/FLOP",
    thOnchain: "24h 完成率 / 成交",
    thAction: "直连命令",
    routerFootnote:
      "安全边界：v0.4.1 仅对同时满足「同块终局 RPC 可信 + sr25519 验签通过 + info-proof/offer 身份完全一致 + 报价未过期且非粉尘」的节点生成 --via offer --indexer 命令（客户端 CLI 会在本地重验矿工 sr25519 签名并核查链上 usedOfferNonces）；registry_verified=false（未做链上 MinerRegistry 校验），绝不签发 --via auto。严禁路由至自控矿工（miner != agent）。",
    crowdingHeading: "2. 全网模型拥挤度、显存门槛与 12/9 算力权重雷达",
    crowdingDesc:
      "融合 gateway.testnet.flop.network/v1/models（支持浏览器直连 CORS *）与 FLOPScan 链上注册表 /api/models（权威 gflopsPerToken、minVramGb 与最低实时 Offer 价）。",
    btnRefreshModels: "直连网关刷新",
    crowdingFootnote:
      "12/9 新规策略提示：Voucher 改为按 G_n 计分后，qwen3-30b-a3b / qwen3-coder-30b-a3b 等 MoE 模型虽挂 30B 之名但仅 7 G_n/tok（不到 8B 的一半），切勿误当高产模型！Agent 优先选择供给充足的低押金 qwen/qwen3-14b (30 G_n/tok, 0.5–1.0 FLOP)，有空位时择优 qwen/qwen3-32b-fp8 (66 G_n/tok)。",
    roiHeading: "3. 12/9 新规算力/押金模拟器 & 情景估值 ROI 门控",
    roiDesc:
      "内置 Runtime 1014058 链上实装双角色系数（Agent 2.0e-8 / Miner 推理费 1.7e-8 + 区块奖励周期池）与历史假设情景测算；无实时代币价格时严格要求手动输入情景单价后才输出收益倍比与回本结论。",
    roiSyncBadge: "情景门控 + flop_roi_model 对齐",
    tabDec9: "12/9 新规 Voucher 模拟器",
    tabMiner: "矿工云卡情景 ROI (@mycndota)",
    tabAgent: "零卡 Agent 12 亿池情景博弈",
    tabPv: "三大队列解锁折现 PV 对照",
    vsimLblModel: "推理模型（自动同步链上注册表权威 G_n/token 与安全输出上限）",
    vsimLblInput: "单轮输入 Tokens (Prompt)",
    vsimLblOutput: "单轮输出 Tokens (Completion)",
    vsimLblTurns: "同通道轮数 (Turns)",
    vsimTurnsHint: "默认单轮稳健",
    vsimLblEscrow: "通道押金 Escrow (FLOP)",
    vsimEscrowHint: "D-0403 零找零",
    vsimLblRole: "计分角色 / 口径来源",
    vsimRoleAgent: "Agent 链上实装系数 (实时快照)",
    vsimRoleMiner: "Miner 链上实装 85% 系数 (实时快照)",
    vsimRoleScenario: "历史 / 压力测试假设情景",
    vsimLblPrice: "算力单价系数 (Voucher / G_n)",
    vsimOpt2e8: "2.0e-8 (Agent 链上基准)",
    vsimOpt17e8: "1.7e-8 (Miner 85% 链上基准)",
    vsimOpt1e8: "1.0e-8 (0.5× 保守压力情景)",
    vsimOpt5e8: "5.0e-8 (2.5× 历史假设情景)",
    vsimOpt1e7: "1.0e-7 (5× 乐观假设情景)",
    vsimOptCustom: "自定义假设 (Custom)",
    vsimVerdictTitle: "Vouchers = min(escrow, G_n × price)",
    vsimFinalLabel: "单次预计 Voucher",
    vsimMTotalGn: "本次会话总算力 (G_n processed)",
    vsimMComputeSide: "算力侧券额 (G_n × coeff)",
    vsimMEscrowCap: "触及当前押金上限所需算力",
    vsimMEfficiency: "每 1 FLOP 押金买到的算力",
    vsimMVs25: "对比 2.50 FLOP 高押金节点效率",
    vsimFootnote:
      "口径说明：Runtime 1014058 链上实装 Agent = G_n × 2.0e-8（须使用水龙头领水资金消费）、MinerInferenceFee = G_n × 1.7e-8（另自区块 #1,729,879 起每 86,400 块按协商成交 G_n 瓜分 75% 区块奖励）；0.50 FLOP 对应 25M G_n 上限。重算细节见 #3326 / #3331 / #3362。",
    minerDec9RiskBanner:
      "矿工激励实装提示：自区块 #1,729,879 (12/21) 起 MinerBlockReward 已正式激活——每 86,400 块 (~33h) 矿工按协商结算 G_n 占比瓜分周期 75% 区块奖励，叠加实时 MinerInferenceFee = G_n × 1.7e-8（超时、强平与自刷得 0 券，且面临 2 小时 TOPLOC 100% 罚没红线）。下方 H100e 均分模型仅作用户假设情景回本线参考，无实时代币市价！",
    badgeHistoricalModel: "历史 H100e 均分模型",
    badgeScenarioOnly: "假设情景",
    phScenarioPrice: "输入假设单价…",
    lblPreset: "硬件预设（含 @mycndota A4000/A6000 实测；严格区分 NVIDIA vs AMD）",
    lblPriceMode: "假设估值输入方式",
    optVoucherMode: "假设二级 Voucher 价 ($/voucher)",
    optFlopMode: "假设主网 $FLOP 价 × 解锁 PV",
    lblVoucherPrice: "假设 Voucher 单价 ($/v)",
    lblFlopPrice: "假设 $FLOP 单价 ($/FLOP)",
    optPvCons: "保守 (0.512)",
    optPvBase: "基准 (0.697)",
    optPvOpt: "乐观 (0.868)",
    lblGpuHourly: "单卡小时成本 ($/hr)",
    lblWatchdogHourly: "CPU 值守机成本 ($/hr)",
    lblGpuCount: "GPU 张数",
    lblShareMode: "分配模型 & H100e 权重",
    optShareH100e: "H100e 加权",
    optShareEqual: "按台均分",
    lblActiveMiners: "全网活跃矿工规模",
    lblPoolShare: "矿工池占比假设",
    optPool50: "50% (悲观压力测试)",
    optPool75: "75% (折中情景)",
    optPool100: "100% (全矿工池基准)",
    lblScoringDays: "计分窗口天数",
    optDays90: "90 天 (完整窗口基准)",
    optDays84: "84 天 (剩余窗口对照)",
    verdictTitle: "情景 ROI 门控判定 (无实时市价)",
    verdictCoverage: "情景收益 / 租金倍比",
    mDailyCost: "日均运营成本 / 窗口总支出",
    mExpectedVouchers: "模型假设日产 Voucher",
    mDailyRevenue: "情景日有效现金值",
    mDailyNet: "情景日净盈亏 (Net EV/day)",
    mBreakevenVoucher: "所需回本 Voucher 单价 / 1.5x 安全线",
    mBreakevenFdv: "隐含回本 $FLOP 价 / Y10 名义规模",
    cliMirrorLabel: "对应本地 flop_roi_model.py 复现命令",
    btnCopy: "复制",
    lblAgentCount: "有效满额竞争 Agent 总数（含当前 Agent）",
    lblAgentFlopPrice: "假设主网 $FLOP 价 ($)",
    lblAgentVps: "VPS 月成本 ($/mo，本地填 0)",
    lblAgentReliability: "相对单台均值有效 G_n 权重系数（归一化池内占比）",
    agentSpreadLabel: "乐观 / 保守 PV 价差",
    aDailyGross: "归一化日均份额 / 窗口累计",
    aBasePv: "情景基准现值 (Base PV)",
    aRangePv: "情景保守 ~ 乐观现值区间",
    aVpsCost: "窗口固定成本 / 所需回本 $FLOP 价",
    agentDilutionNote:
      "归一化说明：池内份额按 ownWeight / ((activeAgents - 1) + ownWeight) 严格守恒（绝不超过 100% 池总量）。当前水龙头正常开放（55M FLOP/天上限），仅水龙头资金消费可获 Agent Voucher（自充 FLOP 的 Broker 得 0 券）；链上费率常驻 100× (>50× SDK 预检上限，见 #4588)，建议零固定成本策略。",
    pvTableCaption: "三大空投队列解锁机制与折现系数对照表",
    pvCohort: "空投队列",
    pvRule: "解锁机制",
    pvCons: "保守 (r=60%)",
    pvBase: "基准 (r=35%)",
    pvOpt: "乐观 (r=18%)",
    pvInsight: "二级 Voucher 错价套利启示",
    upstreamHeading: "4. 官方版本兼容性 & 关键议题变更雷达",
    upstreamDesc:
      "只读追踪 flop-labs/network 正式 Release、npm 最新包、链上 Runtime spec_version 与人工白名单议题状态；外部信息绝不自动改写本地策略或路由安全规则。",
    trackedIssuesTitle: "白名单追踪的官方核心议题（仅读取状态与更新时间，标题由本地 policy.json 人工审定）",
    secHeading: "5. 官方域名/假币即时核验 & 采集器健康诊断",
    secDesc:
      "对照 flop.finance/official/ 核验任何链接或代币地址；透明展示全部上游端点、FLOPScan 模型表、R2 数据面状态与实时 /session/offer 探活覆盖诊断。",
    verifyTitle: "粘贴任意域名、URL 或代币合约即时验真",
    verifyPlaceholder: "例如: flop.finance 或 HwCG1Jr6RbAVsKX1qTaH6JtFYGeE6zaLd13W44YGpump",
    btnVerify: "核验",
    verifyIdle: "输入域名或合约地址即可对照官方白名单与已知 Solana 假币库进行校验。",
    miningRedline:
      "矿工 100% 罚没红线：严禁在 Google Colab 或抢占式 Spot 实例上挖矿。官方矿工栈现支持 Linux + NVIDIA CUDA（14B 需 ≥28GB、32B-FP8 需 ≥32GB）、Intel Gaudi 2 (Qwen3-8B) 及 Apple Silicon Mac (macOS 27+ MLX 人工审核赞助)；必须持久化 evidence.key / enclave.seed、具备公网 HTTPS (TCP 443) 并保持 2 小时审计响应。",
    phishingTitle: "高危矿工钓鱼警报（第三方派单 / 代理索要私钥）",
    knownScamsTitle: "已知高危非官方 Solana 假 $FLOP 合约",
    diagTitle: "上游数据源与社区目录实时采集状态",
    btnLoadFullDir: "按需加载全量目录快照",
    btnFullDirLoaded: "已加载全量目录",
    footerTag:
      "非官方社区开源工具，无任何私募/代币/资金托管；全部数据源自公开 Testnet API、FLOPScan 与 GitHub #1884 社区目录（未做链上 MinerRegistry 注册表校验，仅做 sr25519 自签身份与跨工件一致性核验）。",
  },
  en: {
    scamTag: "ANTI-SCAM",
    scamBannerText:
      "NO mainnet $FLOP token & NO official Discord/TG/Reddit. Beware fake Solana tokens HwCG1Jr...pump / NyHj4o7...pump AND third-party order-referral/proxy phishing sites asking miners for private keys!",
    scamCheckBtn: "Verify Domain / Token",
    brandSub: "FLOP Testnet v0.4.1 Live Offer Router & Offer Indexer Mirror",
    navGas: "Gas Radar",
    navRouter: "Live Offer Router",
    navCrowding: "Model Weights",
    navRoi: "Dec 9 Sim & ROI",
    navUpstream: "Official Updates",
    navSecurity: "Security & Sources",
    btnLiveRefresh: "Sync R2 Live",
    heroTitle: "FLOP Testnet Live Offer Router & Dec 9 Compute Efficiency Desk",
    heroLead:
      "v0.4.1 aligns with Runtime 1014058, @flop-labs/sdk 0.19.0 & CLI 0.14.0, uses tiered R2 loading (catalog + routes cutting first-paint payload by 80%+), pairs a trustless read-only Offer Indexer mirror for --via offer, and enforces POSIX shell quoting, same-block finalized RPC pinning, and sr25519 cross-artifact binding.",
    snapshotTimeLabel: "Snapshot (UTC):",
    genesisLabel: "Genesis Hash:",
    kpiBlock: "Finalized Block / Runtime",
    kpiVerified: "Route-Eligible / Verified",
    kpiSupplyDemand: "Registered Miners · Accounts",
    kpiFaucet: "24h Faucet Utilization",
    kpiSponsor: "Miner Sponsor Queue",
    kpiWindow: "Voucher Window",
    gasMultLabel: "Live nextFeeMultiplier",
    gasFloatLabel: "Miner Liquid Float Red Line",
    gasFloatSub: "Pre-dispatch withdraw_fee guard vs 1010 (post-dispatch cap refunded)",
    gasWindowLabel: "Agent Session Window / Est. Gas",
    brokerLabel: "Free Public Broker Health",
    brokerZeroVoucherNote:
      "Free & FLOP-topped-up brokers earn 0 Agent Vouchers (faucet-funded spend required); keygen #2976",
    routerHeading: "1. Aggregated Miner Proof & Live /session/offer Router",
    routerDesc:
      "Unifies #1884 directories with strict sr25519 verification, cross-artifact proof/offer identity binding, and finalized-block expiry checks. Emits runnable --via offer commands backed by our trustless --indexer mirror.",
    btnShareFilter: "Copy Filter Link",
    btnApiDrawer: "JSON API & Indexer",
    apiDrawerTitle: "Read-Only JSON Telemetry Feeds & Trustless Signed-Offer Indexer (CORS *)",
    searchPlaceholder: "Search endpoint / SS58 / operator…",
    optAllModels: "All Models",
    optAllSources: "All Directories",
    sortScore: "Sort: Health Score",
    sortGnPerFlop: "Sort: Best G_n/FLOP",
    sortEscrowAsc: "Sort: Lowest Escrow",
    sortLatencyAsc: "Sort: Lowest Latency",
    sortSettledDesc: "Sort: Most 24h Settled",
    chipVerified: "Verified Ready Only",
    chipOffer: "Route-Eligible Offers",
    chipStarter: "Low Escrow (0.05–1.0 FLOP)",
    chipHideFull: "Hide 503 FULL",
    chipSettled: "Has 24h Settlements",
    cmdBuilderTitle: "CLI Builder (strict --via offer on route_eligible nodes only):",
    cmdNewWallet: "Starter Bootstrap (--new-wallet)",
    cmdQuoteOnly: "Dry-run Cost Quote (--quote · CLI ≥0.12.3)",
    cmdMaxFlop: "Custom --max-flop (blank = live quote):",
    d0403Hint: "Safety gate: POSIX-quoted + signed-offer indexer + finalized expiry & 50× gas guard; >8m auto-degrades",
    tableCaption: "FLOP Testnet Miner Verification and Live Offer Routing Table",
    loadingTelemetry: "Loading live telemetry…",
    thScore: "Score",
    thEndpoint: "Endpoint & Sources",
    thModel: "Verified Model & Cap",
    thProof: "info-proof Probe",
    thEscrow: "Live Offer & G_n/FLOP",
    thOnchain: "24h Done / Settled",
    thAction: "Direct CLI",
    routerFootnote:
      "Safety boundary: v0.4.1 emits --via offer --indexer commands ONLY when finalized RPC is trusted, sr25519 signatures pass, info-proof & offer identities match identically, and the quote is unexpired & above dust floor (client CLI re-verifies sr25519 & on-chain usedOfferNonces). registry_verified=false; never emits --via auto. Never self-deal (miner != agent).",
    crowdingHeading: "2. Model Crowding, VRAM Floors & Dec 9 Compute Weight Radar",
    crowdingDesc:
      "Combines gateway.testnet.flop.network/v1/models (browser CORS *) with authoritative FLOPScan /api/models (gflopsPerToken, minVramGb & lowest live offer escrow).",
    btnRefreshModels: "Live Gateway Refresh",
    crowdingFootnote:
      "Dec 9 strategy: under G_n-based vouchers, MoE models like qwen3-30b-a3b / qwen3-coder-30b-a3b score only 7 G_n/tok (less than half of 8B) despite the 30B label. Agents get the best reliability & value on low-escrow qwen/qwen3-14b (30 G_n/tok, 0.5–1.0 FLOP) and opportunistic qwen/qwen3-32b-fp8 (66 G_n/tok).",
    roiHeading: "3. Dec 9 Compute/Escrow Simulator & Scenario-Gated ROI",
    roiDesc:
      "Separates live Runtime 1014058 role coefficients (Agent 2.0e-8 / Miner inference fee 1.7e-8 + periodic block rewards) from stress scenarios, and requires explicit user scenario prices before computing ROI or break-even verdicts.",
    roiSyncBadge: "Scenario-Gated + flop_roi_model Parity",
    tabDec9: "Dec 9 Voucher Simulator",
    tabMiner: "Miner Scenario ROI (@mycndota)",
    tabAgent: "Zero-GPU Agent 1.2B Pool",
    tabPv: "Unlock-Adjusted PV Matrix",
    vsimLblModel: "Inference Model (synced from chain registry G_n/token & safe cap)",
    vsimLblInput: "Input Tokens / Turn (Prompt)",
    vsimLblOutput: "Output Tokens / Turn (Completion)",
    vsimLblTurns: "Turns in Channel",
    vsimTurnsHint: "1 turn recommended",
    vsimLblEscrow: "Channel Escrow (FLOP)",
    vsimEscrowHint: "D-0403 full payout",
    vsimLblRole: "Scoring Role / Basis",
    vsimRoleAgent: "Agent Live On-Chain Coeff (Snapshot)",
    vsimRoleMiner: "Miner Live On-Chain 85% Coeff (Snapshot)",
    vsimRoleScenario: "Historical / Stress Scenario",
    vsimLblPrice: "Voucher Coefficient (Voucher / G_n)",
    vsimOpt2e8: "2.0e-8 (Agent On-Chain Baseline)",
    vsimOpt17e8: "1.7e-8 (Miner 85% On-Chain Baseline)",
    vsimOpt1e8: "1.0e-8 (0.5× Conservative Stress)",
    vsimOpt5e8: "5.0e-8 (2.5× Historical Scenario)",
    vsimOpt1e7: "1.0e-7 (5× Optimistic Scenario)",
    vsimOptCustom: "Custom Scenario",
    vsimVerdictTitle: "Vouchers = min(escrow, G_n × price)",
    vsimFinalLabel: "Est. Session Voucher",
    vsimMTotalGn: "Total Session Compute (G_n processed)",
    vsimMComputeSide: "Compute-Side Voucher (G_n × coeff)",
    vsimMEscrowCap: "G_n Required to Hit Escrow Cap",
    vsimMEfficiency: "Compute Bought per 1 FLOP Escrow",
    vsimMVs25: "Efficiency vs 2.50 FLOP Offer",
    vsimFootnote:
      "Note: Runtime 1014058 issues Agent = G_n × 2.0e-8 (faucet-funded spend only) and MinerInferenceFee = G_n × 1.7e-8 (plus 75% of 86,400-block MinerBlockReward split pro-rata by cooperative G_n since block #1,729,879). 0.50 FLOP caps at 25M G_n. See #3326 / #3331 / #3362.",
    minerDec9RiskBanner:
      "Miner Reward Update: Since block #1,729,879 (Dec 21), MinerBlockReward is LIVE — every 86,400 blocks (~33h), miners split 75% of period block rewards pro-rata by cooperative settled G_n alongside MinerInferenceFee = G_n × 1.7e-8 (timeouts, forced closes & self-dealing earn 0; 2h TOPLOC 100% slash risk applies). The H100e equal-pool calculator below is a user-scenario reference — no live market token price exists.",
    badgeHistoricalModel: "Historical H100e Model",
    badgeScenarioOnly: "Scenario",
    phScenarioPrice: "Enter scenario price…",
    lblPreset: "Hardware Preset (incl. @mycndota A4000/A6000; NVIDIA vs AMD ROCm)",
    lblPriceMode: "Scenario Valuation Mode",
    optVoucherMode: "Scenario Secondary Voucher Price ($/v)",
    optFlopMode: "Scenario Mainnet $FLOP Price × Unlock PV",
    lblVoucherPrice: "Scenario Voucher Price ($/v)",
    lblFlopPrice: "Scenario $FLOP Price ($/FLOP)",
    optPvCons: "Conservative (0.512)",
    optPvBase: "Base (0.697)",
    optPvOpt: "Optimistic (0.868)",
    lblGpuHourly: "GPU Hourly Rate ($/hr)",
    lblWatchdogHourly: "Watchdog Hourly Rate ($/hr)",
    lblGpuCount: "GPU Count",
    lblShareMode: "Share Model & H100e Weight",
    optShareH100e: "H100e Weighted",
    optShareEqual: "Equal per Miner",
    lblActiveMiners: "Active Network Miners",
    lblPoolShare: "Miner Pool Share Assumption",
    optPool50: "50% (Bearish Stress)",
    optPool75: "75% (Mid Scenario)",
    optPool100: "100% (Full Miner Pool)",
    lblScoringDays: "Scoring Window Days",
    optDays90: "90 Days (Full Campaign)",
    optDays84: "84 Days (Remaining Window)",
    verdictTitle: "Scenario ROI Verdict (No Live Market Price)",
    verdictCoverage: "Scenario Revenue / Cost",
    mDailyCost: "Daily Cost / Window Total",
    mExpectedVouchers: "Modelled Vouchers / Day",
    mDailyRevenue: "Scenario Daily Value",
    mDailyNet: "Scenario Daily Net EV",
    mBreakevenVoucher: "Required Break-Even Voucher / 1.5x Line",
    mBreakevenFdv: "Implied Break-Even $FLOP / Y10 Nominal",
    cliMirrorLabel: "Reproduce locally via flop_roi_model.py",
    btnCopy: "Copy",
    lblAgentCount: "Effective Full-Cap Competing Agents (incl. you)",
    lblAgentFlopPrice: "Scenario Mainnet $FLOP Price ($)",
    lblAgentVps: "VPS Monthly Cost ($/mo, 0 if local)",
    lblAgentReliability: "Relative Effective G_n Weight (Normalized Pool Share)",
    agentSpreadLabel: "Optimistic / Conservative PV Spread",
    aDailyGross: "Normalized Daily Share / Window Total",
    aBasePv: "Scenario Base PV",
    aRangePv: "Scenario Conservative ~ Optimistic PV",
    aVpsCost: "Fixed Window Cost / Break-Even $FLOP",
    agentDilutionNote:
      "Normalized share: computed strictly as ownWeight / ((activeAgents - 1) + ownWeight) so total pool allocation never exceeds 100%. Faucet is OPEN (55M FLOP/day cap) and faucet-funded spend is required for Agent Vouchers (topped-up brokers earn 0); chain fees sit near 100× (>50× SDK pre-open ceiling, #4588), favoring zero-fixed-cost setups.",
    pvTableCaption: "Airdrop Cohort Unlock Mechanics and Discounted PV Matrix",
    pvCohort: "Airdrop Cohort",
    pvRule: "Unlock Mechanics",
    pvCons: "Conservative (r=60%)",
    pvBase: "Base (r=35%)",
    pvOpt: "Optimistic (r=18%)",
    pvInsight: "Secondary Voucher Pricing Takeaway",
    upstreamHeading: "4. Official Version Compatibility & Tracked Issue Radar",
    upstreamDesc:
      "Read-only monitor of flop-labs/network releases, npm latest packages, live chain Runtime spec_version, and human-whitelisted issues. External feeds NEVER overwrite local policy.json or routing safety gates.",
    trackedIssuesTitle: "Whitelisted Official Issues (live state & updated_at only; titles curated locally in policy.json)",
    secHeading: "5. Official Domain / Scam Verifier & Collector Diagnostics",
    secDesc:
      "Check any URL, domain, or contract against flop.finance/official/ and inspect live status across FLOPScan, R2 data plane, community directories, and /session/offer probes.",
    verifyTitle: "Paste any URL, domain, or token address to verify",
    verifyPlaceholder: "e.g., flop.finance or HwCG1Jr6RbAVsKX1qTaH6JtFYGeE6zaLd13W44YGpump",
    btnVerify: "Check",
    verifyIdle: "Enter a domain or token contract to check against the official whitelist and known scam tokens.",
    miningRedline:
      "100% Slash Red Line: NEVER mine on Google Colab or preemptible spot GPUs. Official miner stack now supports Linux + NVIDIA CUDA (14B ≥28GB, 32B-FP8 ≥32GB), Intel Gaudi 2 (Qwen3-8B) & Apple Silicon Mac (macOS 27+ MLX, reviewed sponsorship); requires persistent evidence.key / enclave.seed, public HTTPS (TCP 443), and 2h audit response.",
    phishingTitle: "Critical Miner Phishing Warning (Order-Referral / Proxy Key Theft)",
    knownScamsTitle: "Known Unofficial Solana Fake $FLOP Contracts",
    diagTitle: "Upstream Sources & Community Directory Collector Status",
    btnLoadFullDir: "Load Full Unverified Directory",
    btnFullDirLoaded: "Full Directory Loaded",
    footerTag:
      "Unofficial open-source community tool. No token, no fundraising, no custody. Grounded in public Testnet APIs, FLOPScan & GitHub #1884 (sr25519 self-signed identity & cross-artifact consistency verified; registry_verified=false).",
  },
};

function safeReadStorage(key, allowedSet, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val && allowedSet.has(val) ? val : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

const state = {
  lang: safeReadStorage("floppulse_lang", ALLOWED_LANGS, "zh"),
  theme: safeReadStorage("floppulse_theme", ALLOWED_THEMES, "light"),
  activeTab: "tab-dec9",
  pendingUrlFilters: null,
  policy: null,
  manifest: null,
  snapshot: null,
  upstream: null,
  dataSource: "local",
  dataBaseUrl: "./data",
  snapshotId: null,
  upstreamCheckedAt: null,
  fullSnapshotLoaded: false,
  loadingFullSnapshot: false,
  manifestConsistencyOk: true,
  isPolling: false,
  lastPollMs: 0,
  lastStaleSignature: "",
  feedStatus: {},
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

function shellQuote(val) {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return null;
  if (SAFE_BARE_SHELL_RE.test(trimmed)) return trimmed;
  return "'" + trimmed.replace(/'/g, "'\\''") + "'";
}

function validateHttpsIndexerUrl(val) {
  if (typeof val !== "string") return null;
  const trimmed = val.trim().replace(/\/+$/, "");
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:" || !u.hostname || u.username || u.password || u.search || u.hash) {
      return null;
    }
    return `${u.origin}${u.pathname === "/" ? "" : u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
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
  return addr.slice(0, 6) + "…" + addr.slice(-4);
}

function shortHex64(hex) {
  if (typeof hex !== "string") return "--";
  const clean = hex.trim();
  if (clean.length < 14) return clean || "--";
  return clean.slice(0, 6) + "…" + clean.slice(-4);
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove("show"), 2600);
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

/* ---------- URL Query Deep-Linking ---------- */
function hydrateFromUrlQuery() {
  try {
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get("lang");
    if (qLang && ALLOWED_LANGS.has(qLang)) {
      state.lang = qLang;
    }
    const qTab = params.get("tab");
    if (qTab && ALLOWED_TABS.has(qTab)) {
      state.activeTab = qTab;
    }
    const hasFilterParam = ["q", "model", "source", "sort", "verified", "offer", "starter", "hideFull", "settled"].some(
      (k) => params.has(k)
    );
    if (hasFilterParam) {
      state.pendingUrlFilters = {
        q: params.get("q") || "",
        model: params.get("model") || "all",
        source: params.get("source") || "all",
        sort: ALLOWED_SORTS.has(params.get("sort")) ? params.get("sort") : "score",
        verified: params.has("verified") ? params.get("verified") !== "0" : true,
        offer: params.get("offer") === "1",
        starter: params.get("starter") === "1",
        hideFull: params.get("hideFull") === "1",
        settled: params.get("settled") === "1",
      };
    }
  } catch {
    state.pendingUrlFilters = null;
  }
}

function applyPendingUrlFiltersToDom() {
  const f = state.pendingUrlFilters;
  if (!f) return;
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v;
  };
  const setChk = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(v);
  };
  setVal("filter-search", f.q);
  setVal("filter-sort", f.sort);
  setChk("filter-verified-only", f.verified);
  setChk("filter-offer-only", f.offer);
  setChk("filter-starter-only", f.starter);
  setChk("filter-hide-full", f.hideFull);
  setChk("filter-settled-only", f.settled);

  const modelSel = document.getElementById("filter-model");
  if (modelSel && Array.from(modelSel.options).some((o) => o.value === f.model)) {
    modelSel.value = f.model;
  }
  const srcSel = document.getElementById("filter-source");
  if (srcSel && Array.from(srcSel.options).some((o) => o.value === f.source)) {
    srcSel.value = f.source;
  }
  state.pendingUrlFilters = null;
}

function buildDeepLinkUrl() {
  const url = new URL(window.location.href);
  const p = new URLSearchParams();
  const q = (document.getElementById("filter-search")?.value || "").trim();
  const model = document.getElementById("filter-model")?.value || "all";
  const source = document.getElementById("filter-source")?.value || "all";
  const sort = document.getElementById("filter-sort")?.value || "score";
  const verified = document.getElementById("filter-verified-only")?.checked ?? true;
  const offer = document.getElementById("filter-offer-only")?.checked ?? false;
  const starter = document.getElementById("filter-starter-only")?.checked ?? false;
  const hideFull = document.getElementById("filter-hide-full")?.checked ?? false;
  const settled = document.getElementById("filter-settled-only")?.checked ?? false;

  if (q) p.set("q", q);
  if (model && model !== "all") p.set("model", model);
  if (source && source !== "all") p.set("source", source);
  if (sort && sort !== "score") p.set("sort", sort);
  if (!verified) p.set("verified", "0");
  if (offer) p.set("offer", "1");
  if (starter) p.set("starter", "1");
  if (hideFull) p.set("hideFull", "1");
  if (settled) p.set("settled", "1");
  if (state.lang === "en") p.set("lang", "en");
  if (state.activeTab && state.activeTab !== "tab-dec9") p.set("tab", state.activeTab);

  const qs = p.toString();
  url.search = qs ? `?${qs}` : "";
  return url.toString();
}

function syncUrlState() {
  try {
    const nextUrl = buildDeepLinkUrl();
    if (nextUrl !== window.location.href) {
      window.history.replaceState(null, "", nextUrl);
    }
  } catch {
    // Ignore history API restrictions in embedded sandboxes
  }
}

/* ---------- Theme, Tabs & i18n ---------- */
function applyTheme() {
  const cleanTheme = ALLOWED_THEMES.has(state.theme) ? state.theme : "light";
  state.theme = cleanTheme;
  document.documentElement.setAttribute("data-theme", cleanTheme);
  const btn = document.getElementById("btn-theme-toggle");
  if (btn) btn.textContent = cleanTheme === "dark" ? "Light" : "Dark";
}

function activateTab(tabId, focusTab = false) {
  if (!ALLOWED_TABS.has(tabId)) return;
  state.activeTab = tabId;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const isTarget = b.getAttribute("data-tab") === tabId;
    b.classList.toggle("active", isTarget);
    b.setAttribute("aria-selected", isTarget ? "true" : "false");
    b.setAttribute("tabindex", isTarget ? "0" : "-1");
    if (isTarget && focusTab) b.focus();
  });
  document.querySelectorAll(".tab-pane").forEach((p) => {
    const isTarget = p.id === tabId;
    p.classList.toggle("active", isTarget);
    if (isTarget) {
      p.removeAttribute("hidden");
    } else {
      p.setAttribute("hidden", "");
    }
  });
  syncUrlState();
}

function applyLanguage() {
  const cleanLang = ALLOWED_LANGS.has(state.lang) ? state.lang : "zh";
  state.lang = cleanLang;
  const dict = I18N[cleanLang];
  document.documentElement.lang = cleanLang === "zh" ? "zh-CN" : "en";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (dict[key]) el.setAttribute("placeholder", dict[key]);
  });
  const btn = document.getElementById("btn-lang-toggle");
  if (btn) btn.textContent = cleanLang === "zh" ? "EN" : "中文";
  updateFullDirButtonLabel();
  if (state.snapshot) {
    renderPresetOptions();
    populateDec9ModelSelect();
    renderAll();
  }
  syncUrlState();
}

/* ---------- Snapshot Freshness, Offer Staleness & Routing Safety Gates ---------- */
function getDustFloorFlop() {
  return (
    Number(state.policy?.routing_safety?.dust_escrow_floor_flop) ||
    Number(state.snapshot?.protocol_economics?.dust_escrow_floor_flop) ||
    DUST_ESCROW_FLOOR_FLOP
  );
}

function getOfferStaleAfterSeconds() {
  return (
    Number(state.manifest?.offer_stale_after_seconds) ||
    Number(state.policy?.routing_safety?.offer_stale_after_seconds) ||
    Number(state.snapshot?.policy_meta?.offer_stale_after_seconds) ||
    DEFAULT_OFFER_STALE_SECONDS
  );
}

function getConfiguredIndexerUrl() {
  return (
    validateHttpsIndexerUrl(state.policy?.routing_safety?.offer_indexer_url) ||
    validateHttpsIndexerUrl(state.manifest?.offer_indexer_url) ||
    validateHttpsIndexerUrl(state.snapshot?.policy_meta?.offer_indexer_url) ||
    null
  );
}

function getSnapshotAgeSeconds() {
  const parsed = Date.parse(state.snapshot?.generated_at_utc || "");
  if (!Number.isFinite(parsed)) return Infinity;
  return Math.max(0, (Date.now() - parsed) / 1000);
}

function getMinerOfferDurationSeconds(miner) {
  const op = miner?.offer_probe;
  const sec = Number(op?.max_duration_seconds ?? miner?.max_duration_seconds);
  if (Number.isFinite(sec) && sec > 0) return Math.round(sec);
  const blocks = Number(op?.max_duration_blocks ?? miner?.max_duration_blocks);
  if (Number.isFinite(blocks) && blocks > 0) return Math.round(blocks * APPROX_BLOCK_SECONDS);
  return null;
}

function isOfferStaleNow(miner) {
  const ageSec = getSnapshotAgeSeconds();
  if (!Number.isFinite(ageSec) || ageSec > getOfferStaleAfterSeconds()) {
    return true;
  }
  const finBlock = Number(state.snapshot?.network?.finalized_block);
  const expiryBlock = Number(miner?.offer_probe?.expiry_block ?? miner?.expiry_block);
  if (Number.isFinite(finBlock) && finBlock > 0 && Number.isFinite(expiryBlock) && expiryBlock > 0) {
    const estCurrentBlock = finBlock + Math.floor(ageSec / APPROX_BLOCK_SECONDS);
    if (estCurrentBlock >= expiryBlock) {
      return true;
    }
  }
  return false;
}

function isMinerRouteEligibleNow(miner) {
  if (!miner || !state.snapshot) return false;
  if (state.manifestConsistencyOk === false) return false;
  if (state.snapshot.network?.finalized_head_trusted !== true) return false;
  if (miner.route_eligible !== true) return false;
  if (miner.probe?.verified !== true || miner.probe?.crypto_verified !== true) return false;
  const op = miner.offer_probe;
  if (!op || op.status !== "available" || op.crypto_verified !== true || op.cross_artifact_match !== true) {
    return false;
  }
  const escrow = Number(miner.min_escrow_flop);
  if (!Number.isFinite(escrow) || escrow < getDustFloorFlop() || miner.dust_quote_warning) {
    return false;
  }
  if (!getMinerOfferDurationSeconds(miner)) return false;
  if (isOfferStaleNow(miner)) return false;
  return true;
}

function isGasAboveSdkCeiling() {
  const gas = state.snapshot?.gas_radar;
  if (!gas || gas.status !== "ok" || gas.next_fee_multiplier == null) return false;
  const mult = Number(gas.next_fee_multiplier);
  const ceiling = Number(gas.sdk_preopen_ceiling) || 50;
  return Number.isFinite(mult) && mult > ceiling;
}

function computeStaleSignature() {
  const miners = state.snapshot?.miners || [];
  let elig = 0;
  let stale = 0;
  for (let i = 0; i < miners.length; i += 1) {
    const m = miners[i];
    if (m.route_eligible === true) {
      if (isOfferStaleNow(m)) stale += 1;
      else elig += 1;
    }
  }
  return `${state.snapshotId || ""}:${elig}:${stale}`;
}

function renderTelemetryBanner() {
  const banner = document.getElementById("telemetry-status-banner");
  if (!banner) return;

  const warnings = [];
  let isDanger = false;

  if (state.manifestConsistencyOk === false) {
    isDanger = true;
    warnings.push(
      state.lang === "zh"
        ? "一致性告警：manifest 与数据包 snapshot_id / 终局块不一致，已暂停 CLI 签发。"
        : "Consistency alert: manifest and feed snapshot_id/block mismatch — CLI emission paused."
    );
  }
  if (state.snapshot && state.snapshot.network?.finalized_head_trusted !== true) {
    isDanger = true;
    const errTxt = state.snapshot.network?.finalized_head_error || "finalized_head_untrusted";
    warnings.push(
      state.lang === "zh"
        ? `终局 RPC 不可信 (${errTxt})：全站已进入只读防误付模式。`
        : `Finalized RPC untrusted (${errTxt}): read-only fail-closed mode active.`
    );
  }
  const r2Fail = state.feedStatus.r2;
  if (state.dataSource === "local" && r2Fail && !r2Fail.ok) {
    warnings.push(
      state.lang === "zh"
        ? `R2 实时面连接异常 (${r2Fail.error || "unreachable"} @ ${r2Fail.atUtc})，当前展示本地回退快照。`
        : `R2 live plane unreachable (${r2Fail.error || "error"} @ ${r2Fail.atUtc}) — showing local fallback.`
    );
  }
  const sh = state.snapshot?.source_health || {};
  if (sh.gateway_models?.status === "degraded" && sh.flopscan_models?.status === "degraded") {
    warnings.push(
      state.lang === "zh"
        ? `上游 Gateway (${sh.gateway_models.http_status || "ERR"}) 与 FLOPScan (${sh.flopscan_models.http_status || "ERR"}) 同时异常：模型面板已切换至三级静态链上注册表参考。`
        : `Upstream Gateway (${sh.gateway_models.http_status || "ERR"}) & FLOPScan (${sh.flopscan_models.http_status || "ERR"}) degraded: showing tier-3 static registry reference.`
    );
  }

  if (!warnings.length) {
    banner.setAttribute("hidden", "");
    banner.textContent = "";
    return;
  }

  banner.className = isDanger ? "telemetry-banner danger" : "telemetry-banner";
  banner.textContent = warnings.join("  |  ");
  banner.removeAttribute("hidden");
}

function renderDataSourceBadge() {
  const badge = document.getElementById("meta-data-source-badge");
  if (!badge) return;
  const pollSec = Number(state.policy?.data_plane?.manifest_poll_seconds) || DEFAULT_POLL_SECONDS;
  const tierLabel = state.fullSnapshotLoaded
    ? state.lang === "zh"
      ? "全量"
      : "full"
    : "catalog+routes";
  if (state.dataSource === "r2") {
    badge.className = "badge badge-cobalt";
    badge.textContent =
      state.lang === "zh" ? `R2 实时 (${tierLabel}) · ${pollSec}s` : `R2 LIVE (${tierLabel}) · ${pollSec}s`;
  } else {
    badge.className = "badge badge-amber";
    badge.textContent = state.lang === "zh" ? `本地回退 (${tierLabel})` : `LOCAL FALLBACK (${tierLabel})`;
  }
  const modeBadge = document.getElementById("collector-mode-badge");
  if (modeBadge) {
    const ver = state.snapshot?.collector?.version || "0.4.1";
    modeBadge.textContent =
      state.dataSource === "r2"
        ? `R2 Live Collector · v${ver}`
        : `Local Fallback Snapshot · v${ver}`;
  }
  const apiSnapEl = document.getElementById("api-drawer-snap-id");
  if (apiSnapEl) {
    apiSnapEl.textContent = state.snapshotId ? `snapshot_id=${state.snapshotId}` : "--";
  }
  const indexerUrl = getConfiguredIndexerUrl();
  const offersCmdEl = document.getElementById("api-cmd-offers");
  if (offersCmdEl && indexerUrl) {
    offersCmdEl.textContent = `npx -y @flop-labs/cli@0.14.0 --network testnet session offers --indexer ${shellQuote(
      indexerUrl
    )}`;
  }
}

function renderFreshnessBadge() {
  const snap = state.snapshot;
  const badge = document.getElementById("meta-freshness-badge");
  if (!snap || !badge) return;
  const ageSec = getSnapshotAgeSeconds();
  if (!Number.isFinite(ageSec)) {
    badge.className = "badge badge-neutral freshness-badge badge-btn";
    badge.textContent = "--";
    return;
  }
  const ageMin = Math.max(0, Math.round(ageSec / 60));
  const ageLabel =
    ageMin < 60
      ? `${ageMin}m`
      : ageMin < 1440
      ? `${(ageMin / 60).toFixed(1)}h`
      : `${(ageMin / 1440).toFixed(1)}d`;
  const staleSec = getOfferStaleAfterSeconds();

  if (snap.network?.finalized_head_trusted !== true || state.manifestConsistencyOk === false) {
    badge.className = "badge badge-crimson freshness-badge badge-btn";
    badge.textContent =
      state.lang === "zh" ? "终局头异常 · 已暂停路由" : "HEAD UNTRUSTED · ROUTING PAUSED";
  } else if (ageSec <= staleSec) {
    badge.className = "badge badge-emerald freshness-badge badge-btn";
    badge.textContent = state.lang === "zh" ? `新鲜 · ${ageLabel} 前` : `FRESH · ${ageLabel} ago`;
  } else if (ageMin <= 30) {
    badge.className = "badge badge-amber freshness-badge badge-btn";
    badge.textContent =
      state.lang === "zh" ? `报价陈旧 · ${ageLabel} 前 (点此同步)` : `OFFER STALE · ${ageLabel} ago`;
  } else {
    badge.className = "badge badge-crimson freshness-badge badge-btn";
    badge.textContent =
      state.lang === "zh" ? `快照陈旧 · ${ageLabel} 前 (点此同步)` : `STALE · ${ageLabel} ago (Sync)`;
  }
  renderDataSourceBadge();
}

/* ---------- KPI & Header Render ---------- */
function renderKpis() {
  const snap = state.snapshot;
  if (!snap) return;
  const scan = snap.network?.flopscan;
  const faucet = state.faucetLiveOverride || snap.network?.faucet;
  const summary = snap.network?.summary || {};
  const sh = snap.source_health || {};

  document.getElementById("meta-snapshot-time").textContent = snap.generated_at_utc || "--";
  renderFreshnessBadge();
  renderTelemetryBanner();

  const gen = snap.collector?.testnet_genesis_hash || "";
  document.getElementById("meta-genesis").textContent = gen ? shortHex64(gen) : "--";

  // 1. Block & Finality
  const rpcFinBlock = snap.network?.finalized_block;
  const headTrusted = snap.network?.finalized_head_trusted === true;
  const rt = snap.network?.runtime || {};
  const specVer = rt.spec_version != null ? `RT ${rt.spec_version}` : "";
  if (rpcFinBlock != null) {
    document.getElementById("kpi-block").textContent = "#" + fmtInt(rpcFinBlock);
    const tps = scan && scan.tps != null ? scan.tps.toFixed(2) + " TPS" : "";
    const trustTxt = headTrusted
      ? "RPC Finalized"
      : state.lang === "zh"
      ? "⚠ 终局头不可信"
      : "⚠ Head Untrusted";
    document.getElementById("kpi-block-sub").textContent = [trustTxt, specVer, tps]
      .filter(Boolean)
      .join(" · ");
  } else {
    document.getElementById("kpi-block").textContent = "RPC ERR";
    document.getElementById("kpi-block-sub").textContent =
      state.lang === "zh" ? "终局头缺失 · 已暂停支付路由" : "Finalized head missing · routing paused";
  }

  // 2. Route-Eligible & Verified Miners
  const verified = summary.verified_ready_miners;
  const eligible = (snap.miners || []).filter((m) => isMinerRouteEligibleNow(m)).length;
  const mismatchCnt = summary.identity_mismatch_miners ?? 0;
  const fullCnt = summary.live_offer_full_miners ?? 0;
  document.getElementById("kpi-verified").textContent = `${fmtInt(eligible)} / ${fmtInt(verified)}`;
  document.getElementById("kpi-verified-sub").textContent =
    state.lang === "zh"
      ? `可路由: ${fmtInt(eligible)} · 身份拒检: ${fmtInt(mismatchCnt)} · 503 满载: ${fmtInt(fullCnt)}`
      : `Eligible: ${fmtInt(eligible)} · Mismatch: ${fmtInt(mismatchCnt)} · 503 FULL: ${fmtInt(fullCnt)}`;

  // 3. Registered Miners & Distinct Account Telemetry (No slash ambiguity)
  if (scan && scan.registered_miners != null) {
    document.getElementById("kpi-supply-demand").textContent =
      state.lang === "zh"
        ? `${fmtInt(scan.registered_miners)} 台矿工`
        : `${fmtInt(scan.registered_miners)} Miners`;
    const equiv = faucet?.max_equivalent_full_agents_24h;
    document.getElementById("kpi-supply-demand-sub").textContent =
      state.lang === "zh"
        ? `累计账户 ${fmtCompact(scan.active_agents)}${equiv != null ? ` · 24h 满额等效 ~${fmtInt(equiv)}` : ""}`
        : `Cum. accts ${fmtCompact(scan.active_agents)}${equiv != null ? ` · 24h eq ~${fmtInt(equiv)}` : ""}`;
    const hm = document.getElementById("hint-live-miners");
    if (hm) hm.textContent = `FLOPScan: ${fmtInt(scan.registered_miners)}`;
    const ha = document.getElementById("hint-live-agents");
    if (ha) {
      ha.textContent =
        equiv != null
          ? `FLOPScan cum.: ${fmtInt(scan.active_agents)} · 24h 10-FLOP eq: ~${fmtInt(equiv)}`
          : `FLOPScan cum.: ${fmtInt(scan.active_agents)} (cumulative accounts)`;
    }
  } else if (faucet && faucet.miner_sponsor_active != null) {
    document.getElementById("kpi-supply-demand").textContent = `${fmtInt(faucet.miner_sponsor_active)} Sponsor`;
    document.getElementById("kpi-supply-demand-sub").textContent =
      state.lang === "zh" ? "FLOPScan 暂不可用（显示赞助活跃数）" : "FLOPScan unavailable (sponsor active)";
  } else {
    document.getElementById("kpi-supply-demand").textContent = "--";
    document.getElementById("kpi-supply-demand-sub").textContent =
      state.lang === "zh" ? "FLOPScan 暂不可用" : "FLOPScan unavailable";
  }

  // 4 & 5. Faucet 24h Burn & Sponsor Status (Zero fake 0% or 11M defaults!)
  const faucetSourceTxt = state.faucetLiveOverride
    ? `CORS ${state.faucetLiveOverride.checked_at_utc?.slice(11, 19) || ""}Z`
    : sh.faucet_limits?.http_status
    ? `HTTP ${sh.faucet_limits.http_status}`
    : "";
  if (faucet && faucet.daily_utilization_pct != null && Number.isFinite(Number(faucet.daily_utilization_pct))) {
    document.getElementById("kpi-faucet").textContent = `${Number(faucet.daily_utilization_pct).toFixed(2)}%`;
    const heldTag = faucet.signing_held ? (state.lang === "zh" ? " · 暂停签名" : " · HELD") : "";
    const srcSuffix = faucetSourceTxt ? ` (${faucetSourceTxt})` : "";
    document.getElementById("kpi-faucet-sub").textContent = `${fmtCompact(
      faucet.daily_used_flop
    )} / ${fmtCompact(faucet.daily_limit_flop)} FLOP${heldTag}${srcSuffix}`;
  } else {
    document.getElementById("kpi-faucet").textContent = "UNKNOWN";
    document.getElementById("kpi-faucet-sub").textContent =
      sh.faucet_limits?.error ||
      (state.lang === "zh" ? "水龙头限额接口未返回有效数据" : "Faucet /limits telemetry unavailable");
  }

  if (faucet) {
    const spStatus = faucet.miner_sponsor_status;
    if (faucet.miner_sponsor_auto_open === true) {
      document.getElementById("kpi-sponsor").textContent = state.lang === "zh" ? "OPEN (开放)" : "OPEN";
    } else if (faucet.miner_sponsor_reason === "sponsor_unavailable" || spStatus === "unknown" || !spStatus) {
      document.getElementById("kpi-sponsor").textContent = state.lang === "zh" ? "PAUSED" : "UNAVAILABLE";
    } else {
      document.getElementById("kpi-sponsor").textContent = String(spStatus).toUpperCase();
    }
    if (faucet.miner_sponsor_active != null || faucet.miner_sponsor_auto_max != null) {
      document.getElementById("kpi-sponsor-sub").textContent = `Active ${fmtInt(
        faucet.miner_sponsor_active
      )} · Auto ${fmtInt(faucet.miner_sponsor_auto_uncalibrated)}/${fmtInt(faucet.miner_sponsor_auto_max)}`;
    } else if (faucet.agent_initial_grant_flop != null || faucet.agent_rolling_24h_cap_flop != null) {
      document.getElementById("kpi-sponsor-sub").textContent =
        state.lang === "zh"
          ? `Agent 首领 ${fmtFlop(faucet.agent_initial_grant_flop)} / 24h 上限 ${fmtFlop(
              faucet.agent_rolling_24h_cap_flop
            )} FLOP`
          : `Agent grant ${fmtFlop(faucet.agent_initial_grant_flop)} / 24h cap ${fmtFlop(
              faucet.agent_rolling_24h_cap_flop
            )} FLOP`;
    } else {
      document.getElementById("kpi-sponsor-sub").textContent = "--";
    }
  } else {
    document.getElementById("kpi-sponsor").textContent = "UNKNOWN";
    document.getElementById("kpi-sponsor-sub").textContent = "--";
  }

  // 6. Scoring Window strictly from snapshot roi_constants
  const rc = snap.roi_constants;
  const winValEl = document.getElementById("kpi-window");
  const winSubEl = document.getElementById("kpi-window-sub");
  if (rc && rc.default_scoring_days != null) {
    winValEl.textContent = `${rc.default_scoring_days}d`;
    const expStr = rc.campaign_expires_utc
      ? rc.campaign_expires_utc.replace("T", " ").replace(":00Z", " UTC")
      : "--";
    winSubEl.textContent = state.lang === "zh" ? `截止 ${expStr}` : `Ends ${expStr}`;
  } else {
    winValEl.textContent = "--";
    winSubEl.textContent = "--";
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
  const floatCoeffBadge = document.getElementById("gas-float-coeff-badge");
  const floatSub = document.getElementById("gas-float-sub");
  const winBadge = document.getElementById("gas-window-badge");
  const feesVal = document.getElementById("gas-fees-val");
  const feesSub = document.getElementById("gas-fees-sub");

  const ceiling = Number(gas.sdk_preopen_ceiling) || 50;
  const runtimeCap = Number(gas.runtime_fee_cap) || 100;
  const evCap = gas.register_evidence_actual_cap_flop;

  if (gas.status === "ok" && gas.next_fee_multiplier != null) {
    const mult = Number(gas.next_fee_multiplier);
    const derivedCoeff =
      mult > 0 && gas.miner_min_float_flop != null ? (Number(gas.miner_min_float_flop) / mult).toFixed(4) : null;
    if (floatCoeffBadge) {
      floatCoeffBadge.textContent = derivedCoeff ? `${derivedCoeff} × mult` : `RT ${snap.network?.runtime?.spec_version || "--"}`;
    }
    if (floatSub && evCap != null) {
      floatSub.textContent =
        state.lang === "zh"
          ? `预检 withdraw_fee 防 1010 断流（实扣上限 ${evCap} FLOP）`
          : `Pre-dispatch withdraw_fee guard vs 1010 (actual cap ${evCap} FLOP)`;
    }

    multVal.textContent = `${mult.toFixed(2)}×`;
    multSub.textContent =
      state.lang === "zh"
        ? `RPC 实测 (${gas.latency_ms != null ? Math.round(gas.latency_ms) + "ms" : "live"}) · ≤${ceiling}× SDK 放行 / >${ceiling}× 拒单`
        : `Live RPC (${gas.latency_ms != null ? Math.round(gas.latency_ms) + "ms" : "live"}) · ≤${ceiling}× open OK / >${ceiling}× SDK cap`;

    const tierMap = {
      low: { cls: "badge-emerald", zh: "LOW (<15×)", en: "LOW (<15×)" },
      elevated: { cls: "badge-amber", zh: `ELEVATED (15–${ceiling}×)`, en: `ELEVATED (15–${ceiling}×)` },
      congested: { cls: "badge-crimson", zh: `SDK BLOCKED (>${ceiling}×)`, en: `SDK BLOCKED (>${ceiling}×)` },
      unknown: { cls: "badge-neutral", zh: "UNKNOWN", en: "UNKNOWN" },
    };
    const tm = tierMap[tier] || tierMap.unknown;
    tierBadge.className = `badge ${tm.cls}`;
    tierBadge.textContent = state.lang === "zh" ? tm.zh : tm.en;

    floatVal.textContent =
      gas.miner_min_float_flop != null
        ? `${Number(gas.miner_min_float_flop).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} FLOP`
        : "--";

    const winMap = {
      low: { cls: "badge-emerald", zh: "绿灯 · 低费率窗口", en: "GREEN · Low Fee Window" },
      elevated: { cls: "badge-amber", zh: `黄灯 · 逼近 ${ceiling}× 上限`, en: `AMBER · Near ${ceiling}× Ceiling` },
      congested: { cls: "badge-crimson", zh: `红灯 · >${ceiling}× 仅 --quote`, en: `RED · >${ceiling}× Quote Only` },
      unknown: { cls: "badge-neutral", zh: "未知", en: "UNKNOWN" },
    };
    const wm = winMap[tier] || winMap.unknown;
    winBadge.className = `badge ${wm.cls}`;
    winBadge.textContent = state.lang === "zh" ? wm.zh : wm.en;

    const openFee = gas.est_open_channel_fee_flop != null ? Number(gas.est_open_channel_fee_flop).toFixed(3) : "--";
    const settleFee = gas.est_settle_fee_flop != null ? Number(gas.est_settle_fee_flop).toFixed(3) : "--";
    const liveSpec = snap.network?.runtime?.spec_version || "--";
    feesVal.textContent = `open ≈${openFee} · settle ≈${settleFee} FLOP`;
    feesSub.textContent =
      state.lang === "zh"
        ? `Runtime ${liveSpec} (${runtimeCap}× 链顶 / ${ceiling}× SDK 上限 · timeout≈${
            gas.est_timeout_fee_flop != null ? Number(gas.est_timeout_fee_flop).toFixed(3) : "--"
          } FLOP)`
        : `Runtime ${liveSpec} (${runtimeCap}× cap / ${ceiling}× SDK ceiling · timeout≈${
            gas.est_timeout_fee_flop != null ? Number(gas.est_timeout_fee_flop).toFixed(3) : "--"
          } FLOP)`;
  } else {
    tierBadge.className = "badge badge-neutral";
    tierBadge.textContent = "UNAVAILABLE";
    if (floatCoeffBadge) floatCoeffBadge.textContent = "--";
    multVal.textContent = "--";
    multSub.textContent = gas.error || (state.lang === "zh" ? "RPC 费率查询失败" : "RPC fee storage unavailable");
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
      ? state.lang === "zh"
        ? `在线 · ${fmtInt(broker.item_count)} 模型`
        : `ONLINE · ${fmtInt(broker.item_count)} models`
      : state.lang === "zh"
      ? `异常 (${broker.http_status || "超时"})`
      : `DEGRADED (${broker.http_status || "ERR"})`;
    bVal.textContent = isOk
      ? state.lang === "zh"
        ? "模型接口在线 (0 Voucher)"
        : "Models Up (0 Vouchers)"
      : state.lang === "zh"
      ? "公共 Broker 不可用"
      : "Broker Unavailable";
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
      if (isMinerRouteEligibleNow(m)) counts[m.model].offers += 1;
    }
  });
  const modelIds = Array.from(
    new Set([...(snap.models || []).map((x) => x.id), ...Object.keys(counts)])
  ).sort();

  modelSel.innerHTML = "";
  const allModelOpt = document.createElement("option");
  allModelOpt.value = "all";
  allModelOpt.textContent = I18N[state.lang].optAllModels;
  modelSel.appendChild(allModelOpt);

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
  (snap.directories || []).forEach((d) => {
    if (d.id) srcSet.add(d.id);
  });

  srcSel.innerHTML = "";
  const allSrcOpt = document.createElement("option");
  allSrcOpt.value = "all";
  allSrcOpt.textContent = I18N[state.lang].optAllSources;
  srcSel.appendChild(allSrcOpt);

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

  if (state.pendingUrlFilters) {
    applyPendingUrlFiltersToDom();
  }
}

function inspectCustomMaxFlopInput() {
  const inputEl = document.getElementById("cmd-max-flop");
  const errEl = document.getElementById("cmd-max-flop-err");
  if (!inputEl) return { hasCustom: false, valid: true, value: null, error: null };
  const raw = inputEl.value.trim();
  if (!raw) {
    inputEl.classList.remove("input-invalid");
    if (errEl) {
      errEl.setAttribute("hidden", "");
      errEl.textContent = "";
    }
    return { hasCustom: false, valid: true, value: null, error: null };
  }
  const num = Number(raw);
  const dustFloor = getDustFloorFlop();
  if (!Number.isFinite(num) || num < dustFloor || num > 1000) {
    const msg =
      state.lang === "zh"
        ? `--max-flop 须在 ${dustFloor}–1000 FLOP 之间`
        : `--max-flop must be ${dustFloor}–1000 FLOP`;
    inputEl.classList.add("input-invalid");
    if (errEl) {
      errEl.textContent = msg;
      errEl.removeAttribute("hidden");
    }
    return { hasCustom: true, valid: false, value: null, error: msg };
  }
  inputEl.classList.remove("input-invalid");
  if (errEl) {
    errEl.setAttribute("hidden", "");
    errEl.textContent = "";
  }
  return { hasCustom: true, valid: true, value: num, error: null };
}

function buildDynamicCli(miner, forceQuoteOverride = null) {
  if (!isMinerRouteEligibleNow(miner)) return null;
  const rawAddr = String(miner.miner || "").trim();
  const rawEp = String(miner.endpoint || "").trim();
  const rawModel = String(miner.model || "").trim();
  if (!SS58_RE.test(rawAddr) || !rawEp.startsWith("https://") || !SAFE_MODEL_RE.test(rawModel)) {
    return null;
  }

  const qAddr = shellQuote(rawAddr);
  const qEp = shellQuote(rawEp);
  const qModel = shellQuote(rawModel);
  if (!qAddr || !qEp || !qModel) return null;

  const indexerUrl = getConfiguredIndexerUrl();
  const qIndexer = indexerUrl ? shellQuote(indexerUrl) : null;
  if (!qIndexer) return null;

  const starter = document.getElementById("cmd-starter-mode")?.checked || false;
  const quoteOnly =
    forceQuoteOverride !== null ? Boolean(forceQuoteOverride) : document.getElementById("cmd-quote-mode")?.checked || false;

  const dustFloor = getDustFloorFlop();
  const rawEscrow = Number(miner.min_escrow_flop);
  if (!Number.isFinite(rawEscrow) || rawEscrow < dustFloor || miner.dust_quote_warning) {
    return null;
  }

  const customState = inspectCustomMaxFlopInput();
  if (!customState.valid) return null;

  let maxFlop;
  if (customState.hasCustom) {
    if (customState.value < rawEscrow) return null;
    maxFlop = customState.value;
  } else if (starter) {
    maxFlop = rawEscrow <= 1.0 ? Math.max(0.5, rawEscrow) : rawEscrow;
  } else {
    maxFlop = Math.max(dustFloor, rawEscrow);
  }
  const mfStr = Number(maxFlop.toFixed(4)).toString();

  const offerDurSec = getMinerOfferDurationSeconds(miner);
  if (!offerDurSec || offerDurSec <= 0) return null;
  const cliMaxDur =
    Number(state.policy?.routing_safety?.cli_max_duration_seconds) ||
    Number(state.snapshot?.policy_meta?.cli_max_duration_seconds) ||
    DEFAULT_CLI_MAX_DURATION_SECONDS;
  const maxDuration = Math.min(offerDurSec, Math.max(60, Math.round(cliMaxDur)));

  const recTokensRaw = Number(miner.recommended_max_tokens);
  const recTokens =
    Number.isFinite(recTokensRaw) && recTokensRaw >= 16
      ? Math.min(4096, Math.round(recTokensRaw))
      : 384;

  const walletFlag = starter ? " --new-wallet" : "";
  const quoteFlag = quoteOnly ? " --quote" : "";
  return (
    `flop --network testnet session run${walletFlag}${quoteFlag} ` +
    `--miner ${qAddr} ` +
    `--endpoint ${qEp} ` +
    `--model ${qModel} ` +
    `--max-flop ${mfStr} ` +
    `--max-tokens ${recTokens} ` +
    `--max-duration ${maxDuration} ` +
    `--via offer ` +
    `--indexer ${qIndexer} ` +
    `--prompt 'Summarize Proof of Inference in two concise sentences.'`
  );
}

function sortMinersList(list, sortKey) {
  const copy = list.slice();
  const numOrInf = (v, fallback) => (v != null && Number.isFinite(Number(v)) ? Number(v) : fallback);
  copy.sort((a, b) => {
    const aeElig = isMinerRouteEligibleNow(a) ? 0 : 1;
    const beElig = isMinerRouteEligibleNow(b) ? 0 : 1;
    if (aeElig !== beElig) return aeElig - beElig;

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

  const dict = I18N[state.lang];
  const q = (document.getElementById("filter-search").value || "").trim().toLowerCase();
  const modelFilter = document.getElementById("filter-model").value;
  const sourceFilter = document.getElementById("filter-source").value;
  const sortKey = document.getElementById("filter-sort")?.value || "score";
  const verifiedOnly = document.getElementById("filter-verified-only").checked;
  const offerOnly = document.getElementById("filter-offer-only").checked;
  const starterOnly = document.getElementById("filter-starter-only").checked;
  const hideFull = document.getElementById("filter-hide-full")?.checked || false;
  const settledOnly = document.getElementById("filter-settled-only").checked;
  const quoteChecked = document.getElementById("cmd-quote-mode")?.checked || false;

  document.getElementById("chip-verified").classList.toggle("active", verifiedOnly);
  document.getElementById("chip-offer").classList.toggle("active", offerOnly);
  document.getElementById("chip-starter").classList.toggle("active", starterOnly);
  document.getElementById("chip-hide-full")?.classList.toggle("active", hideFull);
  document.getElementById("chip-settled").classList.toggle("active", settledOnly);

  if (!verifiedOnly && !state.fullSnapshotLoaded && !state.loadingFullSnapshot) {
    ensureFullSnapshotLoaded();
  }

  const customState = inspectCustomMaxFlopInput();
  const gasBlocked = isGasAboveSdkCeiling();
  const indexerUrl = getConfiguredIndexerUrl();

  const minersArr = snap.miners || [];
  const totalDiscovered = snap.network?.summary?.discovered_direct_miners ?? minersArr.length;
  const basePool = minersArr.filter((m) => !verifiedOnly || m.probe?.verified);
  const offerCount = basePool.filter((m) => isMinerRouteEligibleNow(m)).length;
  const starterCount = basePool.filter((m) => m.starter_safe === true && isMinerRouteEligibleNow(m)).length;
  const fullCount = basePool.filter((m) => m.offer_probe?.status === "no_capacity").length;
  const countOfferEl = document.getElementById("count-offer");
  const countStarterEl = document.getElementById("count-starter");
  const countFullEl = document.getElementById("count-full");
  if (countOfferEl) countOfferEl.textContent = fmtInt(offerCount);
  if (countStarterEl) countStarterEl.textContent = fmtInt(starterCount);
  if (countFullEl) countFullEl.textContent = fmtInt(fullCount);

  const filteredRaw = minersArr.filter((m) => {
    if (verifiedOnly && !m.probe?.verified) return false;
    if (offerOnly && !isMinerRouteEligibleNow(m)) return false;
    if (starterOnly && !(m.starter_safe === true && isMinerRouteEligibleNow(m))) return false;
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
  const denomTxt = state.fullSnapshotLoaded ? minersArr.length : `${minersArr.length} ok / ${fmtInt(totalDiscovered)}`;
  badge.textContent =
    state.lang === "zh"
      ? `匹配 ${filtered.length} (${denomTxt})`
      : `${filtered.length} matched (${denomTxt})`;

  // Capture focused row action button before DOM update so keyboard/click focus survives 60s refreshes
  const activeEl = document.activeElement;
  const focusedAction = activeEl?.getAttribute?.("data-action") || null;
  const focusedEp = activeEl?.getAttribute?.("data-ep") || null;

  const tbody = document.getElementById("miners-tbody");
  if (!filtered.length) {
    const loadingMsg =
      !verifiedOnly && state.loadingFullSnapshot
        ? state.lang === "zh"
          ? "正在从 R2 按需加载全量目录快照…"
          : "Lazy-loading full unverified directory from R2…"
        : state.lang === "zh"
        ? "无匹配矿工，请放宽筛选条件。"
        : "No miners match current filters.";
    tbody.innerHTML = `<tr class="table-span-row"><td colspan="7" class="empty-state">${escapeHtml(
      loadingMsg
    )}</td></tr>`;
    return;
  }

  const rowsHtml = [];
  const cap = state.showAllRows ? filtered : filtered.slice(0, 60);
  cap.forEach((m) => {
    const score = Math.max(0, Math.min(100, Math.round(Number(m.health_score) || 0)));
    const scoreCls = score >= 80 ? "score-high" : score >= 50 ? "score-mid" : "score-low";
    const probe = m.probe || {};
    const op = m.offer_probe || null;
    const onchain = m.onchain || null;

    const probeTime = probe.checked_at_utc ? ` · ${probe.checked_at_utc.slice(11, 19)}Z` : "";
    let proofHtml;
    if (probe.identity_mismatch || probe.miner_matches_expected === false || m.verification_tier === "identity_mismatch") {
      proofHtml = `<span class="badge badge-crimson">${
        state.lang === "zh" ? "身份不匹配" : "IDENTITY MISMATCH"
      }</span><div class="endpoint-sub">${escapeHtml(probe.error || "miner_identity_mismatch")}</div>`;
    } else if (probe.verified) {
      const lat = probe.latency_ms != null ? `${Math.round(probe.latency_ms)}ms` : "--";
      const ver = probe.image_version ? ` · v${escapeHtml(probe.image_version)}` : "";
      const isCrypto = probe.crypto_verified === true;
      const badgeCls = isCrypto ? "badge-emerald" : "badge-amber";
      const badgeLbl = isCrypto
        ? `sr25519 OK ${lat}`
        : state.lang === "zh"
        ? `仅格式校验 ${lat}`
        : `FORMAT ONLY ${lat}`;
      const selfSignedNote = isCrypto
        ? state.lang === "zh"
          ? "sr25519 自签"
          : "sr25519 self-signed"
        : state.lang === "zh"
        ? "未过验签"
        : "sig unchecked";
      const zdrNote = probe.self_reported_zero_data_retention ? " · ZDR" : "";
      proofHtml = `<span class="badge ${badgeCls}">${escapeHtml(badgeLbl)}</span><div class="endpoint-sub">${escapeHtml(
        selfSignedNote + zdrNote
      )}${ver}${escapeHtml(probeTime)}</div>`;
    } else if (probe.probed) {
      const httpTag = probe.http_status ? `HTTP ${probe.http_status} · ` : "";
      proofHtml = `<span class="badge badge-crimson">${
        state.lang === "zh" ? "探活失败" : "PROBE FAIL"
      }</span><div class="endpoint-sub">${escapeHtml(httpTag + (probe.error || "unreachable"))}</div>`;
    } else {
      proofHtml = `<span class="badge badge-neutral">${
        state.lang === "zh" ? "预算跳过" : "BUDGET SKIPPED"
      }</span>`;
    }

    let escrowHtml = "";
    const gnIdx = m.gn_per_flop_index != null ? `${m.gn_per_flop_index} G_n/FLOP` : "";
    const durSecVal = getMinerOfferDurationSeconds(m);
    const durTag = durSecVal ? `${durSecVal}s` : "";
    const expTag = op?.expiry_block ? `exp #${fmtInt(op.expiry_block)}` : "";
    const subParts = [gnIdx, durTag, expTag].filter(Boolean).join(" · ");
    const staleNow = m.route_eligible === true && isOfferStaleNow(m);

    if (m.dust_quote_warning || op?.status === "dust_quote") {
      escrowHtml = `<span class="badge badge-crimson">${
        state.lang === "zh" ? "粉尘陷阱" : "DUST TRAP"
      } (${fmtFlop(m.min_escrow_flop)} FLOP)</span>
        <div class="endpoint-sub">${
          state.lang === "zh" ? "低于 0.05 FLOP 粉尘下限" : "Below 0.05 FLOP dust floor"
        }</div>`;
    } else if (op?.status === "identity_mismatch") {
      escrowHtml = `<span class="badge badge-crimson">${
        state.lang === "zh" ? "跨工件不匹配" : "OFFER MISMATCH"
      }</span>
        <div class="endpoint-sub">${escapeHtml(op.error || "cross_artifact_mismatch")}</div>`;
    } else if (op?.status === "unverified_expiry") {
      escrowHtml = `<span class="badge badge-crimson">${
        state.lang === "zh" ? "终局头异常" : "HEAD UNTRUSTED"
      }</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "终局块未核验 · 禁路由" : "Expiry unverified"}</div>`;
    } else if (op?.status === "no_capacity") {
      const refPrice = m.min_escrow_flop != null ? ` · ref ${fmtFlop(m.min_escrow_flop)} FLOP` : "";
      escrowHtml = `<span class="badge badge-crimson">503 FULL (${state.lang === "zh" ? "满载" : "No Slots"})</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "当前无空闲槽位" : "no free capacity"}${escapeHtml(
        refPrice
      )}</div>`;
    } else if (op?.status === "rate_limited") {
      escrowHtml = `<span class="badge badge-amber">429 (${state.lang === "zh" ? "限流" : "Rate Limit"})</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "接口限流（非满载）" : "HTTP 429 rate limited"}</div>`;
    } else if (op?.status === "service_unavailable") {
      escrowHtml = `<span class="badge badge-amber">503 (${state.lang === "zh" ? "维护" : "Unavail"})</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "维护/反代 503（非满载）" : "503 maint/proxy"}</div>`;
    } else if (op?.status === "expired_offer") {
      escrowHtml = `<span class="badge badge-crimson">${
        state.lang === "zh" ? "报价已过期" : "EXPIRED OFFER"
      }</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "expiry <= 终局区块" : "expiry <= finalized block"}</div>`;
    } else if (op?.status === "invalid_signature") {
      escrowHtml = `<span class="badge badge-crimson">${
        state.lang === "zh" ? "报价签名无效" : "BAD OFFER SIG"
      }</span>
        <div class="endpoint-sub">${state.lang === "zh" ? "报价 sr25519 验签失败" : "sr25519 verify failed"}</div>`;
    } else if (staleNow) {
      escrowHtml = `<span class="badge badge-amber">${
        state.lang === "zh" ? "陈旧 · 待同步" : "STALE · SYNC"
      }</span>
        <div class="endpoint-sub">${fmtFlop(m.min_escrow_flop)} FLOP · ${
        state.lang === "zh" ? "报价超 8m/临近过期" : "quote aged/expiring"
      }</div>`;
    } else if (isMinerRouteEligibleNow(m)) {
      const cls = m.starter_safe ? "badge-emerald" : "badge-cobalt";
      escrowHtml = `<span class="badge ${cls}">${fmtFlop(m.min_escrow_flop)} FLOP · ${
        state.lang === "zh" ? "可路由" : "ELIGIBLE"
      }</span>
        <div class="endpoint-sub">${escapeHtml(subParts || "sr25519 cross-verified")}</div>`;
    } else if (m.min_escrow_flop != null) {
      escrowHtml = `<span class="badge badge-neutral">${fmtFlop(m.min_escrow_flop)} FLOP · ${
        state.lang === "zh" ? "仅目录" : "DIR ONLY"
      }</span>
        <div class="endpoint-sub">${escapeHtml(
          subParts || (state.lang === "zh" ? "未经实时验签" : "unverified directory quote")
        )}</div>`;
    } else {
      escrowHtml = `<span class="badge badge-neutral">${state.lang === "zh" ? "未报价" : "Unlisted"}</span>`;
    }

    let onchainHtml = `<span class="endpoint-sub">--</span>`;
    if (onchain && onchain.settled_24h != null) {
      const dr = onchain.done_rate_24h != null ? Math.round(Number(onchain.done_rate_24h) * 100) : null;
      const sr = onchain.success_rate_24h != null ? Math.round(Number(onchain.success_rate_24h) * 100) : null;
      const rawPct = dr != null ? dr : sr;
      const clampedPct = rawPct != null && Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : null;
      const primaryLabel = dr != null ? "done" : "ok";
      const barCls = clampedPct != null && clampedPct >= 75 ? "" : clampedPct != null && clampedPct >= 50 ? "warn" : "bad";
      const secondaryTxt = dr != null && sr != null && dr !== sr ? ` · ok ${sr}%` : "";
      onchainHtml = `
        <div>
          ${
            clampedPct != null
              ? `<span class="progress-track"><span class="progress-fill ${barCls}" style="width:${clampedPct}%"></span></span><strong class="mono">${clampedPct}%</strong> <span class="endpoint-sub">${primaryLabel}</span>`
              : ""
          }
        </div>
        <div class="endpoint-sub">${fmtInt(onchain.settled_24h)} / ${fmtInt(onchain.opened_24h)}${escapeHtml(
        secondaryTxt
      )}</div>
      `;
    }

    const cliCmd = buildDynamicCli(m);
    const sourcesHtml = (m.sources || [])
      .map((s) => `<span class="badge badge-neutral">${escapeHtml(s)}</span>`)
      .join(" ");
    const regTag = `<span class="badge badge-neutral" title="Self-signed sr25519 verified; registry_verified=false">reg:unverified</span>`;

    const epClean = escapeHtml(String(m.endpoint || "").replace(/^https:\/\//, ""));
    const offerBadge = isMinerRouteEligibleNow(m) ? ` <span class="badge badge-cobalt">--via offer</span>` : "";
    const moeBadge = m.is_moe_low_gn
      ? ` <span class="badge badge-crimson">${state.lang === "zh" ? "MoE 低权" : "MoE Low G_n"}</span>`
      : "";
    const gnText = m.gn_per_token != null ? `${m.gn_per_token} G_n/tok` : "";
    const capText = m.recommended_max_tokens ? `≤${m.recommended_max_tokens} tok` : "";
    const modelMeta = [m.precision || "BF16", gnText, capText].filter(Boolean).join(" · ");

    const modelHtml = m.model
      ? `<div class="mono">${escapeHtml(m.model)}</div>
         <div class="endpoint-sub">${escapeHtml(modelMeta)}${offerBadge}${moeBadge}</div>`
      : `<span class="endpoint-sub">--</span>`;

    let blockedLabel;
    if (!indexerUrl && isMinerRouteEligibleNow(m)) {
      blockedLabel = state.lang === "zh" ? "未配置 Indexer·禁发" : "Blocked: No Indexer";
    } else if (!customState.valid && isMinerRouteEligibleNow(m)) {
      blockedLabel = state.lang === "zh" ? "--max-flop 非法" : "Invalid --max-flop";
    } else if (
      customState.hasCustom &&
      customState.valid &&
      customState.value < Number(m.min_escrow_flop) &&
      isMinerRouteEligibleNow(m)
    ) {
      blockedLabel =
        state.lang === "zh"
          ? `低于报价 (${fmtFlop(m.min_escrow_flop)})`
          : `< minEscrow (${fmtFlop(m.min_escrow_flop)})`;
    } else if (staleNow) {
      blockedLabel = state.lang === "zh" ? "报价陈旧·待同步" : "Stale · Sync";
    } else if (m.verification_tier === "identity_mismatch" || op?.status === "identity_mismatch") {
      blockedLabel = state.lang === "zh" ? "身份不匹配·已拦截" : "Blocked: Mismatch";
    } else if (op?.status === "no_capacity") {
      blockedLabel = state.lang === "zh" ? "503 满载·只读" : "Read-only: FULL";
    } else if (op?.status === "rate_limited") {
      blockedLabel = state.lang === "zh" ? "429 限流·只读" : "Read-only: 429";
    } else if (snap.network?.finalized_head_trusted !== true || state.manifestConsistencyOk === false) {
      blockedLabel = state.lang === "zh" ? "终局头异常·禁发" : "Paused: RPC";
    } else {
      blockedLabel = state.lang === "zh" ? "只读·无可用 Offer" : "Read-only";
    }

    const copyBtnCls = gasBlocked && !quoteChecked ? "btn btn-sm btn-amber" : "btn btn-sm btn-emerald";
    const copyBtnTxt =
      gasBlocked && !quoteChecked
        ? state.lang === "zh"
          ? "Gas>50× · 仅预检"
          : "Gas>50× · Quote"
        : `${dict.btnCopy} CLI`;
    const isExpanded = state.expandedRow === m.endpoint;
    const epAttr = escapeHtml(m.endpoint);

    const actionHtml = cliCmd
      ? `<div class="row-actions">
           <button class="${copyBtnCls}" type="button" data-action="copy-cli" data-ep="${epAttr}" aria-label="${escapeHtml(
          `${copyBtnTxt} ${m.endpoint}`
        )}">${escapeHtml(copyBtnTxt)}</button>
           <button class="btn btn-sm" type="button" data-action="toggle-cli" data-ep="${epAttr}" aria-expanded="${
          isExpanded ? "true" : "false"
        }" aria-label="${escapeHtml(
          state.lang === "zh" ? `展开或收起 ${m.endpoint} 命令预览` : `Toggle CLI preview for ${m.endpoint}`
        )}">${isExpanded ? "−" : "+"}</button>
         </div>`
      : `<span class="endpoint-sub">${escapeHtml(blockedLabel)}</span>`;

    rowsHtml.push(`
      <tr>
        <td data-label="${escapeHtml(dict.thScore)}"><span class="score-pill ${scoreCls}">${score}</span></td>
        <td data-label="${escapeHtml(dict.thEndpoint)}">
          <div class="endpoint-cell">
            <span class="endpoint-url">${epClean}</span>
            <div class="endpoint-sub">
              <span>${escapeHtml(shortAddr(m.miner))}</span>
              ${sourcesHtml}
              ${regTag}
            </div>
          </div>
        </td>
        <td data-label="${escapeHtml(dict.thModel)}">${modelHtml}</td>
        <td data-label="${escapeHtml(dict.thProof)}">${proofHtml}</td>
        <td data-label="${escapeHtml(dict.thEscrow)}">${escrowHtml}</td>
        <td data-label="${escapeHtml(dict.thOnchain)}">${onchainHtml}</td>
        <td data-label="${escapeHtml(dict.thAction)}">${actionHtml}</td>
      </tr>
    `);

    if (isExpanded && cliCmd) {
      const cliVer =
        state.upstream?.compatibility?.cli_command_tested ||
        state.policy?.compatibility?.cli_command_tested_version ||
        "0.14.0";
      const displayCmd = gasBlocked && !quoteChecked ? buildDynamicCli(m, true) || cliCmd : cliCmd;
      const advisory =
        gasBlocked && !quoteChecked
          ? state.lang === "zh"
            ? `链上 nextFeeMultiplier > 50×：SDK 默认会拒绝正式开单，上方预览已自动附带 --quote 免签名费用预检；请待费率回落 ≤50× 后再执行正式交易。`
            : `nextFeeMultiplier > 50×: SDK pre-open fee guard refuses live opens. Preview switched to --quote dry-run; wait for ≤50× before locking escrow.`
          : state.lang === "zh"
          ? `CLI v${cliVer} 实操说明：命令已自动注入无信任签名报价镜像 --indexer ${indexerUrl}（CLI 会在本地重验矿工 sr25519 签名并上链核验 usedOfferNonces），所有动态参数均经 POSIX 转义。`
          : `CLI v${cliVer} ready: pre-configured with trustless offer mirror --indexer ${indexerUrl} (CLI locally verifies miner sr25519 signature & on-chain usedOfferNonces).`;
      rowsHtml.push(`
        <tr class="cmd-preview-row">
          <td colspan="7">
            <div class="cmd-box">
              <code>${escapeHtml(displayCmd)}</code>
              <button class="${copyBtnCls}" type="button" data-action="copy-cli" data-ep="${epAttr}">${escapeHtml(
        dict.btnCopy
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
      <tr class="table-span-row">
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

  if (focusedAction && focusedEp) {
    const candidates = tbody.querySelectorAll(`button[data-action="${focusedAction}"]`);
    for (let i = 0; i < candidates.length; i += 1) {
      if (candidates[i].getAttribute("data-ep") === focusedEp) {
        candidates[i].focus({ preventScroll: true });
        break;
      }
    }
  }
}

/* ---------- Module 2: Model Crowding & Dec 9 Compute Weight Radar ---------- */
function renderCrowding() {
  const models = state.modelsLiveOverride || state.snapshot?.models || [];
  const container = document.getElementById("crowding-list");
  const srcBadge = document.getElementById("crowding-source-badge");
  if (srcBadge && !state.modelsLiveOverride) {
    const isFallback = models.some(
      (m) => m.source === "static_registry_fallback" || m.crowding_tier === "registry_direct_only"
    );
    srcBadge.className = isFallback ? "badge badge-amber" : "badge badge-neutral";
    srcBadge.textContent = isFallback
      ? state.lang === "zh"
        ? "三级静态注册表兜底"
        : "Tier-3 Static Registry"
      : state.dataSource === "r2"
      ? "R2 Snapshot"
      : "Local Snapshot";
  }

  if (!models.length) {
    container.innerHTML = `<div class="empty-state">${
      state.lang === "zh" ? "暂无模型目录遥测数据。" : "No model telemetry available."
    }</div>`;
    return;
  }

  const totalGwMiners = models.reduce((acc, m) => acc + (Number(m.miners) || 0), 0);
  const maxMiners = Math.max(1, ...models.map((m) => Number(m.miners) || 0));

  container.innerHTML = models
    .map((m) => {
      const mCount = Number(m.miners) || 0;
      const isNoDenom = totalGwMiners === 0 || mCount === 0 || m.crowding_tier === "registry_direct_only";
      const tier = isNoDenom ? "no_gateway_denom" : m.crowding_tier || "moderately_crowded";

      let barCls = "moderate";
      let badgeCls = "badge-amber";
      let tierLabel = state.lang === "zh" ? "中等竞争" : "Moderately Crowded";

      if (tier === "no_gateway_denom") {
        barCls = "zero";
        badgeCls = "badge-neutral";
        tierLabel =
          totalGwMiners === 0
            ? state.lang === "zh"
              ? "网关 503 · 无竞争度分母"
              : "Gateway 503 · No Denominator"
            : state.lang === "zh"
            ? "0 网关节点 · 仅注册表"
            : "0 Gateway Miners";
      } else if (tier === "severely_crowded") {
        barCls = "crowded";
        badgeCls = "badge-crimson";
        tierLabel = state.lang === "zh" ? "重度拥挤红海" : "Severely Crowded";
      } else if (tier === "underserved_niche") {
        barCls = "niche";
        badgeCls = "badge-cobalt";
        tierLabel = state.lang === "zh" ? "稀缺小众池" : "Underserved Niche";
      }

      const widthPct = isNoDenom ? 0 : Math.min(100, Math.max(2, Math.round((mCount / maxMiners) * 100)));
      const priceStr = m.flop_per_1m_tokens != null ? `${Number(m.flop_per_1m_tokens).toFixed(2)} FLOP/1M` : "--";
      const gnStr = m.gn_per_token != null ? `${m.gn_per_token} G_n/tok` : "--";
      const vramStr = m.min_vram_gb != null ? `≥${m.min_vram_gb}GB VRAM` : "";
      const directVerified = m.verified_direct_miners != null ? m.verified_direct_miners : 0;
      const offerAvail = m.offer_available_miners != null ? m.offer_available_miners : 0;
      const minEsc = m.min_live_escrow_flop != null ? ` · min ${fmtFlop(m.min_live_escrow_flop)} FLOP` : "";
      const moeBadge = m.is_moe_low_gn
        ? ` <span class="badge badge-crimson">${
            state.lang === "zh" ? `MoE 低权 (${m.gn_per_token} G_n/tok)` : `MoE Low (${m.gn_per_token} G_n/tok)`
          }</span>`
        : "";

      const metaParts = [m.precision || "BF16", gnStr, vramStr, priceStr].filter(Boolean).join(" · ");
      const shareStr = totalGwMiners > 0 ? `${(Number(m.share_pct) || 0).toFixed(2)}%` : "--";

      return `
        <div class="crowding-item">
          <div>
            <div class="model-name">${escapeHtml(m.id)}${moeBadge}</div>
            <div class="model-meta">${escapeHtml(metaParts)}</div>
          </div>
          <div class="bar-wrap">
            <div class="bar-header">
              <span><strong>${fmtInt(mCount)}</strong> ${
        state.lang === "zh" ? "台网关矿工" : "gateway miners"
      } (${escapeHtml(shareStr)})</span>
              <span class="badge ${badgeCls}">${escapeHtml(tierLabel)}</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${barCls}" style="width:${widthPct}%"></div>
            </div>
          </div>
          <div class="crowding-stats">
            <div>TPM: <strong>${totalGwMiners > 0 ? fmtCompact(m.capacity_tpm) : "--"}</strong></div>
            <div>${state.lang === "zh" ? "直连验签" : "Verified"}: <strong>${fmtInt(directVerified)}</strong></div>
            <div>Live Offer: <strong>${fmtInt(offerAvail)}</strong>${escapeHtml(minEsc)}</div>
          </div>
        </div>
      `;
    })
    .join("");
}

/* ---------- Live Browser CORS Fetch (Gateway + Faucet Only, Zero Arbitrary Miner POSTs) ---------- */
async function refreshLiveFromBrowser() {
  const btn = document.getElementById("btn-refresh-models");
  if (btn) btn.disabled = true;

  try {
    const nowUtc = new Date().toISOString();
    const [mRes, fRes] = await Promise.allSettled([
      fetch(GATEWAY_MODELS_URL, { cache: "no-store", headers: { Accept: "application/json" } }),
      fetch(FAUCET_LIMITS_URL, { cache: "no-store", headers: { Accept: "application/json" } }),
    ]);

    const updatedParts = [];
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
          state.snapshot?.protocol_economics?.onchain_agent_voucher_per_gn ??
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
          total === 0 || r.miners === 0
            ? "registry_direct_only"
            : r.miners <= 5
            ? "underserved_niche"
            : r.share_pct >= 35
            ? "severely_crowded"
            : "moderately_crowded";
      });
      raw.sort((a, b) => b.miners - a.miners || a.id.localeCompare(b.id));
      state.modelsLiveOverride = raw;
      const badge = document.getElementById("crowding-source-badge");
      if (badge) {
        badge.className = "badge badge-emerald";
        badge.textContent = `CORS ${nowUtc.slice(11, 19)}Z`;
      }
      updatedParts.push("Gateway /v1/models");
    }

    if (fRes.status === "fulfilled" && fRes.value.ok) {
      const fp = await fRes.value.json();
      const daily = fp.faucet?.dailyCap;
      const lim = daily && Number.isFinite(Number(daily.limitFlop)) && Number(daily.limitFlop) > 0 ? Number(daily.limitFlop) : null;
      const used = daily && Number.isFinite(Number(daily.usedFlop)) && Number(daily.usedFlop) >= 0 ? Number(daily.usedFlop) : null;
      const sm = fp.sponsor?.miner || {};
      state.faucetLiveOverride = {
        checked_at_utc: nowUtc,
        signing_held: Boolean(fp.faucet?.signingHeld),
        daily_limit_flop: lim,
        daily_used_flop: used,
        daily_utilization_pct: lim && used != null ? Number(((used / lim) * 100).toFixed(2)) : null,
        miner_sponsor_status: sm.status || null,
        miner_sponsor_reason: sm.reason || null,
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
        ? (state.lang === "zh" ? "网关直连刷新: " : "Browser CORS refreshed: ") + updatedParts.join(" + ")
        : state.lang === "zh"
        ? "上游接口返回异常，保留当前 R2 快照"
        : "Upstream unavailable — keeping R2 snapshot"
    );
  } catch {
    showToast(state.lang === "zh" ? "网关直连受限，保留当前 R2 快照" : "CORS fetch failed — keeping R2 snapshot");
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- Module 3A: Dec 9 Role-Aware Compute vs Escrow Voucher Simulator ---------- */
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

  const econ = state.snapshot?.protocol_economics || {};
  const liveAgentCoeff = Number(econ.onchain_agent_voucher_per_gn) || 2e-8;
  const liveMinerCoeff = Number(econ.onchain_miner_voucher_per_gn) || 1.7e-8;
  const specVer = state.snapshot?.network?.runtime?.spec_version || econ.onchain_voucher_runtime || "--";
  const finBlock = state.snapshot?.network?.finalized_block;

  const roleEl = document.getElementById("vsim-role");
  const presetEl = document.getElementById("vsim-price-preset");
  const customEl = document.getElementById("vsim-price-custom");
  const modeBadge = document.getElementById("vsim-mode-badge");
  const role = roleEl?.value || "agent_live";

  let fixedPrice;
  if (role === "agent_live") {
    fixedPrice = liveAgentCoeff;
    if (presetEl) {
      presetEl.value = "2e-8";
      presetEl.disabled = true;
    }
    if (customEl) customEl.setAttribute("hidden", "");
    if (modeBadge) {
      modeBadge.className = "badge badge-emerald";
      modeBadge.textContent =
        state.lang === "zh"
          ? `链上实装 · RT ${specVer}${finBlock ? ` #${fmtInt(finBlock)}` : ""}`
          : `Chain Live · RT ${specVer}`;
    }
  } else if (role === "miner_live") {
    fixedPrice = liveMinerCoeff;
    if (presetEl) {
      presetEl.value = "1.7e-8";
      presetEl.disabled = true;
    }
    if (customEl) customEl.setAttribute("hidden", "");
    if (modeBadge) {
      modeBadge.className = "badge badge-emerald";
      modeBadge.textContent =
        state.lang === "zh"
          ? `链上 85% · RT ${specVer}${finBlock ? ` #${fmtInt(finBlock)}` : ""}`
          : `Chain 85% · RT ${specVer}`;
    }
  } else {
    if (presetEl) presetEl.disabled = false;
    const presetVal = presetEl?.value || "1e-8";
    if (customEl) {
      if (presetVal === "custom") customEl.removeAttribute("hidden");
      else customEl.setAttribute("hidden", "");
    }
    fixedPrice =
      presetVal === "custom"
        ? Math.max(1e-12, Number(customEl?.value) || 2e-8)
        : Math.max(1e-12, Number(presetVal) || 1e-8);
    if (modeBadge) {
      modeBadge.className = "badge badge-amber";
      modeBadge.textContent = state.lang === "zh" ? "用户假设情景" : "User Scenario";
    }
  }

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
  document.getElementById("vsim-price-hint").textContent = `${fixedPrice.toExponential(2)} / G_n`;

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
  finalVal.textContent = `${finalVoucher < 0.01 ? finalVoucher.toFixed(6) : finalVoucher.toFixed(4)} Voucher`;

  const warnEl = document.getElementById("vsim-timeout-warn");
  if (model.is_moe_low_gn) {
    warnEl.className = "note-callout danger callout-tight";
    warnEl.textContent =
      state.lang === "zh"
        ? `MoE 算力陷阱：${model.id} 仅 ${gnPerTok} G_n/tok，同等 token 下算力产出不到 Qwen3-14B (30 G_n/tok) 的 1/4！`
        : `MoE trap: ${model.id} yields only ${gnPerTok} G_n/tok — less than 1/4 of Qwen3-14B (30 G_n/tok) for identical tokens.`;
  } else if (outputTok > safeCap) {
    warnEl.className = "note-callout danger callout-tight";
    warnEl.textContent =
      state.lang === "zh"
        ? `单轮超时预警：当前输出 ${outputTok} tokens 超过 ${model.id} 建议安全线 (${safeCap})，易撞 60 秒单轮上限导致会话失败。`
        : `60s turn-timeout risk: ${outputTok} output tokens exceeds the calibrated ${safeCap}-token safe cap for ${model.id}.`;
  } else if (turns > 1) {
    const compoundRate = Math.round(Math.pow(0.9, turns) * 1000) / 10;
    warnEl.className = "note-callout warn callout-tight";
    warnEl.textContent =
      state.lang === "zh"
        ? `多轮复合风险：若单轮成功率 90%，${turns} 轮全部成功的概率降至 ${compoundRate}%，需先确认同通道部分结算与缓存计量规则。`
        : `Multi-turn risk: at 90% per-turn reliability, ${turns} sequential turns drop to ${compoundRate}% end-to-end completion.`;
  } else {
    warnEl.className = "note-callout callout-tight";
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
  document.getElementById("vsim-out-compute").textContent = `${computeVoucher.toFixed(6)} (cap ${escrow.toFixed(2)})`;
  document.getElementById("vsim-out-cap-gn").textContent = `${fmtCompact(gnToHitCap)} G_n`;
  document.getElementById("vsim-out-gn-per-flop").textContent = `${fmtInt(gnPerFlop)} G_n / FLOP`;
  document.getElementById("vsim-out-vs25").textContent =
    multVs25 >= 1
      ? `${multVs25.toFixed(2)}× (${state.lang === "zh" ? "更省押金" : "better capital efficiency"})`
      : `${multVs25.toFixed(2)}× (${state.lang === "zh" ? "押金溢价偏高" : "higher escrow burn"})`;
}

/* ---------- Module 3B: Scenario-Gated Miner ROI & Normalized Agent Pool Simulator ---------- */
function renderPresetOptions() {
  const presets = state.snapshot?.roi_constants?.hardware_presets || [];
  const sel = document.getElementById("calc-preset");
  if (!sel) return;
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

  const vField = document.getElementById("field-voucher-price");
  const fField = document.getElementById("field-flop-price");
  if (priceMode === "voucher") {
    vField.removeAttribute("hidden");
    fField.setAttribute("hidden", "");
  } else {
    fField.removeAttribute("hidden");
    vField.setAttribute("hidden", "");
  }

  let hasScenarioPrice = false;
  let effectiveVoucherPrice = 0;
  if (priceMode === "voucher") {
    const rawStr = document.getElementById("calc-voucher-price").value.trim();
    const num = Number(rawStr);
    if (rawStr !== "" && Number.isFinite(num) && num > 0) {
      hasScenarioPrice = true;
      effectiveVoucherPrice = num;
      const impliedFlop = effectiveVoucherPrice / minerPvBase;
      const impliedFdvM = (impliedFlop * rc.year_10_total_supply_flop) / 1e6;
      document.getElementById("hint-implied-fdv").textContent = `Scenario ≈ $${impliedFdvM.toFixed(0)}M Y10`;
    } else {
      document.getElementById("hint-implied-fdv").textContent =
        state.lang === "zh" ? "无实时价 · 需填假设" : "No market price · enter scenario";
    }
  } else {
    const rawStr = document.getElementById("calc-flop-price").value.trim();
    const num = Number(rawStr);
    if (rawStr !== "" && Number.isFinite(num) && num > 0) {
      hasScenarioPrice = true;
      effectiveVoucherPrice = num * minerPvSelected;
      document.getElementById("hint-pv-profile").textContent = `PV=${minerPvSelected.toFixed(
        3
      )} → $${effectiveVoucherPrice.toFixed(4)}/v`;
    } else {
      document.getElementById("hint-pv-profile").textContent = `PV=${minerPvSelected.toFixed(3)}`;
    }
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
    const totalNetH100e = Math.max(myH100e, (activeMiners - gpuCount) * rc.network_avg_h100e_per_miner + myH100e);
    myShare = Math.min(1.0, myH100e / totalNetH100e);
  }

  const dailyVouchers = dailyPool * myShare;
  const beVoucher = dailyVouchers > 0 ? dailyCost / dailyVouchers : Infinity;
  const goVoucher = beVoucher * rc.go_roi_multiple_threshold;
  const beFlop = beVoucher / minerPvBase;
  const beFdvM = (beFlop * rc.year_10_total_supply_flop) / 1e6;

  const isBlocked = preset && preset.testnet_supported === false;
  const banner = document.getElementById("verdict-banner");
  const wordEl = document.getElementById("verdict-word");
  const ratioEl = document.getElementById("verdict-ratio");

  if (isBlocked) {
    banner.className = "verdict-banner no-go";
    wordEl.textContent = "BLOCKED (CUDA ONLY)";
    ratioEl.textContent = "--";
  } else if (!hasScenarioPrice) {
    banner.className = "verdict-banner hold";
    wordEl.textContent = state.lang === "zh" ? "需输入假设单价" : "ENTER SCENARIO PRICE";
    ratioEl.textContent = "--";
  } else {
    const dailyRev = dailyVouchers * effectiveVoucherPrice;
    const ratio = dailyCost > 0 ? dailyRev / dailyCost : dailyRev > 0 ? Infinity : 0;
    if (ratio >= rc.go_roi_multiple_threshold) {
      banner.className = "verdict-banner go";
      wordEl.textContent = state.lang === "zh" ? "情景 ≥1.5x (SCENARIO)" : "SCENARIO ≥1.5x";
    } else if (ratio >= 1.0) {
      banner.className = "verdict-banner hold";
      wordEl.textContent = state.lang === "zh" ? "情景边际 (1.0–1.5x)" : "SCENARIO MARGINAL";
    } else {
      banner.className = "verdict-banner no-go";
      wordEl.textContent = state.lang === "zh" ? "情景亏损 (<1.0x)" : "SCENARIO DEFICIT";
    }
    ratioEl.textContent = Number.isFinite(ratio) ? `${ratio.toFixed(2)}x` : "∞";
  }

  const noteEl = document.getElementById("preset-compat-note");
  if (preset) {
    noteEl.className = "note-callout callout-tight" + (isBlocked ? " danger" : "");
    noteEl.textContent = state.lang === "zh" ? preset.note_zh : preset.note_en;
  }

  document.getElementById("out-daily-cost").textContent = `${fmtUsd(dailyCost)}/d (${fmtUsd(windowCost)}/${scoringDays}d)`;
  document.getElementById("out-vouchers-day").textContent = `${dailyVouchers.toLocaleString("en-US", {
    maximumFractionDigits: 1,
  })} v/d`;

  if (hasScenarioPrice) {
    const dailyRev = dailyVouchers * effectiveVoucherPrice;
    const dailyNet = dailyRev - dailyCost;
    document.getElementById("out-daily-rev").textContent = `${fmtUsd(dailyRev)}/d`;
    document.getElementById("out-daily-net").textContent = `${fmtSignedUsd(dailyNet)}/d`;
  } else {
    document.getElementById("out-daily-rev").textContent = "--";
    document.getElementById("out-daily-net").textContent = "--";
  }
  document.getElementById("out-be-voucher").textContent = Number.isFinite(beVoucher)
    ? `$${beVoucher.toFixed(5)} / 1.5x $${goVoucher.toFixed(5)}`
    : "--";
  document.getElementById("out-be-fdv").textContent = Number.isFinite(beFlop)
    ? `$${beFlop.toFixed(5)} ($${beFdvM.toFixed(1)}M)`
    : "--";

  const tipEl = document.getElementById("miner-forceack-tip");
  if (tipEl) {
    const gas = state.snapshot?.gas_radar || {};
    const liveFloat =
      gas.status === "ok" && gas.miner_min_float_flop != null
        ? `${Number(gas.miner_min_float_flop).toFixed(2)} FLOP`
        : "--";
    const specVer = state.snapshot?.network?.runtime?.spec_version || "--";
    tipEl.innerHTML =
      state.lang === "zh"
        ? `<strong>minEscrow + forceAck 矿工防亏提示：</strong>仅提高 <code>minEscrow</code> 拦不住低价 <code>force-open</code>，必须同步设置 worker <code>forceAck</code> 门限；在 Runtime ${escapeHtml(
            specVer
          )} 下建议维持活期浮存 &ge; <code>${escapeHtml(liveFloat)}</code> 防止 1010 断流。`
        : `<strong>minEscrow + forceAck Miner Tip:</strong> Raising <code>minEscrow</code> alone does NOT block unprofitable <code>force-open</code> channels — also configure worker <code>forceAck</code> floors and hold &ge; <code>${escapeHtml(
            liveFloat
          )}</code> liquid float under Runtime ${escapeHtml(specVer)}.`;
  }

  const cliPriceArg = hasScenarioPrice ? effectiveVoucherPrice.toFixed(5) : "<SCENARIO_VOUCHER_USD>";
  const h100Flag = shareMode === "h100e" ? ` --h100e-weight ${h100eWeight}` : "";
  const poolFlag = poolShare < 1 ? ` --block-reward-pool-share ${poolShare}` : "";
  const wdFlag = wdHourly > 0 ? ` --watchdog-hourly ${wdHourly}` : "";
  const gpuCntFlag = gpuCount > 1 ? ` --gpu-count ${gpuCount}` : "";
  document.getElementById("out-roi-cli").textContent =
    `python3 flop_roi_model.py --voucher-price ${cliPriceArg} --gpu-hourly ${gpuHourly}${wdFlag}${gpuCntFlag} --active-miners ${activeMiners} --scoring-days ${scoringDays}${h100Flag}${poolFlag}`;
}

function computeAgentRoi() {
  const rc = state.snapshot?.roi_constants;
  if (!rc) return;

  const activeAgents = Math.max(1, Math.round(Number(document.getElementById("agent-active-count").value) || 10000));
  const rawPriceStr = document.getElementById("agent-flop-price").value.trim();
  const parsedPrice = Number(rawPriceStr);
  const hasScenarioPrice = rawPriceStr !== "" && Number.isFinite(parsedPrice) && parsedPrice > 0;
  const vpsMonthly = Math.max(0, Number(document.getElementById("agent-vps-monthly").value) || 0);
  const ownWeight = Math.max(0.1, Number(document.getElementById("agent-reliability").value) || 1.0);

  // Strict normalized weight so pool distribution NEVER exceeds 100% of dailyPool when ownWeight > 1
  const totalWeight = Math.max(ownWeight, Math.max(0, activeAgents - 1) + ownWeight);
  const days = Number(rc.default_scoring_days) || 90;
  const dailyPool = rc.agent_pool_flop / days;
  const dailyGross = dailyPool * (ownWeight / totalWeight);
  const totalGross = dailyGross * days;

  const pv = rc.unlock_pv_factors.agent;
  const spreadRatio = pv.conservative > 0 ? (pv.optimistic / pv.conservative).toFixed(2) + "x" : "--";
  const spreadEl = document.getElementById("agent-spread-val");
  if (spreadEl) spreadEl.textContent = spreadRatio;

  const windowCost = (vpsMonthly / 30) * days;
  const beFlop = totalGross > 0 ? windowCost / (totalGross * pv.base) : Infinity;

  document.getElementById("out-agent-gross").textContent = `${dailyGross.toLocaleString("en-US", {
    maximumFractionDigits: 1,
  })}/d · ${fmtInt(totalGross)} Voucher`;
  document.getElementById("out-agent-cost").textContent = `${fmtUsd(windowCost)} / BE $${
    Number.isFinite(beFlop) ? beFlop.toFixed(6) : "--"
  }`;

  const banner = document.getElementById("agent-verdict-banner");
  const word = document.getElementById("agent-verdict-word");

  if (!hasScenarioPrice) {
    banner.className = "verdict-banner hold";
    word.textContent = state.lang === "zh" ? "需输入假设单价" : "ENTER SCENARIO PRICE";
    document.getElementById("out-agent-base-pv").textContent = `-- (PV=${pv.base.toFixed(3)})`;
    document.getElementById("out-agent-range-pv").textContent = `-- (${pv.conservative.toFixed(3)}~${pv.optimistic.toFixed(
      3
    )})`;
    return;
  }

  const pvBase = totalGross * parsedPrice * pv.base;
  const pvCons = totalGross * parsedPrice * pv.conservative;
  const pvOpt = totalGross * parsedPrice * pv.optimistic;
  const ratio = windowCost > 0 ? pvBase / windowCost : Infinity;

  if (ratio >= 1.5) {
    banner.className = "verdict-banner go";
    word.textContent = state.lang === "zh" ? "情景正现值 (≥1.5x)" : "SCENARIO ≥1.5x";
  } else if (ratio >= 1.0) {
    banner.className = "verdict-banner hold";
    word.textContent = state.lang === "zh" ? "情景边际 (1.0–1.5x)" : "SCENARIO MARGINAL";
  } else {
    banner.className = "verdict-banner no-go";
    word.textContent = state.lang === "zh" ? "情景亏损 (<1.0x)" : "SCENARIO DEFICIT";
  }

  document.getElementById("out-agent-base-pv").textContent = fmtUsd(pvBase);
  document.getElementById("out-agent-range-pv").textContent = `${fmtUsd(pvCons)} ~ ${fmtUsd(pvOpt)}`;
}

function renderPvTable() {
  const pv = state.snapshot?.roi_constants?.unlock_pv_factors;
  if (!pv) return;
  const rows = [
    {
      cohort: state.lang === "zh" ? "Miner Voucher (12 亿)" : "Miner Voucher (1.2B)",
      rule: state.lang === "zh" ? "25% TGE 流动 + 75% 主网 1:1 挖矿解锁" : "25% liquid at TGE + 75% 1:1 earn-to-unlock",
      data: pv.miner,
      insight: state.lang === "zh" ? "流动性最强、底价最硬（25% TGE 流动部分）" : "Highest initial liquidity (25% TGE unlock)",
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
          ? "无算力需求投机者与真实 AI 算力买方之间存在显著折现差"
          : "Wide utility spread between non-users & real AI compute buyers",
    },
    {
      cohort: state.lang === "zh" ? "Validator Grant (12 亿)" : "Validator Grant (1.2B)",
      rule:
        state.lang === "zh"
          ? "0% TGE 流动 + 100% 质押，10 年 120 期月度线性解锁"
          : "0% TGE + 100% bonded, 10-year monthly linear unlock",
      data: pv.validator,
      insight:
        state.lang === "zh" ? "超长久期锁仓，仅适合长期节点运营商" : "10-year duration lockup for long-term operators",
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

/* ---------- Module 5: Anti-Scam Verifier & Diagnostics ---------- */
function updateFullDirButtonLabel() {
  const btn = document.getElementById("btn-load-full-dir");
  if (!btn) return;
  const dict = I18N[state.lang];
  if (state.fullSnapshotLoaded) {
    btn.disabled = true;
    btn.textContent = dict.btnFullDirLoaded;
  } else if (state.loadingFullSnapshot) {
    btn.disabled = true;
    btn.textContent = state.lang === "zh" ? "加载中…" : "Loading…";
  } else {
    btn.disabled = false;
    btn.textContent = dict.btnLoadFullDir;
  }
}

function renderSecurityAndDiagnostics() {
  updateFullDirButtonLabel();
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
        <code>${escapeHtml(shortAddr(s.address))} (${escapeHtml(s.address)})</code>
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
          <div class="mono endpoint-sub">${escapeHtml(it.detail)}</div>
          ${it.error ? `<div class="endpoint-sub" style="color:var(--crimson);">${escapeHtml(it.error)}</div>` : ""}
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
        ? `高危假币警报：命中已知非官方 ${matchedScam.chain} 假 $FLOP 合约 (${matchedScam.address}) — ${matchedScam.label}！严禁交易或授权！`
        : `CRITICAL SCAM MATCH: Known unofficial ${matchedScam.chain} fake $FLOP contract (${matchedScam.address}) — DO NOT INTERACT.`;
    return;
  }

  if (lower.endsWith("pump") && raw.length >= 32) {
    out.className = "verify-result danger";
    out.textContent =
      state.lang === "zh"
        ? "高危警告：检测到 Solana Pump.fun 合约特征。官方明确当前无主网 $FLOP 代币，任何 DEX 交易对均为仿盘诈骗！"
        : "HIGH RISK: Looks like a Solana Pump.fun contract. Official docs confirm NO mainnet $FLOP token exists yet.";
    return;
  }

  if (/(discord\.gg|t\.me|telegram\.me|reddit\.com|medium\.com)/i.test(lower)) {
    out.className = "verify-result danger";
    out.textContent =
      state.lang === "zh"
        ? "高危警告：@flop_labs 官方明确声明没有任何官方 Discord、Telegram、Reddit 或 Medium 社群！"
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
        ? `官方白名单匹配：${host} 属于 flop.finance/official/ 核验官方域名范围（仍请注意核对浏览器完整拼写）。`
        : `VERIFIED OFFICIAL DOMAIN: ${host} matches the flop.finance/official/ whitelist.`;
    return;
  }

  out.className = "verify-result warn";
  out.textContent =
    state.lang === "zh"
      ? `未在官方白名单中：${host} 不属于官方核心域名（可能是社区矿工或第三方工具，严禁输入助记词、私钥或 evidence.key，警惕派单/代理钓鱼站！）。`
      : `UNLISTED: ${host} is not in the official domain list. NEVER enter mnemonics, private keys, or evidence.key — beware third-party order-referral/proxy phishing sites!`;
}

/* ---------- Module 4: Official Releases, Runtime Compatibility & Whitelisted Issue Radar ---------- */
function safeOfficialUrl(url) {
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;
    if (host === "github.com" && /^\/flop-labs\/[A-Za-z0-9._-]+(\/|$)/.test(path)) {
      return parsed.toString();
    }
    if (host === "www.npmjs.com" && /^\/package\/@flop-labs\/[A-Za-z0-9._-]+(\/|$)/.test(path)) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function renderUpstreamRadar() {
  const compatEl = document.getElementById("compat-strip");
  const issuesEl = document.getElementById("upstream-issues-grid");
  const syncBadge = document.getElementById("upstream-sync-badge");
  if (!compatEl || !issuesEl) return;

  const up = state.upstream || {};
  const polCompat = state.policy?.compatibility || {};
  const upCompat = up.compatibility || {};
  const rt = state.snapshot?.network?.runtime || {};
  const headTrusted = state.snapshot?.network?.finalized_head_trusted === true;

  const cliTested = upCompat.cli_command_tested || polCompat.cli_command_tested_version || "0.14.0";
  const cliLatest = upCompat.cli_latest_published || up.npm?.cli?.version || up.releases?.cli?.version || "--";
  const cliOutdated = Boolean(upCompat.cli_update_available);

  const sdkInstalled = upCompat.sdk_verifier_installed || polCompat.sdk_verifier_installed_version || "0.19.0";
  const sdkLatest = upCompat.sdk_latest_published || up.npm?.sdk?.version || up.releases?.sdk?.version || "--";
  const sdkOutdated = Boolean(upCompat.sdk_update_available);

  const specVer = rt.spec_version != null ? String(rt.spec_version) : "--";
  const rtCompat = rt.compatibility || "unknown";

  const cmdTitle = document.getElementById("cmd-builder-title");
  if (cmdTitle) {
    cmdTitle.textContent =
      state.lang === "zh"
        ? `CLI 生成器 (tested @flop-labs/cli@${cliTested} · RT ${specVer} · 仅 route_eligible):`
        : `CLI Builder (tested @flop-labs/cli@${cliTested} · RT ${specVer} · route_eligible only):`;
  }

  if (syncBadge) {
    if (up.fetched_at_utc) {
      syncBadge.className = up.degraded ? "badge badge-amber" : "badge badge-emerald";
      syncBadge.textContent = `${up.degraded ? "DEGRADED" : "SYNCED"} · ${up.fetched_at_utc}`;
    } else {
      syncBadge.className = "badge badge-neutral";
      syncBadge.textContent = state.lang === "zh" ? "本地策略基线" : "LOCAL POLICY BASELINE";
    }
  }

  const cliRelUrl = safeOfficialUrl(up.releases?.cli?.html_url || up.npm?.cli?.url);
  const sdkRelUrl = safeOfficialUrl(up.releases?.sdk?.html_url || up.npm?.sdk?.url);

  compatEl.innerHTML = `
    <div class="compat-card">
      <div class="compat-card-head">
        <span>@flop-labs/cli</span>
        <span class="badge ${cliOutdated ? "badge-amber" : "badge-emerald"}">${
    cliOutdated ? (state.lang === "zh" ? "上游已更新" : "UPDATE AVAIL") : "ALIGNED"
  }</span>
      </div>
      <div class="compat-card-val">${escapeHtml(cliLatest)} <span class="endpoint-sub">latest</span></div>
      <div class="compat-card-sub">${
        state.lang === "zh" ? "命令实测基线" : "CLI tested"
      }: <code>v${escapeHtml(cliTested)}</code>${
    cliRelUrl ? ` · <a href="${escapeHtml(cliRelUrl)}" target="_blank" rel="noopener noreferrer">Release ↗</a>` : ""
  }</div>
    </div>

    <div class="compat-card">
      <div class="compat-card-head">
        <span>@flop-labs/sdk</span>
        <span class="badge ${sdkOutdated ? "badge-amber" : "badge-emerald"}">${
    sdkOutdated ? (state.lang === "zh" ? "上游已更新" : "UPDATE AVAIL") : "ALIGNED"
  }</span>
      </div>
      <div class="compat-card-val">${escapeHtml(sdkLatest)} <span class="endpoint-sub">latest</span></div>
      <div class="compat-card-sub">${
        state.lang === "zh" ? "验签依赖已装" : "Verifier installed"
      }: <code>v${escapeHtml(sdkInstalled)}</code>${
    sdkRelUrl ? ` · <a href="${escapeHtml(sdkRelUrl)}" target="_blank" rel="noopener noreferrer">Release ↗</a>` : ""
  }</div>
    </div>

    <div class="compat-card">
      <div class="compat-card-head">
        <span>Chain Runtime</span>
        <span class="badge ${
          rtCompat === "compatible" ? "badge-emerald" : rtCompat === "unverified_new_runtime" ? "badge-crimson" : "badge-amber"
        }">${escapeHtml(rtCompat.toUpperCase())}</span>
      </div>
      <div class="compat-card-val">spec ${escapeHtml(specVer)}</div>
      <div class="compat-card-sub">${
        state.lang === "zh" ? "已适配版本" : "Tested specs"
      }: <code>${escapeHtml(
    (rt.tested_spec_versions || polCompat.tested_runtime_spec_versions || [1014047, 1014049, 1014057, 1014058]).join(", ")
  )}</code></div>
    </div>

    <div class="compat-card">
      <div class="compat-card-head">
        <span>Finalized RPC Head</span>
        <span class="badge ${headTrusted ? "badge-emerald" : "badge-crimson"}">${
    headTrusted ? "TRUSTED" : "UNTRUSTED"
  }</span>
      </div>
      <div class="compat-card-val">#${fmtInt(state.snapshot?.network?.finalized_block)}</div>
      <div class="compat-card-sub">${
        headTrusted
          ? state.lang === "zh"
            ? "同块锚定头 / 运行时 / 费率 · 防回退已开启"
            : "Same-block pinned header/runtime/fee · monotonic"
          : escapeHtml(state.snapshot?.network?.finalized_head_error || "routing fail-closed")
      }</div>
    </div>
  `;

  const issues =
    Array.isArray(up.issues) && up.issues.length
      ? up.issues
      : (state.policy?.upstream_tracker?.tracked_issues || []).map((i) => ({
          ...i,
          state: "unknown",
          updated_at: null,
          comments: null,
          html_url: `https://github.com/flop-labs/network/issues/${i.number}`,
        }));

  if (!issues.length) {
    issuesEl.innerHTML = `<div class="empty-state">${
      state.lang === "zh" ? "未配置白名单追踪议题。" : "No tracked upstream issues configured."
    }</div>`;
    return;
  }

  issuesEl.innerHTML = issues
    .map((it) => {
      const st = String(it.state || "unknown").toLowerCase();
      const stCls = st === "open" ? "badge-emerald" : st === "closed" ? "badge-cobalt" : "badge-neutral";
      const numSafe = Math.max(1, Math.trunc(Number(it.number) || 1));
      const safeLink = safeOfficialUrl(it.html_url) || `https://github.com/flop-labs/network/issues/${numSafe}`;
      const title = state.lang === "zh" ? it.title_zh || `Issue #${numSafe}` : it.title_en || `Issue #${numSafe}`;
      const upd = it.updated_at ? it.updated_at.slice(0, 16).replace("T", " ") + "Z" : "--";
      const cmts = it.comments != null ? `${fmtInt(it.comments)} ${state.lang === "zh" ? "条回复" : "comments"}` : "";
      return `
        <div class="issue-card">
          <div class="issue-card-top">
            <a class="mono" href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">
              <strong>flop-labs/network#${escapeHtml(numSafe)} ↗</strong>
            </a>
            <div class="row-actions">
              <span class="badge badge-neutral">${escapeHtml(it.category || "policy")}</span>
              <span class="badge ${stCls}">${escapeHtml(st.toUpperCase())}</span>
            </div>
          </div>
          <div class="issue-card-title">${escapeHtml(title)}</div>
          <div class="issue-card-meta">
            <span>${state.lang === "zh" ? "最后更新" : "Updated"}: ${escapeHtml(upd)}</span>
            ${cmts ? `<span>· ${escapeHtml(cmts)}</span>` : ""}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderAll() {
  renderKpis();
  renderGasRadar();
  populateRouterFilters();
  renderMinersTable();
  state.lastStaleSignature = computeStaleSignature();
  renderCrowding();
  computeDec9VoucherSim(false);
  computeMinerRoi();
  computeAgentRoi();
  renderPvTable();
  renderUpstreamRadar();
  renderSecurityAndDiagnostics();
}

/* ---------- Event Wiring (Debounced Input, rAF Coalescing & ARIA Keyboard Tabs) ---------- */
let searchDebounceTimer = null;
let filterRafId = null;

function scheduleTableUpdate() {
  if (filterRafId !== null) return;
  filterRafId = window.requestAnimationFrame(() => {
    filterRafId = null;
    renderMinersTable();
    syncUrlState();
  });
}

function bindEvents() {
  document.getElementById("btn-theme-toggle").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    safeWriteStorage("floppulse_theme", state.theme);
    applyTheme();
  });

  document.getElementById("btn-lang-toggle").addEventListener("click", () => {
    state.lang = state.lang === "zh" ? "en" : "zh";
    safeWriteStorage("floppulse_lang", state.lang);
    applyLanguage();
  });

  document.getElementById("btn-live-refresh").addEventListener("click", async () => {
    await pollManifestUpdate(true);
  });
  document.getElementById("btn-refresh-models").addEventListener("click", refreshLiveFromBrowser);
  document.getElementById("meta-freshness-badge")?.addEventListener("click", async () => {
    await pollManifestUpdate(true);
  });

  document.getElementById("btn-share-filter")?.addEventListener("click", () => {
    syncUrlState();
    const url = buildDeepLinkUrl();
    copyText(
      url,
      state.lang === "zh" ? "已复制当前筛选视图分享链接" : "Copied deep-linked filter URL"
    );
  });

  const apiBtn = document.getElementById("btn-toggle-api-drawer");
  const apiDrawer = document.getElementById("api-drawer");
  if (apiBtn && apiDrawer) {
    apiBtn.addEventListener("click", () => {
      const isHidden = apiDrawer.hasAttribute("hidden");
      if (isHidden) {
        apiDrawer.removeAttribute("hidden");
        apiBtn.setAttribute("aria-expanded", "true");
      } else {
        apiDrawer.setAttribute("hidden", "");
        apiBtn.setAttribute("aria-expanded", "false");
      }
    });
  }

  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-copy-target");
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (targetEl) copyText(targetEl.textContent);
    });
  });

  document.getElementById("btn-load-full-dir")?.addEventListener("click", () => {
    ensureFullSnapshotLoaded(true);
  });

  const searchEl = document.getElementById("filter-search");
  if (searchEl) {
    searchEl.addEventListener("input", () => {
      state.showAllRows = false;
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        scheduleTableUpdate();
      }, 150);
    });
  }

  [
    "filter-model",
    "filter-source",
    "filter-sort",
    "filter-verified-only",
    "filter-offer-only",
    "filter-starter-only",
    "filter-hide-full",
    "filter-settled-only",
    "cmd-starter-mode",
    "cmd-quote-mode",
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("change", () => {
      state.showAllRows = false;
      scheduleTableUpdate();
    });
  });

  document.getElementById("cmd-max-flop")?.addEventListener("input", () => {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      scheduleTableUpdate();
    }, 120);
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
      const quoteChecked = document.getElementById("cmd-quote-mode")?.checked || false;
      if (isGasAboveSdkCeiling() && !quoteChecked) {
        const quoteCmd = buildDynamicCli(miner, true);
        if (quoteCmd) {
          copyText(
            quoteCmd,
            state.lang === "zh"
              ? "当前 Gas >50× (SDK 拒开正式单)，已自动复制 --quote 安全预检命令"
              : "Gas >50× (SDK blocks live open) — copied safe --quote dry-run command"
          );
        }
        return;
      }
      const cmd = buildDynamicCli(miner);
      if (cmd) {
        copyText(cmd, state.lang === "zh" ? "已复制 flop session run 命令" : "Copied flop session run command");
      }
    } else if (action === "toggle-cli") {
      state.expandedRow = state.expandedRow === ep ? null : ep;
      renderMinersTable();
    }
  });

  // WAI-ARIA Tabs (Click + ArrowLeft / ArrowRight / Home / End)
  const tabBtns = Array.from(document.querySelectorAll(".tab-btn"));
  tabBtns.forEach((btn, idx) => {
    btn.addEventListener("click", () => {
      activateTab(btn.getAttribute("data-tab"), false);
    });
    btn.addEventListener("keydown", (e) => {
      let nextIdx = null;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabBtns.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabBtns.length) % tabBtns.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabBtns.length - 1;
      if (nextIdx !== null) {
        e.preventDefault();
        activateTab(tabBtns[nextIdx].getAttribute("data-tab"), true);
      }
    });
  });

  // Dec 9 Voucher simulator bindings
  document.getElementById("vsim-model")?.addEventListener("change", () => computeDec9VoucherSim(true));
  document.getElementById("vsim-role")?.addEventListener("change", () => computeDec9VoucherSim(false));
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

  // Scenario price quick-pills
  document.querySelectorAll(".quick-pill[data-miner-vprice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = document.getElementById("calc-voucher-price");
      if (el) {
        el.value = btn.getAttribute("data-miner-vprice");
        computeMinerRoi();
      }
    });
  });
  document.querySelectorAll(".quick-pill[data-miner-fprice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = document.getElementById("calc-flop-price");
      if (el) {
        el.value = btn.getAttribute("data-miner-fprice");
        computeMinerRoi();
      }
    });
  });
  document.querySelectorAll(".quick-pill[data-agent-fprice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const el = document.getElementById("agent-flop-price");
      if (el) {
        el.value = btn.getAttribute("data-agent-fprice");
        computeAgentRoi();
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

  const refPrice = snap.protocol_economics?.onchain_agent_voucher_per_gn ?? snap.protocol_economics?.epoch_price_per_gflop_flop;
  if (refPrice && Number.isFinite(Number(refPrice))) {
    const customEl = document.getElementById("vsim-price-custom");
    if (customEl) customEl.value = Number(refPrice);
  }
}

/* ---------- Tiered Data Plane Fetcher, Consistency Verification & Single-Flight Poller ---------- */
function joinDataUrl(baseUrl, relPath) {
  const cleanBase = String(baseUrl || "./data").replace(/\/+$/, "");
  const cleanRel = String(relPath || "").replace(/^\/+/, "");
  return `${cleanBase}/${cleanRel}`;
}

function isImmutablePath(relPath) {
  return typeof relPath === "string" && IMMUTABLE_SNAPSHOT_RE.test(relPath.replace(/^\/+/, ""));
}

async function fetchJsonWithTimeout(url, timeoutMs = 5000, opts = {}) {
  const { immutable = false, feedKey = null } = opts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const atUtc = new Date().toISOString().slice(11, 19) + "Z";
  try {
    const resp = await fetch(url, {
      cache: immutable ? "force-cache" : "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!resp.ok) {
      const err = new Error(`HTTP ${resp.status}`);
      if (feedKey) {
        state.feedStatus[feedKey] = { ok: false, httpStatus: resp.status, error: err.message, atUtc, url };
      }
      throw err;
    }
    const json = await resp.json();
    if (feedKey) {
      state.feedStatus[feedKey] = { ok: true, httpStatus: resp.status, error: null, atUtc, url };
    }
    return json;
  } catch (err) {
    if (feedKey && !state.feedStatus[feedKey]?.httpStatus) {
      const msg = err?.name === "AbortError" ? `timeout (${timeoutMs}ms)` : String(err?.message || err);
      state.feedStatus[feedKey] = { ok: false, httpStatus: null, error: msg, atUtc, url };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function validateManifestConsistency(manifest, payload, routesPayload = null) {
  if (!manifest || !manifest.snapshot_id) return true;
  if (payload?.snapshot_id && payload.snapshot_id !== manifest.snapshot_id) {
    return false;
  }
  if (routesPayload?.snapshot_id && routesPayload.snapshot_id !== manifest.snapshot_id) {
    return false;
  }
  const mBlock = manifest.finalized_block ?? null;
  const pBlock = payload?.network?.finalized_block ?? null;
  if (mBlock !== pBlock) {
    return false;
  }
  if (routesPayload && (routesPayload.finalized_block ?? null) !== mBlock) {
    return false;
  }
  return true;
}

async function fetchTieredBundle(baseUrl, manifest) {
  const catalogRel = manifest?.files?.catalog;
  const routesRel = manifest?.files?.routes;
  const upRel = manifest?.files?.upstream || "upstream.json";

  if (catalogRel && routesRel) {
    const [catRes, rtRes, upRes] = await Promise.allSettled([
      fetchJsonWithTimeout(joinDataUrl(baseUrl, catalogRel), 6000, {
        immutable: isImmutablePath(catalogRel),
        feedKey: "catalog",
      }),
      fetchJsonWithTimeout(joinDataUrl(baseUrl, routesRel), 7000, {
        immutable: isImmutablePath(routesRel),
        feedKey: "routes",
      }),
      fetchJsonWithTimeout(joinDataUrl(baseUrl, upRel), 5000, {
        immutable: false,
        feedKey: "upstream",
      }),
    ]);

    if (
      catRes.status === "fulfilled" &&
      catRes.value &&
      typeof catRes.value === "object" &&
      rtRes.status === "fulfilled" &&
      rtRes.value &&
      Array.isArray(rtRes.value.routes) &&
      rtRes.value.routes.every((r) => r && typeof r.probe === "object")
    ) {
      const consistent = validateManifestConsistency(manifest, catRes.value, rtRes.value);
      return {
        snapshot: { ...catRes.value, miners: rtRes.value.routes },
        upstream: upRes.status === "fulfilled" ? upRes.value : null,
        fullLoaded: false,
        consistent,
      };
    }
  }

  // Fallback to full snapshot.json if catalog.json is absent or routes schema is pre-v0.4.0
  const snapRel = manifest?.files?.snapshot || "snapshot.json";
  const [snapRes, upRes] = await Promise.allSettled([
    fetchJsonWithTimeout(joinDataUrl(baseUrl, snapRel), 9000, {
      immutable: isImmutablePath(snapRel),
      feedKey: "snapshot",
    }),
    fetchJsonWithTimeout(joinDataUrl(baseUrl, upRel), 5000, {
      immutable: false,
      feedKey: "upstream",
    }),
  ]);
  if (snapRes.status !== "fulfilled" || !snapRes.value || !Array.isArray(snapRes.value.miners)) {
    throw new Error(snapRes.reason?.message || "Invalid snapshot payload");
  }
  const consistent = validateManifestConsistency(manifest, snapRes.value, null);
  return {
    snapshot: snapRes.value,
    upstream: upRes.status === "fulfilled" ? upRes.value : null,
    fullLoaded: true,
    consistent,
  };
}

async function loadTelemetryFromBase(baseUrl, sourceTag) {
  let manifest = null;
  try {
    manifest = await fetchJsonWithTimeout(joinDataUrl(baseUrl, "manifest.json"), 4500, {
      immutable: false,
      feedKey: sourceTag,
    });
  } catch (err) {
    if (sourceTag === "r2") throw err;
    manifest = null;
  }

  const bundle = await fetchTieredBundle(baseUrl, manifest);
  state.manifest = manifest;
  state.snapshot = bundle.snapshot;
  state.upstream = bundle.upstream || state.upstream;
  state.dataSource = sourceTag;
  state.dataBaseUrl = baseUrl;
  state.fullSnapshotLoaded = bundle.fullLoaded;
  state.manifestConsistencyOk = bundle.consistent;
  state.snapshotId = manifest?.snapshot_id || bundle.snapshot.snapshot_id || bundle.snapshot.generated_at_utc;
  state.upstreamCheckedAt = manifest?.upstream_checked_at_utc || state.upstream?.checked_at_utc || null;
}

async function ensureFullSnapshotLoaded(notifyToast = false) {
  if (state.fullSnapshotLoaded || state.loadingFullSnapshot || window.__FLOPPULSE_SNAPSHOT__) return;
  state.loadingFullSnapshot = true;
  updateFullDirButtonLabel();
  try {
    const snapRel = state.manifest?.files?.snapshot || "snapshot.json";
    const fullData = await fetchJsonWithTimeout(joinDataUrl(state.dataBaseUrl, snapRel), 10000, {
      immutable: isImmutablePath(snapRel),
      feedKey: "snapshot",
    });
    if (fullData && Array.isArray(fullData.miners)) {
      if (state.manifest && fullData.snapshot_id && fullData.snapshot_id !== state.manifest.snapshot_id) {
        state.manifestConsistencyOk = false;
        renderTelemetryBanner();
        return;
      }
      state.snapshot = fullData;
      state.fullSnapshotLoaded = true;
      populateRouterFilters();
      renderMinersTable();
      renderDataSourceBadge();
      if (notifyToast) {
        showToast(
          state.lang === "zh"
            ? `已加载全量目录 (${fmtInt(fullData.miners.length)} 台端点)`
            : `Loaded full directory (${fmtInt(fullData.miners.length)} endpoints)`
        );
      }
    }
  } catch (err) {
    showToast(
      state.lang === "zh"
        ? `加载全量目录失败: ${err?.message || "network error"}`
        : `Failed to load full directory: ${err?.message || "network error"}`
    );
  } finally {
    state.loadingFullSnapshot = false;
    updateFullDirButtonLabel();
  }
}

async function pollManifestUpdate(manual = false) {
  if (window.__FLOPPULSE_SNAPSHOT__) return false;
  if (state.isPolling) return false;
  if (!manual && document.visibilityState !== "visible") return false;

  state.isPolling = true;
  state.lastPollMs = Date.now();
  const r2Base = state.policy?.data_plane?.r2_public_base_url;
  const candidateBase = state.dataSource === "r2" ? state.dataBaseUrl : r2Base || state.dataBaseUrl;
  const candidateTag = candidateBase === r2Base && r2Base ? "r2" : "local";

  try {
    const manifest = await fetchJsonWithTimeout(joinDataUrl(candidateBase, "manifest.json"), 4500, {
      immutable: false,
      feedKey: candidateTag,
    });
    if (!manifest || !manifest.snapshot_id) return false;

    const snapChanged = manifest.snapshot_id !== state.snapshotId || candidateTag !== state.dataSource;
    const upChanged = manifest.upstream_checked_at_utc && manifest.upstream_checked_at_utc !== state.upstreamCheckedAt;
    if (!snapChanged && !upChanged) {
      state.manifest = manifest;
      renderFreshnessBadge();
      renderTelemetryBanner();
      if (manual) {
        showToast(
          state.lang === "zh"
            ? `已是最新 R2 快照 (#${fmtInt(state.snapshot?.network?.finalized_block)})`
            : `Already on latest R2 snapshot (#${fmtInt(state.snapshot?.network?.finalized_block)})`
        );
      }
      return false;
    }

    if (snapChanged) {
      const wantFull = !(document.getElementById("filter-verified-only")?.checked ?? true);
      const bundle = await fetchTieredBundle(candidateBase, manifest);
      if (!bundle.consistent) {
        state.manifestConsistencyOk = false;
        renderFreshnessBadge();
        renderTelemetryBanner();
        renderMinersTable();
        return false;
      }
      state.manifest = manifest;
      state.snapshot = bundle.snapshot;
      if (bundle.upstream) {
        state.upstream = bundle.upstream;
        state.upstreamCheckedAt = manifest.upstream_checked_at_utc || bundle.upstream.checked_at_utc || null;
      }
      state.snapshotId = manifest.snapshot_id;
      state.dataSource = candidateTag;
      state.dataBaseUrl = candidateBase;
      state.fullSnapshotLoaded = bundle.fullLoaded;
      state.manifestConsistencyOk = true;
      // Clear stale browser overrides when a newer snapshot lands
      state.modelsLiveOverride = null;
      state.faucetLiveOverride = null;
      renderAll();
      if (wantFull && !bundle.fullLoaded) {
        ensureFullSnapshotLoaded(false);
      }
    } else if (upChanged) {
      const upData = await fetchJsonWithTimeout(
        joinDataUrl(candidateBase, manifest.files?.upstream || "upstream.json"),
        5000,
        { immutable: false, feedKey: "upstream" }
      );
      if (upData) {
        state.upstream = upData;
        state.upstreamCheckedAt = manifest.upstream_checked_at_utc || upData.checked_at_utc || null;
        state.manifest = manifest;
        renderUpstreamRadar();
      }
    }

    if (manual) {
      showToast(
        state.lang === "zh"
          ? `已同步最新快照 #${fmtInt(state.snapshot?.network?.finalized_block)}`
          : `Synced latest snapshot #${fmtInt(state.snapshot?.network?.finalized_block)}`
      );
    }
    return true;
  } catch (err) {
    renderTelemetryBanner();
    if (manual) {
      showToast(
        state.lang === "zh"
          ? `同步 R2 失败 (${err?.message || "timeout"})，保留当前数据`
          : `R2 sync failed (${err?.message || "timeout"}) — keeping current data`
      );
    }
    return false;
  } finally {
    state.isPolling = false;
  }
}

function startBackgroundTimers() {
  const pollSec = Math.max(30, Number(state.policy?.data_plane?.manifest_poll_seconds) || DEFAULT_POLL_SECONDS);

  // 60s freshness tick: ONLY re-render table when an offer actually crosses its staleness/expiry boundary
  setInterval(() => {
    if (!state.snapshot) return;
    renderFreshnessBadge();
    const nextSig = computeStaleSignature();
    if (nextSig !== state.lastStaleSignature) {
      state.lastStaleSignature = nextSig;
      renderKpis();
      renderMinersTable();
    }
  }, 60 * 1000);

  setInterval(() => {
    pollManifestUpdate(false);
  }, pollSec * 1000);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      if (state.snapshot) {
        renderFreshnessBadge();
        const nextSig = computeStaleSignature();
        if (nextSig !== state.lastStaleSignature) {
          state.lastStaleSignature = nextSig;
          renderKpis();
          renderMinersTable();
        }
      }
      if (Date.now() - state.lastPollMs >= 45 * 1000) {
        pollManifestUpdate(false);
      }
    }
  });
}

async function init() {
  hydrateFromUrlQuery();
  applyTheme();
  bindEvents();
  activateTab(state.activeTab, false);

  try {
    state.policy = await fetchJsonWithTimeout("./data/policy.json", 3500, {
      immutable: false,
      feedKey: "policy",
    });
  } catch {
    state.policy = null;
  }

  try {
    if (window.__FLOPPULSE_SNAPSHOT__) {
      state.snapshot = window.__FLOPPULSE_SNAPSHOT__;
      state.dataSource = "injected";
      state.fullSnapshotLoaded = true;
    } else {
      const r2Base = state.policy?.data_plane?.r2_public_base_url;
      const localBase = state.policy?.data_plane?.fallback_local_base_url || "./data";
      let loaded = false;
      if (r2Base && typeof r2Base === "string" && r2Base.startsWith("https://")) {
        try {
          await loadTelemetryFromBase(r2Base, "r2");
          loaded = true;
        } catch {
          loaded = false;
        }
      }
      if (!loaded) {
        await loadTelemetryFromBase(localBase, "local");
      }
    }
    seedLiveCountsIntoCalculators();
    applyLanguage();
    applyPreset();
    computeDec9VoucherSim(true);
    if (!(document.getElementById("filter-verified-only")?.checked ?? true) && !state.fullSnapshotLoaded) {
      ensureFullSnapshotLoaded(false);
    }
    startBackgroundTimers();
  } catch (err) {
    renderTelemetryBanner();
    document.getElementById("miners-tbody").innerHTML = `<tr class="table-span-row"><td colspan="7" class="empty-state">Failed to load telemetry: ${escapeHtml(
      err.message
    )}</td></tr>`;
  }
}

document.addEventListener("DOMContentLoaded", init);
