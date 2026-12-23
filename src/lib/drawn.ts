/**
 * The edition of the pictures, a part of their address. Devices keep every picture they have shown
 * (public/sw.js), so redrawn ones need a new address: raise this together with `VERSION` there.
 * Otherwise the first page after an update shows the old scene under its new moving parts.
 */
export const DRAWN = "?v=2";
