import './ui/fonts.css';
import './ui/style.css';
import { Game } from './game/game.js';

const game = new Game();
game.boot().catch((e) => {
  console.error(e);
  const k = document.querySelector('.ld-k');
  if (k) k.textContent = 'THE GAMES COULD NOT BEGIN — PLEASE RELOAD (' + (e && e.message ? e.message : e) + ')';
});
