"use strict";

document.documentElement.classList.add("js");
const select = (selector) => document.querySelector(selector);
const selectAll = (selector) => [...document.querySelectorAll(selector)];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
let language = "zh";
let activeProject = 0;
let soundPlaying = false;

function setLanguage(next) {
  language = next;
  document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
  selectAll("[data-en][data-zh]").forEach((element) => {
    element.innerHTML = element.dataset[next];
  });
  selectAll("img[data-alt-zh]").forEach(image => { image.alt = image.dataset[next === "zh" ? "altZh" : "altEn"]; });
  document.title = next === "zh" ? "张德帅｜在路上，记录生活" : "Zhang Deshuai — Life, along the way";
  select(".language").innerHTML =
    next === "en" ? "EN <span>/</span> 中文" : "中文 <span>/</span> EN";
  select(".language").setAttribute(
    "aria-label",
    next === "en" ? "Switch to Chinese" : "切换为英文",
  );
  selectAll(".close").forEach((button) => {
    button.textContent = next === "en" ? "Close ×" : "关闭 ×";
    button.setAttribute("aria-label", next === "en" ? "Close photograph" : "关闭照片");
  });
  select(".album-filters").setAttribute("aria-label", next === "en" ? "Photo categories" : "照片分类");
  select(".projects").setAttribute("aria-label", next === "en" ? "Travel photographs, scroll horizontally" : "旅行照片，可左右滚动");
  select("#previous").setAttribute("aria-label", next === "en" ? "Previous photograph" : "上一张照片");
  select("#next").setAttribute("aria-label", next === "en" ? "Next photograph" : "下一张照片");
  if (select("#project-dialog").open) renderProject();
  updateSoundLabel();
  try {
    localStorage.setItem("deshuai-language", next);
  } catch {}
}
select(".language").addEventListener("click", () =>
  setLanguage(language === "en" ? "zh" : "en"),
);
try {
  setLanguage(localStorage.getItem("deshuai-language") === "en" ? "en" : "zh");
} catch {}

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.15 },
);
selectAll(".reveal").forEach((element) => revealObserver.observe(element));

const projects = select(".projects");
const projectCards = selectAll(".project");
const visibleCards = () => projectCards.filter(card => !card.hidden);
let dragState;
let preventProjectClick = false;
function updateGallery() {
  const cards = visibleCards();
  const count = cards.length;
  const max = Math.max(0, projects.scrollWidth - projects.clientWidth);
  const fraction = max > 0 ? clamp(projects.scrollLeft / max, 0, 1) : 1;
  select(".gallery-progress i").style.width = 100 / count + (100 - 100 / count) * fraction + "%";
  select("#previous").disabled = max === 0 || projects.scrollLeft < 5;
  select("#next").disabled = max === 0 || projects.scrollLeft >= max - 5;
  const step = count > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 1;
  const index =
    max > 0 && projects.scrollLeft >= max - 5
      ? count
      : clamp(Math.round(projects.scrollLeft / step) + 1, 1, count);
  select("#gallery-count").textContent = String(index).padStart(2, "0") + " — " + String(count).padStart(2, "0");
}
function slideProject(direction) {
  const cards = visibleCards();
  if (cards.length < 2) return;
  const step = cards[1].offsetLeft - cards[0].offsetLeft;
  projects.scrollBy({
    left: direction * step,
    behavior: reducedMotion.matches ? "instant" : "smooth",
  });
}
selectAll("[data-filter]").forEach(button => {
  button.addEventListener("click", () => {
    const category = button.dataset.filter;
    projectCards.forEach(card => {
      card.hidden = category !== "all" && card.dataset.category !== category;
    });
    selectAll("[data-filter]").forEach(filter => {
      filter.setAttribute("aria-pressed", String(filter === button));
    });
    projects.scrollTo({ left: 0, behavior: "instant" });
    updateGallery();
  });
});
select("#previous").addEventListener("click", () => slideProject(-1));
select("#next").addEventListener("click", () => slideProject(1));
projects.addEventListener("scroll", updateGallery, { passive: true });
projects.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    slideProject(event.key === "ArrowRight" ? 1 : -1);
  }
});
projects.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse" || event.button !== 0) return;
  preventProjectClick = false;
  dragState = {
    id: event.pointerId,
    x: event.clientX,
    scroll: projects.scrollLeft,
  };
});
projects.addEventListener("pointermove", (event) => {
  if (!dragState || dragState.id !== event.pointerId) return;
  const delta = event.clientX - dragState.x;
  if (Math.abs(delta) > 5) {
    preventProjectClick = true;
    projects.setPointerCapture(event.pointerId);
    projects.classList.add("dragging");
    projects.scrollLeft = dragState.scroll - delta;
  }
});
function endDrag() {
  dragState = undefined;
  projects.classList.remove("dragging");
  setTimeout(() => {
    preventProjectClick = false;
  }, 0);
}
projects.addEventListener("pointerup", endDrag);
projects.addEventListener("pointercancel", endDrag);
projects.addEventListener("lostpointercapture", endDrag);

