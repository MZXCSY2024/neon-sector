import { UIManager } from './ui/uiManager.js';
import { Game } from './core/game.js';

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game-canvas');
  const ui = new UIManager();
  const game = new Game(canvas, ui);
  ui.attachGame(game);
});
