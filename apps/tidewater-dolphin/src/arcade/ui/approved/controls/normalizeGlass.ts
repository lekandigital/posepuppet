// Hubs composites three RGB samples on an opaque matte. On a transparent
// channel the same sum would triple the alpha and turn pale glass black.
// Normalize the weights in this instance, then restore the RGB gain before
// the specular pass. The unmodified source demo uses its own opaque matte.
export function normalizeGlass(defs: HTMLElement) {
  const svg = "http://www.w3.org/2000/svg";
  for (const matrix of defs.querySelectorAll('feColorMatrix[result^="disp"]')) {
    const values = matrix.getAttribute("values")!.trim().split(/\s+/);
    values[18] = String(1 / 3);
    matrix.setAttribute("values", values.join(" "));
  }
  const gain = document.createElementNS(svg, "feColorMatrix");
  gain.setAttribute("values", "3 0 0 0 0  0 3 0 0 0  0 0 3 0 0  0 0 0 1 0");
  gain.setAttribute("result", "lensResult");
  defs.querySelector('feComposite[result="lensResult"]')!.after(gain);

  return svg;
}
