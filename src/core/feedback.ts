import type {GameEngine} from './engine';

export function targetFeedback(game: GameEngine, choice: string, now: number): {highlight: boolean; shakeX: number} {
  const highlight = choice === game.task.answer && (game.wrongThisTask > 0 || game.hintStage >= 2);
  const elapsed = now - game.lastWrongAt;
  const shaking = !game.settings.calm && game.wrongThisTask === 1 && choice === game.lastWrongChoice && elapsed >= 0 && elapsed < 900;
  const shakeX = shaking ? Math.sin(elapsed * Math.PI * 4 / 900) * 9 * (1 - elapsed / 900) : 0;
  return {highlight, shakeX};
}
