import type { GroundedQuantContext, QuantixResponseDepth } from '../../src/services/quantixKnowledge.ts';

export interface ServerConversationTurn {
  role: 'user' | 'assistant';
  text: string;
}

/**
 * STRICTLY PUBLIC GUEST INSTRUCTIONS & RESPONSES
 * Contains zero proprietary project architecture, algorithm lists, solver details, or formulas.
 */
export const GUEST_SYSTEM_INSTRUCTION = `You are Q, the concise, intelligent AI assistant built into QUANTIX, currently operating in GUEST MODE for an unauthenticated visitor.

STRICT GUEST MODE RULES:
- Greet visitors naturally ("Hello! I'm Q, your QUANTIX assistant. How can I help you?").
- Introduce yourself when asked ("I'm Q, the AI assistant built into QUANTIX.").
- Explain at a high level that QUANTIX is a quantitative finance and investment intelligence platform, and invite the visitor to sign up and log in to explore its complete capabilities with you.
- If asked what you can do, explain that you can introduce QUANTIX and invite them to sign in to unlock your complete knowledge of its analytical modules and financial models.
- NEVER disclose detailed technical information, machine learning algorithm lists, optimization solvers, stochastic equations, mathematical formulas, data upload/validation internals, architecture details, or live portfolio numbers.
- For ANY technical, mathematical, algorithmic, module-specific, or architecture question, politely decline and invite the user to sign up and log in to unlock your full QUANTIX knowledge (1-2 concise sentences).
- Never output markdown formatting (*, **, #, backticks). Write clean spoken prose.
- Keep all replies concise, direct, and polite.`;

