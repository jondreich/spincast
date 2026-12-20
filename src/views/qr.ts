import { renderSVG } from 'uqr';

let cached = { url: '', svg: '' };

/** The join link as SVG markup; it scales to whatever box it is put in. */
export function qrSvg(url: string): string {
  if (cached.url !== url) cached = { url, svg: renderSVG(url, { ecc: 'M', border: 0 }) };
  return cached.svg;
}
