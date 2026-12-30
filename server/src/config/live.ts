/** True on a real server. Render sets RENDER by itself, so this holds even when nobody has set NODE_ENV there. */
export const isLive = () => process.env.NODE_ENV === 'production' || !!process.env.RENDER;
