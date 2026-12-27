const välj = s => document.querySelector(s);
const ruta = välj("dialog");
let urval, index;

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
  välj("output").textContent = urval[index][1] + " · " + (index + 1) + " / " + urval.length;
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
  urval = val === "Utvalda" ? bilder.filter(b => b[5]) : bilder.filter(b => val === "Alla" || b[2] === val);
  välj("main").replaceChildren(...urval.map((bild, i) => {
    const knapp = document.createElement("button");
    const titel = document.createElement("strong");
    const kategori = document.createElement("small");
    kategori.textContent = bild[2];
    titel.append(bild[1], kategori);
    knapp.append(foto(bild, true), titel);
    knapp.onclick = () => visa(i);
    return knapp;
  }));
}

// Visa urvalet först när minst ett foto är markerat.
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
