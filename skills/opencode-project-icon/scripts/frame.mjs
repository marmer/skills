// A frame around an icon in the colours of its environment. Two colours, top and bottom, show a system in a system.
// A white line keeps the frame apart from an icon of the same colour.

const START = "<!--framed-icon-->"
const END = "<!--/framed-icon-->"

/** A rounded square, `inset` units from the edge of the 32×32 canvas. */
function square(inset, radius) {
  const side = 32 - 2 * inset - 2 * radius
  const arc = (x, y) => `a${radius} ${radius} 0 0 1 ${x} ${y}`
  return `M${inset + radius} ${inset}h${side}${arc(radius, radius)}v${side}${arc(-radius, radius)}h${-side}${arc(-radius, -radius)}v${-side}${arc(radius, -radius)}z`
}

/** The root tag of an SVG, placed inside the frame. Its coordinates stay the same. */
function place(tag) {
  const size = (name) => parseFloat(new RegExp(`\\s${name}=["']([\\d.]+)(?:px)?["']`).exec(tag)?.[1])
  const [width, height] = [size("width"), size("height")]
  const viewBox = !/\sviewBox=/.test(tag) && width && height ? ` viewBox="0 0 ${width} ${height}"` : ""
  const rest = tag.replace(/\s(?:x|y|width|height)=(?:"[^"]*"|'[^']*')/g, "").slice("<svg".length)
  return `<svg x="2.5" y="2.5" width="27" height="27"${viewBox}${rest}`
}

/** `background` shows behind a transparent icon. */
export function frameSVG(svg, [top, bottom], background = "#ffffff") {
  const icon = unframeSVG(svg)
    .replace(/^[\s\S]*?(?=<svg[\s>])/, "")
    .replace(/<svg\b[^>]*>/, place)
  const gradient = bottom
    ? `<defs><linearGradient id="environment-frame" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="${top}"/><stop offset=".5" stop-color="${bottom}"/></linearGradient></defs>`
    : ""
  // Inline styles, since a <style> inside the icon applies to the whole document.
  const path = (d, fill) => `<path fill-rule="evenodd" style="fill:${fill}" d="${d}"/>`
  const line = path(square(2.9, 5) + square(4, 4), "#ffffff")
  const frame = path("M0 0h32v32H0z" + square(3, 5), bottom ? "url(#environment-frame)" : top)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 32 32">${gradient}<rect width="32" height="32" style="fill:${background}"/>${START}${icon}${END}${line}${frame}</svg>`
}

/** The icon inside a frame drawn by frameSVG; any other SVG unchanged. */
export function unframeSVG(svg) {
  const [start, end] = [svg.indexOf(START), svg.lastIndexOf(END)]
  return start < 0 || end < 0 ? svg : svg.slice(start + START.length, end)
}

/** ImageMagick arguments for the same frame around `file`, 128×128. */
export function framePNG(file, [top, bottom = top], background = "#ffffff") {
  const canvas = (color) => ["-size", "128x128", `xc:${color}`]
  const draw = (fill, shape) => ["-fill", fill, "-draw", shape]
  return [
    ["(", ...canvas(top), ...draw(bottom, "rectangle 0,64 128,128"), ...draw("white", "roundrectangle 12,12 115,115 20,20"), ")"],
    ["(", "(", ...canvas(background), "(", file, "-resize", "108x108", ")", "-gravity", "center", "-composite", ")"],
    ["(", ...canvas("black"), ...draw("white", "roundrectangle 16,16 111,111 16,16"), ")"],
    ["-alpha", "off", "-compose", "CopyOpacity", "-composite", ")"],
    ["-compose", "Over", "-composite", "-strip", "-depth", "8", "png:-"],
  ].flat()
}
