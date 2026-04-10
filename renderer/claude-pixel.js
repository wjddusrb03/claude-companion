/**
 * Claude mascot renderer - pixel art with mood states
 */

const B = 4; // Fixed block size for widget
const COLOR = '#C67B5C';
const EYE = '#1E1E1E';

function fill(ctx, bx, by, bw, bh) {
  ctx.fillRect(bx * B, by * B, bw * B, bh * B);
}

function drawBody(ctx) {
  ctx.fillStyle = COLOR;
  fill(ctx, 0, 0, 2, 2);    // left ear
  fill(ctx, 12, 0, 2, 2);   // right ear
  fill(ctx, 0, 2, 14, 10);  // body
  fill(ctx, 0, 12, 2, 4);   // legs
  fill(ctx, 3, 12, 3, 4);
  fill(ctx, 8, 12, 3, 4);
  fill(ctx, 12, 12, 2, 4);
}

function drawHappyEyes(ctx) {
  ctx.fillStyle = EYE;
  fill(ctx, 3, 4, 1, 1); fill(ctx, 4, 5, 1, 1); fill(ctx, 3, 6, 1, 1);
  fill(ctx, 11, 4, 1, 1); fill(ctx, 10, 5, 1, 1); fill(ctx, 11, 6, 1, 1);
}

function drawNormalEyes(ctx) {
  ctx.fillStyle = EYE;
  fill(ctx, 3, 5, 2, 2);
  fill(ctx, 9, 5, 2, 2);
}

function drawSleepyEyes(ctx) {
  ctx.fillStyle = EYE;
  fill(ctx, 3, 6, 2, 1);
  fill(ctx, 9, 6, 2, 1);
}

function drawExcitedEyes(ctx) {
  ctx.fillStyle = EYE;
  // Star-like eyes
  fill(ctx, 4, 4, 1, 1); fill(ctx, 3, 5, 3, 1); fill(ctx, 4, 6, 1, 1);
  fill(ctx, 10, 4, 1, 1); fill(ctx, 9, 5, 3, 1); fill(ctx, 10, 6, 1, 1);
}

// Moods: 'idle', 'happy', 'busy', 'excited', 'sleepy'
function render(ctx, mood) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawBody(ctx);
  switch (mood) {
    case 'happy': drawHappyEyes(ctx); break;
    case 'excited': drawExcitedEyes(ctx); break;
    case 'sleepy': drawSleepyEyes(ctx); break;
    default: drawNormalEyes(ctx); break;
  }
}

window.ClaudePixel = { render, B };
