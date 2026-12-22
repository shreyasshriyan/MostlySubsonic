/* Saves a chart as a PNG at twice its size, with a title, on the colour of the page behind it. */
function saveChart(svg, title, name) {
  const W = svg.clientWidth, H = svg.clientHeight, copy = svg.cloneNode(true), from = [...svg.querySelectorAll('*')], to = [...copy.querySelectorAll('*')], pad = 22, top = 34;
  from.forEach((e, i) => { const c = getComputedStyle(e); for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linejoin', 'font-size', 'font-weight', 'text-anchor', 'paint-order']) to[i].style.setProperty(k, c.getPropertyValue(k)); });
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', W); copy.setAttribute('height', H); copy.style.fontFamily = 'Arial, sans-serif'; copy.style.overflow = 'visible';
  let back = svg, bg = ''; while (back && (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')) { bg = getComputedStyle(back).backgroundColor; back = back.parentElement; }
  const img = new Image(); img.onload = () => {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = (W + 2 * pad) * 2; c.height = (H + 2 * pad + top) * 2; x.scale(2, 2); x.fillStyle = bg; x.fillRect(0, 0, W + 2 * pad, H + 2 * pad + top); x.drawImage(img, pad, pad + top, W, H);
    x.fillStyle = getComputedStyle(svg).color; x.font = '600 17px Arial, sans-serif'; x.fillText(title, pad, pad + 14); c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `mostlysubsonic_${name}.png`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  }; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
}
