"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLive = void 0;
/** True on a real server. Render sets RENDER by itself, so this holds even when nobody has set NODE_ENV there. */
const isLive = () => process.env.NODE_ENV === 'production' || !!process.env.RENDER;
exports.isLive = isLive;