function openDialog(dialog) {
  dialog.showModal();
  document.body.classList.add("modal-open");
}
selectAll("dialog").forEach((dialog) => {
  dialog
    .querySelector(".close")
    .addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () =>
    document.body.classList.remove("modal-open"),
  );
  dialog.addEventListener("click", (event) => {
    const box = dialog.getBoundingClientRect();
    if (
      event.target === dialog &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    )
      dialog.close();
  });
});
function renderProject() {
  const card = projectCards[activeProject];
  select("#project-title").textContent = card.querySelector("h3").textContent;
  select("#project-type").textContent = card.querySelector(
    ".project-meta > span",
  ).textContent;
  select("#project-description").textContent = card.querySelector(".photo-caption").textContent;
  const art = card.querySelector(".project-art").cloneNode(true);
  art.querySelector(".view-project").remove();
  const image = art.querySelector("img");
  image.loading = "eager";
  image.src = image.dataset.full;
  select("#project-visual").replaceChildren(art);
  const cards = visibleCards();
  select("#photo-count").textContent = String(cards.indexOf(card) + 1).padStart(2, "0") + " / " + String(cards.length).padStart(2, "0");
  select("#previous-project").disabled = cards.length < 2;
  select("#next-project").disabled = cards.length < 2;
}
projectCards.forEach((card, index) =>
  card.addEventListener("click", (event) => {
    if (preventProjectClick) {
      event.preventDefault();
      return;
    }
    activeProject = index;
    renderProject();
    openDialog(select("#project-dialog"));
  }),
);
function moveProject(direction) {
  const cards = visibleCards();
  const current = cards.indexOf(projectCards[activeProject]);
  activeProject = projectCards.indexOf(cards[(current + direction + cards.length) % cards.length]);
  renderProject();
}
select("#next-project").addEventListener("click", () => moveProject(1));
select("#previous-project").addEventListener("click", () => moveProject(-1));
select("#project-dialog").addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  moveProject(event.key === "ArrowRight" ? 1 : -1);
});

let audioContext;
let audioMaster;
let audioVoices = [];
let soundBusy = false;
function updateSoundLabel() {
  select(".sound-label").textContent = soundPlaying
    ? language === "zh"
      ? "关闭声音"
      : "Turn sound off"
    : language === "zh"
      ? "开启声音"
      : "Turn sound on";
  select(".play-icon").textContent = soundPlaying ? "Ⅱ" : "▶";
  select(".sound-toggle").setAttribute("aria-pressed", String(soundPlaying));
  select(".sound").classList.toggle("playing", soundPlaying);
}
function stopSound() {
  if (!audioContext || !soundPlaying) return;
  audioMaster.gain.cancelScheduledValues(audioContext.currentTime);
  audioMaster.gain.setTargetAtTime(0, audioContext.currentTime, 0.15);
  audioVoices.forEach((oscillator) =>
    oscillator.stop(audioContext.currentTime + 1),
  );
  audioVoices = [];
  soundPlaying = false;
  updateSoundLabel();
}
select(".sound-toggle").addEventListener("click", async () => {
  if (soundBusy) return;
  if (soundPlaying) {
    stopSound();
    return;
  }
  soundBusy = true;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error("Audio unavailable");
    audioContext ||= new Audio();
    await audioContext.resume();
    audioMaster = audioContext.createGain();
    audioMaster.gain.value = 0;
    audioMaster.connect(audioContext.destination);
    [130.81, 164.81, 196, 261.63, 329.63].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const volume = audioContext.createGain();
      const pan = audioContext.createStereoPanner();
      const breath = audioContext.createOscillator();
      const depth = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index % 2 ? 3 : -3;
      volume.gain.value = 0.055;
      pan.pan.value = (index - 2) * 0.3;
      breath.frequency.value = 0.07 + index * 0.025;
      depth.gain.value = 0.025;
      breath.connect(depth).connect(volume.gain);
      oscillator.connect(volume).connect(pan).connect(audioMaster);
      oscillator.start();
      breath.start();
      audioVoices.push(oscillator, breath);
      oscillator.onended = () => {
        oscillator.disconnect();
        volume.disconnect();
        pan.disconnect();
        breath.disconnect();
        depth.disconnect();
      };
    });
    audioMaster.gain.setTargetAtTime(0.5, audioContext.currentTime, 0.7);
    soundPlaying = true;
    updateSoundLabel();
  } catch {
    select(".sound-label").textContent =
      language === "zh"
        ? "此浏览器暂不支持音频"
        : "Audio is unavailable in this browser";
  } finally {
    soundBusy = false;
  }
});
for (let index = 0; index < 32; index++) {
  const line = document.createElement("i");
  line.style.setProperty("--i", index);
  select(".waveform").append(line);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopSound();
});

addEventListener("resize", updateGallery);
updateGallery();
document.body.dataset.ready = "true";
