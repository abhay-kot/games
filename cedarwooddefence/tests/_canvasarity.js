/* Shared by every smoke suite's fake canvas context.
 * Real browsers throw TypeError when a fixed-arity canvas method gets the wrong
 * number of arguments (e.g. ctx.arcTo needs 5). The old no-op Proxy accepted
 * anything, which let a broken arcTo in Tower.draw ship and kill the game loop
 * on iPad (Task 9 bug report). Enforce the same arity + finite-number rules here
 * so draw bugs surface headless.
 */
// Method -> required argument count (all arguments are numbers).
const NUM_ARITY = {
  moveTo: 2, lineTo: 2, arcTo: 5, arc: 5,
  bezierCurveTo: 6, quadraticCurveTo: 4,
  fillRect: 4, strokeRect: 4, clearRect: 4, rect: 4,
  translate: 2, scale: 2, rotate: 1,
  setTransform: 6, createLinearGradient: 4
};

module.exports = function checkCanvasCall(method, args) {
  // addColorStop(offset, color): offset is a finite number in [0,1], color a string.
  if (method === 'addColorStop') {
    if (args.length !== 2 || typeof args[0] !== 'number' || !isFinite(args[0]) || args[0] < 0 || args[0] > 1) {
      throw new TypeError('Failed to execute \'addColorStop\' on \'CanvasGradient\': argument 1 is not a finite number in [0,1].');
    }
    if (typeof args[1] !== 'string') {
      throw new TypeError('Failed to execute \'addColorStop\' on \'CanvasGradient\': argument 2 is not a color string.');
    }
    return;
  }
  const need = NUM_ARITY[method];
  if (need === undefined) return; // unknown method: stay lenient
  if (args.length < need) {
    throw new TypeError('Failed to execute \'' + method + '\' on \'CanvasRenderingContext2D\': ' +
      need + ' arguments required, but only ' + args.length + ' present.');
  }
  for (let i = 0; i < need; i++) {
    if (typeof args[i] !== 'number' || !isFinite(args[i])) {
      throw new TypeError('Failed to execute \'' + method + '\' on \'CanvasRenderingContext2D\': argument ' +
        (i + 1) + ' is not a finite number.');
    }
  }
};
