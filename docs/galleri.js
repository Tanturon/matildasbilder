const välj = s => document.querySelector(s);
const ruta = välj("dialog");
let urval, index, antal;
const fler = document.createElement("button");
fler.id = "more";
fler.textContent = "Visa fler";
fler.onclick = () => fyll(true);
const fot = document.createElement("footer");
fot.textContent = "© @matildasbilder";
välj("main").after(fler, fot);

// Läs plats och datum från det befintliga registret vid serverad visning.
let samling = bilder;
async function starta() {
  if (location.protocol !== "file:") {
    try {
      const svar = await fetch("bilder.json");
      if (!svar.ok) throw Error(svar.status);
      const data = await svar.json();
      const info = new Map(data.map(p => [p.fil,p]));
      samling = bilder.map(b => {
        const p = info.get("bilder/" + b[0]);
        return [...b.slice(0,6), p?.datum || "", p?.plats || ""];
      }).sort((a,b) => b[6].localeCompare(a[6]));
    } catch (fel) { console.warn("Visar bilder.js utan extra information", fel); }
  }
  init();
}
let startX, startY;
ruta.addEventListener("touchstart", e => {
  startX = e.touches.length === 1 ? e.touches[0].clientX : null;
  startY = e.touches[0].clientY;
});
ruta.addEventListener("touchend", e => {
  if (startX == null) return;
  const dx = e.changedTouches[0].clientX - startX;
  const dy = e.changedTouches[0].clientY - startY;
  startX = null;
  if (Math.abs(dx) > Math.max(50, Math.abs(dy)*1.5)) visa(index + (dx < 0 ? 1 : -1));
});

function foto([fil, titel, kategori, alt, thumb], liten = false) {
  const img = new Image();
  if (liten) img.loading = "lazy";
  img.src = "bilder/" + (liten && thumb ? thumb : fil);
  img.alt = alt || titel;
  return img;
}

// Bildvisaren följer det aktiva filtret och visar hela bilden.
function visa(i) {
  index = (i + urval.length) % urval.length;
  ruta.querySelector("img").replaceWith(foto(urval[index]));
  välj("output").textContent = [urval[index][1],urval[index][7],urval[index][6]].filter(Boolean).join(" · ") + " · " + (index + 1) + " / " + urval.length;
  välj("#next").hidden = välj("#prev").hidden = urval.length < 2;
  if (!ruta.open) ruta.showModal();
}
välj("#close").onclick = () => ruta.close();
välj("#prev").onclick = () => visa(index - 1);
välj("#next").onclick = () => visa(index + 1);
ruta.onkeydown = e => {
  if (e.key === "ArrowRight") visa(index + 1);
  if (e.key === "ArrowLeft") visa(index - 1);
};

function filtrera(val) {
  for (const knapp of välj("nav").children)
    knapp.setAttribute("aria-pressed", knapp.textContent === val);
  urval = val === "Utvalda" ? samling.filter(b => b[5]) : samling.filter(b => val === "Alla" || b[2] === val);
  storlek?.disconnect();
  välj("main").replaceChildren();
  antal = 0;
  fyll(false);
}

// Behåll befintliga knappar när nästa grupp visas.
function fyll(fokus) {
  const offset = antal;
  const nya = urval.slice(offset, offset + 20).map((bild, n) => {
    const i = offset + n;
    const knapp = document.createElement("button");
    const titel = document.createElement("strong");
    const kategori = document.createElement("small");
    kategori.textContent = bild[2];
    titel.append(bild[1], kategori);
    knapp.append(foto(bild, true), titel);
    knapp.onclick = () => visa(i);
    return knapp;
  });
  välj("main").append(...nya);
  if (storlek) {
    nya.forEach(knapp => storlek.observe(knapp));
    placera();
  }
  antal += nya.length;
  fler.hidden = antal >= urval.length;
  if (fokus) nya[0]?.focus();

}

// Visa urvalet först när minst ett foto är markerat.
function init() {
const filter = new Set(["Alla", ...bilder.map(b => b[2])]);
const start = bilder.some(b => b[5]) ? "Utvalda" : "Alla";
if (start === "Utvalda") filter.add(start);
for (const val of filter) {
  const knapp = document.createElement("button");
  knapp.textContent = val;
  knapp.onclick = () => filtrera(val);
  välj("nav").append(knapp);
}
filtrera(start);
}
// Placera varje foto i den kortaste kolumnen, i galleriets ordning.
// CSS-rutnätet fungerar även utan ResizeObserver.
const galleri = välj("main");
const storlek = typeof ResizeObserver === "function" ? new ResizeObserver(placera) : null;
function placera() {
  const bredd = galleri.clientWidth;
  const stil = getComputedStyle(galleri);
  const x = parseFloat(stil.columnGap);
  const y = parseFloat(stil.rowGap);
  const kolumner = matchMedia("(max-width:760px)").matches ? 2 :
                   matchMedia("(max-width:1150px)").matches ? 3 : 4;
  const kort = (bredd - x * (kolumner - 1)) / kolumner;
  galleri.classList.add("flode");
  galleri.style.setProperty("--bredd", kort + "px");
  const knappar = Array.from(galleri.children);
  // Mät efter att bredden satts. Bildtexter kan ta flera rader.
  const matt = knappar.map(k => k.getBoundingClientRect().height);
  const botten = Array(kolumner).fill(0);
  knappar.forEach((knapp, i) => {
    const k = botten.indexOf(Math.min(...botten));
    knapp.style.left = k * (kort + x) + "px";
    knapp.style.top = botten[k] + "px";
    botten[k] += matt[i] + y;
  });
  galleri.style.height = Math.max(0, Math.max(...botten) - y) + "px";
}
if (storlek) window.addEventListener("resize", placera);
starta();
