(() => {
  // --- Configuration & Game Tuning ---
  const CONFIG = {
    winScore: 100,
    kingSpawnRate: 0.1, // 10% chance
    idleDelay: { min: 2000, range: 20000 },  // Time spent hiding underground
    hungryDelay: { min: 2000, range: 0 },    // Time spent waiting to be fed
    transitionDelay: { min: 500, range: 0 }, // Time duration of sad/fed/leaving animations
  };

  const STATES = {
    GONE: "gone",
    HUNGRY: "hungry",
    FED: "fed",
    SAD: "sad",
    LEAVING: "leaving",
  };

  const MESSAGES = {
    default: "Tap hungry moles to feed them. King moles are worth double!",
    normal: "Nice catch! Keep the hungry moles fed.",
    king: "King mole fed! That is 20 points.",
  };

  // --- Cache DOM Elements ---
  const DOM = {
    board: document.querySelector(".bg"),
    moles: [...document.querySelectorAll(".mole")],
    meter: document.querySelector(".worm-container"),
    meterBox: document.querySelector(".worm-box"),
    score: document.querySelector(".score"),
    scoreValue: document.querySelector(".score-value"),
    tip: document.querySelector(".game-tip"),
    win: document.querySelector(".win"),
    restart: document.querySelector(".restart"),
  };

  // --- Game State ---
  let score = 0;
  let isRunning = true;

  // --- Utility Helpers ---
  const getNextTime = ({ min, range = 0 }) => Date.now() + min + Math.floor(Math.random() * range);
  const getImagePath = (king, state) => `./${king ? "king-" : ""}mole-${state}.png`;
  const getAltText = (king, state) => `${state.charAt(0).toUpperCase() + state.slice(1)} ${king ? "King " : ""}mole`;

  // --- Preload Engine ---
  const preloadAssets = () => {
    const types = ["mole", "king-mole"];
    const states = [STATES.HUNGRY, STATES.FED, STATES.SAD, STATES.LEAVING];
    types.forEach((type) => {
      states.forEach((state) => {
        new Image().src = `./${type}-${state}.png`;
      });
    });
  };

  // --- Core Logic ---
  const renderMole = (mole) => {
    const { element, king, state } = mole;
    
    // Update visual CSS class
    element.className = `mole ${state}`;
    
    // Determine image (maps 'gone' to 'hungry' so the image is ready before popping up)
    const visualState = state === STATES.GONE ? STATES.HUNGRY : state;
    element.src = getImagePath(king, visualState);
    element.alt = getAltText(king, visualState);
    
    // Accessibility: Only allow keyboard focus on moles that are currently active
    element.tabIndex = state === STATES.HUNGRY ? 0 : -1;
    element.setAttribute("aria-hidden", state === STATES.GONE ? "true" : "false");
  };

  const setMoleState = (mole, state, timeConfig) => {
    mole.state = state;
    mole.nextTime = getNextTime(timeConfig);
    renderMole(mole);
  };

  // Initialize the moles array from the DOM
  const moles = DOM.moles.map((element) => {
    const mole = {
      element,
      king: false,
      state: STATES.GONE,
      nextTime: getNextTime(CONFIG.idleDelay)
    };
    renderMole(mole);
    return mole;
  });

  const advanceMoleState = (mole) => {
    switch (mole.state) {
      case STATES.GONE:
        mole.king = Math.random() < CONFIG.kingSpawnRate;
        setMoleState(mole, STATES.HUNGRY, CONFIG.hungryDelay);
        break;
      case STATES.HUNGRY:
        setMoleState(mole, STATES.SAD, CONFIG.transitionDelay);
        break;
      case STATES.FED:
      case STATES.SAD:
        setMoleState(mole, STATES.LEAVING, CONFIG.transitionDelay);
        break;
      case STATES.LEAVING:
        mole.king = false;
        setMoleState(mole, STATES.GONE, CONFIG.idleDelay);
        break;
    }
  };

  // --- User Interactions ---
  const updateScore = (points) => {
    score = Math.min(score + points, CONFIG.winScore);
    DOM.scoreValue.textContent = score;
    DOM.meter.style.width = `${score}%`;
    DOM.meterBox.setAttribute("aria-valuenow", score);
    
    // Retrigger the CSS score "pop" animation
    DOM.score.classList.remove("score-pop");
    void DOM.score.offsetWidth; // Reflow hack to reset animation
    DOM.score.classList.add("score-pop");
  };

  const triggerWin = () => {
    isRunning = false; // Halts the requestAnimationFrame loop gracefully
    
    DOM.board.classList.add("hide");
    DOM.win.classList.add("show");
    
    DOM.win.hidden = false;
    DOM.win.setAttribute("aria-hidden", "false");
    
    // Auto-focus the restart button for keyboard/screen-reader users
    setTimeout(() => DOM.restart.focus(), 100);
  };

  const handleInteraction = (event) => {
    // Keyboard Support: Only act on Enter or Space
    if (event.type === "keydown") {
      if (event.key === " ") event.preventDefault(); // Prevents spacebar from scrolling the page
      if (event.key !== "Enter" && event.key !== " ") return;
    }

    const image = event.target.closest(".mole");
    if (!image || !DOM.board.contains(image)) return;

    const mole = moles[Number(image.dataset.index)];
    
    // Ensure the mole is currently valid to interact with
    if (!mole || mole.state !== STATES.HUNGRY) return;

    const points = mole.king ? 20 : 10;
    
    setMoleState(mole, STATES.FED, CONFIG.transitionDelay);
    updateScore(points);
    
    DOM.tip.textContent = mole.king ? MESSAGES.king : MESSAGES.normal;

    // Haptic feedback (supported on most Android/mobile devices)
    if (navigator.vibrate) navigator.vibrate(mole.king ? [20, 35, 30] : 18);
    
    if (score >= CONFIG.winScore) triggerWin();
  };

  const restartGame = () => {
    if (isRunning) return; // Prevents spam-clicking from spawning multiple game loops
    
    score = 0;
    isRunning = true;
    
    updateScore(0);
    DOM.tip.textContent = MESSAGES.default;
    
    DOM.win.classList.remove("show");
    DOM.win.hidden = true;
    DOM.win.setAttribute("aria-hidden", "true");
    DOM.board.classList.remove("hide");

    // Reset all moles
    moles.forEach((mole) => {
      mole.king = false;
      setMoleState(mole, STATES.GONE, CONFIG.idleDelay);
    });
    
    // Restart the loop
    requestAnimationFrame(gameLoop);
  };

  // --- Main Game Loop ---
  const gameLoop = () => {
    if (!isRunning) return;
    
    const now = Date.now();
    moles.forEach((mole) => {
      if (mole.nextTime <= now) advanceMoleState(mole);
    });
    
    requestAnimationFrame(gameLoop);
  };

  // --- Initialization ---
  // Ensure the game tip text is announced to screen readers when it changes
  DOM.tip.setAttribute("aria-live", "polite"); 
  
  preloadAssets();
  
  DOM.board.addEventListener("click", handleInteraction);
  DOM.board.addEventListener("keydown", handleInteraction); // Enables keyboard play!
  DOM.restart.addEventListener("click", restartGame);
  
  requestAnimationFrame(gameLoop);
})();