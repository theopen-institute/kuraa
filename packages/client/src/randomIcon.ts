// A document's first icon, by chance (0419): Add icon sets one of these at once; clicked, the icon opens the picker for
// one chosen. Things, plants, animals, weather and places: no faces, hands or flags, which would say more than a
// document's icon should by chance; each a single code point or a plain sequence every platform draws.

const ICONS = [
  '📘', '📗', '📙', '📕', '📓', '📔', '📒', '📚', '📝', '✏️', '🖋️', '🖍️', '📌', '📎', '🗂️', '🗃️', '🗒️', '📜',
  '🔖', '🏷️', '💡', '🔭', '🔬', '🧭', '🗺️', '🧪', '🧩', '🎨', '🎭', '🎹', '🎻', '🎲', '🪁', '🎈', '🎁', '🕯️',
  '⏳', '⌛', '🕰️', '🔑', '🗝️', '🧶', '🧵', '🪴', '🌱', '🌿', '🍀', '🍁', '🍂', '🌻', '🌷', '🌸', '🌼', '🌵',
  '🌲', '🌳', '🍄', '🐚', '🪨', '🌊', '🌙', '⭐', '🌟', '☀️', '⛅', '🌈', '❄️', '🔥', '⚡', '🌋', '🏔️', '🏝️',
  '🏕️', '🏛️', '🗿', '🏮', '⛵', '🚂', '🚲', '🦊', '🦉', '🐢', '🐙', '🦋', '🐝', '🐳', '🦔', '🐌', '🐧',
  '🦜', '🐿️', '🍋', '🍐', '🍒', '🍓', '🫐', '🥝', '🍵', '☕', '🧁', '🥨',
];

/** An icon for a document that has none, by chance. */
export function randomIcon(): string {
  return ICONS[Math.floor(Math.random() * ICONS.length)] ?? '📘';
}
