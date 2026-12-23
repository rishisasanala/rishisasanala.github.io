// Wakes a sleeping demo server while the visitor watches a clip, then opens the demo.
// It fails open: if anything here goes wrong, the "Open the demo now" link still works.
(() => {
  const page = document.querySelector("[data-demo]");
  const demo = page.dataset.demo;
  const usual = Number(page.dataset.seconds) * 1000;
  const giveUp = 120_000;

  const track = page.querySelector(".track");
  const block = page.querySelector(".block");
  const status = page.querySelector("[role=status]");
  const clip = page.querySelector("video");

  let started = 0;
  let arrived = false;
  let failed = false;

  const say = (text) => { if (status.textContent !== text) status.textContent = text; };

  const place = (share) => {
    const pad = track.querySelector(".pad").offsetWidth;
    block.style.setProperty("--x", `${share * (track.clientWidth - pad)}px`);
    track.setAttribute("aria-valuenow", String(Math.round(share * 20) * 5));
  };

  // Steady up to the usual time, then slower and slower: the block never reaches the goal before the server does.
  const share = (ms) => (ms < usual ? 0.85 * (ms / usual) : 0.97 - 0.12 * Math.exp((usual - ms) / usual));

  const tick = () => {
    if (arrived || failed) return;
    const ms = performance.now() - started;
    place(share(ms));
    if (ms > usual * 1.8) say("Taking longer than usual, but still starting.");
    else if (ms > usual * 0.7) say("Nearly there.");
    requestAnimationFrame(tick);
  };

  const visible = () => new Promise((done) => {
    if (!document.hidden) return done();
    document.title = "Ready: " + document.title;
    document.addEventListener("visibilitychange", () => document.hidden || done(), { once: false });
  });

  const open = async () => {
    arrived = true;
    say("Ready. Opening the demo.");
    block.style.transition = "transform 320ms cubic-bezier(.3,.9,.4,1)";
    place(1);
    await visible();
    setTimeout(() => location.replace(demo), 380);   // replace: Back returns to the page before this one
  };

  const stop = (text) => {
    failed = true;
    status.textContent = text;
    const again = document.createElement("button");
    again.type = "button";
    again.textContent = "Try again";
    again.addEventListener("click", start);
    status.append(again);
  };

  const start = async () => {
    started = performance.now();
    arrived = failed = false;
    say("Starting the server.");
    requestAnimationFrame(tick);
    try {
      await fetch(new URL("healthz", demo), { mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(giveUp) });
    } catch (error) {
      if (error.name === "TimeoutError") return stop("The server isn't answering.");
      if (!navigator.onLine) return stop("You're offline.");
      // The demo servers refuse to be read by other sites, so an answer from an awake server also lands here.
    }
    open();
  };

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { clip.autoplay = false; clip.pause(); clip.controls = true; }
  start();
})();
