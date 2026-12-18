import { GameEngine } from './core/GameEngine';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('astra-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud-root');

  if (!canvas || !hudRoot) {
    throw new Error('PROJECT ASTRA bootstrap failed: missing #astra-canvas or #hud-root.');
  }

  const engine = new GameEngine(canvas, hudRoot);
  await engine.start();
}

bootstrap().catch((err) => {
  console.error('[PROJECT ASTRA] Fatal startup error:', err);
});
