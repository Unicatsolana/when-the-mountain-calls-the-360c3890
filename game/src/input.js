// Input: keyboard turns first (the brief's promise), mouse as a courtesy.
// This file only translates presses and clicks into named actions; main.js
// decides what an action does to the mountain.

const KEYS = {
  ArrowUp: 'north', KeyW: 'north', KeyK: 'north',
  ArrowDown: 'south', KeyS: 'south', KeyJ: 'south',
  ArrowLeft: 'west', KeyA: 'west', KeyH: 'west',
  ArrowRight: 'east', KeyD: 'east', KeyL: 'east',
  KeyY: 'northwest', KeyU: 'northeast', KeyB: 'brace', KeyN: 'southeast',
  KeyT: 'throw', KeyQ: 'potion', Period: 'wait', Space: 'wait',
  KeyR: 'restart', Slash: 'help', F1: 'help',
};
// H is both "west" in vi-keys and the help key on the footer; help wins when
// the player is not mid-run? No — a roguelike keeps its keys honest: H walks
// west, ? and the Help button open help. The footer says H for help, so H
// opens help and vi-players still have arrows/WASD. Decided: help.
KEYS.KeyH = 'help';

export function bindInput(actions) {
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const action = KEYS[event.code];
    if (!action) return;
    event.preventDefault();
    actions.dispatch(action);
  });

  const canvas = document.getElementById('map');
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * 46);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * 24);
    actions.clickTile(x, y);
  });

  const wire = (id, action) => document.getElementById(id)
    .addEventListener('click', () => actions.dispatch(action));
  wire('btn-brace', 'brace');
  wire('btn-throw', 'throw');
  wire('btn-potion', 'potion');
  wire('btn-help', 'help');
  wire('btn-close-help', 'help');
  wire('btn-again', 'restart');
  wire('btn-same', 'retry');
}