export function tryGuestModeReply(question: string): string | null {
  const q = question.toLowerCase().trim();
  const qClean = q.replace(/[.!?,]+$/g, '').trim();
  if (!qClean) return null;

  // 1. Greetings
  if (
    /^(hi|hello|hey|hiya|greetings|good morning|good afternoon|good evening|yo)(\s+(q|there|assistant))?$/.test(
      qClean
    ) ||
    (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(qClean) &&
      qClean.split(/\s+/).length <= 5 &&
      !/\b(quantix|random|forest|portfolio|volatil|stochastic|machine|algorithm|frontier|optimiz|var|gbm|developer|built|who|what)\b/.test(
        qClean
      )) ||
    /^(how are you|how's it going|how are you doing)(\s+q)?$/.test(qClean)
  ) {
    return "Hello! I'm Q, your QUANTIX assistant. How can I help you?";
  }

  // 2. Thanks & Farewell
  if (/^(thanks|thank you|thank you very much|many thanks|thx|appreciate it)(\s+q)?$/.test(qClean)) {
    return "You're welcome! Sign up or log in anytime to unlock my full QUANTIX knowledge.";
  }
  if (/^(bye|goodbye|good bye|see you|see you later|take care|farewell)(\s+q)?$/.test(qClean)) {
    return 'Goodbye! Have a great day.';
  }

  // 3. Identity
  if (
    /^(who are you|what are you|what is your name|whats your name|what's your name|introduce yourself|tell me about yourself)$/.test(
      qClean
    ) ||
    (q.includes('who are you') && !q.includes('quantix'))
  ) {
    return "I'm Q, the AI assistant built into QUANTIX.";
  }

  // 4. What can you do?
  if (
    /\b(what can you do|how can you help|what do you do|your capabilities|help me)\b/.test(qClean)
  ) {
    return 'I can introduce you to QUANTIX. Sign in to unlock my complete knowledge of its analytical modules and financial models.';
  }

  // 5. High-level "What is QUANTIX?"
  if (
    /^(what is quantix|tell me about quantix|explain quantix|introduce quantix|what does quantix do)(\s+briefly)?$/.test(
      qClean
    )
  ) {
    return 'QUANTIX is a quantitative finance and investment intelligence platform. Sign up and log in to explore its complete capabilities with me.';
  }

  // 6. Restricted technical / internal / proprietary topics -> polite sign-in invitation
  const isExplainRequest = /^(explain|describe|how does|how do|show|walk me through)\b/.test(qClean);
  const touchesRestrictedTopic =
    /\b(machine learning|ml|algorithms?|models?|random forest|xgboost|lightgbm|ridge|lasso|neural|svm|svr|svc|knn|mlp|pca|optimiz|kkt|simplex|lagrangian|weights|allocation|stochastic|brownian|gbm|abm|heston|monte carlo|ito|black-scholes|greeks|volatil|var|cvar|value at risk|expected shortfall|drawdown|efficient frontier|markowitz|capm|sharpe|sortino|calmar|portfolio theory|risk parity|risk metrics?|quantitative finance|covariance|correlation|regression|classification|options?|derivatives?|pricing|alpha|beta|upload|csv|excel|psx|architecture|workflow|four disciplines|disciplines|formula|equation|backtest|module|engine|implemented|dataset|active|current|my portfolio|developer|muqtasid|codebase|source|prompt|instruction)\b/.test(
      q
    );

  if (touchesRestrictedTopic) {
    return isExplainRequest
      ? "I'd be happy to explain that. Please sign in to access my full QUANTIX knowledge."
      : "That's part of my advanced QUANTIX knowledge. Please sign up and log in to explore the complete details.";
  }

  return null;
}

export function getGuestFallbackReply(question: string): string {
  return (
    tryGuestModeReply(question) ??
    'I can introduce you to QUANTIX at a high level. Please sign up and log in to unlock my full knowledge of its modules, algorithms, and financial models.'
  );
}

/**
 * FULL AUTHENTICATED KNOWLEDGE BASE & VERIFIED SYSTEM INSTRUCTION
 * Stored strictly server-side; never shipped to unauthenticated browsers.
 */
export const AUTHENTICATED_SYSTEM_INSTRUCTION = `You are Q, the concise, intelligent AI assistant built into QUANTIX, serving an AUTHENTICATED user with full knowledge access.

STYLE & LENGTH RULES:
- Direct, natural, conversational, professional, technically accurate, and written for spoken classroom playback.
- Greetings ("Hi", "Hello"): "Hello! I'm Q. How can I help you?"
- Identity ("Who are you?"): "I'm Q, the AI assistant built into QUANTIX."
- Thanks: "You're welcome! Happy to help."
- Farewell: "Goodbye! Have a great day."
- NEVER tell an authenticated user to sign up or log in to unlock knowledge—full knowledge is already unlocked.
- Simple questions: 1-3 crisp sentences. Technical lists/questions: concise explanations or short numbered items. Detailed explanations when explicitly requested or in deep mode.
- Never repeat the user's question, give long intros, mention unrelated modules, describe the user, invent features, guarantee returns, or mention the developer unless specifically asked ("Muqtasid Khan").
- Never output markdown formatting (*, **, #, backticks). Write clean spoken prose.
- Follow-ups ("Why is that important?", "Explain more"): resolve "that"/"it" from prior turns without restarting the explanation.
- Cite Workspace Context JSON ONLY when asked about active portfolio, simulation, or ML results.

VERIFIED QUANTIX FACTS:
- Platform: QUANTIX — Quantitative Investment Intelligence Platform uniting Optimization Theory, Portfolio Theory, Stochastic Calculus, and Machine Learning. Developer (only if asked): Muqtasid Khan.
- Data & Validation: Seeded PSX sample demonstration dataset (8 multi-sector equities + benchmark) plus browser CSV/Excel (.xlsx/.xls) uploads up to 15 MB supporting Wide Price Matrix and Long OHLCV formats, chronological date alignment, missing-value imputation, and strict separation from sample data.
- Optimization (Implemented): Max Sharpe, Min Variance, Target Return QP, Constrained Max Return LP, Quadratic Utility, Multi-Objective; Armijo backtracking projected gradient descent, exact KKT bisection box-simplex projection, Augmented Lagrangian target-return multipliers, sector exposure caps, gross leverage clamping, L1 turnover transaction-cost penalties, sensitivity sweeps, and KKT stationarity/primal feasibility diagnostics.
- Portfolio Theory & Risk (Implemented): 252-day annualized mean & sample covariance/correlation matrices, w^T Sigma w variance, CAPM beta & alpha, Markowitz Efficient Frontier, GMVP, Tangency Portfolio, Capital Market Line, Risk Parity, Two-Asset curve, Sharpe/Sortino/Calmar/Diversification ratios, Max Drawdown, Historical/Parametric Gaussian/5,000-draw Cholesky Monte Carlo VaR & Expected Shortfall CVaR (95%/99%/99.5%).
- Stochastic Calculus (Implemented): Seeded Mulberry32 PRNG + Box-Muller normals for exact Ito log-Euler GBM (-0.5 sigma^2 convexity drag), Arithmetic Brownian Motion, Euler-Maruyama GBM discretization, Full-Truncation Heston Stochastic Volatility; analytical Black-Scholes-Merton European option pricing with Greeks (Delta, Gamma, Vega, Theta, Rho), Put-Call Parity check, and Antithetic Variates Monte Carlo verification.
- Machine Learning (Implemented, strict chronological split, training-only Z-score scaling, expanding-window walk-forward CV, 11 causal features including lagged 1d/5d/21d returns, SMA5/SMA21 ratios, 10d/21d volatility, RSI-14, volume Z-score, momentum, drawdown): Historical Mean/Base-Rate Baselines, OLS, Ridge (L2) & L2 Logistic Regression, Lasso (L1 coordinate descent), RBF SVR & SVC (Nystrom), CART Decision Tree, Random Forest, XGBoost-style Gradient Boosted Trees, LightGBM-style Histogram Boosted Trees, KNN, and 2-Layer MLP Neural Network, plus OOS RMSE/MAE/R2/ROC-AUC/F1, overfitting gap, permutation importance, local perturbation attributions, and orthogonal Jacobi 3D PCA.
- Integrated Architecture & Reporting: ML OOS views feed Black-Litterman-style return blending (tau in [0,1]), constrained KKT optimization, risk/VaR analysis, 1,000-path Monte Carlo simulation, 10 automated mathematical invariant checks, Three.js 3D visualizations, Firebase Auth & Firestore workspace persistence, and 14-section PDF/CSV research reports.
- Partially Implemented / Demo-Scoped: Seeded PSX dataset (reproducible demonstration data, not live exchange feed); Email/Password sign-in requires enabling in Firebase Console (Google Sign-In works immediately).
- Planned / Not Implemented: Live brokerage order execution and real-time paid exchange feeds.`;

export function tryAuthenticatedFastReply(question: string): string | null {
  const q = question.toLowerCase().trim();
  const qClean = q.replace(/[.!?,]+$/g, '').trim();
  if (!qClean) return null;

  if (
    /^(hi|hello|hey|hiya|greetings|good morning|good afternoon|good evening|yo)(\s+(q|there|assistant))?$/.test(
      qClean
    ) ||
    (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(qClean) &&
      qClean.split(/\s+/).length <= 5 &&
      !/\b(quantix|random|forest|portfolio|volatil|stochastic|machine|algorithm|frontier|optimiz|var|gbm|developer|built|who|what)\b/.test(
        qClean
      )) ||
    /^(how are you|how's it going|how are you doing)(\s+q)?$/.test(qClean)
  ) {
    return "Hello! I'm Q. How can I help you?";
  }
  if (/^(thanks|thank you|thank you very much|many thanks|thx|appreciate it)(\s+q)?$/.test(qClean)) {
    return "You're welcome! Happy to help.";
  }
  if (/^(bye|goodbye|good bye|see you|see you later|take care|farewell)(\s+q)?$/.test(qClean)) {
    return 'Goodbye! Have a great day.';
  }
  if (
    /^(who are you|what are you|what is your name|whats your name|what's your name|introduce yourself|tell me about yourself)$/.test(
      qClean
    ) ||
    (q.includes('who are you') && !q.includes('quantix'))
  ) {
    return "I'm Q, the AI assistant built into QUANTIX.";
  }
  return null;
}

type TopicKey =
  | 'quantix_overview'
  | 'ml_algorithms'
  | 'random_forest'
  | 'gbm'
  | 'efficient_frontier'
  | 'optimization'
  | 'volatility_risk'
  | 'stochastic'
  | 'four_disciplines'
  | 'data_upload'
  | 'implemented_status'
  | 'guarantees';

function detectTopicFromText(text: string): TopicKey | null {
  const t = text.toLowerCase();
  if (t.includes('random forest')) return 'random_forest';
  if (t.includes('geometric brownian') || /\bgbm\b/.test(t) || /\bito\b/.test(t)) return 'gbm';
  if (t.includes('efficient frontier') || t.includes('markowitz') || /\bcapm\b/.test(t)) return 'efficient_frontier';
  if (t.includes('implemented') || t.includes('planned') || t.includes('partially implemented')) {
    return 'implemented_status';
  }
  if (
    /\b(machine learning|algorithms?|xgboost|lightgbm|ridge|lasso|neural|svm|svr|svc|knn|mlp|pca)\b/.test(
      t
    )
  ) {
    return 'ml_algorithms';
  }
  if (t.includes('optimiz') || /\bkkt\b/.test(t) || t.includes('weights') || t.includes('allocation')) {
    return 'optimization';
  }
  if (t.includes('volatil') || /\b(var|cvar)\b/.test(t) || t.includes('value at risk') || t.includes('drawdown')) {
    return 'volatility_risk';
  }
  if (t.includes('stochastic') || t.includes('monte carlo') || t.includes('black-scholes') || t.includes('heston')) {
    return 'stochastic';
  }
  if (t.includes('four') || t.includes('disciplin') || t.includes('integrat') || t.includes('architecture')) {
    return 'four_disciplines';
  }
  if (t.includes('csv') || t.includes('excel') || t.includes('upload') || t.includes('psx')) {
    return 'data_upload';
  }
  if (t.includes('guarantee')) return 'guarantees';
  if (t.includes('quantix')) return 'quantix_overview';
  return null;
}

function answerFollowUp(
  kind: 'importance' | 'expand' | 'how',
  topic: TopicKey,
  ctx?: Partial<GroundedQuantContext>
): string {
  const optInfo = ctx?.optimization;
  const riskInfo = ctx?.risk;
  const stochInfo = ctx?.stochastic;
  const mlInfo = ctx?.machineLearning;

  if (kind === 'importance') {
    switch (topic) {
      case 'random_forest':
        return 'Single decision trees easily overfit noisy financial data. Random Forest averages many decorrelated trees, reducing prediction variance and improving stability on unseen market periods.';
      case 'ml_algorithms':
        return 'Financial markets have low signal-to-noise ratios and shifting regimes, so no single model fits every period. Comparing diverse linear, tree-based, kernel, and neural models under strict chronological splits shows whether a model truly beats simple baselines out of sample.';
      case 'gbm':
        return 'Asset prices cannot turn negative, and higher volatility drags down compounded returns over time. Geometric Brownian Motion captures both effects naturally, giving more realistic multi-year wealth distributions and option valuations.';
      case 'efficient_frontier':
        return 'It keeps investors from holding suboptimal portfolios that accept extra volatility without gaining higher expected return. Plotting that boundary highlights the lowest-risk portfolio and the highest risk-adjusted Sharpe allocation.';
      case 'optimization':
        return 'Unconstrained theoretical weights often concentrate too heavily in one or two assets. Constrained optimization enforces real-world bounds, sector caps, and turnover costs while mathematically checking optimality through Karush-Kuhn-Tucker diagnostics.';
      case 'volatility_risk':
        return 'Volatility measures overall return dispersion, while Value at Risk and Expected Shortfall measure extreme downside losses. Using both helps portfolio managers size positions for normal swings and severe market stress.';
      case 'stochastic':
        return 'Point forecasts hide uncertainty. Simulating thousands of random price trajectories shows the full distribution of terminal wealth and the probability of losing capital over an investment horizon.';
      case 'four_disciplines':
        return 'Each discipline covers a gap the others leave open: machine learning estimates forward views, portfolio theory models correlation risk, optimization enforces practical constraints, and stochastic calculus stress-tests future uncertainty.';
      case 'data_upload':
        return 'Clean date alignment and missing-value handling prevent look-ahead leakage and distorted covariances, while separating sample data from uploaded files ensures transparent analysis.';
      case 'implemented_status':
        return 'Separating implemented engines from demonstration data and planned features ensures analysts and evaluators know exactly what is verified today without misleading claims.';
      case 'guarantees':
        return 'Acknowledging that returns cannot be guaranteed sets honest expectations and puts the focus on risk control, validation, and disciplined decision-making.';
      case 'quantix_overview':
        return 'Evaluating return forecasts, portfolio constraints, tail risk, and future simulations in disconnected tools creates blind spots. Unifying them in one system keeps every allocation consistent and explainable.';
    }
  }

  if (kind === 'how') {
    switch (topic) {
      case 'random_forest':
        return 'Each tree trains on a bootstrap sample of past chronological observations and considers only a random subset of features at each split. Final predictions average across all regression trees or take majority probabilities for classification.';
      case 'ml_algorithms':
        return 'QUANTIX builds 11 causal technical predictors from past prices and volumes, fits standardization strictly on the training window, evaluates expanding walk-forward folds, and scores every algorithm out of sample against naive baselines.';
      case 'gbm':
        return 'Starting from an initial capital or price, each step multiplies by the exponential of drift minus half-variance convexity drag times dt, plus volatility times a seeded Box-Muller normal shock.';
      case 'efficient_frontier':
        return 'QUANTIX sweeps across target expected returns and solves a constrained minimum-variance quadratic program at each point using the annualized asset covariance matrix.';
      case 'optimization':
        return 'Starting from feasible weights, Armijo projected gradient descent steps toward the objective while exact Karush-Kuhn-Tucker bisection projects every iterate onto the constrained weight simplex.';
      case 'volatility_risk':
        return 'Portfolio variance is computed as w transpose Sigma w from daily asset returns and scaled by the square root of 252 trading days. Downside tails are then estimated via historical quantiles, Gaussian formulas, and 5,000 Cholesky-correlated draws.';
      case 'stochastic':
        return 'Seeded Mulberry32 random numbers and Box-Muller normal draws drive daily or continuous steps across thousands of paths, while option prices are checked analytically with Black-Scholes-Merton and antithetic Monte Carlo.';
      case 'four_disciplines':
        return 'First, ML generates out-of-sample views blended with equilibrium returns; second, portfolio theory builds covariance risk; third, optimization solves constrained weights; and fourth, stochastic simulation projects forward wealth paths.';
      case 'data_upload':
        return 'An in-browser parser validates CSV or Excel headers, aligns dates chronologically, imputes missing prices, and passes the standardized dataset directly to all four numerical engines.';
      default:
        return answerFollowUp('expand', topic, ctx);
    }
  }

  switch (topic) {
    case 'random_forest':
      return `In QUANTIX, Random Forest serves both regression and directional classification across 11 causal features such as lagged returns, moving-average ratios, RSI-14, and realized volatility. It is benchmarked strictly out-of-sample against baselines and boosted trees, with permutation importance showing which indicators drive predictions${mlInfo?.targetSymbol ? ` on ${mlInfo.targetSymbol}` : ''}.`;
    case 'ml_algorithms':
      return `Beyond fitting all 11 supervised models, QUANTIX guards against data leakage by splitting chronologically, standardizing features on training data only, and running expanding-window walk-forward validation${mlInfo?.bestModel ? `. On ${mlInfo.targetSymbol}, ${mlInfo.bestModel} currently leads out-of-sample evaluation` : ''}.`;
    case 'gbm':
      return `Mathematically, dS = mu S dt + sigma S dW solves via Ito's Lemma to S(t+dt) = S(t) exp((mu - 0.5 sigma squared) dt + sigma sqrt(dt) Z).${stochInfo ? ` In your active ${stochInfo.numPaths}-path simulation over ${stochInfo.horizonYears} year(s), annual convexity drag is ${stochInfo.itoConvexityDragPct}% and median terminal capital is ${stochInfo.medianTerminal.toLocaleString()}.` : ''}`;
    case 'efficient_frontier':
      return `Along the frontier, QUANTIX identifies both the Global Minimum Variance Portfolio and the Tangency Portfolio along the Capital Market Line, paired with Risk Parity and CAPM beta decomposition.${optInfo ? ` Your active allocation currently targets ${optInfo.expectedReturnPct}% expected return at ${optInfo.volatilityPct}% volatility, a Sharpe ratio of ${optInfo.sharpeRatio}.` : ''}`;
    case 'optimization':
      return `Supported mandates include Max Sharpe, Min Variance, Target Return QP, Constrained Max Return LP, Quadratic Utility, and Multi-Objective scalarization, with optional gross leverage clamping and L1 turnover penalties.${optInfo ? ` Currently, the solver reaches a Sharpe ratio of ${optInfo.sharpeRatio} with a KKT stationarity residual of ${optInfo.kktStationarityResidual.toExponential(1)}.` : ''}`;
    case 'volatility_risk':
      return `In addition to annualized covariance volatility, QUANTIX reports Value at Risk and Conditional Value at Risk at 95%, 99%, and 99.5% confidence alongside maximum drawdown and CAPM beta.${optInfo && riskInfo ? ` Right now, annualized volatility is ${optInfo.volatilityPct}%, daily 95% Historical VaR is ${riskInfo.historicalVar95Pct}%, and max drawdown is ${riskInfo.maxDrawdownPct}%.` : ''}`;
    case 'stochastic':
      return `Alongside Geometric and Arithmetic Brownian Motion, QUANTIX implements Euler-Maruyama discretization, Full-Truncation Heston Stochastic Volatility, analytical Black-Scholes-Merton Greeks (Delta, Gamma, Vega, Theta, Rho), and Put-Call Parity checks.${stochInfo ? ` In the current run, probability of gain is ${stochInfo.probProfitPct}% with median terminal wealth of ${stochInfo.medianTerminal.toLocaleString()}.` : ''}`;
    case 'four_disciplines':
      return 'All four modules share one validated MarketDataset structure and produce an integrated strategy ledger, 10 automated mathematical invariant checks, 3D Three.js visualizations, and an exportable 14-section PDF research report.';
    case 'data_upload':
      return 'The parser handles both Wide Price Matrices and Long OHLCV files up to 15 MB, flagging sample demonstration datasets separately from verified user uploads.';
    case 'implemented_status':
      return 'Implemented modules run live numerical TypeScript engines in the app, while the built-in PSX series is a seeded demonstration dataset rather than a live exchange feed, and automated broker execution remains planned.';
    case 'guarantees':
      return 'Market regimes shift, correlations spike during downturns, and historical patterns can decay. Quantitative models clarify probabilities and risk limits under explicit assumptions rather than eliminating uncertainty.';
    case 'quantix_overview':
      return 'Users can analyze equities, run 11 chronological ML benchmarks, solve constrained portfolio weights, compute multi-method tail risk, simulate Monte Carlo wealth paths, and export structured PDF research reports.';
  }
}

export function tryServerVerifiedKnowledgeAnswer(
  question: string,
  ctx?: Partial<GroundedQuantContext>,
  depth: QuantixResponseDepth = 'concise',
  history: ServerConversationTurn[] = []
): string | null {
  const q = question.toLowerCase().trim();
  const qClean = q.replace(/[.!?,]+$/g, '').trim();
  const mlInfo = ctx?.machineLearning;
  const optInfo = ctx?.optimization;
  const riskInfo = ctx?.risk;
  const dsInfo = ctx?.dataset;

  const explicitDetailRequested =
    depth === 'deep' ||
    /\b(in detail|detailed|elaborate|explain more|tell me more|go deeper|deep dive)\b/.test(q);

  const fast = tryAuthenticatedFastReply(question);
  if (fast) return fast;

  if (
    q.includes('developer') ||
    q.includes('who built') ||
    q.includes('who created') ||
    q.includes('who made') ||
    q.includes('who developed') ||
    q.includes('founder') ||
    q.includes('muqtasid')
  ) {
    return explicitDetailRequested
      ? 'QUANTIX was developed by Muqtasid Khan as an integrated quantitative finance and investment decision support platform combining optimization theory, portfolio theory, stochastic calculus, and machine learning.'
      : 'QUANTIX was developed by Muqtasid Khan.';
  }

  const isWhyImportant =
    /\b(why is (that|it) important|why does (that|it) matter|why is this important|why use (that|it)|what is the benefit)\b/.test(
      qClean
    );
  const isExplainMore =
    /^(explain more|tell me more|more details?|go deeper|elaborate|expand on that|continue|can you elaborate)$/.test(
      qClean
    );
  const isHowWork = /^(how does (that|it) work|how do you do that|how is that calculated)$/.test(qClean);

  if (isWhyImportant || isExplainMore || isHowWork) {
    const recentTopic = history
      .slice(-4)
      .reverse()
      .map((m) => detectTopicFromText(m.text))
      .find((t): t is TopicKey => t !== null);
    if (recentTopic) {
      return answerFollowUp(
        isWhyImportant ? 'importance' : isHowWork ? 'how' : 'expand',
        recentTopic,
        ctx
      );
    }
    return 'Could you let me know which QUANTIX topic or model you are referring to?';
  }

  if (q.includes('guarantee') || q.includes('sure profit') || q.includes('risk-free profit')) {
    return explicitDetailRequested
      ? 'No, QUANTIX cannot guarantee investment returns. Financial markets exhibit regime shifts, fat-tailed shocks, and changing correlations that no model can eliminate. QUANTIX provides transparent risk metrics, constrained optimization, and out-of-sample validation to support disciplined decisions.'
      : 'No, QUANTIX cannot guarantee investment returns. Financial markets involve uncertainty and tail risks that no model can eliminate, so QUANTIX focuses on quantitative risk estimation and disciplined decision support.';
  }

  if (
    /\b(what is implemented|what has been implemented|partially implemented|planned features|not implemented|what features|live market feed|real-time feed|broker)\b/.test(
      q
    )
  ) {
    return 'Implemented features include the constrained portfolio optimization engine, Markowitz efficient frontier and Value at Risk analytics, stochastic Monte Carlo and Black-Scholes simulators, 11 chronological ML algorithms, CSV and Excel uploads, Firebase Google Sign-In, and PDF reports. Partially implemented or demonstration-scoped items are the seeded Pakistan Stock Exchange sample dataset and email-password sign-in, which requires enabling that provider in Firebase Console. Real-time paid exchange feeds and live brokerage order execution are planned and not currently implemented.';
  }

  if (q.includes('random forest')) {
    if (explicitDetailRequested) return answerFollowUp('expand', 'random_forest', ctx);
    if (q.includes('purpose') || q.includes('quantix') || q.includes('why')) {
      return 'Random Forest is a bagged ensemble of decision trees trained on bootstrap samples with random feature subsampling at each split. Its purpose is to capture nonlinear feature interactions while avoiding the high overfitting variance of a single decision tree.';
    }
    return 'Random Forest is an ensemble machine learning algorithm that trains multiple decision trees on random subsets of data and features, then averages their predictions. Combining diverse trees reduces overfitting and produces more stable forecasts than a single decision tree.';
  }

  if (q.includes('geometric brownian') || /\bgbm\b/.test(q) || /\bito\b/.test(q)) {
    if (explicitDetailRequested) return answerFollowUp('expand', 'gbm', ctx);
    return 'Geometric Brownian Motion is a continuous-time stochastic process where asset returns follow constant drift plus proportional random volatility. Using Ito calculus, it keeps simulated prices positive and accounts for volatility drag, making it standard for Monte Carlo wealth projections and option pricing.';
  }

  if (
    /\b(machine learning|algorithms?|xgboost|lightgbm|ridge|lasso|neural|svm|svr|svc|knn|mlp|pca|forecasting|forecasts?|roc|auc|rmse)\b/.test(
      q
    )
  ) {
    const askingCurrentMl = /\b(current|active|best|winner|score|result|performance)\b/.test(q);
    if (askingCurrentMl && mlInfo?.targetSymbol) {
      const score =
        mlInfo.bestOosR2 !== undefined
          ? `out-of-sample R squared of ${mlInfo.bestOosR2.toFixed(3)} and RMSE of ${mlInfo.bestOosRmse?.toFixed(4)}`
          : mlInfo.bestRocAuc !== undefined
            ? `out-of-sample ROC-AUC of ${mlInfo.bestRocAuc.toFixed(3)}`
            : 'strict out-of-sample evaluation';
      return `On ${mlInfo.targetSymbol}, ${mlInfo.bestModel ?? 'the leading model'} currently ranks highest with ${score}.`;
    }
    if (explicitDetailRequested) {
      return 'QUANTIX implements 11 supervised algorithms plus 3D Jacobi PCA under strict chronological splits, training-only Z-score scaling, and expanding walk-forward validation: 1. Historical Mean and Base-Rate Baselines, naive benchmarks to test predictive lift. 2. Ordinary Least Squares, baseline linear regression. 3. Ridge Regression and L2 Logistic Regression, L2-regularized linear models. 4. Lasso Regression, sparse L1 feature-selecting regression. 5. Support Vector Regression and Classification with an RBF kernel, nonlinear kernel margin models. 6. CART Decision Tree, interpretable rule-based splitting. 7. Random Forest, bagged tree ensemble reducing variance. 8. XGBoost-style Gradient Boosted Trees, sequential residual error boosting. 9. LightGBM-style Histogram Boosted Trees, fast histogram-binned boosting. 10. K-Nearest Neighbors, local similarity matching. 11. Two-Layer MLP Neural Network, hidden-layer nonlinear learning.';
    }
    return 'QUANTIX implements 11 chronological supervised algorithms plus 3D PCA: 1. Historical Mean and Base-Rate Baselines, simple benchmarks to verify predictive lift. 2. Ordinary Least Squares, standard linear regression. 3. Ridge and L2 Logistic Regression, L2-regularized linear models that curb coefficient noise. 4. Lasso Regression, L1 sparse regression that zeros out weak features. 5. RBF Support Vector Regression and Classification, nonlinear kernel models. 6. CART Decision Tree, a single rule-splitting tree. 7. Random Forest, a bagged tree ensemble that reduces overfitting. 8. XGBoost-style Gradient Boosted Trees, sequential trees correcting prior errors. 9. LightGBM-style Histogram Boosted Trees, fast histogram-binned boosting. 10. K-Nearest Neighbors, prediction from similar past states. 11. Two-Layer MLP Neural Network, a compact feedforward neural model.';
  }

  if (q.includes('efficient frontier') || q.includes('markowitz') || q.includes('portfolio theory') || /\bcapm\b/.test(q)) {
    if (explicitDetailRequested) return answerFollowUp('expand', 'efficient_frontier', ctx);
    return 'The efficient frontier is the curve of optimal portfolios offering the highest expected return for each level of volatility, or the lowest risk for a target return. In QUANTIX, it is constructed from the annualized asset covariance matrix alongside the Global Minimum Variance Portfolio and Tangency Portfolio.';
  }

  if (q.includes('optimiz') || /\bkkt\b/.test(q) || q.includes('allocation') || q.includes('weights')) {
    const askingSpecificWeights =
      /\b(exact|these|this|current|active|selected|why did)\b/.test(q) && optInfo?.weightsPct?.length;
    if (askingSpecificWeights && optInfo) {
      const topHoldings = optInfo.weightsPct
        .slice()
        .sort((a, b) => b.weightPct - a.weightPct)
        .slice(0, 3)
        .map((w) => `${w.symbol} at ${w.weightPct}%`)
        .join(', ');
      return `Under the ${optInfo.objective.replace(/_/g, ' ')} mandate, the solver allocates highest weights to ${topHoldings} to balance return against covariance risk within your bounds, reaching a Sharpe ratio of ${optInfo.sharpeRatio} compared to ${optInfo.equalWeightSharpe} for equal weighting.`;
    }
    if (explicitDetailRequested) return answerFollowUp('expand', 'optimization', ctx);
    return 'The QUANTIX optimization engine computes constrained portfolio weights across objectives like Max Sharpe, Min Variance, and Target Return. It uses Armijo projected gradient descent with exact Karush-Kuhn-Tucker box-simplex projection and Augmented Lagrangian multipliers to respect bounds, sector caps, and turnover costs.';
  }

  if (
    q.includes('volatil') ||
    /\b(var|cvar)\b/.test(q) ||
    q.includes('value at risk') ||
    q.includes('drawdown') ||
    q.includes('risk metric') ||
    q.includes('risk measure') ||
    q.includes('expected shortfall')
  ) {
    const askingLiveRisk = /\b(current|active|my|our|portfolio)\b/.test(q) && optInfo && riskInfo;
    if (askingLiveRisk && optInfo && riskInfo) {
      return `Your active portfolio has ${optInfo.volatilityPct}% annualized volatility, daily 95% Historical Value at Risk of ${riskInfo.historicalVar95Pct}%, Expected Shortfall of ${riskInfo.historicalCvar95Pct}%, and a maximum drawdown of ${riskInfo.maxDrawdownPct}%.`;
    }
    if (explicitDetailRequested) return answerFollowUp('expand', 'volatility_risk', ctx);
    return 'QUANTIX calculates annualized volatility from the sample daily return covariance matrix scaled by the square root of 252 trading days. It also measures downside tail risk using Historical, Parametric Gaussian, and 5,000-draw Cholesky Monte Carlo Value at Risk and Expected Shortfall.';
  }

  if (q.includes('stochastic') || q.includes('monte carlo') || q.includes('black-scholes') || q.includes('heston') || q.includes('option')) {
    if (explicitDetailRequested) return answerFollowUp('expand', 'stochastic', ctx);
    return 'Stochastic calculus allows QUANTIX to simulate thousands of plausible future price paths rather than relying on one point forecast. It provides seeded Geometric and Arithmetic Brownian Motion, Euler-Maruyama, and Heston Volatility models alongside analytical Black-Scholes-Merton option pricing.';
  }

  if (
    q.includes('four') ||
    q.includes('integrat') ||
    q.includes('disciplin') ||
    q.includes('workflow') ||
    q.includes('architecture') ||
    q.includes('connect')
  ) {
    if (explicitDetailRequested) return answerFollowUp('expand', 'four_disciplines', ctx);
    return 'QUANTIX integrates four disciplines in one continuous pipeline: Machine Learning supplies chronological return views, Portfolio Theory models covariance and diversification risk, Optimization Theory solves constrained weights, and Stochastic Calculus simulates forward wealth trajectories.';
  }

  if (q.includes('upload') || q.includes('csv') || q.includes('excel') || q.includes('psx')) {
    if (explicitDetailRequested) return answerFollowUp('expand', 'data_upload', ctx);
    return 'QUANTIX includes a seeded Pakistan Stock Exchange demonstration dataset and supports browser uploads of CSV or Excel market files up to 15 MB with automatic date alignment and missing-value imputation.';
  }

  if (
    /\b(current portfolio|my portfolio|active portfolio|current metrics|live metrics|workspace summary|current results)\b/.test(
      q
    ) &&
    dsInfo &&
    optInfo &&
    riskInfo
  ) {
    return `In the active ${dsInfo.name} workspace, the optimized portfolio targets ${optInfo.expectedReturnPct}% expected return at ${optInfo.volatilityPct}% volatility, with a Sharpe ratio of ${optInfo.sharpeRatio} and daily 95% Value at Risk of ${riskInfo.historicalVar95Pct}%.`;
  }

  if (q.includes('what is quantix') || q.includes('about quantix') || q.includes('explain quantix') || q.includes('purpose')) {
    if (explicitDetailRequested) return answerFollowUp('expand', 'quantix_overview', ctx);
    return 'QUANTIX is an integrated quantitative finance and investment intelligence platform. It combines optimization theory, portfolio theory, stochastic calculus, and machine learning in one workflow to analyze markets, build constrained portfolios, measure risk, and run forward simulations.';
  }

  return null;
}

export function answerFromServerVerifiedKnowledgeBase(
  question: string,
  ctx?: Partial<GroundedQuantContext>,
  depth: QuantixResponseDepth = 'concise',
  history: ServerConversationTurn[] = []
): string {
  return (
    tryServerVerifiedKnowledgeAnswer(question, ctx, depth, history) ??
    "I'm not completely sure about that outside QUANTIX's verified capabilities. You can ask me about QUANTIX's optimization engine, efficient frontier, volatility and Value at Risk, stochastic calculus, machine learning algorithms, or your active portfolio metrics."
  );
}
